import { PortfolioGrid } from "@/components/photography/portfolio-grid";
import { SectionHeader } from "@/components/photography/section-header";
import { websiteGalleries } from "@/lib/media/public";
import { pageMetadata } from "@/lib/photography/site";

export const revalidate = 3600;
export const metadata = pageMetadata("Portfolio", "Explore Mofko Frames photography collections, from automotive gatherings to the details that define each build.", "/portfolio");

export default async function PortfolioPage() {
  const collections = await websiteGalleries("portfolio");
  return (
    <div className="editorial-container page-shell">
      <SectionHeader title="Portfolio" description="Automotive meets, cars in detail, and the people and machines that shape the work." />
      <PortfolioGrid collections={collections} />
    </div>
  );
}
