# Watch Strap Platform

A full-stack e-commerce platform for watch straps, built with the MERN stack. Its core feature is **Find My Strap**: a customer picks their watch (brand → series → model → size) and sees only the straps that fit it.

The platform targets the Indian market (INR, COD + online payments) and is designed as a production-style product, not a CRUD demo.

> **Status:** in active development. The storefront, Find My Strap, cart, checkout (COD and a simulated online payment), orders, inventory, the admin back office and verified reviews work end to end and have been through a full QA pass ([QA report](docs/QA_REPORT.md)); final documentation is next. See the roadmap below.

## ✨ Highlights

- **Two compatibility modes.** Traditional watches (Seiko, Rolex…) match by lug width with no per-strap data entry. Smartwatches with proprietary fittings (Apple Watch, Garmin) use explicit compatibility mappings that can target a whole brand, a series, a model or a single size. Proprietary straps never show up for traditional watches, even if they record a width.
- **Products and variants.** A product is the marketing identity; each variant has its own SKU, price, stock, material, colour and lug width. The product's "From ₹X" price and sale badge are derived automatically from its active variants.
- **Real search.** One request searches names, SKUs and material/colour/collection names, ranks by relevance, and combines variant-level filters so they must hold for the same variant.
- **Safe image uploads.** Files are identified by their bytes, not their name, and get random file names.
- **Money as integer paise.** No floating-point rounding errors in prices or totals.
- **Secure by default.** JWT auth with token revocation (password change or account deactivation logs out every device), role-based access, rate-limited login, and server-side validation that strips unknown and server-controlled fields.
- **One API contract.** Every response uses the same envelope; every error maps to the right HTTP status.
- **Checkout that cannot oversell.** Stock is taken with one atomic check-and-decrement per item, and the whole order (stock, stock ledger, coupon use, order, payment, emptied cart) is written all-or-nothing. A retried checkout with the same `Idempotency-Key` returns the first order instead of placing a second one.
- **Order lifecycle with side effects.** Placed → confirmed → packed → shipped → delivered, with cancellation and returns that put stock back, refund paid orders and release coupon uses. Every stock change is recorded in an append-only ledger.
- **An admin panel to run the store.** Dashboard and sales reports, order fulfilment, products with photo uploads and variants, stock with a full history, customers and staff accounts, coupons, the watch catalogue and strap compatibility, all without touching the API by hand. It loads as a separate bundle, so shoppers never download it.
- **Verified reviews.** Only a customer whose order was delivered can review that strap, once per item, with up to 3 photos. Every review waits for an admin to publish it, and product ratings are calculated from published reviews only.
- **Tested.** 285 API tests run against in-memory MongoDB (both a replica set and a standalone server), including a check that every admin route turns away visitors and customers; 129 frontend tests; and a 132-request Postman collection covers the same API.

## 🛠️ Tech stack

| Layer | Technology |
|---|---|
| Backend | Node.js, Express 5, MongoDB, Mongoose 9 |
| Auth & security | JWT, bcryptjs, Helmet, CORS, express-rate-limit |
| Validation | express-validator |
| Uploads | Multer (local disk storage) |
| Frontend | React 19, Vite, Tailwind CSS 4, React Router, TanStack Query, Axios |
| Testing | Jest, Supertest, mongodb-memory-server (backend); Vitest, Testing Library (frontend) |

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
│   │   ├── utils/
│   │   ├── app.js
│   │   └── server.js
│   ├── seed/              demo data, seed, migration and index-sync scripts
│   ├── uploads/           uploaded images (created at runtime, not in Git)
│   └── tests/
├── frontend/              React storefront (pages, components, contexts, hooks)
└── docs/                  master specification (PDF, DOCX) and Postman collection
```

Requests flow through `route → auth → validation → controller → service → model`. Controllers only handle HTTP; business rules live in services.

## 🚀 Getting started

### Prerequisites

- Node.js 20 or newer
- MongoDB 7 or newer, running locally or on MongoDB Atlas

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
npm run dev                 # http://localhost:5173
```

The storefront calls `http://localhost:5000/api` by default; set `VITE_API_BASE_URL` in `frontend/.env` to use another backend.

### Demo data

`npm run seed` wipes the database and loads 8 watch brands (Apple, Google, Garmin, Samsung, Seiko, Casio, Titan, Fossil), 24 products with 2–6 variants each (110 in all), compatibility mappings, a saved address for each customer, 3 coupons, 9 orders in different states (placed through the real checkout, so stock and the stock ledger match) and 8 verified reviews of the delivered ones (6 approved, 1 waiting for moderation, 1 rejected). Product ratings are calculated from the approved reviews, never typed in. It only runs when `NODE_ENV=development`. Watch lug widths and products are illustrative demo data, not manufacturer specifications.

Coupons to try at checkout: `FLAT200` (₹200 off above ₹1,499), `FESTIVE15` (15% off above ₹2,499, up to ₹500) and `WELCOME10` (10% off, once per customer; Asha has already used it).

| Role | Email | Password |
|---|---|---|
| Admin | `admin@watchstrap.local` | `Admin@12345` |
| Customer | `asha@example.com` | `Customer@123` |
| Customer | `rahul@example.com` | `Customer@123` |

These accounts exist for local development only.

### Admin panel

Sign in as the admin and you land on **http://localhost:5173/admin** (staff also find an *Admin panel* link in the account menu). Customers who open `/admin` see a "this area is for store staff" page; the API checks the role on every request as well.

| Screen | What you can do |
|---|---|
| Dashboard | Today's and the last 30 days' sales, revenue per day, best sellers, low stock, and orders waiting to be confirmed, packed or shipped, and reviews waiting for moderation |
| Reports | Sales for any period (Indian days): totals, revenue per day, COD vs online, best sellers, cancellations and refunds; download every order as CSV |
| Orders | Filter by status, payment, date or customer; confirm → pack → ship → deliver with notes the customer sees; cancel or mark returned (stock comes back, paid orders are refunded) |
| Customers | Search accounts with their orders and spend; create customer or staff accounts; change names and roles; deactivate an account (signs it out everywhere). Admins cannot deactivate or demote themselves |
| Coupons | Percentage or fixed codes with a cap, minimum order, total and per-customer limits and dates; see each code's status and use |
| Reviews | Publish, reject or hide customer reviews, with a reason the customer sees; filter by status, stars or product |
| Products | Create and edit products, upload photos, and manage each variant's SKU, prices, sale price, stock and fit |
| Inventory | Stock lowest first, receive stock or correct a count with a reason, and see each variant's full history |
| Catalog settings | Categories, collections, materials, colours and lug widths |
| Watch models | The Find My Strap hierarchy: brand → series → model → size, and how each brand is matched |
| Compatibility | Link straps to smartwatches with their own connector, many at once |

### Postman

Import [`docs/postman/Watch-Strap-Platform.postman_collection.json`](docs/postman/Watch-Strap-Platform.postman_collection.json). Run **Auth → Login as admin** and **Login as customer** first: tokens and ids are saved into collection variables automatically, so the folders can be run top to bottom. After changing endpoints, regenerate it with `node docs/postman/build-collection.js`.

### Environment variables

| Variable | Example | Required |
|---|---|---|
| `PORT` | `5000` | no |
| `NODE_ENV` | `development` | no |
| `MONGODB_URI` | `mongodb://localhost:27017/watch_strap_platform` | yes |
| `JWT_SECRET` | a long random string | yes |
| `JWT_EXPIRES_IN` | `7d` | no |
| `CLIENT_URL` | `http://localhost:5173` | no |
| `UPLOAD_DIR` | folder for uploaded images (default `backend/uploads`) | no |
| `PUBLIC_BASE_URL` | base of returned image URLs behind a proxy or CDN | no |

The server refuses to start when a required variable is missing.

### Scripts (backend)

| Command | What it does |
|---|---|
| `npm run dev` | Start with auto-reload |
| `npm start` | Start for production |
| `npm test` | Run the API test suite |
| `npm run seed` | Replace the database with demo data (development only) |
| `npm run db:sync-indexes` | Make database indexes match the models |
| `npm run db:migrate` | Run one-off data migrations |

## 🔌 API

Base URL: `/api`. Write routes marked **admin** need an admin JWT (`Authorization: Bearer <token>`).

```json
{ "success": true, "message": "...", "data": {}, "meta": { "page": 1, "limit": 10, "total": 42, "totalPages": 5 } }
{ "success": false, "message": "Validation failed", "errors": [{ "field": "email", "message": "..." }] }
```

| Area | Endpoints |
|---|---|
| Auth | `POST /auth/register` · `POST /auth/login` · `POST /auth/logout` · `GET /auth/profile` · `PUT /auth/profile` · `PUT /auth/change-password` |
| Users (admin) | `GET /users?search=&role=&isActive=` (with order count and spend) · `POST /users` · `GET /users/:id` · `PUT /users/:id` (name, role) · `PATCH /users/:id/status` |
| Catalog | `/categories` · `/collections` · `/materials` · `/colors`: `GET /`, `GET /:id`, `POST /` (admin), `PUT /:id` (admin), `PATCH /:id/status` (admin) |
| Products | `GET /products` · `GET /products/:id` · `GET /products/slug/:slug` (with variants) · `POST` · `PUT /:id` · `PATCH /:id/status` (writes admin) |
| Variants | `GET /product-variants` · `GET /:id` · `GET /sku/:sku` · `GET /:id/compatibility` · `POST` · `PUT /:id` · `PATCH /:id/status` (writes admin) |
| Watches | `GET /watch-brands` · `GET /watch-brands/:id/series` · `GET /watch-series/:id/models` · `GET /watch-models/:id/sizes` · `GET /lug-widths`, plus `GET /:id`, `POST`, `PUT /:id` and `PATCH /:id/status` on each level (writes admin) |
| Find My Strap | `GET /compatibility/search` |
| Compatibility (admin) | `GET /compatibility/mappings` · `POST` · `POST /bulk` · `GET /:id` · `PUT /:id` · `DELETE /:id` (deactivates) |
| Uploads (admin) | `POST /uploads` (multipart field `images`: 1–10 jpg/png/webp files, 5 MB each) |
| Addresses (customer) | `GET /addresses` · `POST` · `GET /:id` · `PUT /:id` · `PATCH /:id/default` · `DELETE /:id` |
| Cart | `POST /cart/preview` (guest, public) · `GET /cart` · `POST /cart/items` · `PUT /cart/items/:variantId` · `DELETE /cart/items/:variantId` · `DELETE /cart` · `POST /cart/merge` |
| Wishlist (customer) | `GET /wishlist` · `POST /wishlist/:productId` · `DELETE /wishlist/:productId` |
| Coupons | `POST /coupons/validate` (customer) · `GET /coupons` · `POST` · `GET /:id` · `PUT /:id` · `PATCH /:id/status` (admin) |
| Orders | `POST /orders/quote` · `POST /orders` (`Idempotency-Key` header) · `GET /orders` (own; admins see all, with `status`, `paymentStatus`, `paymentMethod`, `search` by order number or customer, `from`/`to`, `sort`, and per-status counts) · `GET /orders/:id` · `PATCH /orders/:id/cancel` · `PATCH /orders/:id/status` (admin) |
| Payments (customer) | `POST /payments/create` · `POST /payments/verify` · `GET /payments/:id` |
| Inventory (admin) | `GET /inventory?lowStock=true&search=` · `POST /inventory/adjust` · `GET /inventory/:variantId/history` |
| Reviews | `GET /products/:id/reviews?sort=newest\|highest\|lowest&rating=` (public, approved only, with the stars breakdown) · `POST /reviews` · `GET /reviews/mine` · `PUT /reviews/:id` (customer) · `POST /uploads/reviews` (customer, up to 3 photos) · `GET /reviews?status=pending` · `PATCH /reviews/:id/status` (admin) |
| Dashboard & reports (admin) | `GET /admin/dashboard` · `GET /admin/reports/sales?from=2026-09-01&to=2026-09-30` (add `&format=csv` to download) |

Records are never hard-deleted; they are deactivated. Admins can list inactive records with `?includeInactive=true`. Prices in JSON bodies are integer paise (₹2,499 = `249900`); prices in query strings are rupees.

**Product listing:** `GET /products?search=&category=&collection=&material=&color=&lugWidth=20mm&minPrice=&maxPrice=&minRating=&inStock=&onSale=&newArrival=&bestSeller=&featured=&sort=&page=&limit=`. `sort` is one of `relevance`, `newest`, `oldest`, `price_asc`, `price_desc`, `best_selling`, `top_rated`, `featured`. Pages hold 10 items by default, up to 50.

**Find My Strap:** `GET /compatibility/search?brand=seiko&series=presage&model=cocktail-time&size=40.5mm`, or `?lugWidth=20mm` for watches not in the catalogue. The same material, colour, strap type, price and stock filters apply. Results are product cards with the matching variant ids; when nothing matches in lug-width mode, nearby in-stock widths come back as `suggestions`.

**Checkout:** the order is priced by the same function as the cart and the checkout quote, so the customer is charged exactly what they were shown. With a replica set (MongoDB Atlas, the test database) the order is written in a MongoDB transaction; on a standalone local `mongod`, which cannot run transactions, every step registers how to undo itself and a failed checkout is rolled back. **Online payment is simulated** (`mockpay`): it follows a real gateway's create → pay → verify steps but takes no money and has no signature check, so it is for demos only.

| Status | Meaning |
|---|---|
| 400 | Validation failed, invalid id or a broken business rule |
| 401 | Missing, invalid or expired token, or inactive account |
| 403 | Logged in without the required role |
| 404 | Record or route not found |
| 409 | Duplicate (email, SKU, slug, mapping), or stock or an order changed meanwhile |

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

## 🗺️ Roadmap

| Milestone | Scope | Status |
|---|---|---|
| M0 | Stabilize backend: admin auth, unified errors and validation, tests | Done |
| M1 | Catalog + watches API: schema cleanup, watch hierarchy CRUD, **Find My Strap**, search/filter/sort/pagination, image upload, seed data, Postman collection | Done |
| M2 | React storefront: layout, mega menu, home, shop, product page, Find My Strap | Done |
| M3 | Cart, wishlist, addresses | Done |
| M4 | Checkout, orders, coupons, COD + mock online payment, inventory, order tracking | Done |
| M5 | Admin back office: dashboard, reports, orders, customers, coupons, products, inventory, catalog, watches, compatibility | Done |
| M6 | Verified reviews with photos, QA, documentation | In progress (reviews and QA done) |
| M7 | Promotions, CMS, blog, customer gallery, newsletter | Planned |
| M8 | Account extras: forgot password, email verification, profile edit, log out everywhere, Google sign-in, mobile OTP | Planned |
| M9 | Shopping extras: My Watches, lug width guide, recently viewed, back-in-stock alerts, compare, search suggestions, bundles | Planned |
| M10 | Launch: live deploy, PWA, dark mode, WhatsApp updates, strap-on-watch preview | Planned |

The full product specification (data model, API contract, business rules) is in [`docs/`](docs/).

## 👤 Author

Built by [Asif Ghaus](https://github.com/asifghaus350).
