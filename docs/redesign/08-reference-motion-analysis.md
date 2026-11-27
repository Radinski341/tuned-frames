# Reference motion analysis

Chrome DevTools and Playwright sampled the live homepage, landscape portfolio, professional portfolio and About page at 390 × 844, 768 × 1024, 1440 × 900 and 1920 × 1080. The inspection included cold entrances, stepping through the page, large scroll jumps, upward travel, menu interactions, desktop hover, the photo viewer and resizing. The supplied full-page screenshots provided a composition baseline. [Live reference](https://bryanminear.com/)

## Verified in the browser

| Area | Observation |
| --- | --- |
| Homepage entrance | The hero builds individual character spans and progressively exposes their text. At about 610ms after DOM readiness, sampled viewports showed roughly 7–9 visible characters. At 1.7s they showed about 40–41. The heading’s layout box remained fixed and its computed opacity was 1. A blinking caret and CSS opacity and transform transitions were active. This was a time-based sequence rather than a scroll scrub. |
| Navigation | The expandable menu appeared at all four sizes and updated `aria-expanded`. Escape closed it. Browser animation timing exposed 350ms icon transforms, a 400ms opacity transition, and 600ms link opacity and transform transitions with delays of 100, 160 and 220ms for the first three items. The link easing sampled as `cubic-bezier(0.16, 1, 0.3, 1)`. |
| Photography | After responsive initialization the mobile gallery used one column, the tablet two, and desktop three. Photo controls are buttons. Early images used eager loading and many later images used lazy loading. Computed photo transitions exposed 800ms for filter and 1200ms for transform, with transform using the same easing as the menu links. Natural image widths became available progressively while scrolling. |
| Scrolling and resize | The first visible images retained their layout positions once the columns had stabilized. Fast jumps and reverse scrolling did not reset the typed hero. After resizing the settled heading remained complete, including on the 390px handset profile changed to landscape. |
| Secondary routes | Both portfolios and About responded at every test size. Their titles were already readable on route load, while the homepage presented the distinct typing entrance. |
| Footer | The closing phrase changed between samples without changing the underlying footer navigation. The observed behavior was time-based and could continue while the page was scrolled. |

## Limits and application to Mofko

The browser exposed CSS transitions and character wrappers. Public script filenames and runtime globals did not reliably identify GSAP, Lenis, or another named engine. Exact script-controlled staggering, underlying transforms at animation start, and independent column scrubbing were inconclusive. The desktop reference capture shows unloaded photo frames where the live gallery later gains pixels.

Mofko uses a faster masked line entrance, one-shot image reveals, and a single signature project with modest scrubbed motion. Native scrolling holds the document position and album layout, including on touch. The closing statement stays constant and reveals once. These choices preserve the reference’s visual rhythm while keeping Mofko’s headline and photography available immediately when enhancement is skipped.

The photo viewer opened full-width at 390 and 1440px and closed with Escape. The mobile DevTools sample showed a 250ms backdrop-color transition and 400ms transform and opacity transitions associated with opening. Other transitions sampled at 900ms while the gallery beneath was settling. The desktop photo hover sample showed an approximately 90% grayscale filter in flight. Mofko keeps image color and confines hover to a small scale change.
