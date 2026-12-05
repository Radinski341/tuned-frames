import { randomUUID } from "node:crypto";
import { z } from "zod";
import { invalid, missing, conflict } from "./config";
import { MAX_PHOTO_MOVE_BATCH } from "./limits";
import { editorialChange, requireIdle, requireRevision, updateManifest } from "./manifest";
import { alt, assignmentsSchema, description, galleryInput, id, instant, point, revision, title, type Manifest } from "./schema";

const folderInput = z.object({ title, parentId: id.nullable() }).strict();
export const editInput = z.discriminatedUnion("type", [
  z.object({ type: z.literal("category-save"), id: id.optional(), value: z.object({ name: title }).strict() }).strict(),
  z.object({ type: z.literal("category-delete"), id }).strict(),
  z.object({ type: z.literal("folder-save"), id: id.optional(), value: folderInput }).strict(),
  z.object({ type: z.literal("folder-delete"), id }).strict(),
  z.object({ type: z.literal("photo-save"), id, updatedAt: instant, value: z.object({ title, alt: alt.optional(), description, folderId: id.nullable(), focal: point.nullable() }).strict() }).strict(),
  z.object({ type: z.literal("photo-move"), ids: z.array(id).min(1).max(MAX_PHOTO_MOVE_BATCH), folderId: id.nullable() }).strict(),
  z.object({ type: z.literal("gallery-save"), id: id.optional(), value: galleryInput }).strict(),
  z.object({ type: z.literal("gallery-delete"), id }).strict(),
  z.object({ type: z.literal("website-save"), value: assignmentsSchema }).strict(),
]);

export const editRequest = z.object({ revision, edit: editInput }).strict();

type Edit = z.infer<typeof editInput>;
type EditResult = { id?: string; refresh: boolean };

export function applyEdit(manifest: Manifest, edit: Edit, newId: string, now: string): EditResult {
  switch (edit.type) {
    case "category-save": {
      const previous = edit.id ? manifest.categories[edit.id] : undefined;
      if (edit.id && !previous) throw missing("Category not found.");
      const name = edit.value.name.trim();
      if (Object.values(manifest.categories).some((item) => item.id !== edit.id && item.name.toLowerCase() === name.toLowerCase())) {
        throw invalid("A category already uses that name.");
      }
      const categoryId = edit.id ?? newId;
      const base = name.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80).replace(/-$/g, "") || "category";
      let slug = previous?.slug ?? base;
      if (!previous) {
        let suffix = 2;
        while (slug === "all" || Object.values(manifest.categories).some((item) => item.slug === slug)) slug = `${base}-${suffix++}`;
      }
      manifest.categories[categoryId] = { id: categoryId, name, slug };
      return { id: categoryId, refresh: true };
    }
    case "category-delete": {
      if (!manifest.categories[edit.id]) throw missing("Category not found.");
      for (const gallery of Object.values(manifest.galleries)) {
        if (gallery.categoryIds.includes(edit.id)) {
          gallery.categoryIds = gallery.categoryIds.filter((id) => id !== edit.id);
          gallery.updatedAt = now;
        }
      }
      delete manifest.categories[edit.id];
      return { refresh: true };
    }
    case "folder-save": {
      if (edit.id && !manifest.folders[edit.id]) throw missing("Folder not found.");
      const folderId = edit.id ?? newId;
      manifest.folders[folderId] = { id: folderId, ...edit.value };
      return { id: folderId, refresh: false };
    }
    case "folder-delete": {
      if (!manifest.folders[edit.id]) throw missing("Folder not found.");
      if (Object.values(manifest.folders).some((folder) => folder.parentId === edit.id) ||
          Object.values(manifest.photos).some((photo) => photo.folderId === edit.id) ||
          Object.values(manifest.operations).some((op) =>
            op.kind === "upload" && op.folderId === edit.id && op.phase !== "done" && Date.parse(op.expiresAt) > Date.now())) {
        throw invalid("Move the photographs and subfolders, and finish any uploads before deleting this folder.");
      }
      delete manifest.folders[edit.id];
      return { refresh: false };
    }
    case "photo-save": {
      const photo = manifest.photos[edit.id];
      if (!photo) throw missing("Photograph not found.");
      if (photo.updatedAt !== edit.updatedAt) throw conflict("This photograph changed. Refresh and review the current details.");
      Object.assign(photo, edit.value, { updatedAt: now });
      return { id: photo.id, refresh: photo.state === "published" };
    }
    case "photo-move": {
      for (const id of edit.ids) {
        const photo = manifest.photos[id];
        if (!photo) throw missing("Photograph not found.");
        photo.folderId = edit.folderId;
        photo.updatedAt = now;
      }
      return { refresh: false };
    }
    case "gallery-save": {
      const galleryId = edit.id ?? newId;
      const previous = manifest.galleries[galleryId];
      if (edit.id && !previous) throw missing("Gallery not found.");
      if (previous && (previous.slug !== edit.value.slug || previous.kind !== edit.value.kind)) {
        throw invalid("Gallery URLs are permanent. Create another gallery to use a different URL.");
      }
      const signature = manifest.assignments.signatureGalleryId === galleryId;
      if (signature && (edit.value.state !== "published" || edit.value.visibility !== "listed" || !edit.value.coverId)) {
        throw invalid("Change the Signature Project assignment before hiding this gallery or removing its cover.");
      }
      manifest.galleries[galleryId] = { id: galleryId, ...edit.value, updatedAt: now };
      if (!previous) {
        manifest.assignments.portfolio.push(galleryId);
        if (edit.value.kind === "albums") manifest.assignments.albums.push(galleryId);
      }
      return { id: galleryId, refresh: edit.value.state === "published" || previous?.state === "published" };
    }
    case "gallery-delete": {
      const gallery = manifest.galleries[edit.id];
      if (!gallery) throw missing("Gallery not found.");
      if (manifest.assignments.signatureGalleryId === edit.id) throw invalid("Change the Signature Project assignment before deleting this gallery.");
      if (gallery.state === "published") throw invalid("Unpublish the gallery before deleting it.");
      delete manifest.galleries[edit.id];
      manifest.assignments.portfolio = manifest.assignments.portfolio.filter((id) => id !== edit.id);
      manifest.assignments.albums = manifest.assignments.albums.filter((id) => id !== edit.id);
      return { refresh: false };
    }
    case "website-save": {
      if (manifest.assignments.aboutPhotoId && !edit.value.aboutPhotoId) {
        throw invalid("Choose a replacement for the About portrait.");
      }
      manifest.assignments = edit.value;
      return { refresh: true };
    }
  }
}

export async function editLibrary(expectedRevision: number, edit: Edit) {
  const newId = randomUUID();
  const now = new Date().toISOString();
  return updateManifest((manifest) => {
    requireRevision(manifest, expectedRevision);
    requireIdle(manifest);
    if ("id" in edit && edit.id && Object.values(manifest.operations).some((op) =>
      op.kind === "upload" && op.photoId === edit.id && op.phase === "prepared" && op.baseAsset)) {
      throw conflict("Finish or discard the pending replacement before editing this photograph.");
    }
    const result = applyEdit(manifest, edit, newId, now);
    editorialChange(manifest, now);
    return { ...result, revision: manifest.revision };
  });
}
