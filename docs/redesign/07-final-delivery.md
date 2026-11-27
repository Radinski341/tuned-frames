# Final delivery

Mofko Frames has a new editorial design across the homepage, portfolio, album index and detail pages, About, Contact, Gear, and the 404. The homepage uses the approved introduction and a ten-image selection. About uses the approved biography and supplied portrait. Both pages present the six approved clients.

The redesign reuses the folder-driven gallery and existing addresses. It adds a shared lightbox, accessible mobile navigation, an event-detail route for future folders, branded metadata and icons, and contact feedback tied to the delivery result. Existing album slugs, photos, EXIF, portfolio filters, the gear inventory, and the light theme remain available. The package manifest and lockfile are unchanged.

## Review locally

```bash
npm ci
npm run dev
```

Open `http://localhost:3000/`. For the production version, run `npm run build` and then `npm run start`. Set the existing `GMAIL_PASS` environment variable to enable contact delivery.

## Screenshots

| Width | Existing live site | Redesigned production build |
| --- | --- | --- |
| 390px | [Before](screenshots/mofko-before-390.jpg) | [After](screenshots/after-390.jpg) |
| 768px | [Before](screenshots/mofko-before-768.jpg) | [After](screenshots/after-768.jpg) |
| 1440px | [Before](screenshots/mofko-before-1440.jpg) | [After](screenshots/after-1440.jpg) |
| 1920px | [Before](screenshots/mofko-before-1920.jpg) | [After](screenshots/after-1920.jpg) |

The screenshot folder also contains the mobile menu, lightbox, portfolio, albums, About, Contact, Gear, 404, and the display-font comparison.

## Publication

After approval, use the existing Next.js hosting configuration and set `GMAIL_PASS` in the hosting environment. Review a staging build, verify the custom domain and HTML metadata, and verify live contact delivery with an authorized test message. Then publish and recheck the album routes and assets on the final domain.

The public YouTube link goes to YouTube’s homepage pending a verified channel URL. Live Gmail delivery and field INP remain unverified. See the [validation report](06-validation-report.md) for local test and Lighthouse results and the [media report](05-media-preservation-report.md) for file preservation.
