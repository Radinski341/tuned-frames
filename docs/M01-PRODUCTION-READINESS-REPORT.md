# M01 production readiness audit

The enabled release has since been promoted and verified on the canonical domain. The [final production report](M01-FINAL-PRODUCTION-REPORT.md) records the current deployment, completed credential and dependency repairs, hosted integration results, and resource cleanup. The readiness findings and provisioning commands below record the pre-release state.

**Readiness snapshot from 2026-12-02**

- **Production public media restored.** The 12:12 UTC deployment of M01 commit `90d684e` initially returned HTTP 500 with media enabled and an empty bucket. The approved migration committed all 15 photographs. Public routes and CDN delivery now pass on that deployment with media enabled.
- **Enabled release candidate passed the local build.** The live deployment still uses Node.js 22.x in `iad1`. The repository targets Node.js 24.x in Frankfurt (`fra1`) for the next build. Studio credentials and protected Preview validation remain the outstanding deployment checks.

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

The follow-up authenticated AWS CLI as the operator in account `017875893323`. It confirmed the dedicated user, the same sole managed policy at default version `v1`, zero groups and inline policies, no permissions boundary, and one active access key. The bucket remains non-public and versioned. The manifest, staging and published image prefixes were empty before the authorized import. The follow-up also rechecked the S3 encryption, CORS and lifecycle configuration and the deployed CloudFront origin and cache behavior.

**Authentication method compatible.** Vercel has Production-only sensitive records for `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY`. With `MEDIA_AWS_ROLE_ARN` absent, `lib/media/aws.ts` uses the AWS SDK default credential chain. Long-lived credentials from `mofko-frames-prod-media-app` fit that path and the verified policy covers the required actions. The Vercel project offers team-scoped OIDC tokens, while AWS has no Vercel OIDC provider and M01 has no role selector configured. Vercel's sensitive records are write-only. The installed pair's actual AWS principal and credential validity require an authorized runtime check. The disabled deployment never takes that path. [AWS SDK credential chain](https://docs.aws.amazon.com/sdk-for-javascript/v3/developer-guide/setting-credentials-node.html) · [Vercel AWS federation](https://vercel.com/docs/oidc/aws) · [AWS conditional writes](https://docs.aws.amazon.com/AmazonS3/latest/userguide/conditional-writes.html) · [AWS conditional deletes](https://docs.aws.amazon.com/AmazonS3/latest/userguide/conditional-deletes.html)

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

The earlier npm advisory check went from **24 package findings** (one critical, 14 high, nine moderate) to **eight** (one high, seven moderate, zero critical). Its production-only graph showed four package findings across Nodemailer, glob, minimatch and Sucrase. Counts include parent packages that inherit an advisory. Patches stayed within the current dependency majors.

The follow-up checked the installed versions against the lockfile and fetched the public GitHub advisory ranges for Nodemailer, glob, minimatch, Next.js and Sharp. The locked `glob` 10.5.0 and `minimatch` 9.0.9 still match the issues below. No matching reviewed advisory was returned for the locked Next.js 15.5.29 or Sharp 0.35.6. A fresh full-tree npm audit was blocked by automatic approval review because npm sends the project dependency inventory to the registry. The follow-up used public package lookups and local range matching. [GitHub Advisory Database](https://github.com/advisories)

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

The public reviewed advisories matched 20 entries for Nodemailer 7.0.13, including four high severity. The registry still lists 7.0.13 as the latest 7.x and 10.6.2 as the latest release. For the matched ranges, 10.1.4 is the first version that clears the full set. A dependency upgrade requires a compatible major and contact-mail regression checks. [Nodemailer advisories](https://github.com/advisories?query=nodemailer) · [Nodemailer registry metadata](https://registry.npmjs.org/nodemailer)

**Release candidate update.** The lockfile now uses Nodemailer 10.6.2, which clears the reviewed Nodemailer advisory ranges. The package supplies its own TypeScript declarations, so the separate types package was removed. Both unchanged contact handlers passed local valid-input, invalid-input and message-composition checks using Nodemailer's stream transport. Live Gmail delivery remains a hosted check. The current Production deployment still contains the original dependency. [Nodemailer requirements and types](https://nodemailer.com/) · [Nodemailer advisories](https://github.com/advisories?query=nodemailer)

Both public contact endpoints remain reachable independently of the media flag. Their Nodemailer inputs use fixed Gmail transport and address options. User-entered names, addresses and messages go into plain text. The photography subject includes a length-bounded project type. The active SMTP path still parses server replies and authentication capabilities, so the two parsing denial-of-service advisories remain relevant when the SMTP connection receives malformed replies. That is a residual production risk for contact mail. [SMTP authentication capability advisory](https://github.com/advisories/GHSA-4ffr-jq9g-5ffx) · [SMTP reply parser advisory](https://github.com/advisories/GHSA-4g23-2xm8-66gc)

| Advisory | Severity | Feature exposure in this application | First fix |
| --- | --- | --- | --- |
| [GHSA-c7w3-x93f-qmm8](https://github.com/advisories/GHSA-c7w3-x93f-qmm8) | low | The app does not set caller-controlled `envelope.size`. | 8.0.4 |
| [GHSA-vvjj-xcjg-gr5g](https://github.com/advisories/GHSA-vvjj-xcjg-gr5g) | moderate | SMTP uses the default EHLO/HELO hostname. The app supplies no caller-controlled transport `name`. | 8.0.5 |
| [GHSA-268h-hp4c-crq3](https://github.com/advisories/GHSA-268h-hp4c-crq3) | moderate | No caller-controlled List-* headers or comments. | 8.0.9 |
| [GHSA-wqvq-jvpq-h66f](https://github.com/advisories/GHSA-wqvq-jvpq-h66f) | moderate | JSON transport is unused. | 8.0.9 |
| [GHSA-p6gq-j5cr-w38f](https://github.com/advisories/GHSA-p6gq-j5cr-w38f) | high | No message-level `raw` option or caller-controlled attachments. | 9.0.1 |
| [GHSA-8m3c-c648-2xjj](https://github.com/advisories/GHSA-8m3c-c648-2xjj) | moderate | No legacy `resolveContent()` call on caller-supplied content. | 9.1.1 |
| [GHSA-wmmp-3585-3rmp](https://github.com/advisories/GHSA-wmmp-3585-3rmp) | moderate | Recipient domain allowlists and caller-selected recipients are unused. | 9.1.0 |
| [GHSA-2x7j-588g-ccc2](https://github.com/advisories/GHSA-2x7j-588g-ccc2) | high | Address parsing uses fixed addresses. Form email goes into plain message text. | 9.1.0 |
| [GHSA-cc9r-2j5m-2m83](https://github.com/advisories/GHSA-cc9r-2j5m-2m83) | moderate | Recipient validation of user-supplied addresses is unused. | 9.1.0 |
| [GHSA-6vj9-mwq6-2f5v](https://github.com/advisories/GHSA-6vj9-mwq6-2f5v) | moderate | SMTP DNS is used. Both transports share the fixed Gmail host and default TLS server name, so cross-tenant dynamic server names are absent. | 10.0.2 |
| [GHSA-8vvx-rff5-p5rq](https://github.com/advisories/GHSA-8vvx-rff5-p5rq) | moderate | Recipient arrays contain fixed, flat literals. | 10.0.2 |
| [GHSA-v53p-9fqp-m79j](https://github.com/advisories/GHSA-v53p-9fqp-m79j) | high | Free-text address parsing is not fed by contact-form input. | 10.0.6 |
| [GHSA-r7g4-qg5f-qqm2](https://github.com/advisories/GHSA-r7g4-qg5f-qqm2) | high | OAuth2 token fetch is unused. | 8.0.8 |
| [GHSA-39m8-27wv-hr27](https://github.com/advisories/GHSA-39m8-27wv-hr27) | moderate | DKIM signing is unconfigured. | 10.0.10 |
| [GHSA-8c8m-p3m8-cjg8](https://github.com/advisories/GHSA-8c8m-p3m8-cjg8), [GHSA-m943-m63m-w62w](https://github.com/advisories/GHSA-m943-m63m-w62w), [GHSA-85x2-q946-cp5h](https://github.com/advisories/GHSA-85x2-q946-cp5h), [GHSA-g73g-hqqh-jr95](https://github.com/advisories/GHSA-g73g-hqqh-jr95) | moderate | Address parsing of nested comments and unusual address forms. The mail options use fixed address literals. | 10.1.4 for the first three. 10.0.13 for the fourth. |
| [GHSA-4ffr-jq9g-5ffx](https://github.com/advisories/GHSA-4ffr-jq9g-5ffx), [GHSA-4g23-2xm8-66gc](https://github.com/advisories/GHSA-4g23-2xm8-66gc) | moderate | SMTP feature detection and reply parsing are active when the legacy mail handlers are configured. These paths get replies from Gmail and retain the upstream malformed-reply exposure. | 10.0.13 and 10.0.10 respectively. |

## Vercel verification

| Check | Evidence |
| --- | --- |
| Account and project association | **Verified.** CLI 68.2.0 authenticated as `radinskikire-5735`. The project is `tuned-frames` (`prj_N1zymga9AMansq4MyQ3H0pirzwzY`) on the Synergy Solutions Pro team (`kires-projects-3c47a967`, `team_ABbk58QcVIS0Ikd5CbwkCDgh`). Its Git source is `Radinski341/tuned-frames`, Production branch `main`. The local checkout remote matches. The audit used scoped read-only API calls. |
| Production deployment history | At the first check, `www.mofkoframes.com` resolved to `dpl_Fymk6tqrh3cdszYPo6ygKEWcofcU`, created 2026-12-02 at 09:40:57 UTC with media disabled. At the incident check, both domain aliases resolved to READY deployment `dpl_AtzGNw6V2fBXRKp7Ar8LNnKhoGV1`, created at 12:12:16 UTC with media enabled. Both deployments use Git commit `90d684ef86bd0a2323c51b23780f5131c789da51`. |
| Node.js and Frankfurt | **Target mismatch.** Project Node.js is `22.x` and the deployed admin function artifact reports `nodejs22.x`. The project function region and current deployment regions both report `iad1` (Washington, D.C.). M01's validation target is Node.js `24.x` and `fra1` (Frankfurt). |
| Function duration and memory | **Verified.** Fluid compute is enabled. The deployed `/api/admin/[...path]` artifact has a 60-second timeout and 2048 MB memory. The source also declares `maxDuration=60` and the operation work budget is 45 seconds. The deployed photography contact route has 300 seconds and 2048 MB. Pro standard sizing is 2 GB / 1 vCPU with a 4 GB / 2 vCPU maximum. The regular Fluid compute duration limit on Pro is 800 seconds. |
| Sharp | **Local compatibility verified.** Sharp 0.35.6 and its Linux x64 and arm64 native packages are in the lockfile. On Linux x64, the real app pipeline processed a synthetic 50 MP JPEG on Node.js 22.23.3 and 24.23.0, producing 3200 px and 480 px WebP outputs. The two runs took 576 ms and 563 ms, with peak process RSS 411092 KiB and 414972 KiB, respectively. Those are local measurements for a single synthetic input. Hosted native processing, representative worst-case files and peak memory under real Preview traffic are pending. |
| Production and Preview isolation | **Partial.** All M01 configuration and credentials are Production-only. Preview and Development each expose only the existing `GMAIL_PASS` record, which is also scoped to Production. Full isolation therefore fails for legacy contact mail. Preview has no M01 bucket, CDN, IAM credentials, admin settings or flag. |
| Preview protection | **Project protection verified.** `ssoProtection.deploymentType` is `all_except_custom_domains` (Standard Protection). The existing unrelated READY Preview returned HTTP 302 to Vercel Authentication for an unauthenticated GET. A dedicated M01 Preview and its exact branch URL have yet to be verified. |
| Next Image and cache | Source and local tests cover the HTTPS CDN host plus `/public/images/**`, query exclusion, and rejection of private paths. On deployment, `MEDIA_CDN_BASE_URL` must be available at build time for `remotePatterns`. The managed projection uses a tagged data cache with default 60-second revalidation. Withdrawal triggers route/tag revalidation and CloudFront invalidation for retired public keys. CloudFront can honor the published object's 300-second max-age within its configured TTL bounds. A hosted optimizer request for an imported image returned HTTP 200. Hosted cache hits and cross-instance revalidation remain pending. |

[Vercel deployment inspection](https://vercel.com/docs/rest-api/deployments/get-a-deployment-by-id-or-url) · [Vercel Node.js versions](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions) · [Vercel function regions](https://vercel.com/docs/functions/configuring-functions/region) · [Vercel function limits](https://vercel.com/docs/functions/limitations) · [Sharp platform compatibility](https://sharp.pixelplumbing.com/install/) · [Next.js data cache](https://nextjs.org/docs/15/app/guides/caching)

### Production environment inventory

The authenticated metadata listing returned 13 records. The checks inspected names, targets and types. The first audit verified that the flag was false and that the configured origin, two region records, bucket, CDN and distribution matched the audited topology. The follow-up found that the Production flag record was updated at 12:12:08 UTC and now reads enabled. Vercel applies project environment changes to future deployments. [Vercel environment scoping](https://vercel.com/docs/environment-variables)

| Names | Observed scope and type |
| --- | --- |
| `APP_URL`, `MEDIA_ENABLED`, `MEDIA_AWS_REGION`, `MEDIA_S3_BUCKET`, `MEDIA_CDN_BASE_URL`, `MEDIA_CLOUDFRONT_DISTRIBUTION_ID` | Production only, encrypted configuration. |
| `ADMIN_EMAIL` | Production only, encrypted configuration. |
| `ADMIN_PASSWORD_HASH`, `ADMIN_SESSION_SECRET` | Production only, sensitive. |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | Production only, sensitive. |
| `AWS_REGION` | Production only, encrypted configuration. Additional to the app's explicit `MEDIA_AWS_REGION`. |
| `GMAIL_PASS` | Production, Preview and Development, encrypted configuration. Legacy contact mail. |
| `MEDIA_AWS_ROLE_ARN`, `AWS_SESSION_TOKEN` | Absent. Optional for the selected long-lived IAM user credential path. |
| `MEDIA_MAX_UPLOAD_MB`, `MEDIA_MAX_INPUT_PIXELS`, `MEDIA_MAX_IMAGE_WIDTH`, `MEDIA_WEBP_QUALITY`, `MEDIA_CACHE_SECONDS` | Absent. Application defaults apply. |

### Required protected Preview

1. Use a dedicated `m01-media-preview` branch on the existing project. Build the candidate with the repository's Node.js `24.x` and Frankfurt `fra1` settings. Keep the 60-second admin function timeout and start with the verified 2048 MB sizing. Use the resulting artifact and function telemetry to record actual settings, duration and peak memory.
2. Keep Vercel Authentication Standard Protection and use the exact generated branch HTTPS origin for browser access, `APP_URL` and S3 CORS. The expected alias is `https://tuned-frames-git-m01-media-preview-kires-projects-3c47a967.vercel.app`. Verify the actual alias and anonymous authentication challenge on a protected disabled Preview before relying on it. Authorized testers should sign in on that same origin. Keep the branch hostname protected and restrict access to the authorized test accounts. [Generated branch URLs](https://vercel.com/docs/deployments/generated-urls) · [Vercel Authentication](https://vercel.com/docs/deployment-protection/methods-to-protect-deployments/vercel-authentication)
3. Before the test Preview is built, separate the existing shared `GMAIL_PASS` record so the Production mail credential is scoped to Production. Leave mail unconfigured for the media test, or use a distinct Preview credential if contact delivery is part of an authorized test. Recheck effective settings including branch overrides. [Preview variable precedence](https://vercel.com/docs/environment-variables#preview-environment-variables)
4. Configure the following variables for **Preview, branch `m01-media-preview` only**. Make the test CDN URL available at build time. Confirm the settings resolve to the test resources before building with the test flag enabled. Keep the Preview resources and variables scoped independently of Production.

| Preview names | Required configuration |
| --- | --- |
| `APP_URL` | Exact verified test branch HTTPS origin, with no trailing slash. |
| `MEDIA_ENABLED` | `true` for the authorized test build after protection and isolation checks. |
| `MEDIA_AWS_REGION` | `eu-central-1`. `AWS_REGION` is optional and should match if set. |
| `MEDIA_S3_BUCKET`, `MEDIA_CDN_BASE_URL`, `MEDIA_CLOUDFRONT_DISTRIBUTION_ID` | The isolated bucket, the test CloudFront HTTPS origin, and the new distribution ID from the provisioning commands below. |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY` | Sensitive variables from the dedicated test IAM user. Leave `MEDIA_AWS_ROLE_ARN` and `AWS_SESSION_TOKEN` unset for this key-based test. |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD_HASH`, `ADMIN_SESSION_SECRET` | Test administrator email, separate scrypt password hash, and independent secret of at least 32 bytes. Use `npm run media:password-hash` and save the hash and session secret as sensitive variables. |
| `MEDIA_MAX_UPLOAD_MB`, `MEDIA_MAX_INPUT_PIXELS`, `MEDIA_MAX_IMAGE_WIDTH`, `MEDIA_WEBP_QUALITY`, `MEDIA_CACHE_SECONDS` | Optional. Defaults are 20 MiB, 50 MP, 3200 px, 85 and 60 seconds. The upload body goes directly to S3 using the presigned POST. |

## Real integration tests and provisioning

**Pending an authorized test stack and Preview.** The previous read-only lookup in the Mofko media namespace found only the Production pair. Real signed POST, browser CORS and version exposure, S3 conditional writes and deletes, original and draft privacy, publish and gallery updates, replacement, withdrawal, invalidation, recovery, migration idempotency and hosted Sharp/optimizer tests remain pending. The Chromium and migration fixtures use a test server and fake credentials.

On the protected Preview, use photographs authorized for the test. Capture browser POST and version results, replay cleanup, public and private delivery, cache behavior, interrupted-write recovery and repeated migrations against the test bucket. Positive CDN results require a published test object. Record the deployment ID, duration and peak memory with presigned URLs and credentials excluded.

### Isolated AWS provisioning commands

**Prepared for an authorized operator run.** The commands assume the verified AWS account and region, with a unique test bucket, OAC, distribution and IAM user. They mirror the verified Production ownership, S3 encryption, retention and CloudFront cache settings. The test policy grants only the actions and prefixes used by M01. Use AWS CLI v2, `jq`, `openssl`, an operator AWS profile and the verified Preview branch origin from above. The working directory records identifiers as resources are created so the operator can identify partial resources if a command fails. [AWS CLI CloudFront distribution](https://docs.aws.amazon.com/cli/latest/reference/cloudfront/create-distribution.html) · [CloudFront OAC bucket policy](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/private-content-restricting-access-to-s3.html) · [S3 lifecycle configuration](https://docs.aws.amazon.com/AmazonS3/latest/userguide/intro-lifecycle-rules.html)

```bash
(
  set +x
  set -euo pipefail
  umask 077
  export AWS_PROFILE="${M01_AWS_PROFILE:?Set the authorized operator profile}"
  unset AWS_DEFAULT_PROFILE AWS_ACCESS_KEY_ID AWS_SECRET_ACCESS_KEY AWS_SESSION_TOKEN
  unset AWS_SECURITY_TOKEN AWS_ROLE_ARN AWS_WEB_IDENTITY_TOKEN_FILE AWS_ROLE_SESSION_NAME
  export AWS_IGNORE_CONFIGURED_ENDPOINT_URLS=true AWS_PAGER=''
  export AWS_DEFAULT_REGION=eu-central-1 AWS_REGION=eu-central-1

  preview_url="${M01_PREVIEW_URL:?Set the verified protected branch HTTPS origin}"
  [[ "$preview_url" =~ ^https://tuned-frames-git-m01-media-preview-[a-z0-9-]+\.vercel\.app$ ]]
  account=$(aws sts get-caller-identity --query Account --output text)
  [[ "$account" == 017875893323 ]]

  run_id="$(date -u +%Y%m%d%H%M%S)-$(openssl rand -hex 3)"
  bucket="mofko-frames-m01-test-$account-$run_id"
  iam_user="mofko-frames-m01-test-$run_id"
  work_dir=$(mktemp -d "${TMPDIR:-/tmp}/mofko-m01-test.XXXXXXXX")
  printf 'Tracking directory: %s\n' "$work_dir"
  printf '%s\n' "$bucket" > "$work_dir/bucket-name"
  printf '%s\n' "$iam_user" > "$work_dir/iam-user-name"

  aws s3api create-bucket --bucket "$bucket" --object-ownership BucketOwnerEnforced \
    --create-bucket-configuration "LocationConstraint=$AWS_REGION"
  aws s3api put-public-access-block --bucket "$bucket" --expected-bucket-owner "$account" \
    --public-access-block-configuration \
    BlockPublicAcls=true,IgnorePublicAcls=true,BlockPublicPolicy=true,RestrictPublicBuckets=true
  aws s3api put-bucket-encryption --bucket "$bucket" --expected-bucket-owner "$account" \
    --server-side-encryption-configuration \
    '{"Rules":[{"ApplyServerSideEncryptionByDefault":{"SSEAlgorithm":"AES256"},"BucketKeyEnabled":false,"BlockedEncryptionTypes":{"EncryptionType":["SSE-C"]}}]}'
  aws s3api put-bucket-versioning --bucket "$bucket" --expected-bucket-owner "$account" \
    --versioning-configuration Status=Enabled

  jq -n --arg origin "$preview_url" '{CORSRules:[{
    AllowedOrigins:[$origin], AllowedMethods:["POST"], AllowedHeaders:["*"],
    ExposeHeaders:["ETag","x-amz-version-id"], MaxAgeSeconds:3600
  }]}' > "$work_dir/cors.json"
  aws s3api put-bucket-cors --bucket "$bucket" --expected-bucket-owner "$account" \
    --cors-configuration "file://$work_dir/cors.json"

  cat > "$work_dir/lifecycle.json" <<'JSON'
{
  "Rules": [
    {"ID":"ExpireStaging","Status":"Enabled","Filter":{"Prefix":"staging/"},
      "Expiration":{"Days":2},"NoncurrentVersionExpiration":{"NoncurrentDays":2},
      "AbortIncompleteMultipartUpload":{"DaysAfterInitiation":1}},
    {"ID":"ExpireAuth","Status":"Enabled","Filter":{"Prefix":"private/auth/"},
      "Expiration":{"Days":2},"NoncurrentVersionExpiration":{"NoncurrentDays":2}},
    {"ID":"RetainPrivateVersions","Status":"Enabled","Filter":{"Prefix":"private/"},
      "NoncurrentVersionExpiration":{"NoncurrentDays":90}},
    {"ID":"RetainPublicVersions","Status":"Enabled","Filter":{"Prefix":"public/"},
      "NoncurrentVersionExpiration":{"NoncurrentDays":30}}
  ]
}
JSON
  aws s3api put-bucket-lifecycle-configuration --bucket "$bucket" \
    --expected-bucket-owner "$account" --lifecycle-configuration "file://$work_dir/lifecycle.json"

  oac=$(aws cloudfront create-origin-access-control --origin-access-control-config \
    "Name=$iam_user,SigningProtocol=sigv4,SigningBehavior=always,OriginAccessControlOriginType=s3" \
    --query OriginAccessControl.Id --output text)
  printf '%s\n' "$oac" > "$work_dir/oac-id"
  jq -n --arg bucket "$bucket" --arg region "$AWS_REGION" --arg oac "$oac" '{
    CallerReference:$bucket, Comment:("Mofko Frames M01 isolated test " + $bucket), Enabled:true,
    Origins:{Quantity:1,Items:[{
      Id:"test-s3", DomainName:($bucket + ".s3." + $region + ".amazonaws.com"),
      S3OriginConfig:{OriginAccessIdentity:""}, OriginAccessControlId:$oac
    }]},
    DefaultCacheBehavior:{
      TargetOriginId:"test-s3", ViewerProtocolPolicy:"redirect-to-https",
      AllowedMethods:{Quantity:2,Items:["HEAD","GET"],CachedMethods:{Quantity:2,Items:["HEAD","GET"]}},
      ForwardedValues:{QueryString:false,Cookies:{Forward:"none"},Headers:{Quantity:0},
        QueryStringCacheKeys:{Quantity:0}},
      MinTTL:0,DefaultTTL:3600,MaxTTL:86400,Compress:true
    },
    ViewerCertificate:{CloudFrontDefaultCertificate:true},
    HttpVersion:"http2", IsIPV6Enabled:true, PriceClass:"PriceClass_All"
  }' > "$work_dir/distribution-config.json"
  aws cloudfront create-distribution --distribution-config "file://$work_dir/distribution-config.json" \
    --query 'Distribution.{Id:Id,DomainName:DomainName,ARN:ARN}' --output json \
    > "$work_dir/distribution.json"
  distribution_id=$(jq -er '.Id' "$work_dir/distribution.json")
  distribution_arn=$(jq -er '.ARN' "$work_dir/distribution.json")
  cdn_url="https://$(jq -er '.DomainName' "$work_dir/distribution.json")"
  bucket_arn="arn:aws:s3:::$bucket"

  jq -n --arg bucket "$bucket_arn" --arg distribution "$distribution_arn" '{
    Version:"2012-10-17", Statement:[
      {Sid:"OnlyTestCloudFrontPublishedImages",Effect:"Allow",
        Principal:{Service:"cloudfront.amazonaws.com"},Action:"s3:GetObject",
        Resource:($bucket + "/public/images/*"),Condition:{StringEquals:{"AWS:SourceArn":$distribution}}},
      {Sid:"DenyInsecureTransport",Effect:"Deny",Principal:"*",Action:"s3:*",
        Resource:[$bucket,($bucket + "/*")],
        Condition:{Bool:{"aws:SecureTransport":"false","aws:PrincipalIsAWSService":"false"}}}
    ]
  }' > "$work_dir/bucket-policy.json"
  aws s3api put-bucket-policy --bucket "$bucket" --expected-bucket-owner "$account" \
    --policy "file://$work_dir/bucket-policy.json"

  jq -n --arg bucket "$bucket_arn" --arg distribution "$distribution_arn" '
    def keys_for($prefixes): $prefixes | map($bucket + "/" + . + "/*");
    {
      Version:"2012-10-17", Statement:[
        {Effect:"Allow",Action:"s3:ListBucket",Resource:$bucket},
        {Effect:"Allow",Action:["s3:GetObject","s3:PutObject"],Resource:keys_for([
          "private/originals","private/masters","private/manifests","private/auth","staging/uploads","public/images"
        ])},
        {Effect:"Allow",Action:"s3:GetObjectVersion",Resource:keys_for(["staging/uploads"])},
        {Effect:"Allow",Action:"s3:DeleteObject",Resource:keys_for([
          "private/originals","private/masters","public/images"
        ])},
        {Effect:"Allow",Action:"cloudfront:CreateInvalidation",Resource:$distribution}
      ]
    }' > "$work_dir/iam-policy.json"
  aws iam create-user --user-name "$iam_user" --query User.Arn --output text > "$work_dir/iam-user-arn"
  aws iam put-user-policy --user-name "$iam_user" --policy-name MofkoFramesM01TestMedia \
    --policy-document "file://$work_dir/iam-policy.json"

  aws cloudfront wait distribution-deployed --id "$distribution_id"
  aws s3api get-bucket-policy-status --bucket "$bucket" --expected-bucket-owner "$account" \
    --query PolicyStatus.IsPublic --output json | jq -e '. == false' > /dev/null
  aws iam create-access-key --user-name "$iam_user" \
    --query 'AccessKey.{AccessKeyId:AccessKeyId,SecretAccessKey:SecretAccessKey}' --output json \
    > "$work_dir/preview-credentials.json"
  printf 'MEDIA_S3_BUCKET=%s\nMEDIA_CDN_BASE_URL=%s\nMEDIA_CLOUDFRONT_DISTRIBUTION_ID=%s\n' \
    "$bucket" "$cdn_url" "$distribution_id"
  printf 'Credential file for sensitive Preview variables: %s\n' "$work_dir/preview-credentials.json"
)
```

Transfer the key pair from the private file to the Preview secret store. Remove the local credential file after transfer and retain the test resource identifiers. Before running the workflow, verify test `ListBucket` and test invalidation scope, access denial against Production resources, HTTPS-only CDN delivery, and CORS for the exact Preview origin. Use authorized test data to verify public CDN delivery and private/direct S3 denial.

Offline verification passed Bash syntax, 15 mocked AWS CLI calls, request shape checks, rejection of a Production origin or a different AWS account, and the isolated resource and credential-file checks. AWS service-side acceptance remains part of the authorized test run.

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

## Disabled Production release and recovery

**PASS for the 09:40 UTC disabled M01 baseline.** On `dpl_Fymk6tqrh3cdszYPo6ygKEWcofcU`, the canonical homepage and `/albums/Localy-Hated` and `/albums/Car-Meet-Prilep` each returned HTTP 200. `/admin` and `/admin/login` returned HTTP 200 with the disabled message and `Cache-Control` containing `no-store`. The unauthenticated `GET /api/admin/settings` returned HTTP 503 with the exact disabled guard, `Cache-Control` containing `no-store`, and no session cookie. The guard precedes storage and auth configuration. The public media reads select the legacy assets in this mode.

### Production incident at 12:12 UTC

- The apex domain redirects to the canonical `www` host. Its homepage returns HTTP 500 with digest `1589040304`, matching the reported uninitialized-library error. In enabled mode, public rendering requires the S3 manifest. The audited Production manifest prefix still has zero current objects.
- `/admin` returns the Studio unavailable screen and `/api/admin/settings` returns HTTP 503 with the same administrator configuration error. Both pass the feature guard and fail administrator configuration validation before login. The message does not identify which field failed. The audit inspected metadata and left sensitive values unread.
- The recorded disabled recovery target is READY deployment `dpl_Fymk6tqrh3cdszYPo6ygKEWcofcU`. An instant rollback restores its prior environment snapshot and pauses automatic Production domain assignment. The owner selected the enabled recovery path below. [Vercel instant rollback](https://vercel.com/docs/instant-rollback) · [Vercel environment scoping](https://vercel.com/docs/environment-variables)

### Enabled release candidate

- The owner authorized the Production import with `MEDIA_ENABLED=true`. The [existing migration](M01-MEDIA-MIGRATION.md#owner-run-production-activation) ran from an isolated checkout without local dotenv files, using the verified AWS operator profile. The target account, region, bucket versioning, empty prefixes and approved inventory were checked before the first write.
- The fresh filesystem-only dry run found 15 distinct originals, 127041046 bytes, two legacy gallery routes and ten Selected Work positions. Its fingerprint is `3aa96d7b823cecbec3f27f90d2c4772cc17667050bf44dab583fb423eebeb3d6`. Node.js 24 and Sharp processed all 15 originals through the application pipeline. The slowest local image took 2172 ms.
- The importer now creates its first manifest with a prepared migration journal in the same conditional write. The public renderer can therefore wait for the full import from the first manifest version. The loopback S3 suite passed initialization, interrupted import, retry and idempotent rerun, including the first-version regression assertion.
- The first Production run returned `Request aborted` after 14 checkpoints and released its lease. The retry matched the stored fingerprint and completed the same import. The committed manifest is revision 1. S3 now contains 15 original objects, 30 private master and thumbnail objects, and 15 public image objects.
- The enabled live deployment returned HTTP 200 for the homepage, Portfolio, Albums, both original gallery routes, About and the sitemap. All 15 CDN images returned HTTP 200 as WebP. The Next Image optimizer returned HTTP 200 for a representative imported photo. A real private original returned HTTP 403 through CloudFront and a direct anonymous request for a public image through S3 returned HTTP 403.
- The Production `APP_URL` matches the canonical HTTPS origin, and `ADMIN_EMAIL` passes the app's format check. `ADMIN_PASSWORD_HASH` and `ADMIN_SESSION_SECRET` are write-only. For the enabled candidate, verify a known administrator password using the existing scrypt hash helper, and store the hash as a single unquoted line. The session secret must contain at least 32 bytes. Credential updates require an authorized new deployment to reach Studio. [Vercel environment variables](https://vercel.com/docs/environment-variables)
- The repository declares Node.js `24.x` and Vercel region `fra1`. The enabled Production-mode Next.js build passed on Node.js 24.22.0 after a clean offline dependency install from lockfile-verified tarballs. Type checking and lint completed with the existing hooks warning. Verify the generated hosted artifact, 60-second timeout, memory allocation and protected Preview workflows before treating the enabled release as certified. [Vercel runtime override](https://vercel.com/docs/functions/runtimes/node-js/node-js-versions) · [Vercel region configuration](https://vercel.com/docs/functions/configuring-functions/region)

## Outstanding checks before enabled media

- Resolve the Studio credentials. The latest live check still returned the administrator settings error and HTTP 503 from the Studio API. Any Vercel credential change affects future deployments. Separating the shared `GMAIL_PASS` record and creating the isolated AWS and protected Vercel pair also require authorization.
- Run the signed upload, private/public delivery, publishing, cache, migration and recovery workflow on the isolated Preview. Record the deployed runtime, function region and resource settings, and measured Sharp duration and peak memory.
- Confirm the effective Production credential principal through an authorized runtime check. Verify the upgraded contact mail in the hosted candidate and review the remaining build-tool dependency findings.

The owner subsequently authorized final execution. The [final production report](M01-FINAL-PRODUCTION-REPORT.md) records how these checks were resolved.
