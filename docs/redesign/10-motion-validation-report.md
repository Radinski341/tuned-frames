# Motion validation report

The production preview was tested locally with Node 20.19.0, Next.js 15.1.11 and Playwright 1.56.1. The app retains the same media and folder-driven albums. Source media checksums still match the redesign inventory. Only the already documented web manifest differs from that inventory.

## Browser coverage

| Browser | What was checked |
| --- | --- |
| Chromium 156.0.8078.79 desktop | 1440 × 900 entrance and scenes, 768 × 1024 and 1920 × 1080 resize, keyboard and scrollbar movement, fast scroll, reverse scroll, back and forward, direct album entry, lightbox and reduced-motion toggling. |
| Chromium mobile emulation | 390 × 844 touch scrolling, landscape resize, menu interruption and navigation, album lightbox and reduced motion. |
| Firefox 142.0.1 | Narrow and landscape layouts, scroll and reverse scroll, the menu, album viewer and reduced motion. |
| WebKit 26.0 mobile emulation | iPhone profile at 390 × 844 and 844 × 390, overlay behavior, gallery navigation, focus and reduced motion. |

Real iOS and Android hardware was unavailable. The touch and orientation results come from browser emulation.

## Findings

- The production build, dependency validation, TypeScript and lint passed. Lint retained the pre-existing `addAnimation` warning from the legacy template component.
- A first browser review found that the hero could miss its early-start window and that the signature frame cropped part of the car. The final version mounts SplitText with the hero and centers the wide crop on the vehicle.
- Chromium observed the masked hero and photo entrances, different project transforms at different scroll positions, and visible text and images after large scroll jumps. At 4× CPU with 160ms added latency, the startup skipped the hero mask and kept the headline readable. The no-JavaScript page retained the approved headline and all ten selected gallery images.
- Three route round trips observed 24 live ScrollTriggers on Home, six on About, and one on Portfolio each time, with zero detached targets. Reduced motion removed the scene triggers and split wrappers.
- Axe reported zero WCAG A and AA violations on the tested reduced-motion homepage, mobile menu and lightbox states. The cross-browser suite reported zero console errors or unexpected HTTP error responses.
- The separate layout and functional regression run passed at 12 homepage widths with 40 secondary and error page checks. Filters, theme persistence, both album pages, the contact form with a simulated response, metadata and 404 handling passed.

The final active-motion Axe scan also returned zero violations. Lighthouse had flagged an invalid accessible label on the paragraph in the initial motion build. The statement now uses a stable accessible text layer and a presentation-only visual split. The final Lighthouse accessibility checks passed.

Twelve Chrome DevTools listener snapshots across four route cycles showed the same window and document listener sets for each route. Native back navigation restored the exact 880px scroll position. The automotive hash opened its portfolio filter. The emulated touch swipe advanced the image and the lightbox closed cleanly after rotating the viewport.

## Production performance

Lighthouse 12.8.2 used fresh Chrome profiles with simulated default throttling. Mobile used 412 × 823 at 1.75 DPR, 150ms RTT, 1638.4 Kbps throughput and 4× CPU. Desktop used 1350 × 940 at 1 DPR, 40ms RTT, 10,240 Kbps throughput and 1× CPU.

| Metric | Mobile | Desktop |
| --- | ---: | ---: |
| Performance | 96 | 100 |
| Accessibility | 100 | 100 |
| Best Practices | 100 | 100 |
| SEO | 100 | 100 |
| LCP | 2.65 s | 0.66 s |
| CLS | 0 | 0 |
| Total blocking time | 119 ms | 0 ms |
| Total transfer | 791 KiB | 978 KiB |

Category scores and CLS met their targets. Mobile LCP remained above the 2.5-second target. Field INP still requires real interaction data. The Next.js build reported 157 kB of first-load JavaScript for Home, compared with 124 kB in the preceding redesign build.

A separate 4.5-second scripted native scroll sampled browser frame intervals after startup. The sample measures the test browser and workload. The slow startup profile recorded 280, 56 ms of individual long-task durations.

| Run | Frames | Median interval | 95th percentile | Frames >33.5ms | Long tasks during scroll |
| --- | ---: | ---: | ---: | ---: | ---: |
| desktop | 272 | 16.7 ms | 16.7 ms | 0 | 0 |
| mobile 4x CPU | 271 | 16.7 ms | 16.8 ms | 0 | 0 |

## Visual evidence

- [Desktop walkthrough](motion-artifacts/motion-desktop.webm) and [mobile walkthrough](motion-artifacts/motion-mobile.webm). Both recordings run approximately 13 seconds.
- [Hero entrance](motion-artifacts/motion-hero-entrance.jpg), [settled desktop](motion-artifacts/motion-desktop.jpg), [gallery](motion-artifacts/motion-gallery.jpg), [signature project](motion-artifacts/motion-signature.jpg), [scroll typography](motion-artifacts/motion-typography.jpg), and [closing statement](motion-artifacts/motion-closing.jpg).
- [Mobile gallery](motion-artifacts/motion-mobile-gallery.jpg), [mobile menu](motion-artifacts/motion-mobile-menu.jpg), and [lightbox](motion-artifacts/motion-lightbox.jpg).

To reproduce the production preview locally, run `npm run build` followed by `npm run start` and open `http://localhost:3000/`.
