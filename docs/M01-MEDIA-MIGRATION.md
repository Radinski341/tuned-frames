# M01 media migration and recovery

The importer reads the existing filesystem gallery discovery, Selected Work sequence, covers and website assignments. A SHA-256 inventory identifies duplicate source bytes. Stable IDs and immutable destinations allow interrupted imports to resume. The migration commits the initial website assignments only when all assets are ready. A completed rerun reports prior imports and preserves administrator edits.

The Production import is complete and the canonical site uses the managed library. The [final production report](M01-FINAL-PRODUCTION-REPORT.md) records the 15 imported photographs, idempotent retry, current deployment and rollback baseline.

## Dry run

```bash
npm ci
npm run --silent media:migrate -- --dry-run > /tmp/mofko-m01-inventory.json
```

Review the hashes, dimensions, order, exact gallery routes, and assigned images. This checkout has 15 original inputs and two galleries. The local photographs, responsive WebP files, social cards and branding stay in the repository. The Localy Hated lightbox retains its existing public sidecar display fields.

## Isolated verification

```bash
npm run test:media
```

The test servers emulate versioned S3, presigned POST form constraints, conditional writes and invalidation requests. For real AWS verification, use a separately authorized bucket and distribution with the app permissions and matching CORS. Keep the test application credentials scoped to those resources. Run a dry run, apply using that bucket as the explicit target, repeat, and verify CORS, current and previous versions, direct S3 denial, the CDN and browser flows.

## Owner-run production activation

1. Verify the AWS resources and credentials using the AWS setup guide. Check Node.js 24, the function duration, and the planned host region. Store the media and administrator settings in the existing hosting project under Settings → Environment Variables. Keep the flag false through the initial rollout.
2. Run the dry run and review the two routes, 10 Selected Work images, covers and About assignment. Apply only after approval. Use a configured least-privilege AWS CLI profile for the dedicated policy. OIDC for the hosted app can remain configured there.

   ```bash
   MEDIA_AWS_ROLE_ARN= \
   MEDIA_AWS_REGION=eu-central-1 \
   MEDIA_S3_BUCKET=mofko-frames-prod-media-017875893323 \
   MEDIA_CDN_BASE_URL=https://d1z0elbvtrm88.cloudfront.net \
   MEDIA_CLOUDFRONT_DISTRIBUTION_ID=E2UB7SAIP93FYD \
   npm run --silent media:migrate -- --apply --expected-bucket mofko-frames-prod-media-017875893323
   ```

   If the process is interrupted, run the same command with the same checkout and media configuration. Review the report and verify that the expected originals, masters and published objects are present. Verify unsigned direct S3 and private CDN access are denied.
3. In Vercel, set `MEDIA_ENABLED=true` for the Production environment. Use the existing project’s Deployments view to redeploy this approved revision with the new setting. With the production domain on that deployment, verify the existing routes, metadata, photos, and lightbox. Sign in, verify the library and assignments, and check a representative media workflow using an approved photograph. Subsequent content publishes use Studio and require no deployment.

## Rollback and version recovery

For immediate recovery, use Vercel Instant Rollback with the verified disabled deployment `dpl_Fymk6tqrh3cdszYPo6ygKEWcofcU`. Set `MEDIA_ENABLED=false` for subsequent Production builds. The existing public components read the tracked local assets again. Keep the versioned S3 objects available for investigation. Previously published external URLs and existing local static asset URLs can remain reachable under their respective cache or hosting policies.

For a manifest repair, freeze Studio writes, let in-flight requests finish, and use an authorized AWS operator identity. Reconcile pending cleanup before restoring any existing key. Store backups in a private local directory. List versions and download the latest and a candidate without deleting versions.

```bash
umask 077
export BUCKET=mofko-frames-prod-media-017875893323
export MANIFEST_KEY=private/manifests/library.json
aws s3api list-object-versions --bucket "$BUCKET" --prefix "$MANIFEST_KEY"
aws s3api get-object --bucket "$BUCKET" --key "$MANIFEST_KEY" current-library.json
aws s3api get-object --bucket "$BUCKET" --key "$MANIFEST_KEY" \
  --version-id "$RESTORE_VERSION" candidate-library.json
```

If a referenced current image is missing, choose a verified source version and supply its original content metadata. These commands create a new current version of an absent object.

```bash
aws s3api get-object --bucket "$BUCKET" --key "$OBJECT_KEY" \
  --version-id "$OBJECT_VERSION" recovered-image
aws s3api put-object --bucket "$BUCKET" --key "$OBJECT_KEY" \
  --if-none-match '*' --body recovered-image \
  --content-type "$OBJECT_CONTENT_TYPE" --cache-control "$OBJECT_CACHE_CONTROL" \
  --metadata "sha256=$(sha256sum recovered-image | cut -d ' ' -f 1)"
```

Review the candidate journal and every referenced image. Recover missing current objects from known S3 versions and keep their original content types, cache controls and checksum metadata. Reconcile any pending operations with the objects present. Use a revision higher than the latest known revision and refresh `updatedAt`. Validate before writing. Copy the ETag returned by the current-object read, including its quotes, and use it to prevent an accidental overwrite.

```bash
node --conditions=react-server --import tsx -e \
  'require("./lib/media/manifest.ts").validateManifest(JSON.parse(require("node:fs").readFileSync(process.argv[1], "utf8")))' \
  candidate-library.json
aws s3api put-object --bucket "$BUCKET" --key "$MANIFEST_KEY" \
  --content-type application/json --cache-control 'private, no-store' \
  --if-match "$CURRENT_ETAG" --body candidate-library.json
```

If the manifest is currently absent, verify that state and use `--if-none-match '*'` in place of `--if-match`. After restoring, verify the public and admin views on a fresh deployment or wait for cached data to revalidate. Resume writes after checking the restored revision and assignments. [S3 version retrieval](https://docs.aws.amazon.com/AmazonS3/latest/userguide/RetrievingObjectVersions.html)
