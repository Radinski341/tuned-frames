# M01 production readiness audit

**Verdict as of 2026-12-02: BLOCKED — ACTION REQUIRED**

The existing production AWS configuration supports the M01 application under the verified dedicated IAM user policy. The production media bucket has no current library or media objects. The audit fixed a staging cleanup race and tightened immutable revision cleanup, RSC error handling, and image optimizer paths. Vercel project settings and the real AWS workflow remain unverified. Activation requires an authenticated Vercel inspection and a protected deployment against explicitly authorized, isolated AWS resources.

## Production AWS evidence

The AWS CLI authenticated as the operator for account `017875893323`. The table records the live read-only results.

| Check | Actual result |
| --- | --- |
| S3 location and public-access block | `mofko-frames-prod-media-017875893323` is in `eu-central-1`. All four bucket settings are true. The account-level API returned `NoSuchPublicAccessBlockConfiguration`. |
| Ownership, encryption, versioning | `BucketOwnerEnforced`, default SSE-S3 `AES256`, SSE-C blocked, and versioning `Enabled`. |
| Bucket policy | S3 reported `IsPublic: false`. The CloudFront service principal can only read `public/images/*` and only from distribution `E2UB7SAIP93FYD`. The bucket policy denies insecure transport for non-service principals. |
| CORS | POST for `https://www.mofkoframes.com` and `https://mofkoframes.com`, any requested header, exposed `ETag` and `x-amz-version-id`, 3600-second rule cache. An anonymous OPTIONS request for www returned 200 with the expected CORS headers. A request using an unlisted origin returned 403. These were HTTP preflight probes. |
| Lifecycle | Staging current and noncurrent data expire after two days, with incomplete multipart uploads aborted after one day. Auth current and noncurrent data expire after two days. The broader private rule expires noncurrent versions after 90 days. Noncurrent public versions expire after 30 days. |
| CloudFront | Distribution `E2UB7SAIP93FYD` is enabled and deployed at `d1z0elbvtrm88.cloudfront.net`. Its single origin is the regional S3 REST endpoint. OAC `E1M47UCMIN3XHB` signs every origin request using SigV4. One GET/HEAD behavior redirects HTTP to HTTPS, forwards neither query strings nor cookies, and has min/default/max TTLs of 0/3600/86400 seconds. The API showed zero edge functions, Lambda associations and custom errors. |
| Library presence and anonymous access | Prefix listings found no current manifest, public image, or private object. Anonymous HEAD returned 403 for CDN private and staging paths, the removed CDN smoke path, and the same path directly on S3. An empty origin cannot establish a fresh positive delivery result. The owner's provisioning transcript separately records the earlier public 200 and two private/direct denials. |

### Effective IAM

Live IAM returned one attachment for `mofko-frames-prod-media-app`, `MofkoFramesProductionMediaPolicy` default version `v1`. The user has no inline policies, groups, or permissions boundary. The policy simulation, evaluated with secure transport context, returned:

| Area | Observed policy decision and compatibility |
| --- | --- |
| Bucket | `ListBucket` allowed, permitting absent-current-object responses. `GetBucketVersioning` and `PutBucketPolicy` implicitly denied. The app checks returned object version IDs and requires no bucket administration. |
| Manifest and auth | Current `GetObject` and `PutObject` allowed, covering conditional creation, CAS, and session revocation records. Current delete on those records was denied. |
| Staged uploads | `PutObject`, `GetObject`, and `GetObjectVersion` allowed, covering presigned POST and pinned HEAD/GET. The policy still grants staging `DeleteObject`. The app now uses the existing lifecycle rule for staging. |
| Originals, masters and published objects | Current get, put and delete allowed. Version-specific deletion implicitly denied. The app's conditional retirements require current get and delete. The policy grants current read/write on broader private and staging prefixes than the app uses. |
| CloudFront, other keys and IAM | `CreateInvalidation` allowed on this distribution. Distribution updates, writes to outside prefixes, and IAM key creation or attachment changes were implicitly denied in the cases tested. |

The AWS account lookup returned no OIDC provider with a Vercel issuer. This verifies the provisioned user's identity policy plus the separately inspected bucket policy. Vercel's selected identity still needs confirmation. If the owner selects OIDC, verify the issuer and exact role trust before using it. [AWS conditional writes](https://docs.aws.amazon.com/AmazonS3/latest/userguide/conditional-writes.html) · [AWS conditional deletes](https://docs.aws.amazon.com/AmazonS3/latest/userguide/conditional-deletes.html)

## Application security and changes made

| Area | Source review and fix |
| --- | --- |
| Authentication and authorization | Password verification uses salted scrypt. Eight-hour HMAC-signed sessions are bound to an S3 record and the configured credentials. Lasting logout flips the stored revocation flag. Protected API handlers and Studio pages check it independently. Login and CSRF bootstrap are the pre-authentication endpoints. Production cookies are host-only, Secure, HTTP-only and SameSite Strict. Private responses use no-store. |
| CSRF and rate limiting | State-changing routes require the exact configured Origin, same-origin Fetch Metadata when supplied, a signed double-submit token, and a session where applicable. S3 counters gate scrypt, with eight attempts per IP and 60 across the administrator account per fixed 15-minute window. The audit now recomputes the window after every read and rejects older clocks against newer counter records. |
| Upload authorization | Five-minute presigned POST policy binds the exact generated staging key, declared MIME type, length, intent metadata and response mode. Completion checks the session and specific S3 version, then persists that version before the bounded byte read and Sharp decode. Drafts and originals stay private. The authorized, short-lived preview/download links and POST policy intentionally carry request signatures. Credentials and signing state remain server-side. |
| Public reads and RSC | Only the published projection reaches public components. In development, the async boundary keeps AWS SDK objects out of RSC tracing. The audit also normalizes raw backend errors before they cross the boundary. The optimizer allows only the configured HTTPS CDN under `/public/images/**` and existing public local routes. The added local allowlist excludes Studio and private preview API paths. |
| CAS and leases | Initial creation uses `If-None-Match: *`. Updated manifests use the current ETag and logical revision checks. Workers acquire a two-minute lease, use a 45-second work deadline inside a 60-second route, and must still own the lease to commit. A crashed worker leaves a journal entry to resume. Create-only revision keys, disposition persisted separately from transient errors, and stable CloudFront caller references support retries. The audit fixed completion reporting for discarded uploads even after recovery. |
| Conditional cleanup | The previous app could HEAD and hide a newer staging upload replay. All staging cleanup now falls to the bucket lifecycle. For immutable revision keys, the audit added a persisted version/ETag retirement snapshot, a fresh comparison before each one-shot delete, and a refusal to delete if a retry finds another version, even with an equal ETag. Active references are checked before cleanup. New app revisions have fresh keys and a committed operation performs cleanup only, so concurrent application operations do not write a newer revision into a retiring key. |
| Withdrawal and feature flag | Withdrawal removes the photo from managed assignments and galleries, commits before cache revalidation and retires the old public origin object. The production-mode fixture exposed HTTP 500 `DYNAMIC_SERVER_USAGE` on managed gallery URLs. Returning an empty static-params array caused Next.js to attempt static fallback rendering before reading S3. The audit now omits that generator only for enabled builds. Disabled builds keep legacy static paths. A managed gallery may be intentionally empty. Previously published copies, cached derivatives and repository-hosted rollback assets can remain accessible. [Next.js rendering mode error](https://nextjs.org/docs/messages/app-static-to-dynamic-error) |

S3 atomically applies `If-Match` to the current ETag. The separate VersionId check cannot detect an external same-ETag write between HEAD and DELETE. Operator restoration to existing keys requires pausing and draining writers first. The app keeps version-specific permanent deletion outside its permissions. [AWS conditional deletes](https://docs.aws.amazon.com/AmazonS3/latest/userguide/conditional-deletes.html)

## Dependency audit

A fresh npm advisory check went from **24 package findings** (one critical, 14 high, nine moderate) to **eight** (one high, seven moderate, zero critical). The production-only dependency graph has four findings across Nodemailer, glob, minimatch, and Sucrase. Counts include parent packages that inherit an advisory. Patches stayed within the current dependency majors.

| Resolved advisory path | Affected resolved version before audit | Compatible resolution and exposure |
| --- | --- | --- |
| `cross-spawn` (transitive, critical) | 7.0.6 | 7.1.0. The issue concerns Windows batch invocation. The lockfile included it through production dependencies. |
| `brace-expansion`, `picomatch` (transitive, high) | 1.1.11 / 2.0.1 and 2.3.1 / 4.0.2 | 1.1.21 / 2.1.7 and 2.3.2 / 4.0.4. Build and lint glob paths use repository-controlled patterns. |
| `flatted`, `js-yaml` (transitive, high) | 3.3.3 and 4.1.0 | 3.4.2 and 4.3.2. Dev lint/cache and checked-in configuration paths. |
| `mdast-util-to-hast`, `yaml` (transitive, moderate) | 13.2.0 and 2.7.1 | 13.2.1 and 2.8.3. MDX and build/configuration inputs. Studio does not parse user MDX or YAML. |
| `nanoid`, `source-map-js` (transitive, high) | 3.3.11 and 1.2.1 | 3.3.18 and 1.2.2. Build/toolchain paths without attacker-selected generator arguments or source maps in M01. |
| `postcss` (direct and transitive, high), inherited by `next` and `next-view-transitions` | 8.5.3 and 8.4.31 | 8.5.34 across both paths. The project parses repository CSS during build. |
| `postcss-selector-parser` (transitive, moderate), inherited by `@tailwindcss/typography` | 6.0.10 / 6.1.2 | 6.1.5. Repository CSS selector inputs at build time. |
| `prismjs` (transitive advisory, moderate), inherited by `refractor` and `@mapbox/rehype-prism` | 1.27.0 nested | 1.30.0 across direct and transitive paths. MDX processing is build-side, with no Studio MDX input. |
| `glob`, `minimatch`, `nodemailer` (partial fixes) | 10.3.10, 3.1.2 / 9.0.3 / 9.0.5, 7.0.3 | 10.5.0, 3.1.4 / 9.0.9 and 7.0.13 remove compatible findings. Remaining issues are detailed below. |

### Remaining package findings

| Package and severity | Reachability and remediation |
| --- | --- |
| `glob` 10.5.0 (transitive, moderate) | The remaining traversal-abort bug concerns caller-provided AbortSignals. No M01 code invokes glob on user data. The package is installed through build and lint tooling. Fixed in 13.0.7 or later. Upgrade parent tooling when it supports that major. [GHSA-3g3m-2fjr-6pw4](https://github.com/advisories/GHSA-3g3m-2fjr-6pw4) |
| `minimatch` 9.0.9 (transitive, moderate) | Installed on development and production dependency trees for lint/build globbing. Amplification with arbitrary patterns and `escape()` behavior are flagged. The M01 path uses fixed patterns and does not call `escape()` with user input. Fixes start at 11.0.1 and 11.0.8 respectively. Update consuming tools when they support these releases. [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249) · [GHSA-c859-jr93-m5j4](https://github.com/advisories/GHSA-c859-jr93-m5j4) |
| `sucrase` 3.35.0 (transitive, moderate) | Production dependency tree through Tailwind. It inherits the glob finding in the build transform. A compatible child fix for this advisory is unavailable. Adopt a compatible parent release that uses a patched glob major. |
| `eslint-config-next` 14.2.3 (direct), `@next/eslint-plugin-next` 14.2.3, `@typescript-eslint/parser` and `@typescript-eslint/typescript-estree` 7.2.0 (transitive) | Four moderate, development-only inherited findings. Next's ESLint plugin inherits glob. The TypeScript parser inherits minimatch through typescript-estree. No matching same-major fixes cover these paths. Update the lint stack together when its dependency ranges allow the patched majors. |
| `nodemailer` 7.0.13 (direct, high) | The two pre-existing contact handlers use SMTP with a fixed Gmail host and fixed sender/recipient lists. M01 does not use this library. 7.0.13 is the newest compatible 7.x release. Some upstream SMTP parsing remains reachable. The full fix set requires at least 10.1.4, a separate major upgrade and contact-mail regression check. |

The remaining Nodemailer advisories all affect the production-resolved 7.0.13 package. The severity above is npm's aggregate package rating. These are the individual paths and first patched releases from the advisory ranges.

| Advisory | Severity | Feature exposure in this application | First fix |
| --- | --- | --- | --- |
| [GHSA-c7w3-x93f-qmm8](https://github.com/advisories/GHSA-c7w3-x93f-qmm8) | low | The app does not set caller-controlled `envelope.size`. | 8.0.4 |
| [GHSA-vvjj-xcjg-gr5g](https://github.com/advisories/GHSA-vvjj-xcjg-gr5g) | moderate | SMTP uses the default EHLO/HELO hostname. The app supplies no caller-controlled transport `name`. | After 8.0.4 |
| [GHSA-268h-hp4c-crq3](https://github.com/advisories/GHSA-268h-hp4c-crq3) | moderate | No caller-controlled List-* headers or comments. | After 8.0.8 |
| [GHSA-wqvq-jvpq-h66f](https://github.com/advisories/GHSA-wqvq-jvpq-h66f) | moderate | JSON transport is unused. | After 8.0.8 |
| [GHSA-p6gq-j5cr-w38f](https://github.com/advisories/GHSA-p6gq-j5cr-w38f) | high | No message-level `raw` option or caller-controlled attachments. | After 9.0.0 |
| [GHSA-8m3c-c648-2xjj](https://github.com/advisories/GHSA-8m3c-c648-2xjj) | moderate | No legacy `resolveContent()` call on caller-supplied content. | After 9.1.0 |
| [GHSA-wmmp-3585-3rmp](https://github.com/advisories/GHSA-wmmp-3585-3rmp) | moderate | Recipient domain allowlists and caller-selected recipients are unused. | 9.1.0 |
| [GHSA-2x7j-588g-ccc2](https://github.com/advisories/GHSA-2x7j-588g-ccc2) | high | Address parsing uses fixed addresses. Form email goes into plain message text. | 9.1.0 |
| [GHSA-cc9r-2j5m-2m83](https://github.com/advisories/GHSA-cc9r-2j5m-2m83) | moderate | Recipient validation of user-supplied addresses is unused. | 9.1.0 |
| [GHSA-6vj9-mwq6-2f5v](https://github.com/advisories/GHSA-6vj9-mwq6-2f5v) | moderate | SMTP DNS is used. Both transports share the fixed Gmail host and default TLS server name, so cross-tenant dynamic server names are absent. | 10.0.2 |
| [GHSA-8vvx-rff5-p5rq](https://github.com/advisories/GHSA-8vvx-rff5-p5rq) | moderate | Recipient arrays contain fixed, flat literals. | 10.0.2 |
| [GHSA-v53p-9fqp-m79j](https://github.com/advisories/GHSA-v53p-9fqp-m79j) | high | Free-text address parsing is not fed by contact-form input. | After 10.0.5 |
| [GHSA-r7g4-qg5f-qqm2](https://github.com/advisories/GHSA-r7g4-qg5f-qqm2) | high | OAuth2 token fetch is unused. | After 8.0.7 |
| [GHSA-39m8-27wv-hr27](https://github.com/advisories/GHSA-39m8-27wv-hr27) | moderate | DKIM signing is unconfigured. | After 10.0.9 |
| [GHSA-8c8m-p3m8-cjg8](https://github.com/advisories/GHSA-8c8m-p3m8-cjg8), [GHSA-m943-m63m-w62w](https://github.com/advisories/GHSA-m943-m63m-w62w), [GHSA-85x2-q946-cp5h](https://github.com/advisories/GHSA-85x2-q946-cp5h), [GHSA-g73g-hqqh-jr95](https://github.com/advisories/GHSA-g73g-hqqh-jr95) | moderate | Address parsing of nested comments and unusual address forms. The mail options use fixed address literals. | 10.1.4 for the first three. After 10.0.12 for the fourth. |
| [GHSA-4ffr-jq9g-5ffx](https://github.com/advisories/GHSA-4ffr-jq9g-5ffx), [GHSA-4g23-2xm8-66gc](https://github.com/advisories/GHSA-4g23-2xm8-66gc) | moderate | SMTP feature detection and reply parsing are active when the legacy mail handlers are configured. These paths get replies from Gmail and retain the upstream malformed-reply exposure. | After 10.0.12 and after 10.0.9 respectively. |

## Vercel verification

| Check | Evidence |
| --- | --- |
| Association and authentication | The public www domain returned HTTP 200 from Vercel. CLI 68.2.0 reported logged out, authenticated inspection required sign-in, and the checkout has no project link metadata. The team, project and deployment association remain **BLOCKED**. |
| Hosted Node, region, duration, memory and Sharp | The route declares Node.js and `maxDuration=60`. Node.js 24 and Sharp worked locally. The deployed runtime, function region and account limits are **BLOCKED**. A public response ID is not a measurement of executing function placement. Verify Node.js 24.x, preferably `fra1`, sufficient memory, and the duration in an authenticated configuration and deployment check. |
| Environment names and scopes | **BLOCKED** at the provider. The required server-side values are `APP_URL`, `MEDIA_ENABLED`, `MEDIA_AWS_REGION`, `MEDIA_S3_BUCKET`, `MEDIA_CDN_BASE_URL`, `MEDIA_CLOUDFRONT_DISTRIBUTION_ID`, `ADMIN_EMAIL`, `ADMIN_PASSWORD_HASH`, `ADMIN_SESSION_SECRET` and a credential source. Inspect only variable names and scopes using `vercel env ls production` and `vercel env ls preview` once the correct project is linked. The application-specific OIDC selector is `MEDIA_AWS_ROLE_ARN`. Alternatively use a scoped AWS SDK provider-chain identity. |
| Production and Preview isolation | **BLOCKED** until inspected. Preview must have separate S3, CDN, IAM trust and application secrets, an exact Preview `APP_URL` and deployment protection. If using OIDC, bind provider audience and the exact team, project and environment subject for each role. |
| Next Image and cache | Source and local tests cover the HTTPS CDN host plus `/public/images/**`, query exclusion, and rejection of private paths. On deployment, `MEDIA_CDN_BASE_URL` must be available at build time for `remotePatterns`. The managed projection uses a tagged data cache with default 60-second revalidation. Withdrawal triggers route/tag revalidation and CloudFront invalidation for retired public keys. CloudFront can honor the published object's 300-second max-age within its configured TTL bounds. Hosted optimizer success, cache hits, and cross-instance revalidation are **NOT RUN**. |

[Vercel CLI environment metadata](https://vercel.com/docs/projects/deploy-from-cli) · [Vercel function limits](https://vercel.com/docs/functions/limitations) · [Vercel AWS federation](https://vercel.com/docs/oidc/aws) · [Next.js data cache](https://nextjs.org/docs/15/app/guides/caching)

## Real integration tests and provisioning

**BLOCKED.** The read-only lookup in the Mofko media namespace found only the named production bucket and CloudFront distribution. No separate pair was identified and explicitly authorized. Real signed POST, browser CORS and version exposure, S3 conditional writes and deletes, original and draft privacy with existing test data, publish and gallery updates, replacement, withdrawal, invalidation, recovery, migration idempotency, and hosted Sharp/optimizer tests were **NOT RUN**. The production OPTIONS and HEAD probes above are limited live evidence. The Chromium suite and migration fixture use a test server and fake credentials.

To unblock these tests, the owner needs to supply:

1. A distinct S3 bucket in `eu-central-1` with Bucket Owner Enforced ownership, all four public-access blocks, SSE-S3, versioning and HTTPS-only policy. Add CORS for the exact authorized protected preview origin with POST and response exposure for `ETag` and `x-amz-version-id`. Add two-day staging/auth expiry and noncurrent retention as in the [AWS setup guide](M01-AWS-SETUP.md).
2. A distinct deployed CloudFront distribution with regional S3 REST origin, SigV4 OAC, GET/HEAD, HTTPS, and allowlisted HTTPS hostname. Grant that distribution only `s3:GetObject` on its test bucket's `public/images/*`. Attach an independent IAM identity with the app actions and test-only resource ARNs.
3. An explicitly authorized protected Vercel deployment on a stable HTTPS test origin. Use Node.js 24.x and preferably `fra1`. Set the Preview/test scopes from [.env.example](../.env.example) to the isolated topology, enable media only in that scope, and use independent admin/session secrets. Grant the auditor access to deployment settings and function duration and peak memory telemetry. Use photographs authorized for that test.
4. Capture browser POST and version results, non-destructive cleanup under replay, private-versus-public delivery and cache behavior, outcomes before and after interrupted writes, and successful repeated migrations there. Positive CDN results need an existing published test object. Record the deployment identifier and runtime metrics without recording presigned URLs or credentials.

## Migration readiness

The Node.js 24 dry run returned 15 distinct original photographs and ten Selected Work positions. It preserved the following routes, memberships and covers.

| Gallery | Original count | Cover |
| --- | --- | --- |
| `/albums/Localy-Hated` | 3 | `carmeet_11-1-1024x768.jpg` |
| `/albums/Car-Meet-Prilep` | 10 | `cupra_1.jpg` |

The Signature Project points to `Car-Meet-Prilep`. The Automotive tile uses its `cupra_1.jpg` and About uses `/about-me-selica.jpg`. The Localy Hated sidecar preserved camera, lens, exposure, aperture, ISO, focal length and location. The audit added these displayed fields to the dry-run output. The dry-run branch is filesystem-only and skips loading dotenv credentials. The wire fixture recorded zero writes from the dry run.

Apply requires an explicit matching bucket. It creates the manifest conditionally, checkpoints immutable revisions, and resumes only a matching inventory. A prior completed migration leaves Studio edits in place. Configure the CLI with the intended least-privilege shared profile. The production manifest key had no current object at audit time. Repository photo assets remain available for the disabled feature flag and recovery.

## Local regression results

| Check | Result |
| --- | --- |
| Type checking and lint | **PASS** on Node.js 24.22.0. The existing hook dependency warning remains in `components/ui/infinite-moving-cards.tsx`. |
| Enabled and disabled production builds | **PASS** on Node.js 24.22.0 from isolated source copies. Earlier local workers exited with SIGSEGV. The final enabled build used `--no-turbofan --no-maglev` locally and classified the two gallery routes as dynamic. The disabled build retained the legacy static gallery paths. Hosted worker behavior still requires the protected Vercel check. |
| Core media suite | **PASS**, three tests. The storage fixture covered CAS concurrency, staging replay, same-ETag version replacement across cleanup retries, conditional retirement, CloudFront enqueue retry, and migration interruption and repeat. Representative Sharp processing also passed. |
| Disabled public site | **PASS**. Compared eight routes at 390 px and 1440 px, with the original folder timestamps applied to both copies so legacy portfolio sorting had equivalent inputs. Metadata, images and motion hooks matched, and all six screenshots reported 0.000% pixel variation. Mobile menu and gallery lightbox checks passed. The audit changed no tracked photographs. |
| Chromium suite on the default local development server | **INCONCLUSIVE**. Runs encountered intermittent native worker failures, connection resets and timeouts. One run verified sign-in, gallery and website edits, private optimizer URL rejection, RSC payload checks, upload replay and published replacement, then lost the development server connection. |
| Chromium suite on the local production server | **PASS** after the gallery rendering fix. Ran the browser workflow against `next start` with an HTTPS loopback proxy, isolated wire fixtures and a test certificate. Confirmed production cookie attributes, direct managed gallery HTTP 200, withdrawal with a valid empty gallery and no public references, plus the workflow's auth, upload, publish, replace, recovery and privacy assertions. The suite checked optimizer rejections and intercepted CDN image requests. |

## Owner-run activation and rollback

Use these commands **after** the outstanding checks pass and the owner explicitly approves production migration and activation. Set `M01_AWS_PROFILE`, `M01_VERCEL_TEAM` and `M01_VERCEL_PROJECT` to verified identifiers. Populate the Production variables with the live values from the AWS setup guide and enter sensitive values in the Vercel secret store.

```bash
npm ci
npm run --silent media:migrate -- --dry-run > /tmp/mofko-m01-inventory.json
vercel whoami
vercel link --project "$M01_VERCEL_PROJECT" --scope "$M01_VERCEL_TEAM"
vercel project inspect "$M01_VERCEL_PROJECT" --scope "$M01_VERCEL_TEAM"
vercel env ls production --scope "$M01_VERCEL_TEAM"
vercel env ls preview --scope "$M01_VERCEL_TEAM"
vercel inspect https://www.mofkoframes.com --scope "$M01_VERCEL_TEAM"
```

Record the current production deployment URL with the disabled feature flag. After reviewing the inventory and confirming the app identity and bucket, apply using the following profile and target.

```bash
(
  set -e
  export AWS_PROFILE="${M01_AWS_PROFILE:?Set the verified AWS profile}"
  export AWS_ACCESS_KEY_ID= AWS_SECRET_ACCESS_KEY= AWS_SESSION_TOKEN=
  export AWS_ROLE_ARN= AWS_WEB_IDENTITY_TOKEN_FILE=
  export AWS_IGNORE_CONFIGURED_ENDPOINT_URLS=true
  export AWS_ENDPOINT_URL= AWS_ENDPOINT_URL_S3= AWS_ENDPOINT_URL_CLOUDFRONT=
  test "$(aws sts get-caller-identity --query Account --output text)" = 017875893323
  MEDIA_AWS_ROLE_ARN= \
  MEDIA_AWS_REGION=eu-central-1 \
  MEDIA_S3_BUCKET=mofko-frames-prod-media-017875893323 \
  MEDIA_CDN_BASE_URL=https://d1z0elbvtrm88.cloudfront.net \
  MEDIA_CLOUDFRONT_DISTRIBUTION_ID=E2UB7SAIP93FYD \
  npm run --silent media:migrate -- --apply --expected-bucket mofko-frames-prod-media-017875893323
)
```

Review the manifest and public delivery before activation. Build a staged production deployment, inspect its public routes using the URL it returns, then explicitly promote it. Studio's exact-origin check applies at the canonical host.

```bash
vercel env add MEDIA_ENABLED --environment production --value true --force --yes --scope "$M01_VERCEL_TEAM"
vercel deploy --prod --skip-domain --yes --scope "$M01_VERCEL_TEAM"
vercel inspect "$M01_STAGED_PRODUCTION_URL" --scope "$M01_VERCEL_TEAM"
vercel promote "$M01_STAGED_PRODUCTION_URL" --scope "$M01_VERCEL_TEAM"
```

Verify the canonical homepage, both gallery routes, metadata, CDN delivery, and Studio sign-in on `https://www.mofkoframes.com`. Use the known disabled deployment for instant rollback where available, and set the flag false for future builds.

```bash
vercel rollback "$M01_LAST_DISABLED_PRODUCTION_URL" --scope "$M01_VERCEL_TEAM"
vercel env add MEDIA_ENABLED --environment production --value false --force --yes --scope "$M01_VERCEL_TEAM"
```

If instant rollback is unavailable, deploy the reviewed revision with the flag false after approval. Keep the S3 data. Use the existing [manifest recovery procedure](M01-MEDIA-MIGRATION.md#rollback-and-version-recovery) with writers drained if any data needs repair. [Vercel staged deployment and promotion](https://vercel.com/docs/deployments/promoting-a-deployment) · [Vercel instant rollback](https://vercel.com/docs/instant-rollback)

## Outstanding blockers

- Authenticate the Vercel CLI and confirm the linked project, Production/Preview scope isolation, AWS identity, runtime, region, deployment protection and limits.
- Identify and explicitly authorize the isolated AWS and protected Vercel pair, then run all provider workflow and hosted performance checks listed above.
- Review the residual dependency findings during release approval, particularly the existing mail-handling SMTP advisory paths. The compatible patch set is already applied.

Production AWS infrastructure, deployment state, feature flags and photographs were left untouched by the audit.
