import { z } from "zod";
import { MAX_PHOTO_CHANGE_BATCH } from "./limits";

export const id = z.string().uuid();
export const instant = z.string().datetime();
export const revision = z.number().int().nonnegative();
export const title = z.string().trim().min(1).max(120);
export const alt = z.string().trim().max(250);
export const description = z.string().trim().max(2000);
export const mime = z.enum(["image/jpeg", "image/png", "image/webp"]);
export const slug = z.string().regex(/^[A-Za-z0-9]+(?:[-_][A-Za-z0-9]+)*$/).max(100);
export const kind = z.enum(["albums", "events"]);
export const photoState = z.enum(["draft", "published", "archived"]);
export const point = z.object({ x: z.number().min(0).max(100), y: z.number().min(0).max(100) }).strict();
export const publicExif = z.object({
  camera: z.string().max(100).optional(),
  lens: z.string().max(100).optional(),
  exposure: z.union([z.number(), z.string().max(50)]).optional(),
  aperture: z.union([z.number(), z.string().max(50)]).optional(),
  iso: z.union([z.number(), z.string().max(50)]).optional(),
  focalLength: z.union([z.number(), z.string().max(50)]).optional(),
  location: z.string().max(150).optional(),
});
const dimensions = z.number().int().positive();
export const assetSchema = z.object({
  revisionId: id,
  mime,
  filename: z.string().min(1).max(200),
  originalBytes: dimensions,
  masterBytes: dimensions,
  previewBytes: dimensions,
  inputWidth: dimensions,
  inputHeight: dimensions,
  width: dimensions,
  height: dimensions,
});
export const folderSchema = z.object({ id, title, parentId: id.nullable() });
export const photoSchema = z.object({
  id, title, alt, description,
  folderId: id.nullable(),
  state: photoState,
  asset: assetSchema,
  publicRevision: id.nullable(),
  focal: point.nullable(),
  exif: publicExif.optional(),
  uploadedAt: instant,
  updatedAt: instant,
});
export const folderPath = z.array(title.refine((value) => !/[\\/]/.test(value) && value !== "." && value !== "..")).max(12);
export const categorySchema = z.object({ id, name: title, slug: z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(100) });
export const galleryInput = z.object({
  kind, slug, title, description,
  state: z.enum(["draft", "published"]),
  visibility: z.enum(["listed", "unlisted"]),
  featured: z.boolean(),
  categoryIds: z.array(id).max(20).default([]),
  tags: z.array(z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/).max(40)).max(20),
  photos: z.array(id).max(2000),
  coverId: id.nullable(),
}).strict();
export const gallerySchema = galleryInput.extend({ id, updatedAt: instant });
export const assignmentsSchema = z.object({
  selectedWork: z.array(id).max(200),
  signatureGalleryId: id.nullable(),
  automotivePhotoId: id.nullable(),
  aboutPhotoId: id.nullable(),
  portfolio: z.array(id).max(1000),
  albums: z.array(id).max(1000),
}).strict();

export const photoChange = z.object({
  action: z.enum(["publish", "unpublish", "archive", "restore", "delete"]),
  photoIds: z.array(id).min(1).max(MAX_PHOTO_CHANGE_BATCH),
  aboutReplacementId: id.optional(),
  confirm: z.boolean().default(false),
}).strict();
const cleanupKey = z.string().regex(/^(?:private\/(?:originals|masters)|public\/images|staging\/uploads)\/[a-f0-9-]+\/[a-f0-9-]+(?:-preview)?\.(?:jpg|png|webp|upload)$/);
const versionId = z.string().min(1).max(1024).refine((value) => value !== "null");
const cleanupTarget = z.object({ version: versionId, etag: z.string().min(1).max(250) }).strict();
export type CleanupTarget = z.infer<typeof cleanupTarget>;
const common = {
  id, createdAt: instant, updatedAt: instant,
  cleanup: z.array(cleanupKey).default([]),
  cleanupTargets: z.record(cleanupKey, cleanupTarget.nullable()).optional(),
  discarded: z.boolean().optional(),
  refresh: z.boolean().default(false),
  error: z.string().max(250).optional(),
};
export const stageVersion = versionId;
export const uploadSchema = z.object({
  ...common, kind: z.literal("upload"),
  phase: z.enum(["awaiting", "prepared", "committed", "done"]),
  sessionId: id,
  expiresAt: instant,
  mime,
  bytes: dimensions,
  filename: z.string().min(1).max(200),
  folderId: id.nullable(),
  directory: folderPath,
  photoId: id,
  revisionId: id,
  baseAsset: id.nullable(),
  publicRevision: id.nullable(),
  version: versionId.optional(),
});
export const changeSchema = z.object({
  ...common, kind: z.literal("change"),
  phase: z.enum(["prepared", "committed", "done"]),
  change: photoChange,
  publications: z.record(id, id),
});
export const migrationSchema = z.object({
  ...common, kind: z.literal("migration"),
  phase: z.enum(["prepared", "committed", "done"]),
  fingerprint: z.string().regex(/^[a-f0-9]{64}$/),
  assets: z.record(id, assetSchema),
});
export const operationSchema = z.discriminatedUnion("kind", [uploadSchema, changeSchema, migrationSchema]);

export const manifestSchema = z.object({
  schemaVersion: z.literal(1),
  revision,
  updatedAt: instant,
  categories: z.record(id, categorySchema).default({}),
  folders: z.record(id, folderSchema),
  photos: z.record(id, photoSchema),
  galleries: z.record(id, gallerySchema),
  assignments: assignmentsSchema,
  operations: z.record(id, operationSchema),
  lease: z.object({ token: id, operationId: id, expiresAt: instant }).nullable(),
  migration: z.object({ fingerprint: z.string(), sourceIds: z.record(z.string(), id) }).nullable(),
});

export type Manifest = z.infer<typeof manifestSchema>;
export type Photo = z.infer<typeof photoSchema>;
export type Asset = z.infer<typeof assetSchema>;
export type Category = z.infer<typeof categorySchema>;
export type Gallery = z.infer<typeof gallerySchema>;
export type Assignments = z.infer<typeof assignmentsSchema>;
export type Operation = z.infer<typeof operationSchema>;
export type Upload = z.infer<typeof uploadSchema>;
export type Change = z.infer<typeof changeSchema>;
export type Mime = z.infer<typeof mime>;

export function newManifest(now = new Date().toISOString()): Manifest {
  return {
    schemaVersion: 1, revision: 0, updatedAt: now, categories: {}, folders: {}, photos: {}, galleries: {},
    assignments: { selectedWork: [], signatureGalleryId: null, automotivePhotoId: null, aboutPhotoId: null, portfolio: [], albums: [] },
    operations: {}, lease: null, migration: null,
  };
}
