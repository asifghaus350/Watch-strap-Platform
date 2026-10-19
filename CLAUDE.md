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
- Tests: `cd backend && npm test` (589 tests) · `cd frontend && npm test && npm run lint` (326 tests) · `cd e2e && npm test` (Playwright, 51 tests: journeys, 390px widths, axe) and `npm run lighthouse`; they use ports 5055/5180 and the `watch_strap_e2e` database (seeded and dropped by global setup/teardown, refuses names not ending in `_e2e`), so stop any check servers first. CI: `.github/workflows/ci.yml`. The Postman collection is built by `docs/postman/build-collection.js` (259 requests, run with newman; refresh its examples with `record-examples.js`).
- Demo logins after seeding: `admin@watchstrap.local / Admin@12345`, `ops@watchstrap.local / Staff@12345` (operations), `support@watchstrap.local / Staff@12345` (support), `asha@example.com / Customer@123`, `rahul@example.com / Customer@123`.

## Where the project is (2026-10-16)

| Milestone | Status |
|---|---|
| M0 to M5: backend, catalog, Find My Strap, storefront, cart, checkout, orders, coupons, payments, inventory, admin back office | Done |
| M6 Part 1: verified reviews API (moderation, photos, ratings from approved reviews only) | Done, merged (PR #15) |
| M6 Part 2: reviews frontend (product page, write or edit from a delivered order, My reviews, admin moderation, dashboard count) | Done, merged (PR #15) |
| M6 Part 3: QA (full sweep, 9 bugs fixed, seed now 24 products) | Done, see `docs/QA_REPORT.md` |
| M6 Part 4: documentation (README with screenshots and diagram, docs/API.md, docs/DATABASE.md, Postman environment and examples, clean-machine check) | Done |
| M7 Part 1: store settings (shipping rules, announcement, contact, new-arrival days), configurable homepage sections, activity log | Done |
| M7 Part 2: promotions engine (second-item discount, buy X get Y, bundle, signup, free shipping, free gift; best discount wins, then the coupon) | Done |
| M7 Part 3: CMS pages, blog (journal) and FAQ, with admin editors and footer links | Done |
| M7 Part 4: customer gallery, newsletter (footer form, unsubscribe, admin list), support requests (contact form, My requests, admin inbox) | Done |
| M7 Part 5: CSV exports (customers, inventory, newsletter, promotion usage), out-of-stock filter, M7 QA and docs | Done, see `docs/QA_REPORT.md` |
| M8 Part 1: email sending (SMTP or dev terminal), forgot and reset password, email verification | Done |
| M8 Part 2: sign-out revokes the token, sign out of all devices, Google sign-in | Done |
| M8 Part 3: M8 QA (audit fixes: nodemailer 10, proxy-addr) and docs | Done, see `docs/QA_REPORT.md` |
| M9 Part 1: My Watches (with "fits my watches" on product pages), recently viewed, search suggestions | Done |
| M9 Part 2: back-in-stock alerts (emailed on restock), compare straps | Done |
| M9 Part 3: interactive lug width guide, strap sets (bundles) | Done |
| M9 Part 4: M9 QA (6 bugs fixed) and docs | Done, see `docs/QA_REPORT.md` |
| M10 Part 1: smaller first load (lazy pages, vendor file), installable app (PWA) | Done |
| M10 Part 2: dark mode, strap-on-watch preview | Done |
| M10 Part 3: WhatsApp order updates | Done |
| Backlog (2026-10-16): C40 header labels, D44 guest checkout and Track order, D45 staff roles, D43 order emails/SMS and courier (Shiprocket), C39 search, C35 Redis rate limits, C38 e2e tests, axe, Lighthouse and CI | Done |
| **M10 Part 4: live deployment and launch QA** | **Next** |
| M11 Part 1: Watch Reborn data and admin (watches, dial-colour variants, vintage report, brands, demo data; watches kept out of every strap list) | Done |
| M11 Part 2: Watch Reborn listings (`/reborn` home, New, Vintage, brand pages, filters with counts, badges, promo tiles, watch compare, menu) | Done |
| M11 Part 3: watch page (gallery and zoom, dial swatches, Buy now, PIN delivery check, specs, vintage report, straps that fit, recommendations, also bought) | Done |
| M11 Parts 4 and 5: selling rules, QA | Next, see `docs/M11_PLAN.md` (M11 is built on the `watch-reborn` branch) |

Everything still to build, fix or decide is listed in `docs/BACKLOG.md` (tick items there when done). Tier 1 is complete. Known gaps worth fixing during M7 are listed at the end of `docs/DATABASE.md` and in the README's "Known limitations".

## Known notes

- The seed reviews every delivered item. To see "Write a review", have the admin mark a shipped order as delivered.
- `backend/uploads/` is gitignored and holds uploaded images locally.
- Store settings come from `config/storeDefaults.js` until an admin saves; shipping rules are read from settings on every pricing call (no cache).
- The activity log is written by `middleware/activityLog.js` for admin writes; add a new admin resource to `RESOURCES` in `modules/activity/activity.service.js`.
- The seed wipes every model in `src/models`, including settings and the activity log.
- Promotions: the rules live in the pure `modules/promotions/promotion.engine.js` (unit-tested); `cart/pricing.js` runs it for every cart, quote and order. Order `discount` is the coupon's part only; `promotionDiscount` is separate, and gift items have `isGift: true` (excluded from sold counts and reports' units).
- Content text (pages, posts, FAQ answers) is rendered by `components/content/RichText.jsx` as React elements, never raw HTML; only internal paths, https and mailto links are allowed.
- Mobile OTP sign-in: `modules/auth/otp.service.js` (codes hashed, 30 s resend, 5 an hour, 5 tries) and `sms.js` (no provider yet; development returns `devCode`, production answers 503). Users may have only a phone: email and password are required only without one, and both unique indexes are partial, so an old database needs `npm run db:sync-indexes` once. Show an account with `accountContact(user)` from `utils/format.js`, never `user.email` alone.
- Uploads go through `modules/uploads/upload.service.js`: local disk by default, Cloudinary when `CLOUDINARY_URL` is set (`cloudinaryStorage.js`, signed REST upload, no SDK).
- Watch pages (`pages/customer/WatchPages.jsx`, `/watches/...`) reuse the Find My Strap search; lug-width brands list straps only at model level, explicit (smartwatch) brands at every level. CMS pages with placement `guide` appear as "Brand guides" in the Watch brands menu.
- Customer images (reviews, gallery) must pass `isUploadedImage` in `utils/validators.js`: our `/uploads/` or our Cloudinary account only.
- Support requests: `modules/support` (numbers `SR-YYMMDD-NNNN` from `Counter`); the dashboard counts requests where the customer wrote last. Newsletter subscribers have a hidden `unsubscribeToken` for the email link.
- CSV exports live in `modules/admin/export.service.js` and use `utils/csv.js` (BOM, CRLF, formula-safe cells); `admin.routes.js` `sendCsv` also writes an `export` activity entry. Frontend: `admin/components/DownloadCsvButton.jsx`.
- Emails: `modules/email/mailer.js` (SMTP_URL, else dev terminal + `outbox` in tests, else 503) and `templates.js`. Emailed links (`AuthToken`, hashed, one-time) are in `modules/auth/emailLinks.service.js`; development responses carry `devUrl`, like the OTP `devCode`.
- Sessions: every JWT has a `jti`; `POST /auth/logout` stores it in `RevokedToken` (checked in `middleware/auth.js`), `POST /auth/logout-all` bumps `tokenVersion`. Google sign-in (`modules/auth/google.service.js`) verifies Google's ID token with Google's JWKS itself (no package); on when `GOOGLE_CLIENT_ID` is set. Tests sign fake Google tokens with their own RSA key and mock `fetch`.
- Watch names: always build them with `watchLabel` (`backend/src/utils/watchLabel.js`, `frontend/src/utils/watchLabel.js`), never by joining brand + series + model, which repeats words ("Apple Apple Watch Series 9").
- M9: My Watches (`modules/myWatches`, `SavedWatch`; fit check `variantFitsWatch` in `finder.service.js`), search suggestions (`modules/search`, matched in JS with `fold` for accents; frontend `components/layout/SearchBox.jsx`), recently viewed (`utils/recentlyViewed.js`, browser only).
- Back-in-stock: `moveStock` (inventory.service) schedules `notifyBackInStock` when stock goes from 0 to more; it re-checks stock before emailing. Tests call `settleAlerts()` to wait for it. Compare is browser-only (`hooks/useCompare.js`, `useSyncExternalStore`).
- Strap sets: `Bundle` model, `modules/bundles`; `getLiveSets()` turns live sets into engine offers of type `set` (pricing.js loads them next to the promotions), so a set competes with promotions and orders store it in `promotions` with the set's id. `POST /cart/items/bulk` adds a whole set (all or nothing). Storefront `/sets`, `/sets/:slug`, `ProductSets` on product pages; admin `/admin/sets`. The admin product list gives prices as `fromPrice`, not `minPrice`.
- Lug width guide: `/lug-width-guide` (`pages/customer/LugWidthGuidePage.jsx`, helpers in `utils/lugWidth.js`; the ruler scale is kept in localStorage `ws_ruler_scale`).
- Guest cart merge (`context/CartContext.jsx`): the stored guest cart is cleared before `POST /cart/merge` and restored only if it fails, so a page load during the merge cannot double it.
- Browser QA scripts: the development rate limit is 3,000 API requests per 15 minutes; restart the check API between long scripted runs.
- Pages: only the shopping path is imported directly in `App.jsx`; every other page is `page(() => import(...))` (lazy), with `Suspense` in `StoreLayout` and `AccountLayout`. Keep shared pieces out of page modules (a page module imported by another page cannot be split).
- PWA: `public/manifest.webmanifest`, `public/icons/`, `public/sw.js` (never caches `/api/` or `/uploads/`; bump `VERSION` when caching changes), `public/offline.html`; registered in production builds only (`src/pwa/registerServiceWorker.js`). Check it with `npm run build && npx vite preview --port 5180`.
- Dark mode: tokens are re-pointed under `:root[data-theme="dark"]` in `index.css`; choice in `src/theme/theme.js` (localStorage `ws_theme`, inline script in `index.html` sets it before paint). Use `bg-brand` (not `bg-forest`) for deep green panels with white text; `forest` is a text colour and gets lighter in dark mode. Parts that stay dark in both themes use `theme-fixed` (footer, admin sidebar, compare bar; every `bg-brand` gets it automatically). Overlays use `bg-black/40`, not `bg-ink`.
- Strap preview: `components/product/StrapPreview.jsx` (SVG) with helpers in `utils/strapPreview.js`; shown from the product gallery's "On a watch" thumbnail.
- WhatsApp order updates: `modules/notifications` (`whatsapp.js` sender: Cloud API when `WHATSAPP_TOKEN` + `WHATSAPP_PHONE_NUMBER_ID`, else dev terminal + `outbox`, else "skipped"; `templates.js` bodies; `orderUpdates.service.js` `notifyOrder(orderId, event)` runs in the background, once per event via the unique `Notification` index). Called from checkout (COD), payment verify (online) and `order.service` status changes. Tests call `settleOrderUpdates()`.
- Data integrity (C31): names of products, categories, collections, materials and colours are unique ignoring case (`utils/collation.js` `CASE_INSENSITIVE`, used by the indexes and the checks). One default address per user (partial unique index; `address.service` clears others first, then sets, retrying on 11000). Cart changes go through `mutateCart` (optimistic locking on `Cart.revision`); never `cart.save()` the items directly. Wishlist add is a conditional `$push`. `npm run db:sync-indexes` runs `seed/dataRepair.js` first.
- Images (C36): `modules/uploads/imageProcessor.js` (sharp 0.35) re-encodes every upload to WebP (`<id>-1600.webp` + `<id>-480.webp`; avatars `-512.webp`, sizes in `config/uploads.js`). Show small images with `thumbnail(url)` from `frontend/src/utils/images.js`; it leaves older uploads and other URLs alone. Upload tests need real images (`tests/imageFixtures.js`); read stored files into a buffer before handing them to sharp, or Windows keeps them locked.
- Indexes (C32): admin order search matches an order-number prefix (`WS-…`) through the unique index.
- Promotion limits (C29): `usageLimit`/`perCustomerLimit`/`usedCount`; checkout `promotionService.redeem` per applied offer (not sets), `release` on cancellation; a sold-out free gift is dropped at checkout. A returned order keeps its coupon and promotion uses. The backend dev server is `node --watch` (no nodemon).
- SEO (C37): pages call `useSeo` (`hooks/useSeo.js`; `useDocumentTitle` calls it too), which sets the meta description, Open Graph tags, canonical link, robots (`noindex` on private paths) and optional JSON-LD. `/sitemap.xml` and `/robots.txt` come from `modules/seo` at the API's root (the storefront host forwards them; Vite proxies them in development). Blog posts with a future `publishedAt` are scheduled (`livePosts()` in content.service). Content text can hold `![caption](url)` image lines.
- Guest checkout (D44): `POST /orders/guest` (+ `/guest/quote`) in `checkout.service` (`placeGuestOrder`, shared `createOrder`); each guest order gets its own `User` with `isGuest: true` and `guestEmail` (never reuse one: its token would open the earlier orders). The returned `guestToken` (30 days) only opens `/api/orders` and `/api/payments` (`GUEST_PATHS` in `middleware/auth.js`). Frontend keeps it in `utils/guestOrders.js` (localStorage `ws_guest_orders`); `orderApi.get(id, { guestLink: true })`, cancel, setWhatsApp and the payment calls attach it. `POST /orders/track` + `/track-order` page; guest order page `/order/:id` reuses `OrderDetailPage` with `guest`. Admin Customers hides guests unless `role=guest` or a search.
- Order updates (D43): `notifications/orderUpdates.service.js` sends each event on every channel that applies (`SENDERS`: whatsapp, email via `email/templates.js` `orderUpdateEmail`, sms via `notifications/sms.js`, MSG91, off unless `SMS_PROVIDER`; tests use `SMS_PROVIDER=test`). Order detail has `orderUpdates` (all) and `whatsappUpdates` (WhatsApp only). Tests that count `Notification` documents must filter by `channel`.
- Courier (D43): `Order.shipment`; `PATCH /orders/:id/shipment`, `POST /orders/:id/shipment/book` (`shipping/shiprocket.js`, mock `fetch` in tests, `forgetToken()` between them), webhook `POST /api/shipping/courier-updates` (`applyCourierStatus` in order.service). Admin `ParcelPanel` and `UpdatesPanel`; customer `components/account/ParcelInfo.jsx`.
- Search (C39): `utils/searchTerms.js` (`searchWords`, `stem`, `wordPattern` with ASCII classes so MongoDB runs it, `correctQuery`); `productSearch.service` scores relevance per word and returns `meta.didYouMean`; suggestions return `didYouMean`.
- Rate limits (C35): `middleware/rateLimit.js` `limiter({ name, limit, message })`; Redis store `redisRateLimitStore.js` (falls back to memory). Tests pass a fake client with `sendCommand` and `skip: () => false`.
- Accessibility (C38): white text sits on `bg-accent` / `bg-sale-deep` (same in both themes), never on `bg-cognac`/`bg-sale`; `text-muted` is #6e665b for 4.5:1 on sand. Run the axe spec after colour changes.
- Staff roles (D45): `backend/src/constants/permissions.js` (`ACCESS` areas, `can`, `isStaff`) and `frontend/src/utils/permissions.js` must match. Routes use `staffOnly(area)` / `allow(area)` from `middleware/auth.js` (`adminOnly` = owner only). Use `isStaff(user)`, never `role === "admin"`, for "staff view" checks. Admin nav items carry `area`; `AdminApp` wraps each screen in `<Allowed area>`.
- Guest orders move into an account (`orders/guestClaim.service.js` `claimGuestOrdersQuietly`) once its email is verified: called in login, reset password, verify email, Google and OTP sign-in; responses carry `claimedOrders`, shown by `components/account/ClaimedOrdersNotice.jsx`.
- Guest support: `support.service` `accessKey` (HMAC of the id, nothing stored), `GET/POST /support/requests/:number`, page `/support/requests/:number?key=` (`GuestRequestPage`, shares `Conversation` with My requests). Received and staff-reply emails go to whoever left an email.
- Newsletters: `models/Newsletter.js`, `modules/newsletter/campaign.service.js` (+ routes at `/api/newsletters`, admin only), `utils/lightFormat.js` (safe email HTML/text from the page format), background send with `settleNewsletters()` in tests; progress saved per email (`resumeAfter`) and `resumeNewsletters()` (called from `server.js`) carries on after a restart.
- `npm run check:services` (`backend/scripts/checkServices.js`): read-only checks of every service in `.env`. Admin `NewslettersPanel` on the Newsletter page reuses `BodyEditor` from ContentAdminPages.
- Watch Reborn (M11): watches are `Product` with `kind: "watch"`, `condition` and `watch` specs (`constants/watches.js`, frontend `utils/watches.js`); variants carry `productKind` and `dialColour`. Strap queries must use `STRAPS` / `STRAP_VARIANTS` from `utils/productKind.js` (`$ne: "watch"`, because older documents have no kind). Back office `modules/reborn` (`/api/reborn/admin/...`, catalog area) and `/api/watch-makers` (`WatchMaker`); admin `admin/pages/RebornAdminPages.jsx`. The variant service takes `{ kind }` so strap routes cannot touch watch variants. Seed data in `seed/data/rebornWatches.js` (not `watches.js`, which is the strap finder's watch hierarchy).
- Watch Reborn storefront (M11 Part 2): `reborn/listing.service.js` loads the live watches and filters/counts in memory (`FILTERS` list: each facet's count applies every other filter; price, discount and dial colour are per variant). A vintage piece at stock 0 shows as Sold for 30 days after the ledger's last move to 0 (`SOLD_SHOWN_DAYS`), then leaves listings. Badges are only true ones (`badgeOf`). Promo tiles: `PromoTile`, `reborn/promoTile.routes.js` (`/api/promo-tiles`, admin under `/admin`, catalog area), `promoTile.service.js` `liveTiles`. Frontend: `pages/customer/RebornPages.jsx` (lazy: home `/reborn`, All watches `/reborn/watches` with brand tiles and the Type filter, New, Vintage, brand, compare), `components/reborn/` (WatchCard, WatchGrid with tiles, WatchFilters), `utils/rebornFilters.js` (comma lists in the URL), `hooks/useReborn.js`; the compare store is `createCompareList` in `hooks/useCompare.js` with separate strap (`ws_compare`) and watch (`ws_compare_watches`) lists, and `CompareBar` picks by path. Watch cards link to `/reborn/watch/:slug`.
- Watch page (M11 Part 3): `pages/customer/RebornWatchPage.jsx` (lazy) with `components/reborn/` WatchGallery, DeliveryCheck (`/api/delivery/estimate`, `shipping/delivery.service.js`, PIN kept in localStorage `ws_pin`) and Carousel. `getWatchBySlug` adds `straps` (`finder.service` `strapsForWatch`), `recommended`, `alsoBought`, `boughtThisWeek`. Cart lines and order items carry `kind`; a watch's cart `color` is its dial ("Blue dial"); cart and order links go to `/reborn/watch/` for watches, and `/products/<watch>` redirects there keeping `?variant=`. The seed's demo orders, stock alert and reviews use straps only (`productKind: { $ne: "watch" }`). `ProductReviews` takes `noun`.
- Straps and Watches (M11): one site, two sections. `hooks/useSection.js` (`sectionOf`: `/reborn*` is watches; shop, products, Find My Strap and strap guides are straps; shared pages such as cart, checkout and account keep the last one, sessionStorage `ws_section`). The header shows a centred Straps | Watches pill switch (icons `strap` and `watch`; the active one `bg-brand`), and the announcement bar picks an icon per message (`announcementIcon`);  `useMenu(section)`, `SearchBox section` (watch mode suggests brands and watches, Enter goes to `/reborn/watches?search=`) and the main button (Find my strap, or Compare) follow it; in Watches the logo reads "Watch Reborn" and links to `/reborn`. The strap menu's watch-brand dropdown is "Straps by watch". A menu section with `to` is a plain link; `highlight: true` makes it red (Sale). `MobileMenu` renders through a portal (the sticky header's backdrop blur would clip a fixed drawer). Header shortcuts (C40): `Shortcut` in `Header.jsx`, labels from `md`, Track order and Wishlist hidden below `sm` (they are in `MobileMenu`).
- Home hero (2026-10-19): words left, picture right running to the window edge (`homepageSections` hero `image` from admin Homepage, else `components/home/HeroArt.jsx`, our own SVG drawing with no brand marks), and `FindStrapBand` (the Find My Strap brand picker) right below it. Header: "Need help?" menu at the right of the announcement bar (contact, FAQ, Track order, support email and phone), tagline under the store name ("Premium watch straps" or "Watch Reborn"), search with an arrow button, the main menu centred.
- Header shortcuts (C40): `Shortcut` in `Header.jsx`, labels from `md`, Track order and Wishlist hidden below `sm` (they are in `MobileMenu`).
- Activity-log tests wait and clear the log first, because entries are written after the response.
- In bash heredocs, avoid apostrophes in the text (the tool breaks on them); write a small Python script with the Write tool instead.
