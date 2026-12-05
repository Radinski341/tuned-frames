import { randomUUID } from "node:crypto";
import { isConflict, readJson, writeJson } from "./aws";
import { conflict, invalid, unavailable } from "./config";
import { manifestSchema, newManifest, type Manifest } from "./schema";

const KEY = "private/manifests/library.json";
const MAX = 16 * 1024 ** 2;
const ATTEMPTS = 5;
const DAY = 24 * 60 * 60 * 1000;

export function validateManifest(input: unknown): Manifest {
  const manifest = manifestSchema.parse(input);
  const { categories, folders, galleries, photos, assignments, operations, lease } = manifest;

  for (const [id, folder] of Object.entries(folders)) {
    if (id !== folder.id) throw invalid("The folder identifier is inconsistent.");
    const seen = new Set([id]);
    for (let parent = folder.parentId; parent; parent = folders[parent].parentId) {
      if (!folders[parent] || seen.has(parent)) throw invalid("Folders must have valid parents and cannot form cycles.");
      seen.add(parent);
    }
  }
  const categoryNames = new Set<string>();
  const categorySlugs = new Set<string>();
  for (const [id, category] of Object.entries(categories)) {
    const name = category.name.toLowerCase();
    if (id !== category.id || categoryNames.has(name) || categorySlugs.has(category.slug) || category.slug === "all") {
      throw invalid("Category names and slugs must be unique and identifiers consistent.");
    }
    categoryNames.add(name);
    categorySlugs.add(category.slug);
  }
  const names = new Set<string>();
  for (const { parentId, title } of Object.values(folders)) {
    const key = JSON.stringify([parentId, title.toLowerCase()]);
    if (names.has(key)) throw invalid("Folder names must be unique within their parent.");
    names.add(key);
  }
  for (const [id, photo] of Object.entries(photos)) {
    if (id !== photo.id || (photo.folderId && !folders[photo.folderId])) throw invalid("A photograph has an invalid folder or identifier.");
    if ((photo.state === "published") !== Boolean(photo.publicRevision)) {
      throw invalid("The photograph's published image does not match its status.");
    }
  }

  const unique = (values: string[]) => new Set(values).size === values.length;
  const published = (id: string) => photos[id]?.state === "published";
  const slugs = new Set<string>();
  for (const [id, gallery] of Object.entries(galleries)) {
    if (!unique(gallery.categoryIds) || gallery.categoryIds.some((id) => !categories[id])) {
      throw invalid("Choose existing categories without duplicates.");
    }
    const route = `${gallery.kind}/${gallery.slug.toLowerCase()}`;
    if (id !== gallery.id || slugs.has(route)) throw invalid("A gallery already uses that slug.");
    slugs.add(route);
    if (!unique(gallery.photos) || gallery.photos.some((photoId) =>
      !photos[photoId] || (gallery.state === "published" && !published(photoId)))) {
      throw invalid("Published galleries can only contain published photographs. Each photograph can appear once per gallery.");
    }
    if ((gallery.coverId && !gallery.photos.includes(gallery.coverId)) ||
        (gallery.state === "published" && gallery.photos.length && !gallery.coverId)) {
      throw invalid("Choose a cover from the gallery photographs.");
    }
  }
  if (!unique(assignments.selectedWork) || assignments.selectedWork.some((id) => !published(id)) ||
      [assignments.aboutPhotoId, assignments.automotivePhotoId].some((id) => id && !published(id))) {
    throw invalid("Website sections require published photographs without duplicates.");
  }
  for (const list of ["portfolio", "albums"] as const) {
    const ids = assignments[list];
    if (!unique(ids) || ids.some((id) => !galleries[id] || (list === "albums" && galleries[id].kind !== "albums"))) {
      throw invalid("The website gallery order contains an invalid assignment.");
    }
  }
  if (assignments.signatureGalleryId) {
    const gallery = galleries[assignments.signatureGalleryId];
    if (!gallery || gallery.state !== "published" || gallery.visibility !== "listed" || !gallery.coverId) {
      throw invalid("Signature Project needs a listed, published gallery with a cover.");
    }
  }
  if (Object.entries(operations).some(([id, operation]) => id !== operation.id) ||
      (lease && !operations[lease.operationId])) throw invalid("The operation journal is inconsistent.");

  return manifest;
}

export async function readManifest() {
  const source = await readJson(KEY, MAX);
  if (!source) return null;
  try {
    return { manifest: validateManifest(source.data), etag: source.etag };
  } catch {
    throw unavailable("The media manifest is invalid. An operator can restore a verified version.");
  }
}

export async function ensureManifest(initial?: Manifest) {
  const existing = await readManifest();
  if (existing) return existing;
  try {
    await writeJson(KEY, initial ? validateManifest(initial) : newManifest(), null, MAX);
  } catch (error) {
    if (!isConflict(error)) throw error;
  }
  const created = await readManifest();
  if (!created) throw unavailable("The media library could not be initialized.");
  return created;
}

export function requireRevision(manifest: Manifest, expected: number) {
  if (manifest.revision !== expected) throw conflict("The library changed. Refresh and review your changes before retrying.");
}

export function editorialChange(manifest: Manifest, now = new Date().toISOString()) {
  manifest.revision += 1;
  manifest.updatedAt = now;
}

export function requireIdle(manifest: Manifest, allowed?: string) {
  if (manifest.lease && manifest.lease.operationId !== allowed &&
      Date.parse(manifest.lease.expiresAt) > Date.now()) {
    throw conflict("An operation is in progress. Try again shortly.");
  }
  if (Object.values(manifest.operations).some((op) =>
    op.id !== allowed && op.phase === "prepared" && (op.kind === "change" || op.kind === "migration"))) {
    throw conflict("Resolve the pending operation in Settings before making further changes.");
  }
}

function trimOperations(manifest: Manifest) {
  const now = Date.now();
  if (manifest.lease && Date.parse(manifest.lease.expiresAt) <= now) manifest.lease = null;
  const pending = Object.values(manifest.operations).filter((op) => op.phase !== "done");
  const kept = Object.values(manifest.operations)
    .filter((op) => op.phase === "done" && now - Date.parse(op.updatedAt) < DAY)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 1000);
  manifest.operations = Object.fromEntries([...pending.filter((op) => op.kind !== "upload" ||
    op.phase !== "awaiting" || now - Date.parse(op.expiresAt) < DAY), ...kept].map((op) => [op.id, op]));
}

export async function updateManifest<T>(mutate: (manifest: Manifest) => T): Promise<T> {
  for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
    const source = await readManifest();
    if (!source) throw unavailable("Initialize the media library or run the migration before using it.");
    const { manifest, etag } = source;
    trimOperations(manifest);
    const result = mutate(manifest);
    validateManifest(manifest);
    try {
      await writeJson(KEY, manifest, etag, MAX);
      return result;
    } catch (error) {
      if (!isConflict(error)) throw error;
      await new Promise((resolve) => setTimeout(resolve, (attempt + 1) * 20 + Math.random() * 20));
    }
  }
  throw conflict("The library is busy. Refresh and try again.");
}

export function assertLease(manifest: Manifest, token: string) {
  if (manifest.lease?.token !== token || Date.parse(manifest.lease.expiresAt) <= Date.now()) {
    throw conflict("The operation lease expired. Retry the operation.");
  }
}

export async function withOperation<T>(
  operationId: string,
  run: (token: string, signal: AbortSignal) => Promise<T>,
  workMilliseconds = 45_000,
) {
  const token = randomUUID();
  await updateManifest((manifest) => {
    requireIdle(manifest, operationId);
    if (manifest.lease && Date.parse(manifest.lease.expiresAt) > Date.now()) {
      throw conflict("An operation is in progress. Try again shortly.");
    }
    if (!manifest.operations[operationId]) throw conflict("That operation is no longer pending.");
    manifest.lease = { token, operationId, expiresAt: new Date(Date.now() + 120_000).toISOString() };
  });

  try {
    return await run(token, AbortSignal.timeout(workMilliseconds));
  } finally {
    try {
      await updateManifest((manifest) => {
        if (manifest.lease?.token === token) manifest.lease = null;
      });
    } catch {
      // The persisted lease expires even if the worker cannot release it.
    }
  }
}
