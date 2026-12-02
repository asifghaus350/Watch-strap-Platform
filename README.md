# Watch Strap Platform

A full-stack e-commerce platform for watch straps, built with the MERN stack. Its core feature is **Find My Strap**: a customer picks their watch (brand → series → model → size) and sees only the straps that fit it.

The platform targets the Indian market (INR, COD + online payments) and is designed as a production-style product, not a CRUD demo.

**🌐 Live site: [watch-strap.onrender.com](https://watch-strap.onrender.com)** (a real store, live since 2 December 2026; the first visit can take up to a minute while the free server wakes up).

> **Status:** Live. Every milestone in the roadmap below is built, tested and deployed: the core store (Find My Strap, cart, checkout, orders, inventory, admin back office, verified reviews), the advanced features (promotions, CMS, blog, FAQ, newsletter, support requests, store settings, activity log), account extras (mobile and Google sign-in, password reset), shopping extras (My Watches, compare, back-in-stock alerts, strap sets), the installable app and dark mode, and **Watch Reborn**, a second section that sells new and vintage watches. Each milestone went through its own QA pass ([QA report](docs/QA_REPORT.md)).

![Find My Strap: the straps that fit a Seiko Cocktail Time](docs/screenshots/03-find-my-strap.jpg)

## ✨ Highlights

- **Two compatibility modes.** Traditional watches (Seiko, Rolex…) match by lug width with no per-strap data entry. Smartwatches with proprietary fittings (Apple Watch, Garmin) use explicit compatibility mappings that can target a whole brand, a series, a model or a single size. Proprietary straps never show up for traditional watches, even if they record a width.
- **Products and variants.** A product is the marketing identity; each variant has its own SKU, price, stock, material, colour and lug width. The product's "From ₹X" price and sale badge are derived automatically from its active variants.
- **Real search.** One request searches names, SKUs and material/colour/collection names. Every word must match, in any order ("leather tan"), plurals find the singular, a typo is corrected ("lether" → "Showing results for leather", also in the search box), results are ranked by where the words matched and then by sales, and variant-level filters must hold for the same variant.
- **Safe, light image uploads.** Files are identified by their bytes, not their name, and get random file names. Every photo is turned upright, stripped of its metadata (so a customer's GPS location never goes online), scaled down and saved as WebP with a small thumbnail: a 2 MB phone photo becomes a few dozen KB, and listings, carts and admin tables load the thumbnail.
- **Money as integer paise.** No floating-point rounding errors in prices or totals.
- **Secure by default.** JWT auth with token revocation (password change or account deactivation logs out every device), role-based access, rate-limited login, and server-side validation that strips unknown and server-controlled fields.
- **One API contract.** Every response uses the same envelope; every error maps to the right HTTP status.
- **Checkout that cannot oversell.** Stock is taken with one atomic check-and-decrement per item, and the whole order (stock, stock ledger, coupon use, order, payment, emptied cart) is written all-or-nothing. A retried checkout with the same `Idempotency-Key` returns the first order instead of placing a second one.
- **Order lifecycle with side effects.** Placed → confirmed → packed → shipped → delivered, with cancellation and returns that put stock back, refund paid orders and release coupon uses. Every stock change is recorded in an append-only ledger.
- **An admin panel to run the store.** Dashboard and sales reports, order fulfilment, products with photo uploads and variants, stock with a full history, customers and staff accounts, coupons, the watch catalogue and strap compatibility, all without touching the API by hand. It loads as a separate bundle, so shoppers never download it.
- **Fast first load.** Only the shopping path (home, shop, product, Find My Strap, cart, sign in) is in the main file (142 kB); every other page downloads the first time it is opened, and libraries sit in their own file that browsers keep cached across releases.
- **Watch Reborn.** A section for new watches (Titan, Fastrack, Sonata, Casio and Timex, as an authorised dealer) and single-piece vintage watches with an honest condition report. Built and tested (see the M11 QA in [docs/QA_REPORT.md](docs/QA_REPORT.md)): the back office (watches, dial-colour variants, vintage reports, brands, promo tiles), demo data, and the shop's Watch Reborn home, an All watches page, New and Vintage listings and brand pages, with 17 filters that show how many watches each option gives, honest badges (Sold, Only N left, Best seller, Trending, New) and a separate watch comparison; and the watch page (zoomable photos, dial-colour swatches, price with MRP, Buy now, delivery check by PIN code, specifications, the vintage condition report with flaw photos, **straps that fit the watch**, recommendations, "customers also bought" from real orders). A watch and a strap that fits it go in one cart and one order. Selling rules: cash on delivery up to ₹15,000, a 15-minute hold on a vintage piece at checkout (two people cannot buy the one piece), serial numbers before a watch ships, a GST tax invoice PDF for every confirmed order, return windows by kind, and offers and coupons for straps, watches or both. Watches never appear in the strap shop: the site has two sections, **Straps** and **Watches**, switched by tabs at the top, each with its own menu, search and main button; cart, checkout and account are shared. See [docs/M11_PLAN.md](docs/M11_PLAN.md).
- **Newsletters and support replies.** Admins write newsletters in the page format, try them on their own inbox and send them once to every subscriber, each with their own unsubscribe link. Contact-form guests get a private page for their request and an email for every staff reply. Guest orders move into an account with the same email once that email is verified.
- **Guest checkout and order tracking.** Visitors can buy without an account: an email and a delivery address are enough. The browser keeps a link to the order (pay online, see it, cancel it), and the public Track order page finds any order by its number and the email or mobile number used. Header shortcuts (Track order, Wishlist, Account, Cart) carry labels on larger screens.
- **Order emails and parcel tracking.** Every order update is emailed to the customer (guests too). Staff add the courier and tracking number when they ship (or book it with Shiprocket in one click), customers get a "Track your parcel" link on their order and on Track order, and the courier's webhook marks the order delivered by itself.
- **Order updates on WhatsApp.** At checkout customers tick "Send order updates on WhatsApp" (pre-ticked from their last choice or their profile). They get a message when the order is placed (online orders once paid), shipped (with the courier note), delivered, cancelled or returned, to the delivery phone, each one only once. They can stop them from the order page. Admins see each message's outcome on the order and can send a failed one again. It uses the WhatsApp Business Cloud API with approved templates; a slow or failing WhatsApp never delays or breaks an order.
- **Dark mode.** A sun/moon button in the header (and a Theme menu in the footer: same as device, light or dark). The first visit follows the device; the choice is remembered, and the right theme is set before the page paints, so it never flashes white. The admin panel follows it too.
- **Installable app (PWA).** Customers can add the store to their phone's home screen ("Install the app" in the footer, or Share → Add to Home Screen on iPhone). It opens full screen with its own icon and shortcuts (Find my strap, My orders, Cart). Built files are cached so it opens quickly; prices, stock and orders always come live from the API, never from a cache. Offline, a strip says so, and a new page shows an offline screen that reloads itself when the connection returns.
- **Automatic promotions.** Six kinds of offers, with no code to type:
  - second strap off,
  - buy X get Y,
  - bundle price,
  - first-order offer,
  - free delivery,
  - free gift.

  Only the best discount applies, free delivery and a gift can come on top (their minimum counts what is paid after discounts and the coupon), and a coupon works on what is left. The cart nudges customers towards offers they almost qualify for. A free gift ships as a ₹0 line that takes stock but never counts as a sale.
- **Strap sets.** Admins put 2 to 4 straps together for one price ("Desk to Weekend": leather + sailcloth). Customers pick each strap's size and colour (or one lug width for all) and add the whole set in one click; the cart applies the set price like a promotion, so only the best discount wins.
- **Lug width guide.** An interactive page: a diagram that follows a slider, advice for any measurement (between two sizes, or a size we do not stock), a real-size ruler on the screen once it is matched to a bank card, and a link to the straps in that size.
- **Content.** CMS pages (about, guides, policies), a journal with topics and related posts, and a searchable FAQ, all written in the admin panel with a live preview. Pages are linked from the footer automatically, and amounts such as the free-delivery threshold are filled in from store settings, so they never go stale. The text format is rendered without raw HTML, so content cannot inject scripts. Images can sit inside the text ("Insert image" in the editor), and posts can be scheduled for a later date.
- **Ready for search engines.** Every page sets its title, description, canonical address and link-preview image (Open Graph, so a shared link shows a card on WhatsApp); products, posts and the FAQ add structured data (price, stock, rating, questions) for Google. `/sitemap.xml` lists every public page and `/robots.txt` keeps the account, cart, checkout and admin out of search results.
- **Run the store without code changes.** Admins set the store name, contact details, delivery charges, the announcement bar and the new-arrival window, and choose the order, visibility and headings of the homepage sections. Checkout prices delivery from these settings.
- **Staff roles.** Besides the admin (everything), **Operations** staff run orders and shipping, products, watches, sets and stock, and **Support** staff see every order (and can cancel one), look customers up, moderate reviews and the gallery and answer the support inbox. Each sees only their part of the admin panel, and the API checks every request. Admins add staff from Customers → Add account.
- **Activity log.** Every change an admin makes is recorded in plain words, for example "Moved order WS-261005-0001 to shipped" or "Changed stock of HFL-20-TAN by +25 (Supplier delivery)". The log stores the names of changed fields, never their values, so passwords cannot end up in it.
- **Verified reviews.** Only a customer whose order was delivered can review that strap, once per item, with up to 3 photos. Reviews go live at once or wait for an admin (a store setting), staff can hide any review, and product ratings are calculated from published reviews only.
- **Tested.** 685 API tests run against in-memory MongoDB (both a replica set and a standalone server), including a check that every admin route turns away visitors and customers; 380 frontend tests; 54 browser tests in Playwright (customer journeys, phone widths and an accessibility audit with axe); a Lighthouse performance check; and a 278-request Postman collection. GitHub Actions runs them on every pull request, and the live site deploys only when they pass.

## 📸 Screenshots

| | |
|---|---|
| ![Home page](docs/screenshots/01-home.jpg) Home | ![Shop with filters](docs/screenshots/02-shop.jpg) Shop with filters and sorting |
| ![Product page](docs/screenshots/04-product.jpg) Product: price, stock, fit and specifications | ![Verified reviews](docs/screenshots/05-reviews.jpg) Verified reviews with the stars breakdown |
| ![Cart](docs/screenshots/06-cart.jpg) Cart | ![Checkout](docs/screenshots/07-checkout.jpg) Checkout: address, COD or online, coupon |
| ![Order tracking](docs/screenshots/08-order-tracking.jpg) Order tracking timeline | ![Reviewing a delivered order](docs/screenshots/09-write-review.jpg) Reviews from a delivered order |
| ![Admin dashboard](docs/screenshots/10-admin-dashboard.jpg) Admin dashboard | ![Admin orders](docs/screenshots/11-admin-orders.jpg) Orders with status and payment filters |
| ![Admin order detail](docs/screenshots/12-admin-order-detail.jpg) Order fulfilment | ![Product editor](docs/screenshots/13-admin-product-editor.jpg) Product editor with variants |
| ![Inventory](docs/screenshots/14-admin-inventory.jpg) Inventory, lowest stock first | ![Watch models](docs/screenshots/15-admin-watches.jpg) Watch brand → series → model → size |
| ![Compatibility](docs/screenshots/16-admin-compatibility.jpg) Smartwatch compatibility mapping | ![Review moderation](docs/screenshots/17-admin-reviews.jpg) Review moderation |
| ![Sales reports](docs/screenshots/18-admin-reports.jpg) Sales reports with CSV export | ![Watch page](docs/screenshots/22-watch-page.jpg) Watch pages: the straps that fit one model |
| ![Journal](docs/screenshots/23-journal.jpg) Journal (blog) | ![Customer gallery](docs/screenshots/24-gallery.jpg) Customer gallery |
| ![Contact form](docs/screenshots/25-contact.jpg) Contact form for support requests | ![Homepage reviews and newsletter](docs/screenshots/26-home-reviews-newsletter.jpg) Homepage: verified reviews and the newsletter |
| ![Promotions](docs/screenshots/27-admin-promotions.jpg) Automatic promotions | ![Store settings](docs/screenshots/28-admin-settings.jpg) Store settings |
| ![Homepage sections](docs/screenshots/29-admin-homepage.jpg) Homepage sections: order, show or hide | ![Support inbox](docs/screenshots/30-admin-support.jpg) Support requests inbox |
| ![Activity log](docs/screenshots/31-admin-activity.jpg) Activity log of admin changes | ![Profile security](docs/screenshots/35-profile-security.jpg) Profile: change password and sign out of all devices |
| ![Strap set](docs/screenshots/36-strap-set.jpg) Strap set: pick each strap, one price | ![Lug width guide](docs/screenshots/37-lug-width-guide.jpg) Interactive lug width guide |
| ![Compare](docs/screenshots/38-compare.jpg) Compare straps side by side | ![Search suggestions](docs/screenshots/39-search-suggestions.jpg) Search suggestions while typing |
| ![Fits my watch](docs/screenshots/40-product-fits-my-watch.jpg) "Fits" for the customer's saved watches | ![Admin sets](docs/screenshots/41-admin-sets.jpg) Admin: strap sets with their sales |
| ![Dark mode](docs/screenshots/42-dark-mode.jpg) Dark mode | |

On a phone:

| | | |
|---|---|---|
| ![Find My Strap on a phone](docs/screenshots/19-phone-find-my-strap.jpg) | ![Product on a phone](docs/screenshots/20-phone-product.jpg) | ![Checkout on a phone](docs/screenshots/21-phone-checkout.jpg) |
| ![Sign in with a mobile number](docs/screenshots/32-phone-mobile-login.jpg) | ![Customer gallery on a phone](docs/screenshots/33-phone-gallery.jpg) | ![Forgot password on a phone](docs/screenshots/34-phone-forgot-password.jpg) |

## ✅ Features by tier

The [specification](docs/Watch_Strap_Master_Specification.pdf) splits the product into three tiers.

| Tier | What it covers | Status |
|---|---|---|
| **Tier 1: Core** | Accounts and roles, addresses, catalog (categories, collections, materials, colours, products, variants), watch hierarchy, compatibility and Find My Strap, search, filters, sorting and pagination, cart, wishlist, checkout (COD and mock online), orders and payment state, inventory with a stock ledger, verified reviews, coupons, admin dashboard and every admin screen, image upload | **Done** (M0–M6) |
| **Tier 2: Advanced** | Promotions (second-item discount, buy X get Y, free gift), customer photo gallery, CMS pages, blog, FAQ, newsletter, support requests, store settings, configurable homepage, activity log | **Done** (M7) |
| **Tier 3: Future** | Payment gateway (Razorpay), shipping provider (Shiprocket), email, SMS and WhatsApp notifications, recommendations, abandoned-cart recovery, CI/CD; multi-currency and Docker | **Mostly done** (all but multi-currency and Docker) |

Extra milestones M8–M11 add account and shopping extras, the launch and Watch Reborn; see the roadmap below.

## 🛠️ Tech stack

| Layer | Technology |
|---|---|
| Backend | Node.js, Express 5, MongoDB, Mongoose 9 |
| Auth & security | JWT, bcryptjs, Helmet, CORS, express-rate-limit |
| Validation | express-validator |
| Uploads | Multer; local disk, or Cloudinary when `CLOUDINARY_URL` is set |
| Frontend | React 19, Vite, Tailwind CSS 4, React Router, TanStack Query, Axios |
| Testing | Jest, Supertest, mongodb-memory-server (backend); Vitest, Testing Library (frontend) |

## 🏗️ Architecture

```mermaid
flowchart LR
  subgraph Browser
    Store["Storefront<br/>React 19 + Vite"]
    Admin["Admin panel<br/>(separate bundle)"]
  end

  subgraph API["Express 5 API (/api)"]
    direction TB
    MW["Helmet → CORS → rate limit → JSON"]
    Auth["auth: JWT, active account,<br/>token version, admin role"]
    Val["express-validator<br/>(whitelisted bodies)"]
    Ctrl["controllers<br/>(HTTP only)"]
    Svc["services<br/>(business rules: pricing, checkout,<br/>stock ledger, compatibility, reviews)"]
    MW --> Auth --> Val --> Ctrl --> Svc
  end

  Store -- "TanStack Query + Axios<br/>Bearer JWT" --> MW
  Admin --> MW
  Svc -- Mongoose --> DB[("MongoDB<br/>28 collections")]
  Svc -- "Multer, checked by file bytes" --> Disk[("uploads/<br/>images")]
  Svc -. "create → pay → verify" .-> Mock["Mock payment<br/>gateway"]
```

Every response uses one envelope (`success`, `message`, `data`, `meta`). Errors go through one middleware that maps them to the right status code. Checkout runs in a MongoDB transaction on a replica set. On a standalone server, each step records how to undo itself instead.

## 📁 Project structure

```
Watch-strap-Platform/
├── backend/
│   ├── src/
│   │   ├── config/        database connection, environment check
│   │   ├── constants/     shared enums
│   │   ├── errors/        AppError
│   │   ├── middleware/    auth, validate, rate limit, error handler
│   │   ├── models/        Mongoose models
│   │   ├── modules/       one folder per domain: routes, controller, service, validator
│   │   │   ├── auth/  users/  catalog/  watches/  compatibility/  uploads/
│   │   │   ├── addresses/  cart/  wishlist/  coupons/  orders/  payments/  inventory/
│   │   │   ├── reviews/  admin/
│   │   ├── utils/
│   │   ├── app.js
│   │   └── server.js
│   ├── seed/              demo data, seed, migration and index-sync scripts
│   ├── uploads/           uploaded images (created at runtime, not in Git)
│   └── tests/
├── frontend/
│   └── src/
│       ├── api/           Axios client and one function per endpoint
│       ├── admin/         admin panel (its own bundle): pages, components, hooks
│       ├── components/    storefront components by area
│       ├── context/       auth, cart and toast state
│       ├── hooks/  layouts/  pages/  routes/  utils/
└── docs/
    ├── API.md             full API reference
    ├── DATABASE.md        collections, fields and indexes
    ├── QA_REPORT.md       what was tested and the results
    ├── postman/           collection, environment and example responses
    ├── screenshots/
    └── Watch_Strap_Master_Specification.pdf / .docx
```

Requests flow through `route → auth → validation → controller → service → model`. Controllers only handle HTTP; business rules live in services.

## 🚀 Getting started

### Prerequisites

- **Node.js 22.12 or newer** (Node 24 LTS recommended). The backend runs on 20.19+, but the frontend's test tools need 22.12+.
- **MongoDB 7 or newer**, either a local `mongod` or a free MongoDB Atlas cluster.
  - A local standalone server works: checkout undoes its steps itself when something fails.
  - A replica set or Atlas runs checkout as a real MongoDB transaction.
- Git.

### Quick start

With MongoDB running on `localhost:27017`:

```bash
git clone https://github.com/asifghaus350/Watch-strap-Platform.git
cd Watch-strap-Platform

cd backend && npm install && cp .env.example .env && npm run seed && npm run dev
# in a second terminal
cd frontend && npm install && cp .env.example .env && npm run dev
```

Open http://localhost:5173 and sign in with a demo account below. On Windows PowerShell, use `copy` instead of `cp`, and run each command on its own line instead of joining them with `&&`. The steps below explain each part.

### Backend

```bash
cd backend
npm install
cp .env.example .env        # then set JWT_SECRET and MONGODB_URI
npm run seed                # demo data (replaces everything in the database)
npm run dev                 # http://localhost:5000
```

Check that it runs: `GET http://localhost:5000/api/health`.

### Frontend

```bash
cd frontend
npm install
cp .env.example .env        # VITE_API_BASE_URL=http://localhost:5000/api
npm run dev                 # http://localhost:5173
```

Point `VITE_API_BASE_URL` in `frontend/.env` at another backend if yours does not run on port 5000. If you change the frontend's port, set the backend's `CLIENT_URL` to match, or CORS blocks the requests.

The service worker (`public/sw.js`, the installable app and offline screen) runs only in a production build: `npm run build && npm run preview`. When hosting, serve `sw.js` with `Cache-Control: no-cache` so a new version reaches customers, and bump `VERSION` in it whenever its caching rules change.

### Demo data

`npm run seed` wipes the database and loads 8 watch brands (Apple, Google, Garmin, Samsung, Seiko, Casio, Titan, Fossil), 24 products with 2–6 variants each (110 in all), compatibility mappings, a saved address for each customer, 3 coupons, 5 promotions (two live, one scheduled, one off, plus a free gift over ₹4,999), 2 strap sets, 7 pages (about, guides and policies), 3 journal posts, 12 FAQs, 9 orders in different states (placed through the real checkout, so stock and the stock ledger match) and 8 verified reviews of the delivered ones (6 approved, 1 waiting for moderation, 1 rejected). Product ratings are calculated from the approved reviews, never typed in. It only runs when `NODE_ENV=development`. Watch lug widths and products are illustrative demo data, not manufacturer specifications.

Coupons to try at checkout: `FLAT200` (₹200 off above ₹1,499), `FESTIVE15` (15% off above ₹2,499, up to ₹500) and `WELCOME10` (10% off, once per customer; Asha has already used it).

| Role | Email | Password |
|---|---|---|
| Admin | `admin@watchstrap.local` | `Admin@12345` |
| Operations staff | `ops@watchstrap.local` | `Staff@12345` |
| Support staff | `support@watchstrap.local` | `Staff@12345` |
| Customer | `asha@example.com` | `Customer@123` |
| Customer | `rahul@example.com` | `Customer@123` |

These accounts exist for local development only.

### Admin panel

Sign in as the admin and you land on **http://localhost:5173/admin** (staff also find an *Admin panel* link in the account menu). Customers who open `/admin` see a "this area is for store staff" page; the API checks the role on every request as well.

| Screen | What you can do |
|---|---|
| Dashboard | Today's and the last 30 days' sales, revenue per day, best sellers, low stock, and orders waiting to be confirmed, packed or shipped, reviews and gallery photos waiting for moderation, and support requests waiting for a reply |
| Reports | Sales for any period (Indian days): totals, revenue per day, COD vs online, best sellers, cancellations and refunds; download every order as CSV |
| Orders | Filter by status, payment, date or customer; confirm → pack → ship → deliver with notes the customer sees; cancel or mark returned (stock comes back, paid orders are refunded) |
| Customers | Search accounts with their orders and spend; create customer or staff accounts; change names and roles; deactivate an account (signs it out everywhere). Admins cannot deactivate or demote themselves. Download the filtered list as CSV |
| Coupons | Percentage or fixed codes with a cap, minimum order, total and per-customer limits and dates; see each code's status and use; "Show on the site" lists a code under Offers available on product pages and at checkout |
| Sets | Strap sets: pick 2 to 4 straps, the set price (checked against buying them separately), an optional cover and dates; see each set's state and orders, turn it off or delete it |
| Promotions | Automatic offers (second strap off, buy X get Y, bundle price, first order, free delivery, free gift), limited to strap types or collections, with a minimum spend, dates, priority and optional limits (uses in all, uses per customer). See each offer's state and how many orders used it, and download which orders used which offer (CSV) |
| Reviews | Publish, reject or hide customer reviews, with a reason the customer sees; filter by status, stars or product |
| Support requests | The contact form inbox: requests that need a reply first, filter by topic or search; reply in the conversation and mark in progress or resolved |
| Customer gallery | Approve or reject customer photos (with a reason the customer sees) before they appear on /gallery |
| Newsletter | Subscribers from the homepage and footer forms; search, unsubscribe or re-subscribe someone, and download the list as CSV |
| Products | Create and edit products, upload photos, and manage each variant's SKU, prices, sale price, stock and fit |
| Inventory | Stock lowest first, with "Low stock only" and "Out of stock only" filters and how many customers wait for each sold-out variant; receive stock or correct a count with a reason (a restock emails the waiting customers), see each variant's full history, and download the list as CSV |
| Catalog settings | Categories, collections, materials, colours and lug widths |
| Watch models | The Find My Strap hierarchy: brand → series → model → size, and how each brand is matched |
| Compatibility | Link straps to smartwatches with their own connector, many at once |
| Pages | About, guides and policies: write with a live preview, publish or move to draft, choose the footer link |
| Blog | Journal posts with a cover image, topics and author; drafts are previewed on the storefront |
| FAQ | Questions by category, with their order and a switch to hide them |
| Store settings | Store name and tagline, support email, phone and hours, social links, free-delivery threshold and fee, announcement bar messages, new-arrival days |
| Homepage | Reorder, show or hide the homepage sections, rename their headings, and choose how many products each product row shows |
| Activity log | Every admin change with who made it and when, filtered by area, date or text, with links to the record |

### Postman

Import the collection [`docs/postman/Watch-Strap-Platform.postman_collection.json`](docs/postman/Watch-Strap-Platform.postman_collection.json) and the environment [`Watch-Strap-Platform.postman_environment.json`](docs/postman/Watch-Strap-Platform.postman_environment.json), then pick the **Watch Strap Platform (local)** environment.
- It has one folder per module (278 requests).
- Every request has a saved example response.
- Run **Auth → Login as admin** and **Login as customer** first. Tokens and ids are saved into collection variables automatically, so the folders can be run top to bottom.
- The environment only sets `baseUrl`. Change it there if your API is not on port 5000.

The whole collection also runs from the command line:

```bash
npx newman run docs/postman/Watch-Strap-Platform.postman_collection.json -e docs/postman/Watch-Strap-Platform.postman_environment.json
```

After changing endpoints:
1. Regenerate the collection with `node docs/postman/build-collection.js`.
2. To refresh the examples, run newman with `--reporters cli,json --reporter-json-export run.json` against a freshly seeded database.
3. Run `node docs/postman/record-examples.js run.json`.
4. Build the collection again.

### Environment variables

| Variable | Example | Required |
|---|---|---|
| `PORT` | `5000` | no |
| `NODE_ENV` | `development` | no |
| `MONGODB_URI` | `mongodb://localhost:27017/watch_strap_platform` | yes |
| `JWT_SECRET` | a long random string | yes |
| `JWT_EXPIRES_IN` | `7d` | no |
| `CLIENT_URL` | `http://localhost:5173` (several allowed, comma-separated). In development any `http://localhost:<port>` is also allowed, so Vite moving to 5174 still works | yes in production |
| `UPLOAD_DIR` | folder for uploaded images (default `backend/uploads`) | no |
| `PUBLIC_BASE_URL` | base of returned image URLs behind a proxy or CDN | no |
| `TRUST_PROXY` | proxy hops to trust for the visitor's address (default `1` in production, off otherwise; `false` turns it off) | no |
| `CLOUDINARY_URL` | `cloudinary://<api_key>:<api_secret>@<cloud_name>` from the Cloudinary dashboard. When set, uploads go to Cloudinary instead of the disk | yes in production |
| `CLOUDINARY_FOLDER` | Cloudinary folder for uploads (default `watch-strap`) | no |
| `SMTP_URL` | `smtps://user:password@smtp.example.com:465` from your email provider. Without it, password reset and verification emails are printed in the API terminal in development, and refused in production | no |
| `EMAIL_FROM` | `Watch Strap Co. <hello@yourdomain.in>`, the sender of those emails | no |
| `APP_URL` | the storefront address used in emailed links (default: the first `CLIENT_URL`) | no |
| `GOOGLE_CLIENT_ID` | the OAuth client id from Google Cloud Console ("Web application", with the storefront address as an authorised JavaScript origin). When set, "Continue with Google" appears on sign-in and sign-up | no |
| `WHATSAPP_TOKEN` | a permanent access token of a system user in Meta Business Manager, with the WhatsApp Business account. With `WHATSAPP_PHONE_NUMBER_ID`, order updates are sent on WhatsApp to customers who ask for them. Without them, development prints the messages in the API terminal and production sends nothing | no |
| `WHATSAPP_PHONE_NUMBER_ID` | the id of the business phone number (WhatsApp Manager → API setup) | no |
| `WHATSAPP_API_VERSION` · `WHATSAPP_TEMPLATE_LANGUAGE` · `WHATSAPP_TEMPLATE_PREFIX` | Graph API version (default `v21.0`), template language (default `en`) and template name prefix (default `order_`) | no |
| `SMS_PROVIDER` | `msg91` sends order updates by SMS (with `MSG91_AUTH_KEY` and `MSG91_TEMPLATE_PLACED` … `_RETURNED`, DLT-approved flow templates) to customers who did not choose WhatsApp. Sign-in codes still need a provider in `modules/auth/sms.js`: they work in development (printed in the API terminal and shown in the sign-in box) and are refused in production | no |
| `SHIPROCKET_EMAIL` · `SHIPROCKET_PASSWORD` | a Shiprocket API user (Settings → API). Shows "Book with Shiprocket" on admin orders | no |
| `SHIPROCKET_PICKUP_LOCATION` · `SHIPROCKET_PARCEL` | the pickup address's nickname in Shiprocket (default `Primary`); parcel size and weight `length,breadth,height,kg` (default `20,12,4,0.2`) | no |
| `SHIPROCKET_WEBHOOK_TOKEN` | the token you give Shiprocket's tracking webhook, pointed at `<API>/api/shipping/courier-updates` | no |
| `REDIS_URL` | `redis://default:password@host:6379`. Keeps rate-limit counts in Redis so several API servers share them; needed only with more than one server | no |

The server refuses to start when a required variable is missing.

### Scripts (backend)

| Command | What it does |
|---|---|
| `npm run dev` | Start with auto-reload (Node's own `--watch`) |
| `npm start` | Start for production |
| `npm test` | Run the API test suite |
| `npm run seed` | Replace the database with demo data (development only). It asks you to type the database name when it already has products (`npm run seed -- --yes` skips the question), and keeps the product photos you uploaded: they are saved to `seed/local/photos.json` (not in Git) before the wipe and put back after |
| `npm run photos:save` | Save the uploaded product photos to `seed/local/photos.json` now (the seed also does it by itself) |
| `npm run setup:live` | Going live: copies this laptop's shop (catalogue, stock, settings, pages; no accounts, orders or reviews) into an **empty** live database and uploads its photos to Cloudinary, then makes the owner account. Takes `LIVE_MONGODB_URI` and `LIVE_CLOUDINARY_URL` for that one command; see [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) step 9 |
| `npm run db:sync-indexes` | Make database indexes match the models. It first repairs data that would break a unique rule (several default addresses, a strap twice in a cart, a product twice in a wishlist) and lists names used twice, which you rename in the admin panel. Run it once after pulling C31, and again after D43/D44 (guest retries and courier tracking numbers have new indexes) |
| `npm run db:migrate` | Run one-off data migrations without wiping anything (for example: policy pages an admin has not edited, and product descriptions that still say "Demo product created by the seed script") |
| `npm run check:services` | Checks every outside service set in `.env` (MongoDB, SMTP, Redis, Shiprocket, WhatsApp, MSG91, Cloudinary, Google) without sending anything, one line each. Run it after adding an account and before going live |

## 🔌 API

Base URL: `/api`. Write routes marked **admin** need an admin JWT (`Authorization: Bearer <token>`). This section is a summary. Every parameter, limit and error case is in **[docs/API.md](docs/API.md)**, and the collections, fields and indexes are in **[docs/DATABASE.md](docs/DATABASE.md)**.

```json
{ "success": true, "message": "...", "data": {}, "meta": { "page": 1, "limit": 10, "total": 42, "totalPages": 5 } }
{ "success": false, "message": "Validation failed", "errors": [{ "field": "email", "message": "..." }] }
```

| Area | Endpoints |
|---|---|
| Auth | `POST /auth/register` · `POST /auth/login` · `POST /auth/forgot-password` · `POST /auth/reset-password` · `POST /auth/verify-email` · `POST /auth/verify-email/resend` · `POST /auth/otp/request` · `POST /auth/otp/verify` (mobile number sign-in) · `POST /auth/google` · `GET /auth/google/config` · `POST /auth/logout` (revokes this token) · `POST /auth/logout-all` · `GET /auth/profile` · `PUT /auth/profile` · `PUT /auth/change-password` |
| Users (admin) | `GET /users?search=&role=&isActive=` (with order count and spend) · `POST /users` · `GET /users/:id` · `PUT /users/:id` (name, role) · `PATCH /users/:id/status` |
| Catalog | `/categories` · `/collections` · `/materials` · `/colors`: `GET /`, `GET /:id`, `POST /` (admin), `PUT /:id` (admin), `PATCH /:id/status` (admin) |
| Products | `GET /products` · `GET /products/:id` · `GET /products/slug/:slug` (with variants) · `POST` · `PUT /:id` · `PATCH /:id/status` (writes admin) |
| Variants | `GET /product-variants` · `GET /:id` · `GET /sku/:sku` · `GET /:id/compatibility` · `POST` · `PUT /:id` · `PATCH /:id/status` (writes admin) |
| Watches | `GET /watch-brands` · `GET /watch-brands/:id/series` · `GET /watch-series/:id/models` · `GET /watch-models?seriesId=` · `GET /watch-models/:id/sizes` · `GET /lug-widths`. Create with `POST /watch-brands`, `POST /watch-brands/:id/series`, `POST /watch-models`, `POST /watch-models/:id/sizes` and `POST /lug-widths`; each level also has `GET /:id`, `PUT /:id` and `PATCH /:id/status` (writes admin) |
| Find My Strap | `GET /compatibility/search` |
| Compatibility (admin) | `GET /compatibility/mappings` · `POST` · `POST /bulk` · `GET /:id` · `PUT /:id` · `DELETE /:id` (deactivates) |
| Uploads | `POST /uploads` (admin; multipart field `images`: 1–10 jpg/png/webp files, 5 MB each; saved as WebP up to 1600 px with a 480 px thumbnail) · `POST /uploads/avatar` (signed in, one photo, 512 px) |
| Exports (admin, CSV) | `GET /admin/exports/customers` · `GET /admin/exports/inventory` · `GET /admin/exports/subscribers` · `GET /admin/exports/promotion-usage` (each with its screen's filters; every download is in the activity log) |
| Newsletter | `POST /newsletter/subscribe` · `POST /newsletter/unsubscribe` (public) · `GET /newsletter/subscribers` · `PATCH /newsletter/subscribers/:id/status` (admin) |
| Back-in-stock alerts | `POST /stock-alerts` (guests too) · `GET /stock-alerts/mine` · `DELETE /stock-alerts/:id` (customer) |
| Strap sets | `GET /bundles` · `GET /bundles/slug/:slug` (public) · `POST /cart/items/bulk` (customer, a whole set) · `GET /bundles/all` · `POST` · `GET /:id` · `PUT /:id` · `PATCH /:id/status` · `DELETE /:id` (admin) |
| Search and My Watches | `GET /search/suggest?q=` (public) · `GET /products?ids=` (recently viewed) · `GET /my-watches` · `POST /my-watches` · `PATCH /my-watches/:id` · `DELETE /my-watches/:id` · `GET /my-watches/fits?variantId=` (customer) |
| Gallery | `GET /gallery` (public, approved) · `POST /uploads/gallery` · `POST /gallery` · `GET /gallery/mine` · `GET /gallery/my-straps` · `DELETE /gallery/:id` (customer) · `GET /gallery/manage` · `PATCH /gallery/:id/status` (admin) |
| Support | `POST /support` (contact form, guests too) · `GET /support/mine` · `GET /support/mine/:id` · `POST /support/mine/:id/replies` (customer) · `GET /support` · `GET /support/:id` · `POST /support/:id/replies` · `PATCH /support/:id/status` (admin) |
| Addresses (customer) | `GET /addresses` · `POST` · `GET /:id` · `PUT /:id` · `PATCH /:id/default` · `DELETE /:id` |
| Cart | `POST /cart/preview` (guest, public) · `GET /cart` · `POST /cart/items` · `POST /cart/items/bulk` · `PUT /cart/items/:variantId` · `DELETE /cart/items/:variantId` · `DELETE /cart` · `POST /cart/merge` |
| Wishlist (customer) | `GET /wishlist` · `POST /wishlist/:productId` · `DELETE /wishlist/:productId` |
| Promotions | `GET /promotions/live` (public) · `GET /promotions?state=&type=&search=` · `POST` · `GET /:id` · `PUT /:id` · `PATCH /:id/status` (admin) |
| Coupons | `GET /coupons/offers` (public, the codes shown on the site) · `POST /coupons/validate` (customer) · `GET /coupons` · `POST` · `GET /:id` · `PUT /:id` · `PATCH /:id/status` (admin) |
| Orders | `POST /orders/quote` · `POST /orders` (`Idempotency-Key` header) · `GET /orders` (own; admins see all, with `status`, `paymentStatus`, `paymentMethod`, `search` by order number or customer, `from`/`to`, `sort`, and per-status counts) · `GET /orders/:id` · `PATCH /orders/:id/cancel` · `PATCH /orders/:id/status` (admin) |
| Payments (customer) | `POST /payments/create` · `POST /payments/verify` · `GET /payments/:id` |
| Inventory (admin) | `GET /inventory?lowStock=true&outOfStock=true&search=` · `POST /inventory/adjust` · `GET /inventory/:variantId/history` |
| Reviews | `GET /products/:id/reviews?sort=newest\|highest\|lowest&rating=` (public, approved only, with the stars breakdown) · `POST /reviews` · `GET /reviews/highlights` (public, homepage) · `GET /reviews/mine` · `PUT /reviews/:id` (customer) · `POST /uploads/reviews` (customer, up to 3 photos) · `GET /reviews?status=pending` · `PATCH /reviews/:id/status` (admin) |
| Content | `GET /pages` · `GET /pages/slug/:slug` · `GET /blog?tag=&search=` · `GET /blog/tags` · `GET /blog/slug/:slug` · `GET /faqs` (public; admins add `?includeDrafts=true` or `?includeInactive=true`) · `POST`, `PUT /:id`, `PATCH /:id/status` on `/pages`, `/blog` and `/faqs` (admin) |
| Store settings | `GET /settings` (public) · `PUT /settings` (admin, partial; `homepageSections` is the full list in order) |
| Activity log (admin) | `GET /admin/activity?entityType=&entityId=&actorId=&search=&from=&to=` |
| Dashboard & reports (admin) | `GET /admin/dashboard` · `GET /admin/reports/sales?from=2026-09-01&to=2026-09-30` (add `&format=csv` to download) |

Catalog, watch, coupon and user records and compatibility mappings are never deleted, only deactivated. Addresses, cart lines and wishlist entries are really removed. Products and the watch hierarchy hide inactive records unless an admin asks for `?includeInactive=true`; the reference lists (`/categories`, `/collections`, `/materials`, `/colors`) and `/product-variants` filter with `?isActive=true|false` instead. Prices in JSON bodies are integer paise (₹2,499 = `249900`); prices in query strings are rupees.

**Product listing:** `GET /products?search=&category=&collection=&material=&color=&lugWidth=20mm&minPrice=&maxPrice=&minRating=&inStock=&onSale=&newArrival=&bestSeller=&featured=&sort=&page=&limit=`. `sort` is one of `relevance`, `newest`, `oldest`, `price_asc`, `price_desc`, `best_selling`, `top_rated`, `featured`. Pages hold 10 items by default, up to 50.

**Find My Strap:** `GET /compatibility/search?brand=seiko&series=presage&model=cocktail-time&size=40.5mm`, or `?lugWidth=20mm` for watches not in the catalogue. The same material, colour, strap type, price and stock filters apply. Results are product cards with the matching variant ids; when nothing matches in lug-width mode, nearby in-stock widths come back as `suggestions`.

**Checkout:** the order is priced by the same function as the cart and the checkout quote, so the customer is charged exactly what they were shown. With a replica set (MongoDB Atlas, the test database) the order is written in a MongoDB transaction; on a standalone local `mongod`, which cannot run transactions, every step registers how to undo itself and a failed checkout is rolled back. **Online payment is Razorpay** once `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` are set (test keys take no money): its checkout opens on the payment page, the server checks the signature and the payment itself, a webhook confirms payments whose tab was closed, and cancelling or returning a paid order refunds it through Razorpay. Without keys, development uses a simulated gateway (`mockpay`, no money, no signature check) and production offers cash on delivery only.

| Status | Meaning |
|---|---|
| 400 | Validation failed, invalid id or a broken business rule |
| 401 | Missing, invalid or expired token, or inactive account |
| 403 | Logged in without the required role, or reviewing an order that is not yours or not delivered yet |
| 404 | Record or route not found |
| 409 | Duplicate (email, SKU, slug, mapping), or stock or an order changed meanwhile |
| 413 | Uploaded file over 5 MB |
| 429 | Too many requests: 10 logins or registrations per 15 minutes per IP, 300 requests overall (ten times more in development) |
| 500 | Unexpected error, with a generic message (stack traces only in development) |

## 🧪 Testing

```bash
cd backend
npm test
```

The tests start a throwaway in-memory MongoDB, so no local database is needed. They cover authentication and token revocation, admin-only access, validation, duplicate handling, derived product pricing, search and filters, both Find My Strap modes, image uploads, cart and addresses, every coupon rule, checkout (including two buyers racing for the last units, idempotent retries and rollback without transactions), the order lifecycle, mock payments, the stock ledger, the dashboard and sales reports (Indian days, CSV), user management, every admin-only route, and the seed data itself.

```bash
cd frontend
npm test                    # component tests (Vitest)
npm run lint
```

The frontend tests cover forms and their validation, route guards, the cart, checkout, orders, reviews, every admin screen, and the loading, empty and error states.

```bash
cd e2e
npm install
npx playwright install chromium   # once (locally the installed Chrome is used)
npm test                          # browser journeys, phone widths and the axe audit
npm run lighthouse                # Lighthouse on the production build
```

The browser tests (`e2e/`, Playwright) start their own API on port 5055 and storefront on 5180 against a separate database, `watch_strap_e2e`, which they seed and drop again: your own database and dev servers are never touched (MongoDB must be running). They cover a guest finding a strap with Find My Strap, ordering cash on delivery and tracking it from another device; a guest buying a Watch Reborn watch and a strap that fits it in one order; filtering watches and paying online above the COD limit; two shoppers and one vintage piece; shipping a watch with its serial number and downloading the GST invoice; a customer paying online; search typos; operations staff shipping with a courier and the courier's webhook delivering; each staff role's view of the admin panel; and no sideways scrolling at 390px on 19 pages. The axe audit checks WCAG 2.1 A/AA on the storefront (light and dark), the account and the admin, and fails on any serious or critical problem. `npm run lighthouse` scores the home, shop, product, Find My Strap, Watch Reborn home, All watches and a watch page on a throttled phone and fails below 70 performance, 95 accessibility, 90 best practices or 90 SEO (last run: 80–95 performance, 98–100 for the rest). GitHub Actions (`.github/workflows/ci.yml`) runs all of it on every push and pull request. Earlier manual QA is in [docs/QA_REPORT.md](docs/QA_REPORT.md).

## ⚠️ Known limitations

- **Partial returns are refunded by hand for cash on delivery.** A return request that takes back only some items refunds through Razorpay when the order was paid with Razorpay; for cash on delivery the team pays the amount back by UPI or bank transfer and notes it. Every completed return with a refund gets a GST credit note (PDF) against the invoice.
- **Cart reminders need SMTP too.** The "you left something in your cart" email (Store settings → Cart reminders) is checked every 15 minutes by the API process itself; with several API servers each checks, but a cart is claimed before its email goes, so it is sent once.
- **Team alerts need SMTP.** New-order and low-stock emails for the team (Store settings → Team alerts) are sent through the same SMTP as customer emails; without `SMTP_URL`, development prints them in the API terminal and production sends nothing.
- **Online payment needs Razorpay keys before launch.** The Razorpay code is built and tested against a mocked Razorpay API (D42). Add `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` and the webhook (`<API>/api/payments/razorpay-webhook`, events `payment.captured` and `order.paid`, secret in `RAZORPAY_WEBHOOK_SECRET`), make one test-mode payment and one refund, then switch to live keys. Without keys, production offers cash on delivery only, so orders above the COD limit (most watches) cannot be placed.
- **Emails need an SMTP account.** Password reset and email verification are built; set `SMTP_URL` and `EMAIL_FROM` before going live (until then, development prints the emails in the API terminal). Order updates (placed, shipped, delivered, cancelled, returned) are emailed to every customer with an email, including guests. Admins write newsletters, send themselves a test and then send them to every subscriber; a guest who uses the contact form follows the replies on a private page and is emailed each one.
- **WhatsApp updates need a WhatsApp Business account before launch.** Set `WHATSAPP_TOKEN` and `WHATSAPP_PHONE_NUMBER_ID`, and create these five templates in WhatsApp Manager (category Utility, language English) with exactly these bodies; until they are approved, sends fail and show as "Not delivered" on the admin order page, where they can be sent again. Without the variables, production sends nothing and checkout hides the option.

| Template name | Body |
|---|---|
| `order_placed` | Hi {{1}}, thank you for your order {{2}} of {{3}} from Watch Strap Co. Expected delivery: {{4}}. We will message you when it ships. Track it here: {{5}} |
| `order_shipped` | Hi {{1}}, your Watch Strap Co. order {{2}} has shipped. {{3}} Track it here: {{4}} |
| `order_delivered` | Hi {{1}}, your Watch Strap Co. order {{2}} has been delivered. We hope you love it. Tell us how it fits: {{3}} |
| `order_cancelled` | Hi {{1}}, your Watch Strap Co. order {{2}} has been cancelled. {{3}} Details: {{4}} |
| `order_returned` | Hi {{1}}, we have received the return of your Watch Strap Co. order {{2}}. {{3}} Details: {{4}} |

- **Mobile number sign-in needs MSG91 before launch.** The account menu's "Login / Sign up" sends a 6-digit code to a mobile number. With `SMS_PROVIDER=msg91`, `MSG91_AUTH_KEY` and `MSG91_TEMPLATE_OTP` (a DLT-approved flow template whose `##var1##` is the code) the code is sent by SMS, in development too; tested against a mocked MSG91 only, so sign in once with a real number. Without them, development prints the code in the API terminal and shows it under the code box, and production refuses mobile sign-in (503). Accounts made by mobile number have no email or password; email sign-in keeps working for everyone else.
- **Images are stored on the server's disk by default** (`backend/uploads`). Set `CLOUDINARY_URL` to store new uploads on Cloudinary instead (tested with a mocked Cloudinary; try one real upload after adding the key). Images already on disk are not moved. Photos uploaded before C36 (2026-10-14) keep their original size and have no thumbnail; upload them again to get both.
- **India only.** Prices are in INR, addresses must be Indian (6-digit PIN code, 10-digit mobile), and GST is included in prices with no separate tax line.
- **Shipping is a flat rule:** free above a threshold, otherwise one fee (both set in Store settings, ₹1,999 and ₹99 by default). Staff type the courier and tracking number when they ship, or book the parcel with Shiprocket once `SHIPROCKET_EMAIL` and `SHIPROCKET_PASSWORD` are set; Shiprocket's tracking webhook (`SHIPROCKET_WEBHOOK_TOKEN`) then marks orders shipped and delivered. The Shiprocket calls are tested against a mocked API only: book one real parcel before relying on it.
- **Order SMS need a provider.** With `SMS_PROVIDER=msg91`, an auth key and DLT-approved templates, customers who did not choose WhatsApp get an SMS for each update; without them no SMS is sent.
- **Policy pages are sample text.** The shipping, returns, privacy and terms pages in the demo data must be replaced with a store's own, reviewed text before going live.
- **Demo data is illustrative.** Watch lug widths and products are examples, not manufacturer specifications.
- **Runs on free plans.** The live site uses Render, MongoDB Atlas and Cloudinary free tiers ([docs/DEPLOYMENT.md](docs/DEPLOYMENT.md)). Render's free server sleeps after 15 idle minutes (an uptime monitor keeps it awake) and blocks the usual email ports, so email goes through a provider on port 2525.

## 🗺️ Roadmap

| Milestone | Scope | Status |
|---|---|---|
| M0 | Stabilize backend: admin auth, unified errors and validation, tests | Done |
| M1 | Catalog + watches API: schema cleanup, watch hierarchy CRUD, **Find My Strap**, search/filter/sort/pagination, image upload, seed data, Postman collection | Done |
| M2 | React storefront: layout, mega menu, home, shop, product page, Find My Strap | Done |
| M3 | Cart, wishlist, addresses | Done |
| M4 | Checkout, orders, coupons, COD + mock online payment, inventory, order tracking | Done |
| M5 | Admin back office: dashboard, reports, orders, customers, coupons, products, inventory, catalog, watches, compatibility | Done |
| M6 | Verified reviews with photos, QA, documentation | Done |
| M7 | Tier 2: store settings, homepage sections, activity log, promotions, CMS pages, blog and FAQ, customer gallery, newsletter, support requests, CSV exports, M7 QA | Done |
| M8 | Account extras: profile page, mobile number sign-in, Google sign-in, forgot password, email verification, sign out everywhere, M8 QA | Done |
| M9 | Shopping extras: My Watches, lug width guide, recently viewed, back-in-stock alerts, compare, search suggestions, strap sets (bundles) | Done, see the [QA report](docs/QA_REPORT.md) |
| M10 | Launch: smaller first load and installable app, dark mode, WhatsApp order updates, live deployment on Render, MongoDB Atlas and Cloudinary | Done, live since 2 December 2026 |
| M11 | Watch Reborn: new and vintage watches, watch pages with the straps that fit, COD limit, vintage holds, serial numbers, GST invoices and credit notes, returns | Done |

## 📚 Documentation

| Document | What is in it |
|---|---|
| [Master specification](docs/Watch_Strap_Master_Specification.pdf) | Scope, data model, business rules, API contract and roadmap |
| [API reference](docs/API.md) | Every endpoint with its access, parameters, limits and errors |
| [Database notes](docs/DATABASE.md) | Collections, fields, relationships and indexes |
| [QA report](docs/QA_REPORT.md) | The acceptance checklist, how each item was tested, and bugs fixed |
| [Postman collection](docs/postman/) | 278 requests, with an environment and example responses |
| [Deployment guide](docs/DEPLOYMENT.md) | How the live site runs on free plans, step by step |

## 👤 Author

Designed and built solo by [Asif Ghaus](https://github.com/asifghaus350), with an AI coding assistant (Claude Code) as a pair programmer. The working notes for the assistant are in [CLAUDE.md](CLAUDE.md).

## ©️ Copyright

© 2026 Asif Ghaus / Watch Strap Co. All rights reserved. This code is shared so it can be read and reviewed. It is not open source: please do not copy, reuse or redistribute it, in whole or in part, without written permission.
