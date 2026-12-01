# PrintAgent

Build a fast, mobile-first React + Vite + Tailwind CSS web app connected to my existing Supabase database. Do NOT create new tables or alter existing schemas—use my existing `shops` table, `print_jobs` table, and private storage bucket `print-files`. Install and use `pdf-lib` and `lucide-react`.

Database Schema Reference (Already Exists):
- `shops`: id, owner_id, shop_code, shop_name, area, bw_price, color_price, duplex_price, bw_printer_name, color_printer_name, agent_last_seen, is_active
- `print_jobs`: id, shop_id, token_number (auto-assigned by a DB trigger on insert), file_path, file_name, total_pages, page_range, printable_pages, is_color, is_duplex, copies, total_price, status (pending | approved | printing | completed | failed | cancelled), created_at

Create clean routing for these pages:

1. `/` (Root Route):
- Automatically redirect logged-in users to `/dashboard`, and unauthenticated users to `/login`.

2. `/login` (Shopkeeper Login Page):
- Clean Email & Password login card using Supabase Auth.
- Redirect logged-in users to `/dashboard`. Protect `/dashboard` so unauthenticated users are redirected to `/login`.

3. `/s/:shopCode` (Public Customer Print Upload Page — No Login Required):
- Fetch shop from `shops` where `shop_code` matches `:shopCode` and `is_active` is true. If not found or inactive, show a clean screen: "This print counter is currently offline."
- Prominent top confirmation banner in bold: "Printing at: [shop_name], [area]".
- 15-Minute Session Timer: Start a 15-minute countdown on page load. Once expired, lock the upload form and show: "Session expired. Please scan the shop's QR code again."
- File Upload (PDF, JPG, JPEG, PNG — max 20MB):
  - Use `pdf-lib` in the browser: if a PDF is password-protected/encrypted, block upload and show a clear error asking the user to upload an unlocked PDF.
  - If JPG/JPEG/PNG is uploaded, convert it into an A4 PDF in the browser using `pdf-lib`.
  - Automatically detect `total_pages`.
- Default Simple Controls: Print Type (`B&W` vs `Color`) and `Copies` (`-` / `+` buttons).
- Collapsible "Custom Settings" Toggle:
  - `Page Range`: `All Pages` (default) or `Custom` (e.g., `1-3, 5` — validate against `total_pages` and compute `printable_pages`).
  - `Print Sides`: `Single-Sided` (default) vs `Double-Sided (Duplex)`.
- Live Price Calculator: `total_price = printable_pages * copies * rate` (use `duplex_price` if Duplex is selected for B&W, else `bw_price` or `color_price`).
- Submit Action:
  - Upload the final PDF to Supabase private storage bucket `print-files` with a unique path (`${shop.id}/${Date.now()}-${sanitizedFileName}.pdf`).
  - Insert into `print_jobs` (do NOT manually pass `token_number`—the database trigger assigns it automatically) and chain `.select().single()` to read back the assigned `token_number`.
  - Show a large confirmation card with **Token Number** (e.g., `#1`), **Total Amount (`₹`)**, and note: "Collect your print at the counter and pay via Cash or Shop UPI QR."

4. `/dashboard` (Shopkeeper Live Queue — Login Protected):
- Fetch the shop belonging to the logged-in user (`owner_id = user.id`).
- Header: Shop Name, live Agent Status badge (Green "Agent Online" if `agent_last_seen` is within the last 30 seconds, else Red "Agent Offline"), Today's Completed Prints count & Total ₹ earned, and Logout button.
- Realtime Queue: Subscribe to Supabase Realtime (`INSERT`, `UPDATE`, `DELETE`) on `print_jobs` filtered by `shop_id`. Play a short pleasant chime using the browser Web Audio API whenever a new `pending` job arrives.
- Queue Cards: Show `#Token`, File Name, Pages & Page Range, `B&W` / `Color` badge, `Duplex` badge (if true), `Copies`, `Total ₹`, and Status.
- Action Buttons:
  - `pending` jobs: "1-Click Print" (updates status to `approved`) and "Cancel" (updates status to `cancelled` and deletes the file from `print-files` storage).
  - `failed` jobs: "Retry Print" (updates status back to `approved`) and "Cancel".
- Collapsible "Completed Today" section at the bottom for finished jobs.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://printagent.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/c122bf17-4caf-40cc-9aff-83bf35bac3c8).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
