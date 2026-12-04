# Complete PrintAgent technical and on-page SEO

## User-facing changes
- Set the requested homepage title, description, canonical URL, Open Graph/Twitter preview, and SoftwareApplication structured data for the requested domain.
- Keep `/dashboard`, `/login`, and `/s/:shopCode` out of search indexes; add the requested crawler rules and homepage sitemap.
- Preserve the current page design and ordering workflows; confirm homepage heading and image/icon accessibility.

## Technical details
- Use TanStack route `head()` metadata because this project has no `index.html`; retain `<html lang="en">` in the existing root shell.
- Add metadata to the root page route and `robots` metadata to the three restricted routes. Add static `public/robots.txt` directives and `public/sitemap.xml` with only the requested homepage URL.
- Use a 1200×630 share image based on the existing homepage view; do not add visible UI content.

## Validation
- Check rendered head tags on each route, crawler files, homepage heading count, and image/icon alternatives.
- Run the existing tests and review the preview build diagnostics.