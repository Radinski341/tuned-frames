import { AlbumPage, albumMetadata } from "@/components/photography/album-page";
import { getGallerySlugs } from "@/lib/photography/gallery";

export const revalidate = 3600;

type PageProps = { params: Promise<{ slug: string }> };

export async function generateStaticParams() {
  return (await getGallerySlugs("events")).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps) {
  return albumMetadata("events", (await params).slug);
}

export default async function Page({ params }: PageProps) {
  return <AlbumPage type="events" slug={(await params).slug} />;
}
