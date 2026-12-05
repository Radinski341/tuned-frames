import "server-only";
import { cache } from "react";
import { unstable_cache, revalidatePath, revalidateTag } from "next/cache";
import { connection } from "next/server";
import { mediaConfig, mediaEnabled, unavailable } from "./config";
import { readManifest } from "./manifest";
import { publicProjection } from "./projection";
import { renderSafeRead } from "./server-boundary";
import { getAllGallerySummaries, getGalleryBySlug, getGallerySummaries, type GalleryKind } from "@/lib/photography/gallery";
import { getSelectedWork } from "@/lib/photography/featured";
import { ABOUT_PHOTO } from "@/lib/photography/site";

const PUBLIC_TAG = "mofko-public-media";

const managedSite = cache(async () => {
  await connection();
  const config = mediaConfig();
  const read = unstable_cache(() => renderSafeRead(async () => {
    const source = await readManifest();
    if (!source || Object.values(source.manifest.operations).some((op) => op.kind === "migration" && op.phase === "prepared")) {
      throw unavailable("The website media library has not been initialized.");
    }
    return publicProjection(source.manifest, config.cdn);
  }), [PUBLIC_TAG, "categories-v1", config.bucket, config.region, config.cdn], { tags: [PUBLIC_TAG], revalidate: config.cacheSeconds });
  return read();
});

export function revalidateWebsite() {
  revalidateTag(PUBLIC_TAG);
  for (const path of ["/", "/portfolio", "/albums", "/about", "/sitemap.xml"]) revalidatePath(path);
  revalidatePath("/albums/[slug]", "page");
  revalidatePath("/events/[slug]", "page");
}

export async function websiteHome() {
  if (mediaEnabled()) {
    const { featured, signature, automotive, about } = await managedSite();
    return { selectedWork: featured, signature, automotive, about };
  }
  const [selectedWork, signature] = await Promise.all([getSelectedWork(), getGalleryBySlug("albums", "Car-Meet-Prilep")]);
  return { selectedWork, signature, automotive: selectedWork.find((photo) => photo.src.endsWith("/cupra_1.jpg")) ?? null, about: ABOUT_PHOTO };
}

export async function websiteAbout() {
  return mediaEnabled() ? (await managedSite()).about : ABOUT_PHOTO;
}

export async function websiteGalleries(index: "albums" | "portfolio" | "sitemap") {
  return mediaEnabled() ? (await managedSite())[index] : index === "albums" ? getGallerySummaries("albums") : getAllGallerySummaries();
}

export async function websiteGallery(type: GalleryKind, slug: string) {
  if (!mediaEnabled()) return getGalleryBySlug(type, slug);
  let normalized = slug;
  if (slug.includes("%")) {
    try {
      normalized = decodeURIComponent(slug);
    } catch {
      return null;
    }
  }
  return (await managedSite()).galleries.find((gallery) => gallery.type === type && gallery.slug === normalized) ?? null;
}
