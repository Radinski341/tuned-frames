import { createHash } from "node:crypto";
import { readFile, realpath, stat } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { getAllGallerySummaries, getGalleryBySlug } from "../lib/photography/gallery";
import { getSelectedWork, NIGHT_PORTRAIT } from "../lib/photography/featured";
import { ABOUT_PHOTO } from "../lib/photography/site";
import { publicKey, putImmutable } from "../lib/media/aws";
import { mediaConfig, conflict } from "../lib/media/config";
import { processImage, savePrivatePhoto } from "../lib/media/images";
import { assertLease, editorialChange, ensureManifest, readManifest, requireIdle, updateManifest, withOperation } from "../lib/media/manifest";
import { mime, newManifest, photoSchema, publicExif, type Gallery, type Mime, type Operation, type Photo } from "../lib/media/schema";

const ROOT = path.join(process.cwd(), "public");
const digest = (value: string | Buffer) => createHash("sha256").update(value).digest("hex");
const MIGRATION_ID = stableId("mofko-m01-legacy-media");
const formatToMime: Record<string, Mime> = { jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };

function stableId(seed: string) {
  const hash = digest(seed);
  return [hash.slice(0, 8), hash.slice(8, 12), `5${hash.slice(13, 16)}`, `8${hash.slice(17, 20)}`, hash.slice(20, 32)].join("-");
}

async function sourceFile(src: string) {
  const root = await realpath(ROOT);
  const local = await realpath(path.join(root, decodeURIComponent(src)));
  if (!local.startsWith(root + path.sep)) throw new Error("An image resolves outside the public directory.");
  return local;
}

export async function collectInventory() {
  const summaries = await getAllGallerySummaries();
  const galleries = (await Promise.all(summaries.map(async ({ type, slug }) => getGalleryBySlug(type, slug))))
    .flatMap((gallery) => gallery ? [gallery] : []);
  const selected = await getSelectedWork();
  const sources = new Map([
    ...galleries.flatMap(({ images }) => images.map((image) => [image.src, image] as const)),
    [NIGHT_PORTRAIT.src, NIGHT_PORTRAIT],
    [ABOUT_PHOTO.src, ABOUT_PHOTO],
  ]);
  const images = await Promise.all(Array.from(sources, async ([src, data]) => {
    const file = await sourceFile(src);
    const bytes = await readFile(file);
    const details = await sharp(bytes, { limitInputPixels: 50_000_000 }).metadata();
    const type = mime.parse(formatToMime[details.format ?? ""]);
    const sha256 = digest(bytes);
    const id = stableId(`photo:${sha256}`);
    const created = (await stat(file)).mtime.toISOString();
    return {
      src, data, file, filename: path.basename(file).slice(0, 200), bytes: bytes.length, sha256, type,
      width: details.width, height: details.height, id, revisionId: stableId(`master:${sha256}`),
      publication: stableId(`publication:${sha256}`), created,
    };
  }));
  const sourceIds = Object.fromEntries(images.map((image) => [image.src, image.id]));
  const assignments = {
    selectedWork: Array.from(new Set(selected.map((image) => sourceIds[image.src]))),
    signatureGalleryId: null as string | null, automotivePhotoId: sourceIds["/albums/Car-Meet-Prilep/cupra_1.jpg"] ?? null,
    aboutPhotoId: sourceIds[ABOUT_PHOTO.src] ?? null, portfolio: [] as string[], albums: [] as string[],
  };
  const collections = galleries.map((gallery) => {
    const id = stableId(`gallery:${gallery.type}:${gallery.slug}`);
    if (gallery.type === "albums" && gallery.slug === "Car-Meet-Prilep") assignments.signatureGalleryId = id;
    assignments.portfolio.push(id);
    return {
      id, title: gallery.title, description: "", slug: gallery.slug, kind: gallery.type,
      state: "published", visibility: "listed", featured: gallery.slug === "Car-Meet-Prilep",
      photos: Array.from(new Set(gallery.images.map((image) => sourceIds[image.src]))),
      coverId: gallery.coverImage ? sourceIds[gallery.coverImage.src] : null,
      categoryIds: [],
      tags: gallery.tags.map((tag) => tag.toLowerCase().replace(/[^a-z0-9-]+/g, "-")).filter((tag) => /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(tag)),
      updatedAt: gallery.updatedAt ?? "1970-01-01T00:00:00.000Z",
    } satisfies Gallery;
  });
  // Portfolio uses descending legacy modification time. The album index uses filesystem order.
  const { getGallerySummaries } = await import("../lib/photography/gallery");
  assignments.albums = (await getGallerySummaries("albums")).map((gallery) => stableId(`gallery:albums:${gallery.slug}`));

  const fingerprint = digest(JSON.stringify({
    sources: images.map(({ src, sha256 }) => [src, sha256]).sort(([a], [b]) => a.localeCompare(b)),
    galleries: collections.map(({ id, photos, coverId }) => ({ id, photos, coverId })).sort((a, b) => a.id.localeCompare(b.id)),
    assignments,
  }));
  const idToSource = Object.fromEntries(images.map(({ id, src }) => [id, src]));
  const inventory = {
    fingerprint, photographs: images.length, distinct: new Set(images.map(({ id }) => id)).size,
    sourceBytes: images.reduce((total, asset) => total + asset.bytes, 0),
    assets: images.map(({ src, sha256, bytes, width, height, id }) => ({ src, sha256, bytes, width, height, id })),
    lightboxMetadata: Object.fromEntries(galleries.flatMap(({ images }) =>
      images.flatMap((image) => image.exif ? [[image.src, publicExif.parse(image.exif)]] : []))),
    galleries: galleries.map(({ href, images, coverImage }) => ({ href, cover: coverImage?.src ?? null, order: images.map((image) => image.src) })),
    assignments: {
      selectedWork: selected.map((image) => image.src),
      signatureGallery: collections.find(({ id }) => id === assignments.signatureGalleryId)?.slug ?? null,
      automotive: assignments.automotivePhotoId ? idToSource[assignments.automotivePhotoId] : null,
      about: ABOUT_PHOTO.src,
    },
  };
  return { inventory, fingerprint, images, collections, assignments, sourceIds };
}

type Inventory = Awaited<ReturnType<typeof collectInventory>>;

async function migrate(input: Inventory, expectedBucket: string) {
  if (mediaConfig().bucket !== expectedBucket) throw new Error("The configured bucket does not match --expected-bucket.");
  const now = new Date().toISOString();
  const prepared: Operation = {
    id: MIGRATION_ID, kind: "migration", phase: "prepared", fingerprint: input.fingerprint, assets: {},
    cleanup: [], refresh: false, createdAt: now, updatedAt: now,
  };
  // Public reads must see a pending migration from the first manifest version.
  const initial = newManifest(now);
  initial.operations[MIGRATION_ID] = prepared;
  const initialized = await ensureManifest(initial);
  const completed = initialized.manifest.migration;
  if (completed) return { status: "already-imported", matchedInventory: completed.fingerprint === input.fingerprint, records: Object.keys(completed.sourceIds).length };
  const prior = await updateManifest((manifest) => {
    if (manifest.migration) return manifest.migration;
    requireIdle(manifest, MIGRATION_ID);
    if (manifest.revision !== 0 || Object.keys(manifest.photos).length || Object.keys(manifest.galleries).length ||
        Object.keys(manifest.folders).length || Object.values(manifest.operations).some((op) => op.id !== MIGRATION_ID)) {
      throw conflict("Migration requires an empty library. Existing administrator content was kept.");
    }
    const current = manifest.operations[MIGRATION_ID];
    if (current && (current.kind !== "migration" || current.fingerprint !== input.fingerprint)) {
      throw conflict("Resume the pending migration with the original inventory and checkout.");
    }
    manifest.operations[MIGRATION_ID] ??= prepared;
    return null;
  });
  if (prior) return { status: "already-imported", matchedInventory: prior.fingerprint === input.fingerprint, records: Object.keys(prior.sourceIds).length };

  for (const item of new Map(input.images.map((image) => [image.id, image])).values()) {
    await withOperation(MIGRATION_ID, async (token, signal) => {
      const current = (await readManifest())?.manifest.operations[MIGRATION_ID];
      if (current?.kind !== "migration" || current.phase !== "prepared") throw conflict("The migration changed.");
      if (current.assets[item.id]) return;
      const bytes = await readFile(item.file);
      if (digest(bytes) !== item.sha256) throw conflict("A source photograph changed after inventory.");
      const photo = await processImage(bytes, item.type, item.filename, item.revisionId, signal);
      await savePrivatePhoto(item.id, bytes, photo, signal);
      await putImmutable(publicKey(item.id, item.publication), photo.master, "image/webp", signal);
      await updateManifest((manifest) => {
        assertLease(manifest, token);
        const operation = manifest.operations[MIGRATION_ID];
        if (operation.kind !== "migration") throw conflict("The migration changed.");
        operation.assets[item.id] = photo.asset;
        operation.updatedAt = new Date().toISOString();
      });
    });
  }

  await withOperation(MIGRATION_ID, async (token) => {
    await updateManifest((manifest) => {
      assertLease(manifest, token);
      const operation = manifest.operations[MIGRATION_ID];
      if (operation.kind !== "migration" || operation.phase !== "prepared") throw conflict("The migration changed.");
      for (const gallery of input.collections) {
        const folderId = stableId(`folder:${gallery.kind}:${gallery.slug}`);
        manifest.folders[folderId] = { id: folderId, title: gallery.title, parentId: null };
        manifest.galleries[gallery.id] = gallery;
      }
      const siteFolder = stableId("folder:mofko-website");
      manifest.folders[siteFolder] = { id: siteFolder, title: "Website", parentId: null };
      for (const item of input.images) {
        if (manifest.photos[item.id]) continue;
        const gallery = input.collections.find((value) => value.photos.includes(item.id));
        const folderId = gallery ? stableId(`folder:${gallery.kind}:${gallery.slug}`) : siteFolder;
        const photo: Photo = photoSchema.parse({
          id: item.id, title: item.data.alt.slice(0, 120), alt: item.data.alt,
          description: "caption" in item.data ? item.data.caption ?? "" : "", folderId,
          state: "published", asset: operation.assets[item.id], publicRevision: item.publication,
          focal: null, exif: "exif" in item.data && item.data.exif ? publicExif.parse(item.data.exif) : undefined,
          uploadedAt: item.created, updatedAt: now,
        });
        manifest.photos[item.id] = photo;
      }
      manifest.assignments = input.assignments;
      manifest.migration = { fingerprint: input.fingerprint, sourceIds: input.sourceIds };
      operation.assets = {};
      operation.phase = "done";
      operation.updatedAt = now;
      editorialChange(manifest, now);
    });
  });
  return { status: "imported", records: input.inventory.distinct };
}

async function main() {
  const args = process.argv.slice(2);
  if (!(args.length === 1 && args[0] === "--dry-run") &&
      !(args.length === 3 && args[0] === "--apply" && args[1] === "--expected-bucket")) {
    throw new Error("Use --dry-run or --apply --expected-bucket <bucket>.");
  }
  const inventory = await collectInventory();
  let outcome;
  if (args[0] === "--dry-run") {
    outcome = { status: "dry-run" };
  } else {
    for (const file of [".env.local", ".env"]) {
      try { process.loadEnvFile(file); }
      catch (error) { if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error; }
    }
    outcome = await migrate(inventory, args[2]);
  }
  console.log(JSON.stringify({ ...outcome, ...inventory.inventory }, null, 2));
}

void main().catch((error: unknown) => {
  const known = error instanceof Error && (error.constructor === Error || error.constructor.name === "MediaError");
  console.error(known ? error.message : "Migration failed. Check the media configuration, access and source files before retrying.");
  process.exitCode = 1;
});
