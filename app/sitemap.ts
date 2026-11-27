import type { MetadataRoute } from "next";
import { getAllGallerySummaries } from "@/lib/photography/gallery";
import { SITE_URL } from "@/lib/photography/site";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const collections = await getAllGallerySummaries();
  return [
    ...["/", "/portfolio", "/albums", "/about", "/gear", "/contact"].map((path) => ({ url: new URL(path, SITE_URL).href })),
    ...collections.map((collection) => ({
      url: new URL(collection.href, SITE_URL).href,
      lastModified: collection.updatedAt ?? undefined,
    })),
  ];
}
