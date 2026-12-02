import { notFound } from "next/navigation";
import { ActionLink } from "./editorial";
import { GalleryGrid } from "./gallery-grid";
import { SectionHeader } from "./section-header";
import type { GalleryKind } from "@/lib/photography/gallery";
import { websiteGallery } from "@/lib/media/public";
import { SITE_NAME, SITE_URL, pageMetadata } from "@/lib/photography/site";

export async function albumMetadata(type: GalleryKind, slug: string) {
  const gallery = await websiteGallery(type, slug);
  if (!gallery) notFound();
  const description = gallery.description || `${gallery.title} · ${gallery.imageCount} photographs by ${SITE_NAME}.`;
  return {
    ...pageMetadata(gallery.title, description, gallery.href, gallery.coverImage?.src, gallery.coverImage?.alt),
    ...(gallery.unlisted && { robots: { index: false, follow: false } }),
  };
}

export async function AlbumPage({ type, slug }: { type: GalleryKind; slug: string }) {
  const gallery = await websiteGallery(type, slug);
  if (!gallery) notFound();

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "ImageGallery",
    name: gallery.title,
    url: new URL(gallery.href, SITE_URL).href,
    creator: { "@type": "Person", name: "Mofko" },
    image: gallery.images.map((image) => ({
      "@type": "ImageObject",
      contentUrl: new URL(image.src, SITE_URL).href,
      name: image.alt,
      width: image.width,
      height: image.height,
    })),
  };

  return (
    <div className="editorial-container page-shell">
      <div className="album-intro">
        <ActionLink href="/portfolio">Back to portfolio</ActionLink>
        <SectionHeader title={gallery.title} description={`${gallery.imageCount} ${gallery.imageCount === 1 ? "photograph" : "photographs"}`} />
      </div>
      {gallery.images.length ? (
        <div className="album-sheet"><GalleryGrid images={gallery.images} /></div>
      ) : (
        <p className="empty-state">No photographs in this collection yet.</p>
      )}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
    </div>
  );
}
