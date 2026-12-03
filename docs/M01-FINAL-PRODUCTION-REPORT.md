# M01 final production report

**M01 COMPLETE — PRODUCTION LIVE**

Final verification and cleanup completed on 2026-12-03.

## Release and rollback

| Item | Verified result |
| --- | --- |
| Canonical site | [www.mofkoframes.com](https://www.mofkoframes.com/) |
| Studio sign-in | [Studio login](https://www.mofkoframes.com/admin/login) |
| Vercel association | CLI authenticated as `radinskikire-5735`. Team `kires-projects-3c47a967`, project `tuned-frames` (`prj_N1zymga9AMansq4MyQ3H0pirzwzY`), repository `Radinski341/tuned-frames`, Production branch `main`. |
| Deployment | `dpl_8wp6xTDyn3X6XiTpB16Qn4738tgL` ([generated deployment URL](https://tuned-frames-avo5xa1w8-kires-projects-3c47a967.vercel.app)) |
| Reviewed revision | [`83b7fce12c0cbfb93d54dfcf24675e1c847989a6`](https://github.com/Radinski341/tuned-frames/commit/83b7fce12c0cbfb93d54dfcf24675e1c847989a6), fast-forwarded to `main` while the Production flag was disabled |
| Runtime | Node.js `24.x` in Frankfurt (`fra1`), Fluid Compute enabled. The deployed Studio function provides 2048 MB and a 60-second timeout. The processing budget is 45 seconds. |
| Media state | `MEDIA_ENABLED=true` in the active Production deployment and in the project’s Production configuration. The staged and canonical sites served the managed library and optimized images. |
| Rollback floor | `dpl_Fymk6tqrh3cdszYPo6ygKEWcofcU`, the healthy disabled deployment, served both galleries during staging. `dpl_AtzGNw6V2fBXRKp7Ar8LNnKhoGV1` is the working public enabled deployment recorded at the start of execution. |

If the enabled release has a material regression, restore the verified disabled deployment using Instant Rollback and set the Production flag false for subsequent builds. The existing Production domain and S3 object versions are the recovery source. If storage repair is required, use the [version recovery procedure](M01-MEDIA-MIGRATION.md#rollback-and-version-recovery) with Studio writes paused. [Vercel Instant Rollback](https://vercel.com/docs/instant-rollback)

## Production environment and AWS

Production variable names verified by scope are `APP_URL`, `MEDIA_ENABLED`, `MEDIA_AWS_REGION`, `MEDIA_S3_BUCKET`, `MEDIA_CDN_BASE_URL`, `MEDIA_CLOUDFRONT_DISTRIBUTION_ID`, `AWS_REGION`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `ADMIN_EMAIL`, `ADMIN_PASSWORD_HASH`, `ADMIN_SESSION_SECRET`, and `GMAIL_PASS`. The existing Gmail record was changed to Production only using a metadata-only scope update. The new Preview deployments were created after that change. The final scope check confirmed Production alone had the Gmail credential and there were zero variables remaining for the test branch.

Production uses account `017875893323`, region `eu-central-1`, private versioned bucket `mofko-frames-prod-media-017875893323`, distribution `E2UB7SAIP93FYD`, and OAC `E1M47UCMIN3XHB`. The existing SSE-S3 encryption, Bucket Owner Enforced ownership, public access blocks, and origin restrictions were verified in the [readiness audit](M01-PRODUCTION-READINESS-REPORT.md). The Production CDN retrieved published images and denied access to private originals. An unsigned direct S3 request for a public image returned HTTP 403.

The first protected runtime probe returned a valid STS identity in the correct account that differed from the dedicated user. A replacement credential was verified with STS and scoped S3 access before updating Vercel. The protected Node.js 24 runtime then resolved the actual app credential pair to `arn:aws:iam::017875893323:user/mofko-frames-prod-media-app` and read the committed manifest. Existing IAM policy `MofkoFramesProductionMediaPolicy` version `v1` allowed the required bucket, manifest, auth, staging, versioned read, image retirement, and invalidation actions in the simulator. The original IAM key and prior deployment snapshots were retained. All six temporary diagnostics were removed before final staging.

The Production Studio hash was invalid even after testing formatting-only corrections. A new valid hash was installed to restore sign-in. The protected runtime verified the new hash and the existing valid session secret. Administrator credentials are handled separately from this report.

## Migration and assignments

The authorized Production import committed manifest revision 1. Its first pass checkpointed 14 photographs and timed out. The same fingerprint resumed successfully and published all 15. The last authorized dry run matched the live manifest. Repeating apply returned `already-imported`, `matchedInventory=true`, and 15 records, with the same S3 manifest version before and after the command.

The inventory contains 15 distinct originals, 30 private masters and thumbnails, and 15 published revisions. Both gallery covers and ten Selected Work positions were preserved. `Localy-Hated` has three photos and `Car-Meet-Prilep` has ten. The latter remains the Signature Project. The Automotive tile uses the original Cupra photo, and About retains its original portrait. The Localy Hated lightbox metadata retains camera, lens, exposure, aperture, ISO, focal length, and location. The existing repository images and responsive derivatives remain available for rollback.

## Integration and performance evidence

| Area | Actual result |
| --- | --- |
| Local release checks | Node.js 24 production builds passed enabled and disabled. Type checking and lint completed with the existing hooks warning. All four media tests passed with the local wire fixture and Chromium. Tracked text files were scanned for key and credential patterns with zero matches. |
| Protected Vercel Preview | `dpl_4M23dPnm31xWxhDnPLzRcsddNuNv` used `83b7fce`, Frankfurt, Node.js 24, 2048 MB, and 60 seconds. Anonymous access was challenged. All 11 test settings applied only to `m01-media-preview`. The test IAM principal was denied access to Production. |
| Studio security | Browser sign-in, host-only secure cookies, expiry, logout and revocation, unauthorized access, CSRF, same-origin checks, and rate limiting passed on the protected deployment. Public HTML and RSC returned no private storage or signing data. |
| Real S3 upload and media | Single and multiple browser presigned POST uploads passed. The exact Preview origin passed CORS, a different origin returned HTTP 403, and S3 exposed version IDs. Completion pinned versions and rejected replay substitution. The hosted app rejected oversized, malformed and unsupported input. Signed originals and thumbnails loaded. Private CDN and optimizer access were denied. |
| Studio workflows | Folder create, rename, nesting and moves passed. Concurrent writes resolved with one success and one conflict. Photo metadata, replacement, publishing, withdrawal, archive and restore passed. Gallery creation and order, website assignments, and intentionally empty managed galleries were verified. |
| CDN and reliability | CloudFront delivery, invalidation, old revision retirement, Next Image, and public cache revalidation passed. Injected test-only S3 and CloudFront denials demonstrated journal recovery for processing and publishing. The isolated migration was intentionally stopped after one durable checkpoint, resumed after lease expiry, and repeated idempotently. |
| Visual checks | Chromium verified desktop and mobile layouts, visible images, lightbox, mobile navigation, and Studio. See [Preview evidence](m01-evidence/preview/). |

The Preview alias used Vercel Authentication. Its branch-specific settings were `APP_URL`, `MEDIA_ENABLED`, `MEDIA_AWS_REGION`, `MEDIA_S3_BUCKET`, `MEDIA_CDN_BASE_URL`, `MEDIA_CLOUDFRONT_DISTRIBUTION_ID`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `ADMIN_EMAIL`, `ADMIN_PASSWORD_HASH`, and `ADMIN_SESSION_SECRET`. The CDN setting was present at build time. The test AWS and Studio credentials were independently generated.

Hosted upload-completion round trips include the Vercel request and S3 work after the browser upload. They were 853 ms for 307,200 pixels, 1,331 ms for 19.44 MP, and 1,339 ms for 50 MP. Vercel's queried successful completion invocations reached 1,481 ms and 430 MB peak memory. Those provider metrics apply to the observed hosted requests, with no attribution of a particular memory row to a specific sample. [Hosted sample evidence](m01-evidence/preview/results.json)

## Dependency remediation

Nodemailer `10.6.2` clears the reviewed advisory ranges covered by the audit. It supplies its own types. Both existing contact routes passed real loopback SMTP authentication, recipient, message, and validation tests. The Gmail host, port, transport options, message content, recipients, and form behavior were preserved. The recheck found no matching reviewed entries for the resolved Nodemailer, Next.js or Sharp releases. [Nodemailer advisories](https://github.com/advisories?query=nodemailer)

The remaining moderate glob and minimatch advisories apply to build and lint tooling using repository-controlled patterns. Sucrase and the lint dependency chains inherit these findings. The fixed upstream releases require incompatible major changes in the consuming tooling. Studio does not parse user-selected glob expressions or pass request-controlled AbortSignals to glob. The risk is accepted for M01. [glob advisory](https://github.com/advisories/GHSA-3g3m-2fjr-6pw4) · [minimatch amplification](https://github.com/advisories/GHSA-g3hv-75wg-m249) · [minimatch escaping](https://github.com/advisories/GHSA-c859-jr93-m5j4)

## Canonical production smoke

The exact staged artifact passed public rendering, CDN delivery, the image optimizer, the Studio login page, and unauthenticated API denial before promotion. After promotion, Chromium verified the homepage, Portfolio, Albums, About and both legacy galleries at mobile and desktop widths. The smoke checks covered all ten Selected Work positions, the Signature Project, Automotive and About imagery, responsive image sources and aspect ratios, the lightbox, mobile navigation, animation hooks, sitemap, robots, and unchanged SEO metadata. The canonical homepage, both gallery routes and Studio sign-in returned HTTP 200 on the final recheck. [Canonical browser evidence](m01-evidence/production/)

Studio sign-in, its secure session cookie, logout, and the unauthenticated API’s HTTP 401 passed. The dashboard showed the migrated library and assignments with accurate managed storage totals. A synthetic photograph went from a browser-to-S3 upload through hosted Sharp processing to a published unlisted gallery without deploying. The gallery and photo were withdrawn and removed. The retired route returned HTTP 404 and the retired CDN image returned HTTP 403. The current manifest at revision 8 contains the same 15 photographs, both galleries, all assignments and the original migration fingerprint. All journal entries are complete. Current object counts are 15 originals, 30 private derivatives and 15 public images. The bucket’s existing staging lifecycle and version retention apply to the synthetic upload and retired versions.

## Runtime logs

On the promoted deployment, Vercel returned zero error or fatal runtime log entries and zero CDN 5xx records during the canonical smoke window on December 2 (14:10–14:35 UTC) and the December 3 recheck (05:51–06:16 UTC). Unfiltered CDN records confirmed traffic in both windows. Browser and HTTP checks showed no AWS authentication, manifest, Sharp, optimizer, cache revalidation or function timeout failures on the promoted deployment.

## Temporary infrastructure cleanup

| Removed resource | Identifier and verification |
| --- | --- |
| Test IAM access key, policy and user | `mofko-frames-m01-test-20261202140133-2c453b`, inline policy `MofkoFramesM01TestMedia`. The IAM user lookup now returns `NoSuchEntity`. |
| Test CloudFront distribution and OAC | `E3BT17FXA24S1K` and `E2HLOLCKVCLRT0`. Both are absent from the account listings after the distribution finished disabling. |
| Test S3 bucket and versions | `mofko-frames-m01-test-017875893323-20261202140133-2c453b`. All versions and delete markers were removed and the bucket is absent from the account listing. |
| Protected Vercel Preview deployments | `dpl_EQ8r91f6UEUWWtQzjyHCJos4FoSr` and `dpl_4M23dPnm31xWxhDnPLzRcsddNuNv` both return HTTP 404 from the deployment API. |
| Branch and Vercel settings | The merged `m01-media-preview` branch is absent from the remote. All 11 branch-specific settings are gone. Remote `main` still points to the exact deployed revision. |
| Diagnostic deployments and local copies | All six diagnostic deployments were removed before final staging. The canonical diagnostic path returns HTTP 404. Local copies of test credentials, test session material and the newly provisioned Production AWS key were removed. The active Production key remains in Vercel and IAM. |

Cleanup verification confirmed the Production bucket, distribution and OAC are still present. The disabled rollback deployment is still READY. Sanitized results and screenshots are retained in the workspace alongside this report.

## Owner access

The previous Studio hash failed validation and prevented sign-in. The working replacement password was saved in a private local file for the owner. Save it in your password manager and remove the temporary copy. The canonical login passed with the replacement credential.

## Studio operator instructions

1. Sign in at [Studio login](https://www.mofkoframes.com/admin/login) with the configured administrator email and password.
2. Open **Media**, then choose **Upload photos**, **Upload folder**, or drop supported files onto the library. Uploads start as drafts. Set meaningful alternative text before publishing.
3. Use **New folder** and the folder controls to create, rename, nest and move folders. Move photos from the details panel or multi-select controls.
4. Open **Galleries** to create a gallery, choose photos and a cover, order the images, and set its visibility and publication state.
5. In **Website**, arrange Selected Work and choose the Signature Project, Automotive image and About portrait. Save the assignments.
6. Publish from **Media**. Use **Unpublish** to withdraw public delivery and review affected assignments. Use **Replace photograph** to keep an existing photo's identity and gallery references while changing the image.

See the [Studio guide](M01-ADMIN-GUIDE.md) for private previews, archive and restore, and retrying an interrupted operation.
