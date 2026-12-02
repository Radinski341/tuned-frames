import { AlbumPage, albumMetadata } from "@/components/photography/album-page";
import { getGallerySlugs } from "@/lib/photography/gallery";

import { mediaEnabled } from "@/lib/media/config";

export const revalidate = 3600;

type PageProps = { params: Promise<{ slug: string }> };

// Managed galleries are discovered at request time. An empty array would opt
// the route into on-demand static generation and reject the managed read.
export const generateStaticParams = mediaEnabled() ? undefined : async () =>
  (await getGallerySlugs("albums")).map((slug) => ({ slug }));

export async function generateMetadata({ params }: PageProps) {
  return albumMetadata("albums", (await params).slug);
}

export default async function Page({ params }: PageProps) {
  return <AlbumPage type="albums" slug={(await params).slug} />;
}
