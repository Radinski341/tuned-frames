# M01 Studio guide

Open [Production Studio](https://www.mofkoframes.com/admin/login) and use the single configured administrator account. Sessions last up to eight hours. **Sign out** revokes the active session. An operator can revoke all sessions by rotating the session secret and deploying the configuration.

## Media

- Open **Media** and use **Upload photos**, **Upload folder**, or drop files over the library. Upload accepts still JPEG, PNG and WebP within 40 MB and 50 MP at the default settings. A browser folder selection imports nested logical folders. Upload bytes go directly to S3. Studio shows per-file transfers and processing stages.
- New photographs carry a **Draft** badge. Published photos carry a **Published** badge. Filter by status and choose **Select all** to select all matching photos across pages. **Publish drafts** applies to the selected drafts. Alternative text is optional. While editing details, use **Save details** or **Discard** to return to the photo actions. The full-screen preview shows the optimized private master. **Download original** opens a private signed download with a one-minute authorization.
- Use the folder controls to create, rename and nest folders. Move photos using the details panel or multi-select controls. Empty folders can be deleted after confirmation. The library supports filtering by folder, gallery, status, orientation and date. **Gallery order** follows the selected gallery.
- **Replace photograph** keeps its existing gallery and website assignments. If the photo is published, Studio switches the public revision after processing the replacement.
- Unpublishing or archiving a photo shows the affected public galleries and website sections. A replacement is required for the shared About portrait. Gallery covers move to the first remaining photo when withdrawn. Restoring an archived photo returns it to draft. Deletion removes the record and hides current stored objects with S3 delete markers.

## Galleries and website

Use **Galleries** to create a route and select photographs. Choose a cover, reorder photos by dragging or using the move buttons, and choose a visibility and publication state. Listed published galleries are eligible for assigned indexes. Unlisted published galleries work by direct link. A published empty gallery uses the public empty state.

Use **Manage categories** on the Galleries screen to create, rename, or delete reusable portfolio categories. Save or discard gallery changes before opening it. In a gallery editor, select one or more category checkboxes and save the gallery; leaving them unchecked keeps it under **All work** only. Categories appear alphabetically on the public portfolio when assigned to listed, published collections in that index. Renaming preserves category links. Deleting a category asks for confirmation and removes its assignments without deleting galleries or photographs. Existing keyword tags are retained internally but no longer create public filters.


Use **Website** to set Selected Work order, assign the Signature Project, choose the Automotive tile and shared About portrait, and manage portfolio and album index order. Save assignments after reviewing the previews. The homepage heading and service copy are controlled by the existing page design.

## Recovery

Retry failed transfers in the upload list. If processing was interrupted, use **Settings → Pending operations** to retry the pinned upload, resume a publication change, or discard an uncommitted operation. If AWS or the host interrupts a request, the processing lease can take up to two minutes to expire. An expired staged upload needs a fresh transfer. S3 lifecycle expires temporary copies and their older versions. A successful edit may report pending cleanup. Retry from Settings until the record clears. If a retired key holds a different version, an operator needs to review it before cleanup resumes.

Managed storage on the dashboard counts referenced current originals, masters, thumbnails and published copies. AWS billable storage also includes previous versions, staging and other objects. Public changes invalidate application data and request CDN invalidation for obsolete objects. Public image URLs may remain cached in browsers or the Next.js optimizer until their cache entries expire.
