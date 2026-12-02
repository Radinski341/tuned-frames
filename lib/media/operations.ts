import { randomUUID } from "node:crypto";
import { z } from "zod";
import {
  authorizePost, getObject, headObject, inspectRetirementTarget, invalidateImages, isMissing, masterKey, originalKey,
  previewKey, publicKey, putImmutable, readBytes, removeCurrent, stagingKey,
} from "./aws";
import { conflict, invalid, MediaError, mediaConfig, missing, unavailable } from "./config";
import { processImage, savePrivatePhoto } from "./images";
import {
  assertLease, editorialChange, readManifest, requireIdle, requireRevision, updateManifest, validateManifest, withOperation,
} from "./manifest";
import {
  folderPath, id, mime, photoChange, revision, stageVersion,
  type Change, type Manifest, type Operation, type Photo, type Upload,
} from "./schema";

export const uploadRequest = z.object({
  filename: z.string().min(1).max(200), mime, bytes: z.number().int().positive(),
  folderId: id.nullable(), directory: folderPath.default([]), replaceId: id.optional(),
}).strict();
export const completeRequest = z.object({ intentId: id, version: stageVersion }).strict();
export const changeRequest = z.object({ revision, operationId: id, change: photoChange }).strict();
type Refresh = () => void;

const timestamp = () => new Date().toISOString();
const storageObjects = (photo: Photo) => [
  originalKey(photo.id, photo.asset), masterKey(photo.id, photo.asset.revisionId), previewKey(photo.id, photo.asset.revisionId),
];

async function currentOperation(id: string) {
  const source = await readManifest();
  const operation = source?.manifest.operations[id];
  if (!source || !operation) throw missing("Operation not found or expired.");
  return { manifest: source.manifest, operation };
}

function requireUpload(op?: Operation): Upload {
  if (op?.kind !== "upload") throw missing("Upload intent not found or expired.");
  return op;
}

function cleanFilename(value: string) {
  return value.split(/[\\/]/).at(-1)?.replace(/[\x00-\x1f\x7f]/g, "").trim() || "photograph";
}

export async function startUpload(sessionId: string, input: z.infer<typeof uploadRequest>) {
  if (input.bytes > mediaConfig().maxBytes) throw invalid("The photograph exceeds the upload size limit.");
  const intentId = randomUUID();
  const photoId = input.replaceId ?? randomUUID();
  const revisionId = randomUUID();
  const now = timestamp();
  const authorization = await authorizePost(stagingKey(photoId, intentId), intentId, input.mime, input.bytes);

  await updateManifest((manifest) => {
    const photo = input.replaceId ? manifest.photos[input.replaceId] : undefined;
    if (input.replaceId && !photo) throw missing("The photograph to replace no longer exists.");
    if (input.folderId && !manifest.folders[input.folderId]) throw missing("Choose an existing folder.");
    const pending = Object.values(manifest.operations).filter((op) => op.kind === "upload" && op.phase !== "done" &&
      (op.phase !== "awaiting" || Date.parse(op.expiresAt) > Date.now()));
    if (pending.length >= 100) throw conflict("Finish or discard pending uploads in Settings before adding more.");
    if (photo && pending.some((op) => op.kind === "upload" && op.photoId === photo.id)) {
      throw conflict("A replacement for this photograph is already pending.");
    }
    manifest.operations[intentId] = {
      id: intentId, kind: "upload", createdAt: now, updatedAt: now, phase: "awaiting", sessionId,
      expiresAt: new Date(Date.now() + 300_000).toISOString(),
      bytes: input.bytes, mime: input.mime, filename: cleanFilename(input.filename),
      folderId: input.folderId, directory: input.directory, photoId, revisionId,
      baseAsset: photo?.asset.revisionId ?? null, publicRevision: null, cleanup: [], refresh: false,
    };
  });

  return { intentId, authorization };
}

async function verifyStaged(op: Upload, version: string) {
  let head;
  try {
    head = await headObject(stagingKey(op.photoId, op.id), version);
  } catch (error) {
    if (isMissing(error)) throw invalid("The staged upload could not be found. Upload the file again.");
    throw error;
  }
  if (head.VersionId !== version || head.Metadata?.intent !== op.id ||
      head.ContentType !== op.mime || head.ContentLength !== op.bytes || op.bytes > mediaConfig().maxBytes) {
    throw invalid("The staged file does not match the authorized upload.");
  }
}

export async function completeUpload(sessionId: string, input: z.infer<typeof completeRequest>, refresh: Refresh) {
  const snapshot = requireUpload((await currentOperation(input.intentId)).operation);
  if (snapshot.sessionId !== sessionId) throw missing("Upload intent not found or expired.");
  if (wasDiscarded(snapshot)) throw conflict("This upload was discarded. Start a new upload.");
  if (snapshot.version && snapshot.version !== input.version) throw conflict("This upload is already pinned to a different version.");
  if (snapshot.phase === "done") {
    if (!snapshot.version) throw conflict("This upload was discarded. Start a new upload.");
    return { photoId: snapshot.photoId, pending: false };
  }

  if (snapshot.phase === "awaiting") {
    // Permit completion of an authorized upload whose request began before the POST expired.
    if (Date.now() > Date.parse(snapshot.expiresAt) + 60 * 60 * 1000) throw invalid("This upload authorization has expired.");
    await verifyStaged(snapshot, input.version);
    const publicRevision = randomUUID();
    await updateManifest((manifest) => {
      requireIdle(manifest, input.intentId);
      const op = requireUpload(manifest.operations[input.intentId]);
      if (op.sessionId !== sessionId) throw missing("Upload intent not found or expired.");
      if (wasDiscarded(op)) throw conflict("This upload was discarded. Start a new upload.");
      if (op.phase !== "awaiting") {
        if (op.version !== input.version) throw conflict("This upload is already pinned to a different version.");
        return;
      }
      const photo = manifest.photos[op.photoId];
      if (op.baseAsset && (!photo || photo.asset.revisionId !== op.baseAsset)) throw conflict("The photograph changed during upload.");
      op.version = input.version;
      op.phase = "prepared";
      op.publicRevision = photo?.state === "published" ? publicRevision : null;
      op.updatedAt = timestamp();
    });
  }
  const result = await runOperation(input.intentId, refresh, true);
  return { ...result, photoId: snapshot.photoId };
}

function ensureFolders(manifest: Manifest, parent: string | null, names: string[]) {
  if (parent && !manifest.folders[parent]) throw conflict("The upload folder has been removed. Discard the operation and upload again.");
  for (const title of names) {
    const existing = Object.values(manifest.folders).find((folder) =>
      folder.parentId === parent && folder.title.toLowerCase() === title.toLowerCase());
    const folderId = existing?.id ?? randomUUID();
    if (!existing) manifest.folders[folderId] = { id: folderId, title, parentId: parent };
    parent = folderId;
  }
  return parent;
}

async function processUpload(op: Upload, token: string, signal: AbortSignal) {
  if (!op.version) throw invalid("The upload has not been pinned.");
  const key = stagingKey(op.photoId, op.id);
  let result;
  try {
    result = await getObject(key, op.version, signal);
  } catch (error) {
    if (isMissing(error)) throw invalid("The staged file has expired. Discard the operation and upload again.");
    throw error;
  }
  const bytes = await readBytes(result, op.bytes, signal);
  if (result.VersionId !== op.version || bytes.length !== op.bytes ||
      result.Metadata?.intent !== op.id || result.ContentType !== op.mime) {
    throw invalid("The staged file does not match the authorized upload.");
  }

  const image = await processImage(bytes, op.mime, op.filename, op.revisionId, signal);
  await savePrivatePhoto(op.photoId, bytes, image, signal);
  if (op.publicRevision) {
    await putImmutable(publicKey(op.photoId, op.publicRevision), image.master, "image/webp", signal);
  }

  signal.throwIfAborted();
  await updateManifest((manifest) => {
    assertLease(manifest, token);
    const current = requireUpload(manifest.operations[op.id]);
    const photo = manifest.photos[op.photoId];
    if (op.baseAsset ? (!photo || photo.asset.revisionId !== op.baseAsset ||
        (photo.state === "published") !== Boolean(op.publicRevision)) : Boolean(photo)) {
      throw conflict("The photograph changed while processing. Discard this operation and try again.");
    }
    const now = timestamp();
    const filenameTitle = op.filename.replace(/\.[^.]*$/, "").replace(/[_-]+/g, " ").trim().slice(0, 120);
    const oldKeys = photo ? storageObjects(photo) : [];
    if (photo?.publicRevision) oldKeys.push(publicKey(photo.id, photo.publicRevision));
    manifest.photos[op.photoId] = photo ? {
      ...photo, asset: image.asset, publicRevision: op.publicRevision, updatedAt: now, exif: undefined,
    } : {
      id: op.photoId, title: filenameTitle || "Untitled photograph", alt: "", description: "",
      folderId: ensureFolders(manifest, op.folderId, op.directory), state: "draft", asset: image.asset,
      publicRevision: null, focal: null, uploadedAt: now, updatedAt: now,
    };
    current.phase = "committed";
    current.cleanup = oldKeys;
    current.refresh = Boolean(op.publicRevision);
    current.updatedAt = now;
    delete current.error;
    editorialChange(manifest, now);
  });
}

function updateReferences(manifest: Manifest, selected: Set<string>, change: Change["change"], now: string) {
  const { assignments, galleries } = manifest;
  if (assignments.aboutPhotoId && selected.has(assignments.aboutPhotoId)) {
    if (!change.confirm) throw invalid("Confirm replacement of the About portrait.");
    const replacement = change.aboutReplacementId;
    if (!replacement || selected.has(replacement) || manifest.photos[replacement]?.state !== "published") {
      throw invalid("Choose a different published photograph for the About portrait.");
    }
    assignments.aboutPhotoId = replacement;
  }

  const removesReferences = assignments.selectedWork.some((id) => selected.has(id)) ||
    Boolean(assignments.automotivePhotoId && selected.has(assignments.automotivePhotoId)) ||
    Object.values(galleries).some((gallery) =>
      (change.action === "delete" || gallery.state === "published") && gallery.photos.some((id) => selected.has(id)));
  if (removesReferences && !change.confirm) {
    throw invalid("Confirm removal from the affected website sections and galleries.");
  }
  assignments.selectedWork = assignments.selectedWork.filter((id) => !selected.has(id));
  if (assignments.automotivePhotoId && selected.has(assignments.automotivePhotoId)) assignments.automotivePhotoId = null;

  for (const gallery of Object.values(galleries)) {
    if (gallery.state !== "published" && change.action !== "delete") continue;
    const updated = gallery.photos.filter((id) => !selected.has(id));
    if (updated.length === gallery.photos.length) continue;
    gallery.photos = updated;
    if (gallery.coverId && selected.has(gallery.coverId)) gallery.coverId = updated[0] ?? null;
    if (assignments.signatureGalleryId === gallery.id && !gallery.coverId) assignments.signatureGalleryId = null;
    gallery.updatedAt = now;
  }
}

export function applyPhotoChange(manifest: Manifest, op: Change, now: string) {
  const { action, photoIds, confirm } = op.change;
  const selected = new Set(photoIds);
  if (selected.size !== photoIds.length) throw invalid("Select each photograph once.");
  const cleanup: string[] = [];
  let refresh = false;

  if (action === "delete" && !confirm) throw invalid("Confirm deletion of the selected photographs.");
  if (action === "unpublish" || action === "archive" || action === "delete") {
    updateReferences(manifest, selected, op.change, now);
  }
  for (const id of selected) {
    const photo = manifest.photos[id];
    if (!photo) throw missing("A selected photograph no longer exists.");
    if (action === "publish") {
      if (photo.state === "published") continue;
      if (photo.state !== "draft" || !photo.alt || !op.publications[id]) {
        throw invalid("Only draft photographs with alternative text can be published.");
      }
      photo.state = "published";
      photo.publicRevision = op.publications[id];
      refresh = true;
    } else {
      if (action === "restore" && photo.state !== "archived") throw invalid("Only archived photographs can be restored.");
      if (action === "unpublish" && photo.state !== "published") throw invalid("Only published photographs can be unpublished.");
      if (photo.publicRevision) {
        cleanup.push(publicKey(id, photo.publicRevision));
        refresh = true;
      }
      if (action === "delete") {
        cleanup.push(...storageObjects(photo));
        delete manifest.photos[id];
      } else {
        photo.state = action === "archive" ? "archived" : "draft";
        photo.publicRevision = null;
      }
    }
    photo.updatedAt = now;
  }
  return { cleanup, refresh };
}

export async function startChange(input: z.infer<typeof changeRequest>, refresh: Refresh) {
  const publicationIds = Object.fromEntries(input.change.photoIds.map((id) => [id, randomUUID()]));
  const now = timestamp();
  const alreadyDone = await updateManifest((manifest) => {
    const existing = manifest.operations[input.operationId];
    if (existing) {
      if (existing.kind !== "change" || JSON.stringify(existing.change) !== JSON.stringify(input.change)) {
        throw conflict("This operation ID is already in use.");
      }
      if (wasDiscarded(existing)) throw conflict("This operation was discarded. Start a new change.");
      return existing.phase === "done";
    }
    requireRevision(manifest, input.revision);
    requireIdle(manifest);
    if (Object.values(manifest.operations).some((op) =>
      op.kind === "upload" && op.phase === "prepared" && input.change.photoIds.includes(op.photoId))) {
      throw conflict("Finish or discard the pending upload before changing its photograph.");
    }
    const operation: Change = {
      id: input.operationId, kind: "change", phase: "prepared", change: input.change,
      createdAt: now, updatedAt: now, cleanup: [], refresh: false,
      publications: input.change.action === "publish" ? Object.fromEntries(
        Object.entries(publicationIds).filter(([id]) => manifest.photos[id]?.state !== "published"),
      ) : {},
    };
    const proposed = structuredClone(manifest);
    applyPhotoChange(proposed, operation, now);
    validateManifest(proposed);
    manifest.operations[input.operationId] = operation;
    return false;
  });
  return alreadyDone ? { pending: false } : runOperation(input.operationId, refresh, true);
}

async function changePhotos(manifest: Manifest, op: Change, token: string, signal: AbortSignal) {
  for (const [photoId, publication] of Object.entries(op.publications)) {
    signal.throwIfAborted();
    const photo = manifest.photos[photoId];
    if (!photo) throw missing("A selected photograph no longer exists.");
    const master = await getObject(masterKey(photoId, photo.asset.revisionId), undefined, signal);
    const body = await readBytes(master, photo.asset.masterBytes, signal);
    if (body.length !== photo.asset.masterBytes) throw unavailable("The private master is incomplete.");
    await putImmutable(publicKey(photoId, publication), body, "image/webp", signal);
  }

  signal.throwIfAborted();
  await updateManifest((manifest) => {
    assertLease(manifest, token);
    const current = manifest.operations[op.id];
    if (current?.kind !== "change" || current.phase !== "prepared") throw conflict("The operation changed while processing.");
    const now = timestamp();
    Object.assign(current, applyPhotoChange(manifest, current, now), { phase: "committed", updatedAt: now });
    delete current.error;
    editorialChange(manifest, now);
  });
}

async function cleanupOperation(op: Operation, manifest: Manifest, token: string, signal: AbortSignal, refresh: Refresh) {
  if (op.refresh) refresh();
  const inUse = new Set(Object.values(manifest.photos).flatMap((photo) => [
    ...storageObjects(photo), ...(photo.publicRevision ? [publicKey(photo.id, photo.publicRevision)] : []),
  ]));
  // Legacy journal entries may still list staging keys. The bucket lifecycle
  // expires those keys and their versions without racing valid presigned POSTs.
  const keys = op.cleanup.filter((key) => !key.startsWith("staging/uploads/"));
  if (keys.some((key) => inUse.has(key))) throw conflict("An object is still referenced. Review the library before retrying cleanup.");
  const targets = op.cleanupTargets ?? {};
  if (keys.some((key) => !Object.hasOwn(targets, key))) {
    await forCleanupBatch(keys, signal, async (key) => {
      if (!Object.hasOwn(targets, key)) targets[key] = await inspectRetirementTarget(key, signal);
    });
    signal.throwIfAborted();
    await updateManifest((manifest) => {
      assertLease(manifest, token);
      manifest.operations[op.id].cleanupTargets = targets;
    });
  }
  await forCleanupBatch(keys, signal, async (key) => {
    const target = targets[key];
    if (target) await removeCurrent(key, target, signal);
  });
  await invalidateImages(keys.filter((key) => key.startsWith("public/images/")), op.id, signal);
  await updateManifest((manifest) => {
    assertLease(manifest, token);
    const current = manifest.operations[op.id];
    current.phase = "done";
    current.cleanup = [];
    delete current.cleanupTargets;
    if (wasDiscarded(current)) current.discarded = true;
    delete current.error;
    current.updatedAt = timestamp();
  });
}

async function forCleanupBatch(keys: string[], signal: AbortSignal, handle: (key: string) => Promise<void>) {
  for (let offset = 0; offset < keys.length; offset += 4) {
    signal.throwIfAborted();
    const results = await Promise.allSettled(keys.slice(offset, offset + 4).map(handle));
    const failed = results.find((result) => result.status === "rejected");
    if (failed) throw failed.reason;
  }
}

function wasDiscarded(op: Operation) {
  return op.discarded || op.error === "Discarded";
}

export async function runOperation(id: string, refresh: Refresh, rejectDiscarded = false): Promise<{ pending: boolean }> {
  return withOperation(id, async (token, signal) => {
    let source = await currentOperation(id);
    if (rejectDiscarded && wasDiscarded(source.operation)) throw conflict("This operation was discarded.");
    if (source.operation.kind === "migration") throw conflict("Resume this operation with the migration command.");
    if (source.operation.phase === "done") return { pending: false };
    if (source.operation.phase === "awaiting") throw invalid("Finish transferring the file first.");
    try {
      if (source.operation.phase === "prepared") {
        if (source.operation.kind === "upload") await processUpload(source.operation, token, signal);
        else await changePhotos(source.manifest, source.operation, token, signal);
        source = await currentOperation(id);
      }
      if (source.operation.phase === "committed") {
        await cleanupOperation(source.operation, source.manifest, token, signal, refresh);
      }
      return { pending: false };
    } catch (error) {
      const message = error instanceof MediaError ? error.message : "The operation was interrupted. Retry it from Settings.";
      let committed = false;
      try {
        await updateManifest((manifest) => {
          assertLease(manifest, token);
          const op = manifest.operations[id];
          committed = op.phase === "committed";
          if (wasDiscarded(op)) op.discarded = true;
          op.error = message;
          op.updatedAt = timestamp();
        });
      } catch {
        // The journal entry itself is available for recovery after the lease expires.
      }
      if (committed) return { pending: true };
      throw error instanceof MediaError ? error : unavailable(message);
    }
  });
}

export async function discardOperation(id: string, refresh: Refresh) {
  await updateManifest((manifest) => {
    requireIdle(manifest, id);
    if (manifest.lease && Date.parse(manifest.lease.expiresAt) > Date.now()) {
      throw conflict("An operation is in progress. Try again shortly.");
    }
    const op = manifest.operations[id];
    if (!op || op.kind === "migration") throw missing("This operation cannot be discarded here.");
    if (op.phase === "committed" || op.phase === "done") throw conflict("This operation has already committed. Retry cleanup if needed.");
    op.cleanup = op.kind === "upload" ? [
      originalKey(op.photoId, op),
      masterKey(op.photoId, op.revisionId), previewKey(op.photoId, op.revisionId),
      ...(op.publicRevision ? [publicKey(op.photoId, op.publicRevision)] : []),
    ] : Object.entries(op.publications).map(([id, revision]) => publicKey(id, revision));
    op.discarded = true;
    delete op.error;
    op.phase = "committed";
    op.updatedAt = timestamp();
  });
  return runOperation(id, refresh);
}
