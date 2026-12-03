# M01 implementation report

This report records the local implementation checks. The [final production report](M01-FINAL-PRODUCTION-REPORT.md) contains the live AWS and Vercel integration results and the completed Production rollout.

## Delivered

- **Architecture.** The existing Next.js App Router application owns Studio, its Node.js route handlers, and the public rendering path. Zod validates versioned manifests and admin inputs. Private S3 holds the original, optimized master, thumbnail, manifest, and session records. CloudFront serves immutable WebP revisions. Media-disabled pages use the existing filesystem rendering path.
- **Admin.** `/admin/login`, `/admin`, `/admin/media`, `/admin/galleries`, `/admin/website`, and `/admin/settings` cover authentication, dashboard, media and folder operations, gallery editing, visual assignments, configuration and recovery. The dashboard counts current managed assets. AWS billing also includes previous versions and other stored objects.
- **Security and persistence.** The AWS SDK v3 uses the standard credential chain or a configured Vercel OIDC role. The app uses scrypt hashes, signed eight-hour revocable sessions, persistent conditional rate limits, same-origin and CSRF checks, private response headers, scoped presigning, ETag checks and recovery journals. Public rendering receives a projection of published content. Development-mode reads return sanitized results outside React’s render tracing so the browser receives neither AWS request details nor session cookies.
- **Media workflow.** Browsers upload directly to a temporary S3 prefix with a five-minute policy. The server pins the uploaded object version, validates the bytes and Sharp limits, and creates a private draft. Publish, replace, withdraw and delete have resumable steps for public objects, manifest changes and cleanup. Replacement preserves logical photo IDs and references.
- **Migration.** The dry run found 15 distinct source photos, two galleries and ten Selected Work positions. It preserved both album slugs and covers, the Signature Project, Automotive tile, shared About portrait and existing lightbox metadata. The 80 responsive derivatives and original repository assets remain in place. The fixture covered a failed apply, resume and repeated apply with stable record counts.

## Main files

| Area | Source |
| --- | --- |
| Configuration, auth, S3, storage, processing and projection | [lib/media](../lib/media/) |
| Admin pages and API | [app/admin](../app/admin/) · [admin API](../app/api/admin/) |
| Studio interface | [components/admin](../components/admin/) |
| Public route integration | [photographer routes](../app/(photographer)/) · [photography components](../components/photography/) · [Next.js config](../next.config.mjs) |
| Commands and checks | [migration command](../scripts/media-migrate.ts) · [password hash command](../scripts/media-password.ts) · [tests](../tests/) |

Next.js was patched within 15.x and Sharp was pinned directly. Zod was upgraded to its patched release for request and manifest validation. The compatible form resolver keeps existing form behavior. [Next.js release](https://github.com/vercel/next.js/releases/tag/v15.5.29) · [Zod advisory](https://github.com/advisories/GHSA-mrhx-c7xc-m3w5)

## Environment and operator commands

The production configuration requires `APP_URL`, `MEDIA_ENABLED`, `MEDIA_AWS_REGION`, `MEDIA_S3_BUCKET`, `MEDIA_CDN_BASE_URL`, `MEDIA_CLOUDFRONT_DISTRIBUTION_ID`, `ADMIN_EMAIL`, `ADMIN_PASSWORD_HASH` and `ADMIN_SESSION_SECRET`. Configure a credential source through `MEDIA_AWS_ROLE_ARN`, an environment or platform role in the SDK chain, or the dedicated AWS access-key pair. The optional processing and cache settings are in [.env.example](../.env.example).

```bash
npm ci
npm run media:password-hash
npm run --silent media:migrate -- --dry-run
npm run --silent media:migrate -- --apply --expected-bucket <approved-bucket>
```

The [AWS setup](M01-AWS-SETUP.md) includes the supplied production values and least-privilege permissions. The [migration guide](M01-MEDIA-MIGRATION.md) includes exact production migration, activation, rollback and manifest-recovery instructions. Production activation and rollback are operator actions. To roll back, set `MEDIA_ENABLED=false` and deploy that configuration.

## Verification

| Check | Result |
| --- | --- |
| Node.js 24.23.0 release builds | PASS with media enabled and disabled. The enabled build deferred AWS reads until a request. |
| Type checking and lint | PASS. Lint reported the pre-existing hook dependency warning in `components/ui/infinite-moving-cards.tsx`. |
| Local automated suite | PASS, four tests. The suite used Chromium and isolated S3 and CloudFront wire fixtures with fake credentials. |
| Auth and privacy | PASS in the fixture. Login, eight-hour expiry, sign-out and revoked-cookie replay, invalid origins, missing CSRF, login throttling, and private response headers. Public response checks covered private keys and AWS signing details. |
| Media and publishing | PASS in the fixture. Multiple uploads, folder create/rename/move and cycle prevention, private originals and drafts, malformed/oversized input, version pinning, duplicate completion, replacement with retained assignments, published and empty galleries, website updates, and invalidation retry. |
| Desktop and mobile | PASS. Chromium exercised Studio at 1440 px and 390 px, including the responsive details and full-screen preview. Compared eight disabled-media public routes against the pre-M01 source, with matching metadata, responsive image sources, and motion hooks. Six screenshots across Home, About and Localy Hated reported 0.000% pixel variation at the comparison threshold. Checked the mobile navigation and lightbox. |
| Processing sample | PASS. A synthetic 50 MP PNG processed in 632 ms locally. Peak RSS for that process was 251 MB. This sample measures the local fixture workload. |
| Migration | PASS against the wire fixture. The dry run made no storage writes. Interrupted apply resumed and a repeated apply kept 15 photo records and public objects. |
| Live AWS and Vercel integration | **NOT RUN.** The app’s IAM/OIDC, real S3 CORS and staged transfers, CloudFront delivery/invalidation, hosted processing limits and optimizer caching require authorized isolated resources. The provisioning transcript separately records the owner’s 200/403/403 CDN access checks. |

## Operating limits and outstanding checks

- The manifest is limited to 16 MiB. Image processing is serial across instances, transfers are limited to two at a time in each upload panel, and status changes accept up to twelve photographs per request. An interrupted worker can hold a lease for up to two minutes.
- The Next.js data cache defaults to 60 seconds. Previously cached public URLs and the original local rollback assets may remain reachable after withdrawing a managed photo. Retention and CDN behavior are described in the operator guides.
- The npm audit identified inherited advisories in the existing dependency tree, including PostCSS, Nodemailer and the Windows-specific cross-spawn advisory. M01 patched the Next.js release and Zod validation paths.
- The production migration, activation and deployment remain owner-run. The local verification used fixture credentials and left the production resources and tracked photo assets untouched.
