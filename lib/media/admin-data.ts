import { z } from "zod";
import { mediaConfig } from "./config";
import { id, photoState, type Manifest, type Photo } from "./schema";

export const libraryQuery = z.object({
  q: z.string().trim().max(120).default(""),
  folder: z.union([id, z.literal("root"), z.literal("all")]).default("all"),
  gallery: id.optional(),
  state: photoState.optional(),
  orientation: z.enum(["landscape", "portrait", "square"]).optional(),
  since: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  sort: z.enum(["recent", "oldest", "title", "gallery"]).default("recent"),
  page: z.coerce.number().int().min(1).max(10_000).default(1),
});
const PAGE_SIZE = 30;

const orientation = ({ width, height }: Photo["asset"]) => width === height ? "square" : width > height ? "landscape" : "portrait";

export function libraryData(manifest: Manifest, query: z.infer<typeof libraryQuery>) {
  const { revision, folders, galleries, assignments } = manifest;
  const photos = Object.values(manifest.photos);
  const album = query.gallery ? galleries[query.gallery] : undefined;
  const order = new Map(album?.photos.map((id, index) => [id, index]) || []);
  const search = query.q.toLowerCase();
  const recent = [...photos].sort((a, b) => b.uploadedAt.localeCompare(a.uploadedAt) || a.id.localeCompare(b.id));
  const filtered = recent.filter((photo) => (
    (query.folder === "all" || photo.folderId === (query.folder === "root" ? null : query.folder)) &&
    (!query.state || query.state === photo.state) &&
    (!query.gallery || order.has(photo.id)) &&
    (!query.since || photo.uploadedAt.slice(0, 10) >= query.since) &&
    (!query.orientation || query.orientation === orientation(photo.asset)) &&
    (!search || [photo.title, photo.alt, photo.description, photo.asset.filename, photo.folderId ? folders[photo.folderId]?.title : ""]
      .some((value) => value?.toLowerCase().includes(search)))
  ));
  if (query.sort === "oldest") filtered.reverse();
  if (query.sort === "title") filtered.sort((a, b) => a.title.localeCompare(b.title));
  if (query.sort === "gallery" && album) filtered.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
  const page = Math.min(query.page, Math.max(1, Math.ceil(filtered.length / PAGE_SIZE)));
  const operations = Object.values(manifest.operations).filter((op) =>
    op.phase !== "done" && (op.phase !== "awaiting" || Date.parse(op.expiresAt) > Date.now()))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .map((op) => ({
      id: op.id, kind: op.kind, phase: op.phase, updatedAt: op.updatedAt, error: op.error,
      label: op.kind === "upload" ? op.filename : op.kind === "change" ? "Publication change" : "Migration",
    }));
  const counts = { draft: 0, published: 0, archived: 0, bytes: 0 };
  for (const { state, asset } of photos) {
    counts[state] += 1;
    counts.bytes += asset.originalBytes + asset.masterBytes + asset.previewBytes + (state === "published" ? asset.masterBytes : 0);
  }
  return {
    revision, categories: Object.values(manifest.categories).sort((a, b) => a.name.localeCompare(b.name)), folders: Object.values(folders), galleries: Object.values(galleries), assignments, operations, counts,
    totalPhotos: photos.length, matchCount: filtered.length, page, pageSize: PAGE_SIZE, maxUploadMB: mediaConfig().maxUploadMB,
    matchingPhotos: filtered.map(({ id, state, folderId }) => ({ id, state, folderId })),
    photos: filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    recentUploads: recent.slice(0, 5),
    recentGalleries: Object.values(galleries).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 5),
  };
}
export type LibraryData = ReturnType<typeof libraryData>;
