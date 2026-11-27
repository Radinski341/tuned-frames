import Link from "next/link";
import type { GallerySummary } from "@/lib/photography/gallery";
import { ResponsiveImage } from "./responsive-image";

const TWO_COLUMN_SIZES = "(min-width: 1344px) 612px, (min-width: 560px) 46vw, calc(100vw - 32px)";
const THREE_COLUMN_SIZES = "(min-width: 1344px) 400px, (min-width: 1024px) 30vw, " + TWO_COLUMN_SIZES;

export function AlbumCards({ collections }: { collections: GallerySummary[] }) {
  if (!collections.length) return <p className="empty-state">No collections to show here yet.</p>;

  return (
    <div className="collection-grid">
      {collections.map((collection) => (
        <article className="album-card" key={collection.href} data-motion-album-item>
          <Link prefetch={false} href={collection.href}>
            {collection.coverImage && (
              <ResponsiveImage
                image={{ ...collection.coverImage, alt: "" }}
                sizes={collections.length > 2 ? THREE_COLUMN_SIZES : TWO_COLUMN_SIZES}
                containerClassName="album-card-image"
              />
            )}
            <h2 className="display">{collection.title}</h2>
            <p className="muted">{collection.imageCount} {collection.imageCount === 1 ? "photograph" : "photographs"}</p>
          </Link>
        </article>
      ))}
    </div>
  );
}
