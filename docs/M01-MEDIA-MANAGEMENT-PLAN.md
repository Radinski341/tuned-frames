# M01 implementation plan

Deliver the media library inside the existing Next.js App Router application. Keep local assets and the public layout available behind the disabled-by-default media flag. Target Vercel Node.js 24 and leave production provisioning, migration and activation to the owner.

## Inventory

The current renderer uses the following sources and placements.

| Source | Placement |
| --- | --- |
| Car-Meet-Prilep/cupra_1.jpg | Album position 1, cover, Signature Project, Automotive tile, Selected Work 3 |
| Car-Meet-Prilep/cupra_2.jpg | Album position 2, Selected Work 9 |
| Car-Meet-Prilep/cupra_3.jpg | Album position 3, Selected Work 5 |
| Car-Meet-Prilep/cupra_4.jpg | Album position 4, Selected Work 10 |
| Car-Meet-Prilep/cupra_5.jpg | Album position 5 |
| Car-Meet-Prilep/cupra.jpg | Album position 6 |
| Car-Meet-Prilep/integra_1.jpg | Album position 7 |
| Car-Meet-Prilep/integra_2.jpg | Album position 8, Selected Work 7 |
| Car-Meet-Prilep/integra_3.jpg | Album position 9, Selected Work 8 |
| Car-Meet-Prilep/integra.jpg | Album position 10, Selected Work 4 |
| Localy-Hated/carmeet_11-1-1024x768.jpg | Album position 1, cover, lightbox sidecar, Selected Work 6 |
| Localy-Hated/carmeet_14-2-300x225.jpg | Album position 2 |
| Localy-Hated/carmeet_5-1024x768.jpg | Album position 3, Selected Work 1 |
| hero.jpg | Selected Work 2 |
| about-me-selica.jpg | Homepage and About portrait |

The two albums appear in Portfolio and Albums. The homepage hero uses text. Weddings, real estate and commercial are listed as text. The 80 generated WebP sizes, two social images, branding, legacy artwork and documentation screenshots stay in the repository. Remote avatar and stock references belong to unused legacy components.

The local responsive set is indexed by `lib/photography/gallery-variants.json` and served from `public/mofko-media/`. Social previews are `mofko-social.jpg` and `mofko-about-social.jpg`. The current site uses `Logo.svg`, the two `mofko-logo-*.webp` sizes, Mofko icons, and the web manifest as brand assets. Generic banners, avatars, icons and client-logo examples stay in place as legacy assets. The two unused testimonial components reference Pravatar and Unsplash. Current photography routes have no remote photo dependencies.

Next.js 15.1.11, React 19, Tailwind, GSAP, Zod and Lucide are installed. The public route group owns navigation and motion. The existing image components handle responsive sizing, loading priority and lightbox. Baseline type checking passed and lint reported one legacy hook warning. There is no tracked hosting configuration. Vercel Node.js is the selected target.

## Work sequence

1. Patch Next.js within 15.x and add server-only AWS SDK, Sharp and CLI/test dependencies.
2. Implement versioned S3 manifests, conditional repository writes, schema and relationship checks, and durable operation recovery.
3. Add session authentication, CSRF, revocation, rate limiting, protected route handlers and safe config errors.
4. Implement presigned staged uploads, version-pinned Sharp processing, immutable publishing, replacement, cleanup and invalidation.
5. Build the dashboard, media library, galleries, website assignments, settings and login. Wire a cached public projection into the existing rendering path.
6. Implement and test inventory and resumable migration. Write operator docs, test local fixtures and report hosted/AWS checks separately.

Use the supplied versioned S3 and CloudFront topology. Keep the existing Next.js application and API. Live AWS writes, a production migration and deployment require owner approval.
