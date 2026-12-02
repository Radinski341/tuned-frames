import Image from "next/image";
import type { CSSProperties } from "react";
import type { GalleryImage } from "@/lib/photography/gallery";
import variants from "@/lib/photography/gallery-variants.json";

interface MediaImageProps {
  image: Pick<GalleryImage, "src" | "alt" | "width" | "height" | "focal">;
  sizes: string;
  className?: string;
  priority?: boolean;
  eager?: boolean;
  draggable?: boolean;
  style?: CSSProperties;
}

const widthsByImage: Record<string, number[]> = variants;

export function MediaImage({ image, sizes, className, priority, eager, draggable, style }: MediaImageProps) {
  const widths = widthsByImage[image.src];
  const loading = priority || eager ? "eager" : "lazy";
  const { src, alt, width, height, focal } = image;
  const imageStyle = focal ? { objectPosition: `${focal.x}% ${focal.y}%`, ...style } : style;

  if (!widths) {
    return (
      <Image
        src={src} alt={alt} width={width} height={height} sizes={sizes} className={className}
        priority={priority} fetchPriority={priority ? "high" : undefined} loading={loading} draggable={draggable} style={imageStyle}
      />
    );
  }

  const variantSrc = (width: number) => `/mofko-media${src}/${width}.webp`;
  const srcSet = widths.map((width) => `${variantSrc(width)} ${width}w`).join(", ");

  // These WebP files already provide the responsive widths, including the larger viewer sizes.
  // eslint-disable-next-line @next/next/no-img-element
  return <img
    src={variantSrc(widths[1] ?? widths[0])} srcSet={srcSet} sizes={sizes} alt={alt}
    width={width} height={height} className={className} decoding="async" loading={loading}
    fetchPriority={priority ? "high" : undefined} draggable={draggable} style={imageStyle}
  />;
}
