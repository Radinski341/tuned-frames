# Motion design system

Mofko uses GSAP 3.15.1 and `@gsap/react` 2.1.2. SplitText handles editorial heading masks and word-by-word color. CSS types the homepage headline from its first paint. ScrollTrigger handles editorial entrances and scrubbed scenes. One IntersectionObserver tracks the homepage photography, and GSAP animates each photograph as it becomes visible. CSS handles hover, focus-adjacent feedback and short lightbox transitions. The existing Framer Motion dependency remains for the repository’s legacy template components. The photographer routes use GSAP and CSS. [GSAP](https://gsap.com/docs/v3/) · [GSAP React integration](https://github.com/greensock/react)

The app uses native document scrolling across devices. Lenis, extra GSAP plugins, pinned stages and route-exit overlays are omitted. This keeps history restoration, keyboard movement, touch and anchors on the browser’s normal path. [Lenis integration reviewed](https://github.com/darkroomengineering/lenis)

## Timing and responsive behavior

| Effect | Desktop | Tablet | Mobile | Trigger and easing |
| --- | ---: | ---: | ---: | --- |
| Hero typing | 34ms per character | Same | Same | The smaller headline types into a viewport-height section. The buttons rise in over 320ms after typing completes. |
| Editorial headings | 860ms | 750ms | 660ms | One shot near 98% of the viewport, with a 60–90ms line stagger and `power4.out`. |
| Homepage photos | 900ms, 16px rise, 8px blur | 900ms, 16px rise, 8px blur | 900ms, 12px rise, 6px blur | Fully transparent until 12% of the frame enters the viewport. Each photograph fades and sharpens once it is ready, with `power2.out`. |
| Editorial photos on other pages | 1060ms | 870ms | 740ms | Near-entry mask with inner scale from 1.075 to 1. |
| Album photos and text groups | 520ms | 520ms | 520ms | Near-entry offset of 21, 16 or 12px with restrained opacity and a short stagger. Album photos share an observer. |
| Parallax | ±5% project image, ±3% editorial images, 550ms scrub catch-up | Static | Static | Top entering the viewport through bottom leaving it, with linear progress. The title moves from 20px to −14px independently. |
| Editorial statement | Six words with staggered color | Same | Same | Color travels from the theme’s readable muted foreground to full ink. The scroll span runs from top at 88% to bottom at 48%, with 280ms scrub catch-up. |
| Site menu | On narrow navigation layout | 480ms overlay | 480ms overlay | Clipped panel with `power3.inOut`, then 440ms links staggered at 65ms. Closing reverses at 1.8×. |
| Lightbox | 240ms image entrance and 180ms close | Same | Same | CSS treatment on an outer layer that keeps the image’s zoom transform independent. |

## Boundaries, layers and cleanup

- `HeroEntrance` supplies an accessible headline and server-rendered visual letters. Their CSS delays keep the full line layout stable during typing and sequence the buttons after the last letter. Reduced motion shows the full headline and both buttons immediately.
- `MotionStage` lets the layout and its server-rendered children render before it loads the scoped scroll runtime. Motion markers opt individual pieces in. The runtime uses `gsap.matchMedia()` for viewport and pointer tiers and reverts the scope when a route or preference changes. Context-wrapped callbacks keep late observer and trigger work attached to the right scope.
- `ImageReveal` keeps the layout frame, mask, reveal scale and optional drift separate. Hover targets the actual image. The project image uses a subject-centered wide crop on larger screens. The masonry and About frames reserve their native dimensions. Selected Work prioritizes the first photo. The gallery, project showcase, Automotive panel, and Behind the Lens portrait reserve their frames and share the homepage reveal observer. Keyboard focus reveals a pending photo immediately. Reduced motion skips the observer and the hidden state. Completed entrances clear their inline styles.
- Native dialogs continue to own focus and modal isolation. The menu can reverse mid-entrance, while route links close it immediately. The lightbox retains keyboard and touch gestures, zoom, counters and EXIF. Scroll locking lasts through the exit.
- Reduced motion keeps the SSR layout and immediately readable headline, photos and words. The scrubbed statement has one stable screen-reader reading and a presentation-only animated span. The page-level runtime is skipped, responsive dialogs open without choreography, and the CSS transitions respect the media preference.

Official guidance consulted for scoped cleanup, responsive SplitText timing, batching, transforms and scroll scrubbing. [GSAP coding-agent skills](https://github.com/greensock/gsap-skills) · [SplitText](https://gsap.com/docs/v3/Plugins/SplitText/) · [ScrollTrigger](https://gsap.com/docs/v3/Plugins/ScrollTrigger/)
