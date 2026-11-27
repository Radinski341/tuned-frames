import { MediaImage } from "./media-image";
import { cn } from "@/lib/utils";
import type { GalleryImage } from "@/lib/photography/gallery";

interface ResponsiveImageProps {
  image: GalleryImage;
  sizes?: string;
  className?: string;
  priority?: boolean;
  containerClassName?: string;
}

export function ResponsiveImage({
  image,
  sizes = "(max-width: 768px) 100vw, 50vw",
  className,
  priority,
  containerClassName,
}: ResponsiveImageProps) {
  return (
    <div className={containerClassName}>
      <MediaImage
        image={image}
        sizes={sizes}
        className={cn("media-image", className)}
        priority={priority}
      />
    </div>
  );
}
