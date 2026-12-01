# Shop Print Ordering App

## What to build
- Replace the template home with signed-in routing and add public `/login`, `/s/$shopCode`, and protected `/dashboard` experiences.
- Build a mobile-first customer print order flow: active-shop lookup, 15-minute session, validated file intake, PDF/image preparation, print settings, live pricing, private upload, job creation, and token receipt.
- Build the shopkeeper queue: owner shop lookup, agent status and daily totals, realtime job updates with an incoming-order chime, print/cancel/retry actions, and completed-today history.
- Use the existing `shops`, `print_jobs`, and `print-files` resources only; do not alter database schema. Use `pdf-lib` and `lucide-react`, following the current TanStack Start setup.

## Technical approach
- Use the app's TanStack file routes and Supabase browser client; keep public customer ordering separate from the protected dashboard.
- Keep PDF parsing, page-range validation, pricing, and countdown logic testable; add focused tests for the requested business rules.
- The current project has no Supabase connection or client configuration. Connect the existing project through Project Settings → General → External Supabase before relying on live authentication, storage, realtime, or database reads. No replacement database will be provisioned.
