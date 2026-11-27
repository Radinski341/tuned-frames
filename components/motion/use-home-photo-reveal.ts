"use client";

import { useRef, type RefObject } from "react";
import { gsap, useGSAP } from "@/lib/motion/gsap";
import { motionEase, motionQueries, motionTiming } from "@/lib/motion/presets";

export function useHomePhotoReveal(scope: RefObject<HTMLDivElement>, enabled: boolean) {
  const revealed = useRef(new WeakSet<Element>());

  useGSAP(() => {
    const container = scope.current;
    if (!enabled || !container || typeof IntersectionObserver === "undefined") return;

    const media = gsap.matchMedia();
    media.add(motionQueries.allowed, (_, contextSafe) => {
      if (!contextSafe) return;

      const pending = new Map<Element, HTMLElement>();
      const inView = new Set<Element>();
      container.querySelectorAll("[data-home-photo]").forEach((frame) => {
        const photo = frame.querySelector<HTMLElement>(".home-photo-layer");
        if (photo && !revealed.current.has(frame)) pending.set(frame, photo);
      });
      if (!pending.size) return;

      const reveal = contextSafe((frame: Element, immediate: boolean) => {
        const photo = pending.get(frame);
        if (!photo) return;

        pending.delete(frame);
        inView.delete(frame);
        revealed.current.add(frame);
        observer.unobserve(frame);

        if (immediate) {
          gsap.set(photo, { clearProps: "opacity" });
          return;
        }

        const mobile = window.matchMedia(motionQueries.mobile).matches;
        gsap.fromTo(photo, {
          opacity: 0,
          y: mobile ? 12 : 16,
          filter: mobile ? "blur(6px)" : "blur(8px)",
        }, {
          opacity: 1,
          y: 0,
          filter: "blur(0px)",
          duration: motionTiming.homePhoto,
          ease: motionEase.photo,
          clearProps: "opacity,transform,filter",
        });
      });

      function hasFocus(frame: Element) {
        return frame.matches(":focus-within") || frame.closest("a:focus-visible") !== null;
      }

      const observer = new IntersectionObserver((entries) => {
        entries.forEach(({ isIntersecting, intersectionRatio, target }) => {
          if (!pending.has(target)) return;
          if (!isIntersecting || intersectionRatio < .12) {
            inView.delete(target);
            return;
          }

          const image = pending.get(target)?.querySelector("img");
          if (!image || image.complete) {
            reveal(target, hasFocus(target));
          } else {
            inView.add(target);
          }
        });
      }, { threshold: .12 });

      function onImageReady(event: Event) {
        const frame = event.target instanceof HTMLImageElement && event.target.closest("[data-home-photo]");
        if (frame && inView.has(frame)) reveal(frame, hasFocus(frame));
      }

      function onFocus(event: FocusEvent) {
        if (!(event.target instanceof Element)) return;
        const frame = event.target.closest("[data-home-photo]") ??
          (event.target.matches("a") ? event.target.querySelector("[data-home-photo]") : null);
        if (frame) reveal(frame, true);
      }

      gsap.set([...pending.values()], { opacity: 0 });
      pending.forEach((_, frame) => observer.observe(frame));
      container.addEventListener("focusin", onFocus);
      container.addEventListener("load", onImageReady, true);
      container.addEventListener("error", onImageReady, true);

      return () => {
        observer.disconnect();
        pending.clear();
        inView.clear();
        container.removeEventListener("focusin", onFocus);
        container.removeEventListener("load", onImageReady, true);
        container.removeEventListener("error", onImageReady, true);
      };
    }, container);

    return () => media.revert();
  }, { scope, dependencies: [enabled], revertOnUpdate: true });
}
