# Mofko Frames

A photography and filmmaking portfolio for Mofko, based in North Macedonia and Bulgaria and working worldwide.

[Live website](https://www.mofkoframes.com/)

## Local development

```bash
npm ci
npm run dev
```

Open `http://localhost:3000`. To review a production build locally, use `npm run build` followed by `npm run start`.

The inquiry form uses the existing Gmail SMTP integration. Set `GMAIL_PASS` in the local environment to enable delivery. Without it, the form shows an email fallback. Keep the credential out of version control.

## Add an album

1. Create a folder under `public/albums/` or `public/events/`.
2. Add image files. The first image by filename is the cover.
3. Optionally add a JSON sidecar with the same basename as an image for EXIF or location details.

Collections are discovered automatically and linked from the portfolio. Existing folder names remain part of the public URLs. The homepage selection is curated in [featured.ts](lib/photography/featured.ts).

See the [redesign delivery notes](docs/redesign/07-final-delivery.md) for routes, browser checks, and screenshots.

## Media management

M01 adds a private Studio at `/admin`. The existing filesystem photography setup runs by default. To enable S3-backed media, follow the operator setup and migration guides.

- [Implementation plan and asset inventory](docs/M01-MEDIA-MANAGEMENT-PLAN.md)
- [AWS and hosting setup](docs/M01-AWS-SETUP.md)
- [Studio user guide](docs/M01-ADMIN-GUIDE.md)
- [Migration, activation and recovery](docs/M01-MEDIA-MIGRATION.md)
- [Implementation and verification report](docs/M01-IMPLEMENTATION-REPORT.md)

```bash
npm run lint
npm run typecheck
npm run test:media
MEDIA_ENABLED=false npm run build
npm run media:migrate -- --dry-run
```
