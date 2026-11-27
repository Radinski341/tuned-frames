export const motionQueries = {
  desktop: "(min-width: 64rem)",
  tablet: "(min-width: 48rem) and (max-width: 63.999rem)",
  mobile: "(max-width: 47.999rem)",
  reduced: "(prefers-reduced-motion: reduce)",
  allowed: "(prefers-reduced-motion: no-preference)",
  finePointer: "(hover: hover) and (pointer: fine)",
};

export const motionEase = {
  reveal: "power3.out",
  photo: "power2.out",
  headline: "power4.out",
  overlay: "power3.inOut",
  scrub: "none",
};

export const motionPresets = {
  desktop: { heading: .86, image: 1.06, step: .09, distance: 21, batch: 4 },
  tablet: { heading: .75, image: .87, step: .07, distance: 16, batch: 3 },
  mobile: { heading: .66, image: .74, step: .06, distance: 12, batch: 2 },
};

export const motionTiming = {
  heroLetterMs: 34,
  homePhoto: .9,
  parallax: {
    project: { range: 5, scale: 1.12 },
    editorial: { range: 3, scale: 1.08 },
  },
  menu: .48,
  menuItem: .44,
  menuStagger: .065,
  closeRate: 1.8,
  lightboxCloseMs: 180,
  scrub: .55,
  revealStart: "top 98%",
  photoStart: "top 102%",
};

export type MotionPreset = (typeof motionPresets)[keyof typeof motionPresets];
