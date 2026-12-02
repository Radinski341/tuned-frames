import { AlbumPage, albumMetadata } from "@/components/photography/album-page";
import { getGallerySlugs } from "@/lib/photography/gallery";

import { mediaEnabled } from "@/lib/media/config";

export const revalidate = 3600;

type PageProps = { params: Promise<{ slug: string }> };

// Omit the generator when the gallery is loaded dynamically from S3.
export const generateStaticParams = mediaEnabled() ? undefined : async () =>
  (await getGallerySlugs("events")).map((slug) => ({ slug }));

export async function generateMetadata({ params }: PageProps) {
  return albumMetadata("events", (await params).slug);
}

export default async function Page({ params }: PageProps) {
  return <AlbumPage type="events" slug={(await params).slug} />;
}
