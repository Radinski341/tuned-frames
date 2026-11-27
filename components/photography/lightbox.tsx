"use client";

import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { MediaImage } from "./media-image";
import { ChevronLeft, ChevronRight, X, ZoomIn, ZoomOut } from "lucide-react";
import type { GalleryImage } from "@/lib/photography/gallery";
import { useModal } from "./use-modal";
import { motionQueries, motionTiming } from "@/lib/motion/presets";

interface LightboxProps {
  images: GalleryImage[];
  initialIndex: number;
  opener: HTMLButtonElement;
  onClose: () => void;
}

export function Lightbox({ images, initialIndex, opener, onClose }: LightboxProps) {
  const [index, setIndex] = useState(initialIndex);
  const [scale, setScale] = useState(1);
  const pointer = useRef<{ id: number; x: number; y: number } | null>(null);
  const { ref: dialog, open, close, afterClose } = useModal();
  const closeButton = useRef<HTMLButtonElement>(null);
  const closeTimer = useRef<number>();
  const current = images[index];
  const zoomed = scale > 1;

  useEffect(() => {
    open(opener);
    closeButton.current?.focus({ preventScroll: true });
    return () => window.clearTimeout(closeTimer.current);
  }, [open, opener]);

  function closeAnimated() {
    if (!dialog.current || window.matchMedia(motionQueries.reduced).matches) {
      close();
      return;
    }
    if (closeTimer.current !== undefined) return;
    dialog.current.dataset.closing = "true";
    closeTimer.current = window.setTimeout(close, motionTiming.lightboxCloseMs + 30);
  }

  function move(step: number) {
    setIndex((previous) => (previous + step + images.length) % images.length);
    setScale(1);
  }

  function onKeyDown(event: KeyboardEvent<HTMLDialogElement>) {
    switch (event.key) {
      case "ArrowLeft":
        event.preventDefault();
        move(-1);
        break;
      case "ArrowRight":
        event.preventDefault();
        move(1);
        break;
      case "+":
      case "=":
        event.preventDefault();
        setScale((value) => Math.min(3, value + .25));
        break;
      case "-":
        event.preventDefault();
        setScale((value) => Math.max(1, value - .25));
        break;
    }
  }

  return (
    <dialog
      ref={dialog} className="lightbox-dialog" aria-label="Image lightbox" onKeyDown={onKeyDown}
      onClose={() => { afterClose(); onClose(); }}
      onCancel={(event) => { event.preventDefault(); closeAnimated(); }}
      onAnimationEnd={(event) => {
        if (event.target === event.currentTarget && event.animationName === "lightbox-out") close();
      }}
    >
      <div className="lightbox-shell">
        <div className="lightbox-bar">
          <p className="muted" role="status">{index + 1} of {images.length}</p>
          <div className="lightbox-controls">
            <button type="button" className="icon-control" aria-label={zoomed ? "Reset zoom" : "Zoom in"} onClick={() => setScale(zoomed ? 1 : 1.5)}>
              {zoomed ? <ZoomOut size={20} aria-hidden /> : <ZoomIn size={20} aria-hidden />}
            </button>
            <button ref={closeButton} type="button" className="icon-control" aria-label="Close lightbox" onClick={closeAnimated}>
              <X size={22} aria-hidden />
            </button>
          </div>
        </div>
        <div
          className="lightbox-stage"
          onPointerDown={(event) => {
            if (!event.isPrimary || event.button !== 0) return;
            pointer.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerCancel={() => { pointer.current = null; }}
          onPointerUp={(event) => {
            const start = pointer.current;
            if (start?.id !== event.pointerId) return;
            pointer.current = null;
            const distance = event.clientX - start.x;
            if (Math.abs(distance) > 50 && Math.abs(distance) > Math.abs(event.clientY - start.y)) {
              move(distance > 0 ? -1 : 1);
            }
          }}
        >
          <div className="lightbox-image-motion" key={current.src}>
            <MediaImage
              image={current}
              sizes={zoomed ? "200vw" : `(min-aspect-ratio: 1/1) ${Math.round(68 * current.width / current.height)}vh, 100vw`}
              draggable={false} eager style={{ transform: `scale(${scale})` }}
            />
          </div>
        </div>
        <div className="lightbox-caption">
          <button type="button" className="icon-control" aria-label="Previous image" disabled={images.length < 2} onClick={() => move(-1)}>
            <ChevronLeft size={24} aria-hidden />
          </button>
          <p>{current.caption ?? current.alt}</p>
          <button type="button" className="icon-control" aria-label="Next image" disabled={images.length < 2} onClick={() => move(1)}>
            <ChevronRight size={24} aria-hidden />
          </button>
          {current.exif && (
            <dl className="lightbox-exif">
              {Object.entries(current.exif).map(([key, value]) => (
                <div key={key}><dt>{key}</dt><dd>{String(value)}</dd></div>
              ))}
            </dl>
          )}
        </div>
      </div>
    </dialog>
  );
}
