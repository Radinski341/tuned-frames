# Validation report

Validated on Linux x86_64 with Node 20.19.0, npm 10.8.2, Next.js 15.1.11, Chrome 156.0.8078.79, Playwright 1.56.1, and Lighthouse 12.8.2.

## Builds and integration

| Check | Result |
| --- | --- |
| `npm ci` and `npm ls --depth=0` | Passed with the original lockfile. npm reports existing package deprecation notices and the optional extraneous `@emnapi/runtime` entry. |
| `npm run lint` | Passed with the pre-existing `addAnimation` dependency warning in the unused template component `components/ui/infinite-moving-cards.tsx`. |
| `tsc --noEmit` and `git diff --check` | Passed. |
| `npm run build` | Passed and generated all 16 static or prerendered entries. Both existing album pages appear in the production route summary. |
| Folder discovery | An isolated fixture passed with a newly added album, a newly added event, spaces in folder and image names, and an empty collection. An initial 404 for encoded folder slugs was corrected before retesting. |
| Contact | The handler passed controlled SMTP acceptance and rejection, missing configuration, validation errors, the honeypot, and the rate limit. The browser verified field feedback, retention on failure, reset after confirmed success, and the email fallback. |
| Media preservation | All 38 original media and sidecar files matched the pre-edit checksums. The existing web manifest was intentionally updated. The earlier favicon bytes match the preserved copy. |

The project contains no existing unit or integration test scripts. The venue for the new integration checks was the local compiled site, the isolated folder fixture, and the contact handler with a controlled transport. Live Gmail delivery was outside these checks.

## Browser and accessibility

- Checked the homepage at 320, 360, 375, 390, 414, 480, 768, 1024, 1280, 1440, 1920, and 2560px without horizontal overflow or clipped headings. Checked all eight secondary and error destinations at five representative widths. Both original albums rendered.
- Verified route navigation, active links, keyboard and touch menu interaction, scroll locking, focus restoration, the portfolio filters, lightbox navigation and zoom, EXIF, the contact states, theme persistence, sitemap, robots, manifest, favicon, and 404s.
- Ran axe WCAG A and AA checks across 12 page and overlay states with zero violations. Manual browser checks covered visible focus, reduced motion, key controls, and touch interactions. The final matrix reported zero unexpected requests and zero console errors.
- The initial visual pass exposed excessively tall desktop headline wrapping, absent mobile-wide gallery spans, and cold optimization stalls while loading large originals. The final layout places the gallery earlier, correctly spans the marked mobile photographs, and uses pre-encoded WebP displays for frequently used originals. On-demand image optimization remains available for additional folders.
- Full-page before and after captures are linked from [final delivery](07-final-delivery.md).

The muted foreground measured 7.80:1 on the dark canvas and 7.24:1 on the dark secondary surface. In light mode those values were 7.21:1 and 6.48:1. A separate 1440px browser check loaded a 480px portrait thumbnail, a 768px display after lightbox entry, and the 2560px version after zoom. It also verified that the browser chose the lightweight logo display and that the official SVG remained the fallback.

## Lighthouse homepage

Measured on the local production server with a fresh Chrome profile for each run. Lighthouse used its default mobile preset at 412 × 823 and 1.75 DPR, with simulated 150ms RTT, 1638.4 Kbps throughput and 4× CPU slowdown. The desktop preset used 1350 × 940 and 1 DPR, with simulated 40ms RTT, 10,240 Kbps throughput and 1× CPU.

| Metric | Mobile | Desktop |
| --- | ---: | ---: |
| Performance | 94 | 100 |
| Accessibility | 100 | 100 |
| Best Practices | 100 | 100 |
| SEO | 100 | 100 |
| LCP | 3.13 s | 0.65 s |
| CLS | 0 | 0 |
| Total blocking time | 58 ms | 1 ms |
| Total transfer | 730 KiB | 765 KiB |

Both performance scores and all Accessibility, Best Practices and SEO scores met the brief’s targets. Mobile LCP was above the 2.5-second target. CLS met the target on both. These are local lab measurements. Field INP requires real interaction data.

The initial production mobile audit scored 77 with LCP at 6.09 seconds. The subsequent passes prioritized the first work image, removed speculative route fetching, and reduced logo delivery traffic. The final trace showed the smaller logo displays and no extra SVG icon request.
