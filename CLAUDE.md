# Watch Strap Platform: notes for Claude

A MERN e-commerce site for watch straps in India (INR, COD). The core feature is **Find My Strap**: pick your watch and see the straps that fit it. One developer (Asif) builds it alone. The source of truth is the master specification, `docs/Watch_Strap_Master_Specification.pdf`.

## How to work with Asif

- Reply in **Hinglish**, short and clear.
- **Never commit or push yourself.** Make the changes, run the tests, then give the exact `git add` / `git commit` / `git push` commands.
- Only two permanent branches: `main` and `watch-strap-dev`. Work on `watch-strap-dev`, then merge to `main` with a GitHub PR. Never delete either branch, and remind Asif not to click "Delete branch" after a merge.
- Keep the branding original (Watch Strap Co.). Never copy another shop.
- **Never wipe Asif's local database.** `npm run seed` wipes it, so warn before suggesting it. For browser checks, seed a separate database (e.g. `watch_strap_m6_check`), run your servers on ports **5055** (API) and **5180** (Vite) with environment variables, and drop that database afterwards. Ports 5000 and 5173 belong to Asif's own dev servers.
- Work milestone by milestone, part by part. When Asif says "PART N START KRO", do that part fully: code, tests, a browser check, README and Postman updates, then a report with the commit command.

## Stack and conventions

- **Backend** (`backend/`): Node 24, Express 5, Mongoose 9, Jest + in-memory MongoDB.
  - Express 5: copy `req.query` in controllers before changing it.
  - Mongoose 9: use `returnDocument: "after"`, not `new: true`.
  - Validate with express-validator, `validate()` and `pickValidatedBody`; throw `AppError`.
  - Money is integer **paise**. Indian days use `utils/indiaTime`.
  - `runAtomic` uses transactions on a replica set and compensation steps on standalone MongoDB.
  - Orders that count as sales: not cancelled or returned, and COD or paid.
- **Frontend** (`frontend/`): React 19, Vite 8, Tailwind 4 tokens, React Router 7, TanStack Query 5, Vitest + Testing Library.
  - The admin panel is a lazy-loaded bundle (`src/admin/AdminApp.jsx`).
  - Reuse the shared pieces:
    - `components/common/Modal.jsx` (Modal, ConfirmDialog).
    - `admin/components/` DataTable, fields, PageHeader and StatusPill.
    - `admin/hooks/useListParams` (filters kept in the URL).
  - Watch phone width (390px): content inside a `sr-only` element must not widen the page.
- Tests: `cd backend && npm test` (285 tests) · `cd frontend && npm test && npm run lint` (121 tests). The Postman collection is built by `docs/postman/build-collection.js` (132 requests, run with newman).
- Demo logins after seeding: `admin@watchstrap.local / Admin@12345`, `asha@example.com / Customer@123`, `rahul@example.com / Customer@123`.

## Where the project is (2026-10-01)

| Milestone | Status |
|---|---|
| M0 to M5: backend, catalog, Find My Strap, storefront, cart, checkout, orders, coupons, payments, inventory, admin back office | Done |
| M6 Part 1: verified reviews API (moderation, photos, ratings from approved reviews only) | Done, merged (PR #15) |
| M6 Part 2: reviews frontend (product page, write or edit from a delivered order, My reviews, admin moderation, dashboard count) | Done, merged (PR #15) |
| **M6 Part 3: QA** | **Next** |
| M6 Part 4: documentation | Planned |
| M7 Tier 2 (promotions, CMS, blog, gallery, newsletter), M8 account extras, M9 shopping extras, M10 launch | Planned (see README roadmap) |

### M6 Part 3 (QA) plan

1. Walk the master spec's Section 12 checklist end to end:
   - Customer: sign up, Find My Strap, shop filters, product, cart, coupon, checkout (COD and online), tracking, cancel, review.
   - Admin: confirm through deliver, stock, coupons, reviews.
2. Every page has proper loading, empty and error states (with retry). No blank pages and no crashes.
3. Phone (390px) screenshots of every page: no overflow and no broken layout.
4. Bad input everywhere (wrong coupon, out of stock, invalid pincode, long names, empty forms) shows a clear message.
5. Access checks:
   - A customer cannot open admin pages or another customer's order.
   - After logout, no old data is shown.
6. Fix every bug found and add a test for it.

### M6 Part 4 (docs) plan

The README with screenshots, a setup guide for a clean machine, and a list of known limitations.

## Known notes

- The seed reviews every delivered item. To see "Write a review", have the admin mark a shipped order as delivered.
- `backend/uploads/` is gitignored and holds uploaded images locally.
