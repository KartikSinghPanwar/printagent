# Implementation roadmap

- [x] Build the customer order flow, PDF preparation, page-range and pricing rules.
- [x] Use account-only shopkeeper sign-in; no additional profile data is needed.
- [x] Add the protected live shop queue, realtime updates, order actions, and daily completed summary.
- [x] Verify routes, business-rule tests, browser layout, and build diagnostics.
  - 6 tests pass (print-order, app-routing, shop-status).
  - Mobile browser pass on `/login`, `/s/demo1234`, `/dashboard`: correct headings, no console or page errors, no failed requests.
  - Uploaded a 3-page PDF and checked live prices: ₹6.00 → ₹30.00 (color) → ₹90.00 (3 copies) → ₹60.00 (pages 1-2) → ₹18.00 (B&W duplex); invalid range shows "Choose page numbers from 1 to 3."
  - Not checked: the shopkeeper queue while signed in, and the final order submit (it would write a real job to the live database).
- [ ] Connect the user's existing Supabase project in Project Settings → General → External Supabase. The app already reads the live database (demo shop `demo1234`, one job), but Lovable's own security checks report "Supabase is not configured", so they cannot see it.
- [ ] Restrict who can read `print_jobs`: the publishable key alone returns every job in every shop (HTTP 200 with rows), including file paths. The `print-files` bucket itself is private (public read returns HTTP 400).
  - Fix written and validated: `/mnt/documents/lock-down-print-orders.sql`. Run it in the Supabase SQL Editor. I cannot apply it from here — this project has no Lovable Cloud backend and no secret key, so `lovable supabase query` refuses.
  - Validated on a throwaway PostgreSQL 17 cluster with the same tables, roles and `auth.uid()`: before the fix an anonymous visitor read 2 of 2 orders; after it, 0. Anonymous customers can still place orders, each owner sees only their own shop's jobs (rival file invisible, stranger sees 0), owners can update status, and the shop lookup still works.
