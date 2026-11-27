"use client";

import { SplitText } from "gsap/SplitText";
import { gsap } from "./gsap";
import { motionEase, type MotionPreset } from "./presets";

gsap.registerPlugin(SplitText);

export function revealHeading(heading: Element, preset: MotionPreset, delay = 0) {
  return SplitText.create(heading, {
    type: "lines", tag: "span", mask: "lines", aria: "auto", autoSplit: true, linesClass: "motion-line",
    onSplit(split) {
      return gsap.fromTo(split.lines, { yPercent: 105 }, {
        yPercent: 0, delay, duration: preset.heading, stagger: preset.step, ease: motionEase.headline,
        onComplete: () => split.revert(),
      });
    },
  });
}

export { SplitText };
