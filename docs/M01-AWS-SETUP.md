# M01 AWS and hosting setup

Mofko Frames uses Next.js route handlers and server components on Vercel Node.js 24. S3 holds the original, optimized master, thumbnail, manifest, session and upload intent data. CloudFront serves the published WebP revisions. Sharp runs in explicit requests with a 60-second route limit and one leased image-processing job across instances.

## Provisioned production resources

| Setting | Value |
| --- | --- |
| `APP_URL` | `https://www.mofkoframes.com` |
| `MEDIA_AWS_REGION` | `eu-central-1` |
| `MEDIA_S3_BUCKET` | `mofko-frames-prod-media-017875893323` |
| `MEDIA_CDN_BASE_URL` | `https://d1z0elbvtrm88.cloudfront.net` |
| `MEDIA_CLOUDFRONT_DISTRIBUTION_ID` | `E2UB7SAIP93FYD` |
| Origin access control | `E1M47UCMIN3XHB` |
| Dedicated fallback IAM user | `mofko-frames-prod-media-app` |
| Provisioned app policy | `arn:aws:iam::017875893323:policy/MofkoFramesProductionMediaPolicy` |

The supplied setup showed all four public-access blocks, Bucket Owner Enforced ownership, SSE-S3 encryption, enabled versioning and a deployed distribution. The owner observed HTTP 200 on a public CDN object, HTTP 403 for a private object via the CDN, and HTTP 403 for unsigned direct S3. Before activation, use the authorized operator identity to verify the effective production settings and the default IAM policy version.

```bash
export AWS_REGION=eu-central-1
export BUCKET=mofko-frames-prod-media-017875893323
export DISTRIBUTION=E2UB7SAIP93FYD
aws s3api get-public-access-block --bucket "$BUCKET"
aws s3api get-bucket-ownership-controls --bucket "$BUCKET"
aws s3api get-bucket-policy --bucket "$BUCKET"
aws s3api get-bucket-versioning --bucket "$BUCKET"
aws s3api get-bucket-encryption --bucket "$BUCKET"
aws s3api get-bucket-cors --bucket "$BUCKET"
aws s3api get-bucket-lifecycle-configuration --bucket "$BUCKET"
aws cloudfront get-distribution --id "$DISTRIBUTION" --query 'Distribution.[Status,DomainName,DistributionConfig.Origins]'
```

CloudFront should use the regional S3 REST origin with OAC and SigV4 signing. The bucket policy should grant the CloudFront service principal only `s3:GetObject` on `public/images/*`, with the exact source distribution ARN. Restrict browser CORS to intended web origins with POST, the needed request headers, and exposed `ETag` and `x-amz-version-id`. The latter is necessary for version-pinned completion. Keep review deployments on a separate bucket and distribution. Set their exact `APP_URL` and CORS origin.

The setup files specify two-day expiration for staging and auth records. Previous private versions expire after 90 days under the broad private rule, with an earlier two-day rule for auth. Previous published versions expire after 30 days. Confirm effective retention before planning recovery. [S3 lifecycle documentation](https://docs.aws.amazon.com/AmazonS3/latest/userguide/object-lifecycle-mgmt.html)

## App permissions

| Scope | Required actions |
| --- | --- |
| Dedicated bucket ARN | `s3:ListBucket` for missing-object responses |
| `private/originals/*`, `private/masters/*`, `private/manifests/*`, `private/auth/*`, `staging/uploads/*`, `public/images/*` | `s3:GetObject`, `s3:PutObject` |
| `staging/uploads/*` | `s3:GetObjectVersion` for versioned HEAD and GET |
| `private/originals/*`, `private/masters/*`, `public/images/*` | `s3:DeleteObject` for conditional current-object cleanup |
| Dedicated CloudFront distribution ARN | `cloudfront:CreateInvalidation` |

Bucket administration, IAM administration and `s3:DeleteObjectVersion` are operator permissions. Cleanup pins the observed version ID and ETag in the journal before the first delete of an immutable revision. Each attempt checks that pin and sends one `DeleteObject` request with `If-Match` on the ETag. S3 atomically compares the ETag and creates a delete marker. The version ID is a separate application check. Application writers never reuse retired revision keys. Freeze and drain Studio writes before any operator restoration to an existing key. Staged POSTs can replay to the same key, so S3 lifecycle expires all staging objects and their old versions. [S3 conditional deletes](https://docs.aws.amazon.com/AmazonS3/latest/userguide/conditional-deletes.html)

On Vercel, configure an IAM OIDC trust policy scoped to the exact team, project and deployment environment. Attach the scoped application permissions and set `MEDIA_AWS_ROLE_ARN`. For key-based setup, leave the role unset and provision `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY` from the dedicated account in hosting secrets. The AWS SDK also supports session tokens, local named profiles and instance or container roles through its provider chain. Use standard AWS credentials for terminal migration. [Vercel AWS federation](https://vercel.com/docs/oidc/aws)

## Application environment

Copy `.env.example` to an ignored `.env.local` for development. Keep the provider credentials, password hash and session secret in the hosting secret store for deployed environments.

```bash
npm ci
npm run media:password-hash
openssl rand -hex 32
```

Set `ADMIN_EMAIL`, `ADMIN_PASSWORD_HASH`, and `ADMIN_SESSION_SECRET`. The hash command prompts without echo. Use the resulting hash between quotes in a local dotenv file. `APP_URL` is the exact origin without a trailing slash. Production requires HTTPS and issues Secure, HTTP-only, host-only cookies. Use localhost HTTP with `npm run dev` for local work. `MEDIA_ENABLED` defaults to false. The remaining `MEDIA_MAX_*`, `MEDIA_WEBP_QUALITY` and `MEDIA_CACHE_SECONDS` settings in `.env.example` control processing and data caching.

Use `npm run test:media` to exercise local fixture servers and Chromium. Install a Playwright Chromium with `npx playwright install chromium` or set `MEDIA_TEST_CHROME` to a system Chromium path. The fixture accepts loopback connections and fake credentials. See the migration guide for production activation and rollback.
