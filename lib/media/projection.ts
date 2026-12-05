import { publicKey } from "./aws";
import type { Manifest, Photo } from "./schema";
import type { GalleryCollection, GalleryImage, GallerySummary } from "@/lib/photography/gallery";

export function publicProjection(manifest: Manifest, cdn: string) {
  const { assignments } = manifest;
  const image = (photo: Photo): GalleryImage | undefined => photo.state === "published" && photo.publicRevision ? {
    src: `${cdn}/${publicKey(photo.id, photo.publicRevision)}`,
    alt: photo.alt, caption: photo.description || photo.alt,
    width: photo.asset.width, height: photo.asset.height,
    focal: photo.focal ?? undefined,
    exif: photo.exif,
  } : undefined;
  const photos = new Map(Object.values(manifest.photos).map((photo) => [photo.id, image(photo)]));
  const galleries = new Map<string, GalleryCollection>();
  for (const gallery of Object.values(manifest.galleries)) {
    if (gallery.state !== "published") continue;
    const images = gallery.photos.flatMap((id) => {
      const photo = photos.get(id);
      return photo ? [photo] : [];
    });
    galleries.set(gallery.id, {
      slug: gallery.slug, title: gallery.title, type: gallery.kind, href: `/${gallery.kind}/${gallery.slug}`,
      coverImage: gallery.coverId ? photos.get(gallery.coverId) ?? null : null,
      images, imageCount: images.length, categories: gallery.categoryIds.map((id) => manifest.categories[id]), tags: gallery.tags, updatedAt: gallery.updatedAt,
      unlisted: gallery.visibility === "unlisted",
      description: gallery.description || undefined,
    });
  }

  const summaries = (ids: string[]): GallerySummary[] => ids.flatMap((id) => {
    const gallery = galleries.get(id);
    if (!gallery || gallery.unlisted) return [];
    const { images: _images, ...summary } = gallery;
    return [summary];
  });
  const featured = assignments.selectedWork.flatMap((id) => {
    const photo = photos.get(id);
    return photo ? [photo] : [];
  });
  const featuredGallery = assignments.signatureGalleryId ? galleries.get(assignments.signatureGalleryId) : undefined;
  return {
    galleries: Array.from(galleries.values()),
    sitemap: summaries(Array.from(galleries.keys())),
    portfolio: summaries(assignments.portfolio),
    albums: summaries(assignments.albums),
    featured,
    signature: featuredGallery ?? null,
    automotive: assignments.automotivePhotoId ? photos.get(assignments.automotivePhotoId) ?? null : null,
    about: assignments.aboutPhotoId ? photos.get(assignments.aboutPhotoId) ?? null : null,
  };
}
