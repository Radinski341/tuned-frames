# Existing website audit

## Application and public routes

Next.js 15.1.11 App Router serves React 19 pages in the photographer route group. The root layout loads Geist, Tailwind, next-themes and the view-transition wrapper. The public layout provides navigation, footer and Vercel Analytics. npm manages dependencies through the existing lockfile. The route inventory is `/`, `/portfolio`, `/albums`, `/albums/[slug]`, `/about`, `/gear`, `/contact` and a custom 404.

The server gallery scans `public/albums` and `public/events`, sorts files by name, derives titles and tags from folder names, reads dimensions and optional JSON sidecars, and sets the first image as the cover. The portfolio filters by generated tags. Album galleries use Next Image and open a viewer with swipe, keyboard, zoom and EXIF. The routes revalidate hourly. The checkout contains two album folders and no event folder. The existing scanner can generate event detail links, but the router lacked an event page.

The photography form posts to `/api/photography-contact` through React Hook Form and Zod. The API uses Gmail SMTP via Nodemailer with an environment-provided credential, input validation and in-memory rate limiting. The honeypot check came after a schema that rejected nonempty values. The form also treated an HTTP 200 with failed delivery as success. The separate `/api/contact` route handles a legacy integration. The public email and Instagram profile are present in the code. YouTube links lead to the platform homepage. No journal page, video file or YouTube embed was found.

## Design and performance baseline

The live site shows a light default theme, a sticky header and a viewport-height photo hero. Mobile uses a dropdown and stacked service cards. Desktop has wider grids with rounded cards, shadows and smaller headings. The hero requests a priority image over the full viewport and the home carousel can appear empty before its images load. Server gallery summaries read entire originals for dimensions even when they only show covers. Portfolio and album components hydrate interactive galleries. The live baseline screenshots are under `screenshots/`.

Titles and page copy still used Tuned Frames, and canonical URLs and JSON-LD pointed to getlynk.co. The About illustration pointed to a missing file. The static web manifest lacked a name. Existing favicons predate the supplied logo. The case-sensitive `public/Logo.svg` and `public/about-me-selica.jpg` were present as user additions. Two legacy PNG logo deletions were already in the working tree. See the media report for dimensions and preservation checks.
