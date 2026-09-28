# Watch Strap Platform

A full-stack e-commerce platform for watch straps, built with the MERN stack. Its core feature is **Find My Strap**: a customer picks their watch (brand → series → model → size) and sees only the straps that fit it.

The platform targets the Indian market (INR, COD + online payments) and is designed as a production-style product, not a CRUD demo.

> **Status:** in active development. The backend foundation and catalog are done; Find My Strap, commerce and the React storefront are next. See the roadmap below.

## ✨ Highlights

- **Two compatibility modes.** Traditional watches (Seiko, Rolex…) match by lug width with no per-strap data entry. Smartwatches with proprietary fittings (Apple Watch, Garmin) use explicit compatibility mappings that can target a whole brand, a series, a model or a single size.
- **Products and variants.** A product is the marketing identity; each variant has its own SKU, price, stock, material, colour and lug width. The product's "From ₹X" price and sale badge are derived automatically from its active variants.
- **Money as integer paise.** No floating-point rounding errors in prices or totals.
- **Secure by default.** JWT auth with token revocation (password change or account deactivation logs out every device), role-based access, rate-limited login, and server-side validation that strips unknown and server-controlled fields.
- **One API contract.** Every response uses the same envelope; every error maps to the right HTTP status.
- **Tested.** 64 API tests run against an in-memory MongoDB.

## 🛠️ Tech stack

| Layer | Technology |
|---|---|
| Backend | Node.js, Express 5, MongoDB, Mongoose 9 |
| Auth & security | JWT, bcryptjs, Helmet, CORS, express-rate-limit |
| Validation | express-validator |
| Testing | Jest, Supertest, mongodb-memory-server |
| Frontend (planned) | React 19, Vite, Tailwind CSS 4, React Router, TanStack Query |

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
│   │   │   ├── auth/  users/  catalog/  watches/  compatibility/
│   │   ├── utils/
│   │   ├── app.js
│   │   └── server.js
│   ├── seed/              seed, migration and index-sync scripts
│   └── tests/
├── frontend/              React app (in progress)
└── docs/                  master specification (PDF, DOCX)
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
npm run db:sync-indexes     # create database indexes
npm run seed                # create a local admin account
npm run dev                 # http://localhost:5000
```

Check that it runs: `GET http://localhost:5000/api/health`.

### Environment variables

| Variable | Example | Required |
|---|---|---|
| `PORT` | `5000` | no |
| `NODE_ENV` | `development` | no |
| `MONGODB_URI` | `mongodb://localhost:27017/watch_strap_platform` | yes |
| `JWT_SECRET` | a long random string | yes |
| `JWT_EXPIRES_IN` | `7d` | no |
| `CLIENT_URL` | `http://localhost:5173` | no |

The server refuses to start when a required variable is missing.

### Scripts (backend)

| Command | What it does |
|---|---|
| `npm run dev` | Start with auto-reload |
| `npm start` | Start for production |
| `npm test` | Run the API test suite |
| `npm run seed` | Create the local admin account (credentials are printed) |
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
| Users (admin) | `GET /users/:id` · `PATCH /users/:id/status` |
| Catalog | `/categories` · `/collections` · `/materials` · `/colors`: `GET /`, `GET /:id`, `POST /` (admin), `PUT /:id` (admin), `PATCH /:id/status` (admin) |
| Products | `GET /products` · `GET /products/:id` · `GET /products/slug/:slug` · `POST` · `PUT /:id` · `PATCH /:id/status` (writes admin) |
| Variants | `GET /product-variants` · `GET /:id` · `GET /sku/:sku` · `POST` · `PUT /:id` · `PATCH /:id/status` (writes admin) |
| Watches | `GET /watch-brands` · `GET /watch-brands/:id/series` · `GET /watch-series/:id/models` · `GET /watch-models/:id/sizes` · `GET /lug-widths`, plus `GET /:id`, `POST`, `PUT /:id` and `PATCH /:id/status` on each level (writes admin) |
| Compatibility (admin) | `GET /compatibility/mappings` · `POST` · `GET /:id` · `PUT /:id` · `DELETE /:id` (deactivates) |

Records are never hard-deleted; they are deactivated. Admins can list inactive records with `?includeInactive=true`.

| Status | Meaning |
|---|---|
| 400 | Validation failed, invalid id or a broken business rule |
| 401 | Missing, invalid or expired token, or inactive account |
| 403 | Logged in without the required role |
| 404 | Record or route not found |
| 409 | Duplicate (email, SKU, slug, mapping) |

## 🧪 Testing

```bash
cd backend
npm test
```

The tests start a throwaway in-memory MongoDB, so no local database is needed. They cover authentication and token revocation, admin-only access, validation, duplicate handling, derived product pricing and the compatibility rules.

## 🗺️ Roadmap

| Milestone | Scope | Status |
|---|---|---|
| M0 | Stabilize backend: admin auth, unified errors and validation, tests | Done |
| M1 | Catalog + watches API: schema cleanup, watch hierarchy CRUD, **Find My Strap**, search/filter/sort/pagination, image upload, seed data | In progress |
| M2 | React storefront: layout, mega menu, home, shop, product page, Find My Strap | Planned |
| M3 | Cart, wishlist, addresses | Planned |
| M4 | Checkout, orders, COD + mock online payment, inventory | Planned |
| M5 | Admin back office | Planned |
| M6 | Verified reviews, QA, Postman collection, documentation | Planned |
| M7 | Promotions, CMS, blog, customer gallery, newsletter | Planned |

The full product specification (data model, API contract, business rules) is in [`docs/`](docs/).

## 👤 Author

Built by [Asif Ghaus](https://github.com/asifghaus350).
