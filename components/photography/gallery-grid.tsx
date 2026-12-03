"use client";

import { useState } from "react";
import type { GalleryImage } from "@/lib/photography/gallery";
import { Lightbox } from "./lightbox";
import { ResponsiveImage } from "./responsive-image";

const ALBUM_SIZES = "(min-width: 1344px) 400px, (min-width: 1024px) 30vw, (min-width: 560px) 46vw, calc(100vw - 32px)";
const FEATURED_SIZES = "(min-width: 1344px) 400px, (min-width: 1024px) 30vw, 46vw";
const WIDE_SIZES = "(max-width: 767px) calc(100vw - 32px), " + FEATURED_SIZES;

export function GalleryGrid({ images, featured = false }: { images: GalleryImage[]; featured?: boolean }) {
  const [selection, setSelection] = useState<{ index: number; opener: HTMLButtonElement } | null>(null);

  return (
    <>
      <div className={featured ? "gallery-grid featured-grid" : "gallery-grid"}>
        {images.map((image, index) => {
          const wide = featured && (index === 0 || index === 5) && image.width > image.height;
          const photo = (
            <ResponsiveImage
              image={image}
              sizes={wide ? WIDE_SIZES : featured ? FEATURED_SIZES : ALBUM_SIZES}
              priority={featured && index === 0}
              containerClassName={featured ? "home-photo-layer" : undefined}
            />
          );
          return (
            <figure className={wide ? "gallery-frame gallery-wide" : "gallery-frame"} key={image.src}
              data-home-photo={featured || undefined}
              data-motion-album-item={!featured || undefined}>
              <button
                type="button"
                onClick={(event) => setSelection({ index, opener: event.currentTarget })}
                aria-label={image.alt ? `Open image: ${image.alt}` : `Open image ${index + 1}`}
                aria-haspopup="dialog"
              >
                {photo}
              </button>
            </figure>
          );
        })}
      </div>
      {selection && (
        <Lightbox images={images} initialIndex={selection.index} opener={selection.opener} onClose={() => setSelection(null)} />
      )}
    </>
  );
}
