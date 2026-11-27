import { AlbumCards } from "@/components/photography/album-cards";
import { SectionHeader } from "@/components/photography/section-header";
import { getGallerySummaries } from "@/lib/photography/gallery";
import { pageMetadata } from "@/lib/photography/site";

export const revalidate = 3600;
export const metadata = pageMetadata("Albums", "Explore the photography albums by Mofko Frames.", "/albums");

export default async function AlbumsPage() {
  const albums = await getGallerySummaries("albums");
  return (
    <div className="editorial-container page-shell">
      <SectionHeader title="Albums" description="Explore each collection, frame by frame." />
      <AlbumCards collections={albums} />
    </div>
  );
}
