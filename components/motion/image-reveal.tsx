import type { ReactNode } from "react";

export function ImageReveal({
  children, className = "", parallax, slide = false,
}: { children: ReactNode; className?: string; parallax?: "project" | "editorial"; slide?: boolean }) {
  return (
    <div className={`motion-image ${className}`} data-motion-image data-home-photo={slide || undefined}>
      <div className="motion-image-mask" data-motion-mask>
        <div className={slide ? "motion-image-scale home-photo-layer" : "motion-image-scale"} data-motion-scale>
          {parallax ? <div className="motion-image-drift" data-motion-parallax={parallax}>{children}</div> : children}
        </div>
      </div>
    </div>
  );
}
