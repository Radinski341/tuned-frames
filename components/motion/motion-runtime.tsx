"use client";

import { useRef, type RefObject } from "react";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { revealHeading, SplitText } from "@/lib/motion/text";
import { gsap, useGSAP } from "@/lib/motion/gsap";
import { motionEase, motionPresets, motionQueries, motionTiming, type MotionPreset } from "@/lib/motion/presets";

gsap.registerPlugin(ScrollTrigger);

const BELOW_FOLD_MARGIN = 36;
const RUSH_VELOCITY = 1800;

function canReveal(element: Element, velocity = 0) {
  const bounds = element.getBoundingClientRect();
  return Math.abs(velocity) < RUSH_VELOCITY && bounds.top > window.innerHeight * .38 && bounds.bottom > 0;
}

function animateImages(elements: HTMLElement[], preset: MotionPreset) {
  const layers = elements.flatMap((element) => {
    const mask = element.querySelector<HTMLElement>("[data-motion-mask]");
    const scale = element.querySelector<HTMLElement>("[data-motion-scale]");
    return mask && scale ? [{ mask, scale }] : [];
  });
  layers.forEach(({ mask, scale }, index) => {
    const delay = index * preset.step;
    gsap.fromTo(mask, { clipPath: "inset(0 0 100% 0)" }, {
      clipPath: "inset(0 0 0% 0)", duration: preset.image, delay, ease: motionEase.reveal, clearProps: "clipPath",
    });
    gsap.fromTo(scale, { scale: 1.075 }, {
      scale: 1, duration: preset.image, delay, ease: motionEase.reveal, clearProps: "transform",
    });
  });
}

export default function MotionRuntime({ scope, pathname }: { scope: RefObject<HTMLDivElement>; pathname: string }) {
  const played = useRef(new WeakSet<HTMLElement>());

  useGSAP(() => {
    const root = scope.current;
    if (!root) return;
    let active = true;
    const responsive = gsap.matchMedia();

    // Font metrics and App Router scroll restoration are settled before measuring the page.
    const setup = () => {
      if (!active || !root.isConnected) return;
      responsive.add(motionQueries, (media, safe) => {
        const conditions = media.conditions;
        if (!conditions || conditions.reduced || !safe) return;
        const desktop = conditions.desktop;
        const preset = desktop ? motionPresets.desktop : conditions.tablet ? motionPresets.tablet : motionPresets.mobile;
        const visibleHeight = window.innerHeight;
        const localSplits = new Set<SplitText>();
        let albumObserver: IntersectionObserver | null = null;
        const trackSplit = (split: SplitText) => { localSplits.add(split); };
        const scoped = <Args extends unknown[],>(callback: (...args: Args) => void) => {
          const invoke = safe(callback);
          return (...args: Args) => invoke(...args);
        };
        const elements = (selector: string) => Array.from(root.querySelectorAll<HTMLElement>(selector));
        const freshBelowFold = (element: HTMLElement) =>
          !played.current.has(element) && element.getBoundingClientRect().top > visibleHeight + BELOW_FOLD_MARGIN;

        try {
          const heading = root.querySelector<HTMLElement>(".page-title h1");
          if (heading && !played.current.has(heading)) {
            played.current.add(heading);
            if (window.scrollY < 32) {
              // A short offset keeps a loaded page title readable on arrival and with restored scroll.
              gsap.from(heading, { y: 9, opacity: .78, duration: .42, ease: motionEase.reveal, clearProps: "opacity,transform" });
            }
          }

          elements("[data-motion-heading]").filter(freshBelowFold).forEach((element) => {
            ScrollTrigger.create({
              trigger: element, start: motionTiming.revealStart, once: true,
              onEnter: scoped((trigger: ScrollTrigger) => {
                played.current.add(element);
                if (canReveal(element, trigger.getVelocity()) && !element.matches(":focus-within")) {
                  trackSplit(revealHeading(element, preset));
                }
              }),
            });
          });

          const features = elements("[data-motion-image]:not([data-home-photo])").filter(freshBelowFold);
          if (features.length) {
            ScrollTrigger.batch(features, {
              start: motionTiming.photoStart, once: true, interval: .04, batchMax: preset.batch,
              onEnter: scoped((batch: Element[], triggers: ScrollTrigger[]) => {
                const candidates = batch.filter((element, index): element is HTMLElement => {
                  if (!(element instanceof HTMLElement)) return false;
                  played.current.add(element);
                  const photo = element.querySelector("img");
                  return photo?.complete === true && photo.naturalWidth > 0 &&
                    canReveal(element, triggers[index].getVelocity()) && !element.matches(":focus-within");
                });
                animateImages(candidates, preset);
              }),
            });
          }

          const albums = elements("[data-motion-album-item]").filter(freshBelowFold);
          albumObserver = albums.length && typeof IntersectionObserver !== "undefined"
            ? new IntersectionObserver(scoped((entries: IntersectionObserverEntry[]) => {
              const batch: Element[] = [];
              entries.forEach(({ target, isIntersecting }) => {
                if (!isIntersecting) return;
                albumObserver?.unobserve(target);
                played.current.add(target as HTMLElement);
                if (canReveal(target) && !target.matches(":focus-within")) batch.push(target);
              });
              if (batch.length) {
                gsap.from(batch, { y: preset.distance, opacity: .58, duration: .52, stagger: { amount: .18 }, ease: motionEase.reveal, clearProps: "opacity,transform" });
              }
            }), { rootMargin: "0px 0px 2% 0px" })
            : null;
          albums.forEach((image) => albumObserver?.observe(image));

          elements("[data-motion-group]").filter(freshBelowFold).forEach((element) => {
            const targets = element.querySelectorAll("[data-motion-step]");
            if (!targets.length) return;
            ScrollTrigger.create({
              trigger: element, start: motionTiming.revealStart, once: true,
              onEnter: scoped((trigger: ScrollTrigger) => {
                played.current.add(element);
                if (!canReveal(element, trigger.getVelocity()) || element.matches(":focus-within")) return;
                gsap.from(targets, {
                  y: preset.distance, opacity: .58, duration: .52, stagger: preset.step,
                  ease: motionEase.reveal, clearProps: "opacity,transform",
                });
              }),
            });
          });

          elements("[data-motion-words]").forEach((statement) => {
            const split = SplitText.create(statement, { type: "words", tag: "span", aria: "none", wordsClass: "motion-word" });
            trackSplit(split);
            gsap.fromTo(split.words, { "--word-progress": 0 }, {
              "--word-progress": 1, duration: .34, stagger: { amount: .68 }, ease: motionEase.scrub,
              scrollTrigger: { trigger: statement, start: "top 88%", end: "bottom 48%", scrub: .28 },
            });
          });

          if (desktop && conditions.finePointer) {
            elements("[data-motion-parallax]").forEach((layer) => {
              const frame = layer.closest("[data-motion-image]");
              const preset = motionTiming.parallax[layer.dataset.motionParallax === "project" ? "project" : "editorial"];
              gsap.fromTo(layer, { yPercent: -preset.range, scale: preset.scale }, {
                yPercent: preset.range, ease: motionEase.scrub,
                scrollTrigger: { trigger: frame, start: "top bottom", end: "bottom top", scrub: motionTiming.scrub },
              });
            });

            elements("[data-motion-project-title]").forEach((title) => {
              gsap.fromTo(title, { y: 20 }, {
                y: -14, ease: motionEase.scrub,
                scrollTrigger: { trigger: title.parentElement, start: "top bottom", end: "bottom top", scrub: .4 },
              });
            });
          }

          return () => {
            albumObserver?.disconnect();
            localSplits.forEach((split) => split.revert());
          };
        } catch {
          albumObserver?.disconnect();
          // Revert any partial enhancement and leave the server rendering visible.
          media.revert();
          localSplits.forEach((split) => split.revert());
        }
      }, root);
    };

    let frame = 0;
    Promise.resolve(document.fonts?.ready).then(() => {
      if (active) frame = requestAnimationFrame(setup);
    });

    return () => {
      active = false;
      cancelAnimationFrame(frame);
      responsive.revert();
    };
  }, { scope, dependencies: [pathname], revertOnUpdate: true });

  return null;
}
