# Design system

| Role | Value |
| --- | --- |
| Default canvas and secondary surface | `#0B0B0B` and `#151515` |
| Default text | `#F5F5F5` primary and `#A3A3A3` secondary |
| Accent | `#FA6860` for dark focus and form feedback, `#A02323` in light mode |
| Light mode | `#F4F2EE` canvas, `#E9E6E1` surface, `#171717` primary and `#505050` secondary |
| Dividers and controls | Low-opacity decorative lines, solid control borders, and visible focus outlines |
| Type | Self-hosted Oswald 600 for display and Geist for body. Display type uses uppercase, a 1.04 line height, and −0.035em tracking. |
| Width and spacing | Content caps at 78rem with 1–3rem fluid gutters. Section spacing scales from 3.75 to 7rem. |
| Interaction | 44px controls and 4px rounding. Restrained hover scaling on pointer devices and reduced-motion support. |

The footer and About use shared editorial primitives for actions, client names and contact. Native dialogs support the mobile menu and shared lightbox, with labeled controls and focus restoration. The logo uses the supplied aspect ratio. Presentational gradients are limited to thin, decorative guide lines behind the layout.

The featured gallery starts with two columns and two spanning landscapes. Collection grids expand at 560px, split editorials at 768px, centered desktop navigation at 896px, and three-column galleries at 1024px. The content width cap holds gallery proportions through ultrawide and the hero wraps fluidly. Photos keep native ratios. The About portrait uses the same original on both pages.

The [display-font comparison](screenshots/type-comparison.png) uses the full approved headline. Oswald keeps the tall, squared display proportions and still separates phrases at narrow widths. Barlow Condensed read softer, Anton was denser, and Bebas Neue produced a thinner display treatment. Only the selected font is loaded by the site.
