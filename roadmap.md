# Implementation roadmap

- [x] Build the customer order flow, PDF preparation, page-range and pricing rules.
- [x] Use account-only shopkeeper sign-in; no additional profile data is needed.
- [x] Add the protected live shop queue, realtime updates, order actions, and daily completed summary.
- [x] Verify routes, business-rule tests, browser layout, and build diagnostics.
  - 8 tests pass across print-order rules, app routing, and shop status.
  - Browser confirmed `/dashboard` redirects signed-out visitors to `/login`; `/s/demo1234` shows the 15-minute timer and has no horizontal overflow at 951px or 390px.
  - Multi-file browser flow passed with a two-page PDF plus image, encrypted-PDF isolation, reordering, custom pages 2-3, B&W duplex total ₹6.00, merged 3-page file, receipt, and repeat-order reset. Upload and insert were intercepted so no live order was written.
  - Dashboard Realtime subscription, pending-order chime, and Approve/Cancel/Retry actions are present in code. Logged-in `/login` redirect and live queue actions remain unverified because Lovable cannot mint a session for this user-managed Supabase project.
- [x] Connect the user's existing Supabase project in Project Settings → General → External Supabase (`print-pro`).
- [ ] Restrict who can read `print_jobs`: the publishable key alone returns every job in every shop (HTTP 200 with rows), including file paths. The `print-files` bucket itself is private (public read returns HTTP 400). The validated SQL was not applied because the user requested leaving RLS unchanged.
  - Fix written and validated: `/mnt/documents/lock-down-print-orders.sql`. Run it in the Supabase SQL Editor. I cannot apply it from here — this project has no Lovable Cloud backend and no secret key, so `lovable supabase query` refuses.
  - Validated on a throwaway PostgreSQL 17 cluster with the same tables, roles and `auth.uid()`: before the fix an anonymous visitor read 2 of 2 orders; after it, 0. Anonymous customers can still place orders, each owner sees only their own shop's jobs (rival file invisible, stranger sees 0), owners can update status, and the shop lookup still works.
