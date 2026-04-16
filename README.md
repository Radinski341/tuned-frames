# Tuned Frames
<img width="1917" height="989" alt="Screenshot from 2026-02-19 12-24-43" src="https://github.com/user-attachments/assets/c9c2e7a0-da78-4e2c-93b9-8f2a9110706b" />

**Live site:** [https://www.tunedframes.com/](https://www.tunedframes.com/)

A high-performance photography portfolio platform crafted for **Andrej Pechinski**.

Tuned Frames is more than a gallery website. It is a production-ready digital studio designed to present automotive and portrait work with cinematic impact, while keeping content operations simple enough for fast publishing.

## Project Vision

This project is built to match how a professional photographer actually works:

- Visual-first storytelling with large, immersive image surfaces
- Fast loading and responsive behavior across desktop and mobile
- Clean brand presentation for client trust and premium positioning
- A practical content pipeline where new work can be published by adding folders/images

## Experience Highlights

- Cinematic hero sections and strong editorial layout rhythm
- Dynamic portfolio filters generated from gallery tags
- Masonry gallery grids with interactive lightbox viewing
- Keyboard, swipe, drag, and zoom support in gallery lightbox
- Optional EXIF metadata display for technically minded viewers
- Light and dark theme support
- Mobile-first navigation with polished desktop behavior
- SEO-oriented metadata and structured data (JSON-LD)

## Architecture

Tuned Frames is built with modern App Router patterns and a clear separation between presentation, content logic, and API handling.

- **Framework:** Next.js 15 (App Router)
- **UI:** React 19 + Tailwind CSS
- **Motion:** Framer Motion
- **Forms/Validation:** React Hook Form + Zod
- **Email delivery:** Nodemailer (SMTP)
- **Analytics:** Vercel Analytics

### Notable Implementation Details

- Gallery data is generated from the filesystem (`public/albums`, `public/events`)
- Image dimensions are parsed server-side (JPG/PNG/WEBP/SVG) for stable rendering
- Lightweight blurred placeholders are generated per image
- Slugs/titles/tags are derived automatically for scalable portfolio growth
- Portfolio pages use ISR-style revalidation (`revalidate = 3600`)
- Contact API includes schema validation, honeypot handling, and in-memory rate limiting

## Content Workflow (Photographer-Friendly)

Publishing new work is straightforward:

1. Add a new folder under `public/albums/<collection-name>` (or `public/events/<collection-name>`)
2. Drop images into that folder
3. (Optional) Add `image-name.json` next to any image for EXIF/meta fields
4. The collection appears automatically in portfolio and gallery routes

This keeps the system flexible without requiring CMS overhead.

## Project Structure

```txt
app/
  (photographer)/
    page.tsx                # Home
    about/page.tsx          # About Andrej / services
    portfolio/page.tsx      # Filterable portfolio hub
    albums/page.tsx         # Album listing
    albums/[slug]/page.tsx  # Individual album gallery
    gear/page.tsx           # Gear and production toolkit
    contact/page.tsx        # Lead capture experience
  api/photography-contact/route.ts  # Inquiry endpoint

components/photography/
  nav.tsx
  footer.tsx
  portfolio-grid.tsx
  gallery-grid.tsx
  lightbox.tsx
  signature-carousel.tsx
  responsive-image.tsx
  contact-form.tsx

lib/photography/
  gallery.ts                # Filesystem-driven gallery engine
  contact.ts                # Shared request schema
  format.ts                 # Slug/title/placeholder helpers

public/
  albums/
  events/
  logo assets + brand media
```

## Local Development

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## Environment Variables

Create `.env` and set:

```bash
GMAIL_PASS=your_app_password
```

Used by `app/api/photography-contact/route.ts` for SMTP authentication.

## Why This Project Feels Professional

- The design system supports Andrej’s visual identity instead of using a generic template feel
- The codebase prioritizes performance, accessibility, and maintainability
- The gallery pipeline is built for real creative output, not static demo content
- The platform balances artistic presentation with practical business outcomes (inquiries, trust, discoverability)

---

If you are a client, collaborator, or brand partner, visit **[tunedframes.com](https://www.tunedframes.com/)** to explore the latest work and start a project.
