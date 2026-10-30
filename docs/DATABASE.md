# Database and index notes

This document describes the data model of the Watch Strap Platform as it is defined in code. The source of truth is `backend/src/models/`, together with the services in `backend/src/modules/` that enforce rules the schemas cannot express on their own. If this file and the code disagree, the code wins.

## 1. Overview and conventions

The backend uses **MongoDB** through **Mongoose 9** (`mongoose ^9.9.4`). There are 28 models, one collection each. Collection names follow Mongoose's default pluralisation of the model name, for example `Product` becomes `products`, `ProductVariant` becomes `productvariants` and `WatchSeries` stays `watchseries`.

### Conventions

- **Timestamps.** Every schema uses `timestamps: true` (`createdAt`, `updatedAt`), with two exceptions:
  - `InventoryTransaction` keeps only `createdAt`, because ledger rows are append-only.
  - `Counter` has no timestamps.
- **Version key.** `LugWidth`, `WatchBrand`, `WatchSeries`, `WatchModel`, `WatchSize` and `Counter` set `versionKey: false`. The other models keep Mongoose's default `__v`.
- **Money is integer paise.** For example, ₹2,499.00 is stored as `249900` (`utils/money.js`). `Coupon` and `ProductVariant` amounts carry an integer validator. `Order` and `Payment` amounts are written only by the server, from the integer results of `cart/pricing.js`. Prices are GST-inclusive, so `Order.tax` is always `0`.
- **Slugs are lowercase.** Every `slug` field has `lowercase: true` and `trim: true`. The request validators (`utils/validators.js` `slugField`) also lowercase the slug and require `^[a-z0-9]+(?:-[a-z0-9]+)*$`. Slugs are supplied by the admin. No model hook generates them.
- **Codes and SKUs are uppercase.** `Coupon.code` and `ProductVariant.sku` have `uppercase: true`. Emails are stored lowercase (`User.email`).
- **Soft delete through `isActive`.** The following records are never removed through the API, because other documents refer to them:
  - the catalog reference data (categories, collections, materials, colours, lug widths);
  - the watch hierarchy;
  - products and variants;
  - compatibility mappings;
  - coupons and users.

  Admins deactivate them instead with `PATCH .../status`. `DELETE /api/compatibility/mappings/:id` also only sets `isActive: false`. The only hard deletes are:
  - a saved `Address`, which orders do not need because they keep a copy;
  - items removed from the arrays inside `Cart` and `Wishlist`;
  - the compensation steps described below.
- **Snapshots on orders.** An order copies what was bought into `items[]`: name, slug, variant name, SKU, image, unit price, line total and attributes. It also copies the delivery address into `shippingAddress`. Order history is never read back from the live catalog or the address book (`orders/checkout.service.js` `toOrderItem`, `toShippingAddress`). `Review.variantName` is copied from the order item in the same way.
- **Derived fields are server-maintained.** These `Product` fields are never accepted from requests and are recalculated by services:
  - `minPrice`, `maxPrice` and `onSale`;
  - `ratingAvg` and `ratingCount`;
  - `soldCount`.

  The same applies to `Coupon.usedCount`.

### Atomic writes: transactions or compensation

Multi-document writes go through `runAtomic(work)` in `backend/src/utils/atomic.js`.

- `supportsTransactions()` sends `hello` to the server. If the reply has a `setName` (replica set, such as MongoDB Atlas or the replica-set test database) or `msg === "isdbgrid"` (a mongos), transactions are available. The answer is cached per client.
- **Replica set.** `work` runs inside `mongoose.connection.transaction()`. Because `mongoose.set("transactionAsyncLocalStorage", true)` is enabled, every Mongoose call inside it joins the session automatically. The rollback steps that `work` registers are ignored.
- **Standalone server** (a plain local `mongod`). `work` runs directly. Each write registers how to undo itself with `onRollback(step)`. If `work` throws, the steps run in reverse order. A step that fails is logged and the rest still run.

`runAtomic` is used by:

- checkout (`checkout.service.js` `placeOrder`);
- order status changes (`order.service.js` `transition`);
- online payment verification (`payment.service.js` `verifyPayment`).

The test suite covers both modes: `tests/helpers.js` provides `connect()` (standalone) and `connectReplSet()`, and there is `checkoutStandalone.test.js`.

## 2. Relationships

Only the main references are shown. Arrows point from the document that stores the id to the document it refers to. `Order` and `Coupon` are linked by the coupon **code** string, not by an ObjectId.

```mermaid
erDiagram
    USER ||--o{ ADDRESS : "userId"
    USER ||--o| CART : "userId (unique)"
    USER ||--o| WISHLIST : "userId (unique)"
    USER ||--o{ ORDER : "userId"
    ORDER ||--|| PAYMENT : "orderId (unique)"
    ORDER ||--o{ REVIEW : "orderId"
    USER ||--o{ REVIEW : "userId"
    PRODUCT ||--o{ REVIEW : "productId"
    COUPON |o--o{ ORDER : "couponCode (string)"

    CATEGORY }o--o{ PRODUCT : "categoryIds[]"
    COLLECTION }o--o{ PRODUCT : "collectionIds[]"
    PRODUCT ||--o{ PRODUCT_VARIANT : "productId"
    MATERIAL |o--o{ PRODUCT_VARIANT : "materialId"
    COLOR |o--o{ PRODUCT_VARIANT : "colorId"
    LUG_WIDTH |o--o{ PRODUCT_VARIANT : "lugWidthId"
    PRODUCT_VARIANT ||--o{ INVENTORY_TRANSACTION : "variantId"
    ORDER |o--o{ INVENTORY_TRANSACTION : "referenceId"
    CART }o--o{ PRODUCT_VARIANT : "items[].variantId"
    WISHLIST }o--o{ PRODUCT : "items[].productId"
    ORDER }o--o{ PRODUCT_VARIANT : "items[].variantId (snapshot)"

    WATCH_BRAND ||--o{ WATCH_SERIES : "brandId"
    WATCH_SERIES ||--o{ WATCH_MODEL : "seriesId"
    WATCH_MODEL ||--o{ WATCH_SIZE : "modelId"
    LUG_WIDTH |o--o{ WATCH_SIZE : "lugWidthId"
    PRODUCT_VARIANT ||--o{ COMPATIBILITY_MAPPING : "variantId"
    WATCH_BRAND ||--o{ COMPATIBILITY_MAPPING : "watchBrandId"
    WATCH_SERIES |o--o{ COMPATIBILITY_MAPPING : "watchSeriesId"
    WATCH_MODEL |o--o{ COMPATIBILITY_MAPPING : "watchModelId"
    WATCH_SIZE |o--o{ COMPATIBILITY_MAPPING : "watchSizeId"
```

`Counter` stands alone. It holds the daily order-number sequences.

## 3. Collections

The index lists below leave out the default `_id` index that every collection has. A field marked `unique: true` in the schema creates a single-field ascending unique index. Those indexes are listed under each collection's **Indexes** heading. No schema defines a text index, a sparse index, a TTL index or any virtuals.

---

## User

A customer or admin account.

| Field | Type | Notes |
|---|---|---|
| `name` | String | Required, trimmed, 2 to 100 characters. |
| `email` | String | Required unless the account has a `phone`. Unique, lowercase, trimmed, must match `^[^\s@]+@[^\s@]+\.[^\s@]+$`. |
| `phone` | String | Optional 10-digit Indian mobile number (`^[6-9]\d{9}$`), unique. Set when an account is created by mobile sign-in. |
| `phoneVerifiedAt` | Date | Default `null`. Set when a code sent to `phone` is verified. |
| `googleId` | String | The Google account (`sub`) linked by Google sign-in. Unique when present. With it, no password is required. |
| `emailVerifiedAt` | Date | Default `null`. Set by the emailed verification link or a password reset; cleared when the email changes. Seeded accounts start verified. |
| `password` | String | Required unless the account has a `phone`. At least 8 characters, `select: false`. Stored as a bcrypt hash. |
| `role` | String | Enum `customer`, `admin`, `operations`, `support` (`USER_ROLES`). Default `customer`. The last three are staff (D45, `constants/permissions.js`): admin may do everything, operations runs orders, catalogue and stock, support runs orders, customers, reviews and the inbox. |
| `isActive` | Boolean | Default `true`. |
| `avatar` | String | Trimmed. Default `null`. |
| `lastLoginAt` | Date | Default `null`. Set on login. |
| `tokenVersion` | Number | Default `0`. Embedded in every JWT as `tv`. |
| `isGuest` | Boolean | Default `false`. `true` for the user made by guest checkout (D44) for one order. It has no email, phone or password, so nobody can sign in to it; its token opens only its order and payment (`middleware/auth.js`). |
| `guestEmail` | String | Lowercase. A guest's checkout email. Not unique: a guest may order many times, and the email may belong to an account too. |
| `cartReminders` | Boolean | Default `true`. Cart reminder emails (E50); turned off from the email's link or the profile. |
| `deletedAt` | Date | Default `null`. Set when the customer closed their account (customer item 7, `auth/accountDeletion.service.js`): the account is kept as an inactive shell named "Former customer" without email, phone, password or Google link, so its orders and invoices still add up. Email and password are not required once it is set. |

**Indexes**

- `{ email: 1 }` unique, partial (`email` is a string). Makes an email belong to only one account while letting many mobile-only accounts have none. It also serves login (`User.findOne({ email })`) and the duplicate checks in registration and admin user creation, which return 409 before the index would reject the insert.
- `{ phone: 1 }` unique, partial (`phone` is a string). One account per mobile number; serves mobile sign-in (`User.findOne({ phone })`).
- A database created before mobile sign-in still has the old non-partial `email_1` index. Run `npm run db:sync-indexes` once, otherwise only one mobile-only account can be created.

**Hooks and rules**

- `pre("save")` hashes `password` with bcrypt at cost 12, but only when the password was modified, so a hash is never hashed again.
- `comparePassword(candidate)` uses `bcrypt.compare`, and returns `false` for an account without a password (mobile-only accounts cannot use email sign-in, and `change-password` answers 400 for them).
- `toJSON()` removes `password`, `tokenVersion` and `__v`. When the password was loaded (`select("+password")`), it adds `hasPassword: true | false` instead, which the profile page uses.
- `tokenVersion` goes up when the password changes (`auth.service.js` `changePassword`) and when an admin deactivates the account (`user.service.js` `updateUserStatus`). `middleware/auth.js` rejects a token whose `tv` no longer matches, and also rejects inactive users.
- Registration always sets `role: "customer"`. An admin cannot remove their own admin role or deactivate their own account.

---

## Address

A customer's saved delivery address. Only India is supported.

| Field | Type | Notes |
|---|---|---|
| `userId` | ObjectId → `User` | Required. |
| `fullName` | String | Required, trimmed, at most 100 characters. |
| `phone` | String | Required, must match `^[6-9]\d{9}$` (10-digit Indian mobile number). |
| `addressLine1` | String | Required, trimmed, at most 200 characters. |
| `addressLine2` | String | Trimmed, at most 200 characters. |
| `city` | String | Required, trimmed, at most 100 characters. |
| `state` | String | Required, trimmed, at most 100 characters. |
| `postalCode` | String | Required, must match `^[1-9]\d{5}$` (6-digit PIN code). |
| `country` | String | Enum `India`. Default `India`. |
| `isDefault` | Boolean | Default `false`. |

**Indexes**

- `{ userId: 1, isDefault: -1, createdAt: -1 }`. Matches the address book query exactly: `Address.find({ userId }).sort({ isDefault: -1, createdAt: -1 })`. It also serves `countDocuments({ userId })` and the "newest other address" lookups through its `userId` prefix.
- `{ userId: 1 }` unique where `isDefault: true` (`one_default_per_user`). At most one default address per user, even when two requests change it at once.

**Rules** (`addresses/address.service.js`)

- Every read and write filters by `{ _id, userId }`, so another user's address id returns 404.
- A user can save at most `maxAddressesPerUser` (10) addresses.
- The first address becomes the default.
- Setting a default clears `isDefault` on the user's other addresses first, then sets it (the index forbids two defaults); if another request made a different default in between, it clears again and retries, so the last one wins.
- Removing the default flag, or deleting the default address, passes it to the newest remaining address.
- This is the only collection where documents are deleted for real. Orders keep their own copy of the address.

---

## Cart

One cart per customer. It stores only variant ids and quantities. Prices, stock and totals are recalculated from the live catalog on every read (`cart/pricing.js` `priceItems`).

| Field | Type | Notes |
|---|---|---|
| `userId` | ObjectId → `User` | Required, unique. |
| `items[]` | Subdocument array (`_id: false`) | |
| `items[].variantId` | ObjectId → `ProductVariant` | Required. |
| `items[].quantity` | Number | Required, at least 1, must be an integer. |
| `items[].addedAt` | Date | Default `Date.now`. |
| `revision` | Number | Bumped by every change. Carts saved before it existed have none. |
| `reminderSentAt` | Date | Default `null`. When the cart reminder email went out (E50); `mutateCart` clears it on every change. |

**Indexes**

- `{ userId: 1 }` unique. Allows one cart per user. `getOrCreateCart` relies on it: it does an upsert `findOneAndUpdate({ userId }, { $setOnInsert })`, and if two upserts race, the one that loses with error 11000 reads the winner's cart.

**Rules** (`cart/cart.service.js`)

- A cart holds at most `maxCartItems` (30) different variants.
- A line holds at most `min(stock, maxQuantityPerItem)`, where `maxQuantityPerItem` is 10.
- Adding a variant that is already in the cart increases its quantity instead of adding a second line.
- Every change goes through `mutateCart`: it reads the cart, changes a copy of the lines and saves them only if `revision` is still the one it read (optimistic locking), otherwise it retries on the fresh cart (up to 8 times, with a short random pause). A unique index cannot stop duplicates inside one document's array, so this is what keeps two simultaneous adds from creating two lines or going over the stock. Checkout's "empty the cart" also bumps `revision`.
- When a guest cart is merged after login, unavailable lines are skipped and quantities are capped.

---

## Unique names

`Product`, `Category`, `Collection`, `Material` and `Color` each have `{ name: 1 }` unique with the collation `{ locale: "en", strength: 2 }` (`utils/collation.js`): "Leather" and "leather" count as the same name. The services check the same way before saving, so a clash is a clear 409 (`… with the same name or slug already exists`).

---

## Wishlist

One list of saved products per customer. It is product-level, not variant-level. Adding is one conditional `$push` (not saved yet, and fewer than `maxWishlistItems`), removing one `$pull`, so parallel requests never save a product twice.

| Field | Type | Notes |
|---|---|---|
| `userId` | ObjectId → `User` | Required, unique. |
| `items[]` | Subdocument array (`_id: false`) | |
| `items[].productId` | ObjectId → `Product` | Required. |
| `items[].addedAt` | Date | Default `Date.now`. |

**Indexes**

- `{ userId: 1 }` unique. Allows one wishlist per user. It uses the same upsert get-or-create as `Cart` (`wishlist/wishlist.service.js` `getOrCreate`).

**Rules**

- A wishlist holds at most `maxWishlistItems` (100) products.
- Only active products can be added.
- Adding a product that is already saved does nothing.
- Products that are deactivated later stay on the list and are returned with `available: false`.

---

## Category

A strap type (`strapType`, such as leather or rubber) or a device grouping (`device`, such as Apple Watch straps).

| Field | Type | Notes |
|---|---|---|
| `name` | String | Required, trimmed. |
| `slug` | String | Required, unique, lowercase, trimmed. |
| `type` | String | Required, enum `strapType`, `device` (`CATEGORY_TYPES`). |
| `image` | String | Trimmed. |
| `description` | String | Trimmed. |
| `sortOrder` | Number | Default `0`, at least 0. |
| `isActive` | Boolean | Default `true`. |

**Indexes**

- `{ slug: 1 }` unique. Serves slug lookups in the shop filters and Find My Strap (`findOne({ slug, isActive })`, plus `type: "strapType"` for strap types).
- `{ type: 1, isActive: 1 }`. Serves `GET /api/categories?type=&isActive=` (the `catalog/referenceCrud.js` list with the `type` filter).

**Rules**

- `referenceCrud.assertUnique` rejects a duplicate name or slug with 409.
- Products must reference at least one `strapType` category (see Product).

---

## Collection

A merchandising collection, for example a themed edit shown on the home page.

| Field | Type | Notes |
|---|---|---|
| `name` | String | Required, trimmed. |
| `slug` | String | Required, unique, lowercase, trimmed. |
| `description` | String | Trimmed. |
| `image` | String | Trimmed. |
| `featured` | Boolean | Default `false`. |
| `sortOrder` | Number | Default `0`, at least 0. |
| `isActive` | Boolean | Default `true`. |

**Indexes**

- `{ slug: 1 }` unique. Serves the `?collection=<slug>` filter in product search.
- `{ featured: 1, isActive: 1 }`. Serves `GET /api/collections?featured=&isActive=`.

**Rules**

- A duplicate name or slug is rejected with 409 by `referenceCrud.assertUnique`.

---

## Material

A strap material used to filter variants.

| Field | Type | Notes |
|---|---|---|
| `name` | String | Required, unique, trimmed. |
| `slug` | String | Required, unique, lowercase, trimmed. |
| `description` | String | Trimmed. |
| `image` | String | Trimmed. |
| `isActive` | Boolean | Default `true`. |
| `sortOrder` | Number | Default `0`, at least 0. |

**Indexes**

- `{ name: 1 }` unique. Name uniqueness, which `referenceCrud.assertUnique` also checks. Product search matches materials by name with a regex.
- `{ slug: 1 }` unique. Serves the `?material=<slug>` filter in shop search and Find My Strap.

---

## Color

A strap colour used to filter variants.

| Field | Type | Notes |
|---|---|---|
| `name` | String | Required, unique, trimmed. |
| `slug` | String | Required, unique, lowercase, trimmed. |
| `description` | String | Trimmed. |
| `hexCode` | String | Trimmed, must match `^#(?:[0-9a-fA-F]{3}){1,2}$`. |
| `image` | String | Trimmed. |
| `isActive` | Boolean | Default `true`. |
| `sortOrder` | Number | Default `0`, at least 0. |

**Indexes**

- `{ name: 1 }` unique. Name uniqueness.
- `{ slug: 1 }` unique. Serves the `?color=<slug>` filter in shop search and Find My Strap.

---

## LugWidth

A technical strap width, for example 20 mm. Standard straps and traditional watches are matched on it.

| Field | Type | Notes |
|---|---|---|
| `value` | Number | Required, at least 0.1. |
| `unit` | String | Required, default `mm`, lowercase, trimmed. The request validator allows only `LUG_WIDTH_UNITS` (`mm`). |
| `label` | String | Required, trimmed, for example `20mm`. |
| `image` | String | Trimmed. Default `null`. Tile for "Shop by lug width". |
| `isActive` | Boolean | Default `true`. |

**Indexes**

- `{ value: 1, unit: 1 }` unique. Stops the same width being stored twice. It also serves the width lookups `findOne({ value, unit: "mm", isActive: true })` in Find My Strap and shop search, and the duplicate check in `createLugWidth`.

---

## WatchBrand

Top level of the watch hierarchy, for example Apple or Seiko.

| Field | Type | Notes |
|---|---|---|
| `name` | String | Required, trimmed. |
| `slug` | String | Required, unique, lowercase, trimmed. |
| `logo` | String | Trimmed. Default `null`. |
| `type` | String | Required, enum `smart`, `traditional` (`WATCH_BRAND_TYPES`). |
| `compatibilityMode` | String | Enum `lugWidth`, `explicit` (`COMPATIBILITY_MODES`). Filled in from `type` when empty. |
| `isActive` | Boolean | Default `true`. |

**Indexes**

- `{ slug: 1 }` unique. Serves Find My Strap's `findOne({ slug: brand, isActive: true })` and the duplicate check in `createWatchBrand`.

**Hooks and rules**

- `pre("validate")`: if `compatibilityMode` is empty, it is set from `DEFAULT_COMPATIBILITY_MODE[type]`. `smart` becomes `explicit` and `traditional` becomes `lugWidth`.
- A brand cannot leave `explicit` mode while it still has active compatibility mappings (`watchBrand.service.js` `guardModeChange`).

---

## WatchSeries

A series within a brand, for example Apple Watch Series 9.

| Field | Type | Notes |
|---|---|---|
| `brandId` | ObjectId → `WatchBrand` | Required. |
| `name` | String | Required, trimmed. |
| `slug` | String | Required, lowercase, trimmed. Unique within the brand. |
| `isActive` | Boolean | Default `true`. |

**Indexes**

- `{ brandId: 1, slug: 1 }` unique. Slugs are unique per brand. It serves the scoped lookup `findOne({ brandId, slug, isActive })` in Find My Strap and, through its `brandId` prefix, the series list `find({ brandId })`.

**Rules**

- A series is created or moved only under an active parent brand (`watchCrud.js` `assertActiveParent`).

---

## WatchModel

A model within a series.

| Field | Type | Notes |
|---|---|---|
| `seriesId` | ObjectId → `WatchSeries` | Required. |
| `name` | String | Required, trimmed. |
| `slug` | String | Required, lowercase, trimmed. Unique within the series. |
| `image` | String | Trimmed. Default `null`. Mega-menu tile. |
| `isActive` | Boolean | Default `true`. |

**Indexes**

- `{ seriesId: 1, slug: 1 }` unique. Slugs are unique per series. It serves `findOne({ seriesId, slug, isActive })` in Find My Strap and `find({ seriesId })`.

---

## WatchSize

A case size of a model, for example 45mm. It can carry the size's lug width.

| Field | Type | Notes |
|---|---|---|
| `modelId` | ObjectId → `WatchModel` | Required. |
| `label` | String | Required, trimmed. Unique within the model. |
| `dimensions` | String | Trimmed. Default `null`. |
| `lugWidthId` | ObjectId → `LugWidth` | Default `null`. Must be an active lug width when set. |
| `isActive` | Boolean | Default `true`. |

**Indexes**

- `{ modelId: 1, label: 1 }` unique. One size per label per model, inactive sizes included. It serves `findOne({ modelId, label, isActive })` in Find My Strap, `find({ modelId })`, and `WatchSize.distinct("lugWidthId", { modelId, ... })`, which finds the shared lug width when only a model is picked.

---

## Product

The marketing identity of a strap: name, story, images and categories. Everything that can be bought lives on `ProductVariant`.

| Field | Type | Notes |
|---|---|---|
| `name` | String | Required, trimmed. |
| `slug` | String | Required, unique, lowercase, trimmed. |
| `description` | String | Required, trimmed. |
| `shortDescription` | String | Trimmed. |
| `categoryIds` | [ObjectId → `Category`] | Must contain at least one id. The service requires at least one `strapType` category. |
| `collectionIds` | [ObjectId → `Collection`] | |
| `images` | [String] | Optional. A strap may keep its photos on its variants only; cards then show the first variant photo. Each entry is trimmed. |
| `careInstructions` | String | Trimmed. |
| `warranty` | String | Trimmed. |
| `isFeatured` | Boolean | Default `false`. |
| `isNewArrival` | Boolean | Default `false`. Named this way because Mongoose reserves `isNew`. |
| `bestSellerOverride` | Boolean | Default `false`. |
| `isActive` | Boolean | Default `true`. |
| `minPrice` | Number (paise) | Default `null`. Derived: lowest active variant price. |
| `maxPrice` | Number (paise) | Default `null`. Derived: highest active variant price. |
| `onSale` | Boolean | Default `false`. Derived: some active variant has `compareAtPrice > price`. |
| `ratingAvg` | Number | Default `0`, 0 to 5. Derived from approved reviews. |
| `ratingCount` | Number | Default `0`, at least 0. Derived from approved reviews. |
| `soldCount` | Number | Default `0`, at least 0. Derived from orders. |

**Indexes**

- `{ slug: 1 }` unique. Serves the product page (`getProductBySlug`, `findOne({ slug, isActive })`).
- `{ isActive: 1, categoryIds: 1 }`. Serves the first `$match` of the storefront search (`productSearch.service.js`) for `isActive` plus a `?category=` filter (`categoryIds` is a multikey index).
- `{ isActive: 1, minPrice: 1 }`. Defined for active-product listings ordered by price.
- `{ isActive: 1, soldCount: -1 }`. Defined for best-seller listings.
- `{ isActive: 1, createdAt: -1 }`. Defined for newest-first listings and the "new arrival" window (`createdAt >= now - 30 days`).

**Rules**

- `product.service.js` rejects a duplicate name or slug with 409. It also checks that every category and collection id exists and that at least one category has `type: "strapType"`.
- `refreshDerivedPricing(productId)` recalculates `minPrice`, `maxPrice` and `onSale` from active variants. It runs after a variant is created, updated or has its status changed, and for both products when a variant moves to another product.
- `refreshProductRating(productId)` (in `reviews/review.service.js`) sets `ratingAvg` (rounded to 1 decimal) and `ratingCount` from **approved** reviews only.
- `soldCount` goes up at checkout and down when an order is cancelled or returned. Both changes run inside `runAtomic`.
- A product counts as a "best seller" when `bestSellerOverride` is set or `soldCount >= 10`. It counts as a "new arrival" when `isNewArrival` is set or it was created within the last 30 days.

---

## ProductVariant

A purchasable configuration of a product, with its own SKU, price, stock and attributes.

| Field | Type | Notes |
|---|---|---|
| `productId` | ObjectId → `Product` | Required. |
| `sku` | String | Required, unique, uppercase, trimmed. |
| `price` | Number (paise) | Required, at least 0, integer. |
| `compareAtPrice` | Number (paise) | At least 0, integer, default `null`. The service rejects a value below `price`. |
| `materialId` | ObjectId → `Material` | |
| `colorId` | ObjectId → `Color` | |
| `fitting` | String | Enum `standard`, `proprietary` (`STRAP_FITTINGS`). Default `standard`. |
| `lugWidthId` | ObjectId → `LugWidth` | Required unless `fitting` is `proprietary`. |
| `optionLabel` | String | Trimmed. Size option shown to customers for proprietary bands. |
| `strapLength` | String | Trimmed. |
| `wristSizeMin` | Number | At least 0 (mm). |
| `wristSizeMax` | Number | At least 0 (mm). The validator and service reject a value below `wristSizeMin`. |
| `closureType` | String | Trimmed. |
| `thickness` | Number | At least 0. |
| `images` | [String] | Each entry is trimmed. |
| `stock` | Number | Default `0`, at least 0, integer. Changed only through the inventory service. |
| `lowStockThreshold` | Number | Default `5`, at least 0. |
| `isActive` | Boolean | Default `true`. |

**Indexes**

- `{ sku: 1 }` unique. Each SKU belongs to one variant. It serves `getProductVariantBySku`, the SKU duplicate check (409), and SKU matches in admin and storefront search.
- `{ productId: 1, isActive: 1 }`. Serves:
  - the product page variant list (`find({ productId, isActive })`);
  - the `$lookup` from products to variants in product search;
  - `refreshDerivedPricing`'s `$match`;
  - the wishlist in-stock `distinct("productId", ...)`.
- `{ lugWidthId: 1, fitting: 1, isActive: 1 }`. Serves Find My Strap in lug-width mode (`$match { lugWidthId, fitting: "standard", isActive: true }`) and the nearby-width suggestions.
- `{ materialId: 1 }`. Serves material filters in search and Find My Strap, and the admin variant list filter.
- `{ colorId: 1 }`. Serves colour filters in search and Find My Strap, and the admin variant list filter.

**Rules**

- Every stock change goes through `inventory.service.js` `moveStock` (see Data integrity rules).
- A new variant is always inserted with `stock: 0`. Opening stock is then booked as a `restock` ledger row.
- Editing a variant's stock number books the difference as an `adjustment` row. The number is never written directly.

---

## CompatibilityMapping

Links a strap variant to the watches it fits. It is used only for brands in `explicit` mode, which have proprietary fittings such as Apple Watch. An empty (null) level widens the mapping:

- no size: every size of the model;
- no model: every model of the series;
- no series: the whole brand.

| Field | Type | Notes |
|---|---|---|
| `variantId` | ObjectId → `ProductVariant` | Required. |
| `watchBrandId` | ObjectId → `WatchBrand` | Required. |
| `watchSeriesId` | ObjectId → `WatchSeries` | Default `null`. |
| `watchModelId` | ObjectId → `WatchModel` | Default `null`. |
| `watchSizeId` | ObjectId → `WatchSize` | Default `null`. |
| `isActive` | Boolean | Default `true`. |

**Indexes**

- `{ variantId: 1, watchBrandId: 1, watchSeriesId: 1, watchModelId: 1, watchSizeId: 1 }` unique, named `unique_variant_watch_hierarchy`.
  - It prevents duplicate mappings. Empty levels are stored as explicit `null` (`toMappingKey`), so two brand-level mappings for the same variant and brand collide.
  - It backs `assertNotDuplicate` (409) and the bulk create, which skips both pre-checked duplicates and 11000 errors from concurrent requests.
  - Its `variantId` prefix serves the product page "Fits" list: `find({ variantId, isActive: true })`.
- `{ watchBrandId: 1, watchSeriesId: 1, watchModelId: 1, watchSizeId: 1, isActive: 1 }`.
  - It serves Find My Strap in explicit mode (`finder.service.js` `findMappedVariantIds`): `distinct("variantId", { watchBrandId, watchSeriesId: { $in: [id, null] }, ..., isActive: true })`.
  - It also serves the active-mapping count in `guardModeChange`.

**Rules** (`compatibility/compatibility.service.js`)

- The variant must be active.
- The brand must be active and in `explicit` mode.
- Each level that is set must be active and belong to the level above it.
- A level can be set only when its parent level is set: a size needs a model, and a model needs a series.
- Deleting a mapping only deactivates it.

---

## Coupon

A discount code entered at checkout. At most one coupon applies to an order.

| Field | Type | Notes |
|---|---|---|
| `code` | String | Required, unique, uppercase, trimmed, must match `^[A-Z0-9_-]{3,30}$`. |
| `description` | String | Trimmed, at most 200 characters. |
| `discountType` | String | Required, enum `percentage`, `fixed` (`DISCOUNT_TYPES`). |
| `discountValue` | Number | Required, at least 1, integer. For `percentage` it is whole percent and at most 100. For `fixed` it is paise. |
| `minimumOrderValue` | Number (paise) | Default `0`, at least 0, integer. Counted on the products in `appliesTo`. |
| `appliesTo` | String | `straps` (default), `watches`, `both` (M11 Part 4). |
| `maximumDiscount` | Number (paise) | Default `null` (no cap), at least 0, integer. |
| `usageLimit` | Number | Default `null` (unlimited), at least 1, integer. |
| `perUserLimit` | Number | Default `null` (unlimited), at least 1, integer. |
| `usedCount` | Number | Default `0`, at least 0. Maintained by the server. |
| `startAt` | Date | Default `null`. |
| `endAt` | Date | Default `null`. Must be after `startAt` when both are set. |
| `isActive` | Boolean | Default `true`. |

**Indexes**

- `{ code: 1 }` unique. One coupon per code. It serves `evaluateCoupon`'s `findOne({ code })` (the input is normalised to trimmed uppercase) and `release(code)`.

**Rules** (`coupons/coupon.service.js`)

- A percentage discount is rounded down to whole rupees. Any discount is capped at `maximumDiscount` and at the subtotal.
- The coupon is checked in this order:
  1. it is active;
  2. the start and end dates;
  3. `usageLimit`;
  4. `minimumOrderValue`;
  5. `perUserLimit`. This counts the user's orders with this `couponCode` whose status is not `cancelled`.
- `usedCount` changes are covered under Data integrity rules.

---

## Order

A placed order. It holds snapshots of items and address, the money breakdown, the lifecycle status and the status history.

| Field | Type | Notes |
|---|---|---|
| `orderNumber` | String | Required, unique. Format `WS-YYMMDD-NNNN`. |
| `userId` | ObjectId → `User` | Required. For a guest checkout, the guest user made for the order. |
| `guestEmail` | String | Default `null`. Guest checkout (D44): the buyer's email, lowercase. Used by Track order, the admin search and per-customer coupon and offer limits for guests. |
| `items[]` | Subdocument array (`_id: false`) | Must contain at least one item. Snapshot taken at checkout. |
| `items[].productId` | ObjectId → `Product` | Required. |
| `items[].variantId` | ObjectId → `ProductVariant` | Required. |
| `items[].productName` | String | Required. |
| `items[].productSlug` | String | |
| `items[].kind` | String | `strap` (default, older orders) or `watch` (M11) |
| `items[].condition` | String | Watches: `new` or `vintage` (return window); null for straps |
| `items[].serialNumbers` | [String] | Watches: one per unit, entered by staff before shipping (M11 Part 4) |
| `items[].returnedQuantity` | Number | Default 0. Units back through a completed partial return (customer item 6). |
| `items[].variantName` | String | For example `Tan · 20mm`. |
| `items[].sku` | String | Required. |
| `items[].image` | String | Default `null`. |
| `items[].quantity` | Number | Required, at least 1. |
| `items[].unitPrice` | Number (paise) | Required, at least 0. |
| `items[].lineTotal` | Number (paise) | Required, at least 0. |
| `items[].isGift` | Boolean | Default `false`. A free gift from a promotion: price 0, stock taken and returned like any line, not counted as a sale. |
| `items[].attributes.material` / `.colour` / `.lugWidth` / `.strapLength` | String | Each defaults to `null`. |
| `shippingAddress` | Subdocument (`_id: false`) | Required. `fullName`, `phone`, `addressLine1`, `city`, `state` and `postalCode` are required, `addressLine2` is optional, `country` defaults to `India`. |
| `subtotal` | Number (paise) | Required, at least 0. |
| `promotionDiscount` | Number (paise) | Default `0`. Taken off by automatic promotions, before the coupon. |
| `discount` | Number (paise) | Default `0`, at least 0. The coupon's part. `total` = subtotal - promotionDiscount - discount + shippingFee + tax. |
| `promotions` | `[{ promotionId, title, type, discount }]` | The offers that applied, as they were at checkout. |
| `shippingFee` | Number (paise) | Default `0`, at least 0. |
| `tax` | Number (paise) | Default `0`, at least 0. Prices are GST-inclusive. |
| `total` | Number (paise) | Required, at least 0. |
| `refundedAmount` | Number | Default `0`. Paid back through completed partial returns (customer item 6); a whole return refunds `total` instead. |
| `couponCode` | String | Default `null`. |
| `whatsapp` | `{ phone, optedInAt }` | Where WhatsApp order updates go: the delivery phone, or `null` when the customer did not ask or turned them off. |
| `shipment` | Subdocument (`_id: false`) or `null` | The parcel (D43): `provider` (`manual`, `shiprocket`), `courier`, `awb` (tracking number), `trackingUrl`, `shiprocketOrderId`, `shiprocketShipmentId`, `lastStatus` and `lastEventAt` (from the courier webhook), `bookedAt`. Partial index on `shipment.awb` for the webhook. |
| `paymentMethod` | String | Required, enum `cod`, `mock` (`PAYMENT_METHODS`). |
| `paymentStatus` | String | Enum `pending`, `paid`, `failed`, `refunded`. Default `pending`. |
| `orderStatus` | String | Enum `pending`, `confirmed`, `processing`, `shipped`, `delivered`, `cancelled`, `returned`. Default `pending`. |
| `statusHistory[]` | Subdocument array (`_id: false`) | `status` (required, enum `ORDER_STATUSES`), `at` (default now), `by` (ObjectId → `User`, `null` = system), `note` (trimmed, at most 300 characters). |
| `notes` | String | Trimmed, at most 300 characters. Delivery instructions from the customer. |
| `idempotencyKey` | String | Default `undefined`. The `Idempotency-Key` header of the checkout request. Removed from API responses. |

**Indexes**

- `{ orderNumber: 1 }` unique. No two orders share a number.
- `{ userId: 1, createdAt: -1 }`. Serves:
  - "My orders" (`find({ userId }).sort({ createdAt: -1, _id: -1 })`);
  - the per-user coupon count (`countDocuments({ userId, couponCode, orderStatus })`);
  - `customerOrderCount` on the admin order detail;
  - the per-user order stats aggregation in the admin users list (`$match { userId: { $in } }`).
- `{ orderStatus: 1, createdAt: -1 }`. Serves:
  - the admin order list filtered by status tab, sorted newest first;
  - the dashboard "needs action" counts (`orderStatus: "pending" | "confirmed" | "processing"`);
  - the report's cancelled and returned totals.
- `{ createdAt: -1 }`. Serves the dashboard and sales reports, which use date ranges in Indian days (`createdAt: { $gte, $lt }` built with `utils/indiaTime`), the recent orders list and the CSV export.
- `{ userId: 1, idempotencyKey: 1 }` unique, with partial filter `{ idempotencyKey: { $type: "string" } }`. A retried checkout with the same key cannot create a second order. Orders without a key are excluded from the index. Checkout looks up `findOne({ userId, idempotencyKey })` first. If two identical requests race, the one that loses with error 11000 returns the winner's order with `created: false`.
- `{ guestEmail: 1, idempotencyKey: 1 }` unique, partial (both are strings). The same for guest checkout, where each order has its own guest user so the index above cannot see a retry. A database made before D44 gets it from `npm run db:sync-indexes` (until then a racing guest retry could place two orders; the replay lookup still catches an ordinary retry).

**Rules**

- Allowed status changes come from `ORDER_TRANSITIONS`:
  - `pending` to `confirmed` or `cancelled`;
  - `confirmed` to `processing` or `cancelled`;
  - `processing` to `shipped` or `cancelled`;
  - `shipped` to `delivered`;
  - `delivered` to `returned`;
  - `cancelled` and `returned` are terminal.
- A customer can cancel their own order only while it is `pending` or `confirmed` (`CUSTOMER_CANCELLABLE`).
- A `mock` (online) order cannot be confirmed by hand until it is paid. Payment verification confirms it.
- Side effects of `transition()` (stock, coupon, payment) are listed under Data integrity rules.
- Customers can only read their own orders. A query always includes `userId` for non-admins, so another customer's order id returns 404.

---

## Payment

The payment record for one order. COD payments are marked paid on delivery. Mock online payments are marked paid when the simulated gateway verifies them.

| Field | Type | Notes |
|---|---|---|
| `orderId` | ObjectId → `Order` | Required, unique. |
| `userId` | ObjectId → `User` | Required. |
| `method` | String | Required, enum `cod`, `mock`. |
| `provider` | String | Required. `cod` or `mockpay`. |
| `providerOrderId` | String | Default `null`. Gateway reference for the current attempt. |
| `transactionId` | String | Default `null`. Set on success (`mockpay_txn_...` or `COD-<orderNumber>`). |
| `amount` | Number (paise) | Required, at least 0. Equals the order total. |
| `currency` | String | Enum `INR`. Default `INR`. |
| `status` | String | Enum `pending`, `paid`, `failed`, `refunded`. Default `pending`. |
| `attempts` | Number | Default `0`. Goes up with each new online payment attempt. |
| `failureReason` | String | Default `null`. |
| `paidAt` | Date | Default `null`. |
| `refundedAt` | Date | Default `null`. |

**Indexes**

- `{ orderId: 1 }` unique. One payment per order. It serves `findOne({ orderId })` on the order detail and the updates by `orderId` during status changes.
- `{ userId: 1, createdAt: -1 }`. Defined for looking up a customer's payments by date.

**Rules** (`payments/payment.service.js`)

- A new attempt is allowed only for an unpaid `mock` order that is still `pending`, and only while the payment is `pending` or `failed`.
- Verification is idempotent: verifying an already paid payment changes nothing.
- On success, the payment update and the order update run inside `runAtomic`. The order moves to `confirmed` and `paid` only if it is still `pending`.

---

## Review

A verified review. It is written by the customer who received the strap, for one item of one delivered order, and is shown only after an admin approves it.

| Field | Type | Notes |
|---|---|---|
| `productId` | ObjectId → `Product` | Required. Taken from the order item. |
| `variantId` | ObjectId → `ProductVariant` | Required. |
| `userId` | ObjectId → `User` | Required. |
| `orderId` | ObjectId → `Order` | Required. |
| `variantName` | String | Default `null`. Copied from the order item. |
| `rating` | Number | Required, integer from 1 to 5. |
| `title` | String | Trimmed, at most 100 characters. |
| `content` | String | Required, trimmed, 10 to 2000 characters. |
| `images` | [String] | At most `maxReviewImages` (3). |
| `status` | String | Enum `pending`, `approved`, `rejected`, `hidden` (`REVIEW_STATUSES`). Default `pending`. |
| `moderationNote` | String | Trimmed, at most 300 characters, default `null`. Shown to the customer. |
| `moderatedBy` | ObjectId → `User` | Default `null`. |
| `moderatedAt` | Date | Default `null`. |

**Indexes**

- `{ userId: 1, orderId: 1, variantId: 1 }` unique. Allows one review per order item. `createReview` checks first and returns 409. A concurrent duplicate that fails with error 11000 is also turned into 409. The `userId` prefix serves "My reviews" (`find({ userId })`).
- `{ productId: 1, status: 1, createdAt: -1 }`. Serves:
  - the product page (`find({ productId, status: "approved" })` sorted newest first);
  - the star distribution and `refreshProductRating` aggregations.
- `{ status: 1, createdAt: -1 }`. Serves the admin moderation queue filtered by status (`pending` is listed oldest first, other statuses newest first) and the pending count shown on the dashboard and in the queue.

**Rules** (`reviews/review.service.js`)

- The order must belong to the user. Any other order gets the same 403 response. The order must be `delivered`, and the variant must be one of its items.
- An edit sends the review back to `pending` and clears the moderation fields. If it was approved, the product rating is recalculated.
- Each moderation action recalculates the product rating from approved reviews.
- The public list shows only approved reviews, with the author's name shortened to a first name and an initial.

---

## InventoryTransaction

The append-only stock ledger, with one row per stock change. A mistake is corrected with a new adjustment, never by editing a row.

| Field | Type | Notes |
|---|---|---|
| `variantId` | ObjectId → `ProductVariant` | Required. |
| `type` | String | Required, enum `sale`, `cancellation`, `return`, `adjustment`, `restock` (`INVENTORY_TXN_TYPES`). |
| `quantity` | Number | Required, a non-zero integer, signed: negative for a sale, positive for a restock or a returned unit. |
| `previousStock` | Number | Required, at least 0. |
| `newStock` | Number | Required, at least 0. |
| `reason` | String | Trimmed, at most 300 characters. |
| `referenceId` | ObjectId → `Order` | Default `null`. The order behind a sale, cancellation or return. |
| `performedBy` | ObjectId → `User` | Default `null`. `null` for a customer's checkout. |
| `createdAt` | Date | From `timestamps: { createdAt: true, updatedAt: false }`. |

**Indexes**

- `{ variantId: 1, createdAt: -1 }`. Serves the admin stock history for a variant (`find({ variantId }).sort({ createdAt: -1, _id: -1 })`).

---

## Counter

Named sequences that are incremented atomically. They are used for readable order numbers, with one document per Indian calendar day.

| Field | Type | Notes |
|---|---|---|
| `_id` | String | Required. For example `order-260930`. |
| `seq` | Number | Default `0`. |

The schema sets `versionKey: false` and has no timestamps.

**Indexes**

- Only the default `_id` index. `nextOrderNumber` reads and writes by `_id`.

**Rules** (`orders/orderNumber.js`)

- `findOneAndUpdate({ _id: "order-YYMMDD" }, { $inc: { seq: 1 } }, { upsert: true, returnDocument: "after" })`.
- The date part is the Indian (Asia/Kolkata) date.
- If two first orders of the day race to create the counter and one gets error 11000, it retries once.

---

## Bundle

A strap set (`modules/bundles`): a few straps sold together for one price.

| Field | Type | Notes |
|---|---|---|
| `name` | String | Required, up to 80. |
| `slug` | String | Required, unique. The page is `/sets/<slug>`. |
| `description` | String | Up to 500. |
| `image` | String | Optional cover; without it the storefront shows the straps' photos. |
| `productIds` | [ObjectId → Product] | 2 to 4 different products, in display order. |
| `price` | Number | Paise, for one strap of each product. Checked to be below their cheapest variants added up when saved. |
| `isActive`, `startAt`, `endAt` | | Live when on and inside the dates (either can be empty). |
| `sortOrder` | Number | Order on the sets page; also the set's priority in the promotion engine. |
| `createdBy` | ObjectId → User | |

**Indexes:** `{ isActive: 1, sortOrder: 1 }` (live sets, on every cart pricing); `{ productIds: 1 }` (sets on a product page).

Orders record a set like a promotion: `promotions: [{ promotionId: <bundle id>, title, type: "set", discount }]`. The admin list counts its orders from there.

---

## Notification

One WhatsApp order update (`modules/notifications`).

| Field | Type | Notes |
|---|---|---|
| `orderId` | ObjectId → Order | Required. |
| `channel` | String | `whatsapp`, `email` or `sms` (D43). One document per order, channel and event (unique index). |
| `event` | String | `placed`, `shipped`, `delivered`, `cancelled`, `returned` (`ORDER_UPDATE_EVENTS`). |
| `to` | String | The 10-digit mobile number, or the email address, it went to. |
| `text` | String | The message as the customer reads it. |
| `status` | String | `sending`, `sent`, `failed`, `logged` (development), `skipped` (not set up in production). |
| `providerMessageId` | String | WhatsApp's message id (`wamid…`). |
| `error` | String | Why it failed, for admins. |
| `attempts`, `sentAt` | Number, Date | |

**Indexes:** `{ orderId: 1, channel: 1, event: 1 }` unique, so each update goes out once per order.

User has `whatsappUpdates` (Boolean, default `false`): the customer's last choice, which pre-ticks the checkout box.

---

## StockAlert

"Tell me when it's back" (`modules/stockAlerts`).

| Field | Type | Notes |
|---|---|---|
| `variantId` | ObjectId → ProductVariant | Required. |
| `productId` | ObjectId → Product | Required, for the email link. |
| `userId` | ObjectId → User | `null` for a guest. |
| `email` | String | Required, lowercase. |
| `status` | String | `waiting` (default), `sent`, `cancelled`. |
| `notifiedAt` | Date | When the email went out. |

**Indexes:** `{ variantId: 1, email: 1 }` unique while `status` is `waiting`; `{ variantId: 1, status: 1 }` (alerts to send, admin counts); `{ userId: 1, createdAt: -1 }` (My alerts).

"Compare" is not stored on the server: the storefront keeps up to 4 picked straps in the browser (`localStorage`).

---

## SavedWatch

A watch in a customer's "My Watches" (`modules/myWatches`).

| Field | Type | Notes |
|---|---|---|
| `userId` | ObjectId → User | Required. |
| `nickname` | String | Up to 60 characters. |
| `brandId`, `seriesId`, `modelId`, `sizeId` | ObjectId | As far down the watch hierarchy as the customer chose; each belongs to the one above. |
| `lugWidthId` | ObjectId → LugWidth | For a watch we do not list (then no brand). |

**Indexes:** `{ userId: 1, createdAt: 1 }`. The labels shown ("Apple Watch Series 9 45mm") come from `utils/watchLabel.js`, which joins the names without repeated words.

"Recently viewed" is not stored on the server: the storefront keeps up to 12 product ids in the browser (`localStorage`, cleared on sign-out).

---

## Subscriber

A newsletter subscriber (`modules/newsletter`).

| Field | Type | Notes |
|---|---|---|
| `email` | String | Required, unique, lowercase, trimmed. |
| `status` | String | `subscribed` (default) or `unsubscribed`. Signing up again reuses the document. |
| `source` | String | `homepage` (default), `footer` or `other`: which form was used. |
| `subscribedAt` | Date | Set on each sign-up. |
| `unsubscribedAt` | Date | Default `null`. |
| `unsubscribeToken` | String | 48 hex characters, made on create, `select: false`. Goes into each newsletter email's unsubscribe link. Older documents get one from `npm run db:migrate`. |
| `createdAt`, `updatedAt` | Date | From `timestamps`. |

**Indexes:** `{ email: 1 }` unique; `{ status: 1, subscribedAt: -1 }` for the admin list; `{ unsubscribeToken: 1 }` unique, sparse.

---

## GalleryPhoto

A customer's photo for the gallery page (`modules/gallery`).

| Field | Type | Notes |
|---|---|---|
| `userId` | ObjectId → User | Required. |
| `image` | String | Required. An uploaded image (our `/uploads/` or our Cloudinary account), checked by the route. |
| `caption` | String | Up to 200 characters. |
| `watchName` | String | Up to 80 characters, in the customer's words. |
| `productId` | ObjectId → Product | Optional; must be from one of the customer's delivered orders. |
| `status` | String | `pending` (default), `approved`, `rejected`. Only approved photos are public. |
| `moderationNote` | String | The rejection reason the customer sees; cleared otherwise. |
| `moderatedBy`, `moderatedAt` | ObjectId → User, Date | Who decided, and when. |

**Indexes:** `{ status: 1, createdAt: -1 }` (gallery and queue); `{ productId: 1, status: 1, createdAt: -1 }` (one strap's photos); `{ userId: 1, createdAt: -1 }` (My photos and the limit of 5 waiting photos).

---

## SupportRequest

A message from the contact form and its conversation (`modules/support`).

| Field | Type | Notes |
|---|---|---|
| `requestNumber` | String | Required, unique. `SR-YYMMDD-NNNN` from the `Counter` key `support-YYMMDD`. |
| `userId` | ObjectId → User | `null` for a guest. |
| `name`, `email`, `phone` | String | Contact details; from the account when signed in. A guest gives an email or a phone. |
| `topic` | String | `order`, `product`, `fit`, `return`, `payment`, `account`, `other` (default). |
| `orderId` | ObjectId → Order | Optional; the customer's own order. |
| `subject` | String | Required, up to 120 characters. |
| `status` | String | `open` (default), `in_progress`, `resolved`. |
| `messages` | Array | `{ from: "customer" \| "staff", authorId, body (up to 3,000), createdAt }`. |
| `lastMessageAt`, `lastMessageFrom` | Date, String | For sorting the inbox and "Needs a reply". |

A guest follows their request with a private link whose key is an HMAC of the request id with `JWT_SECRET` (nothing stored).

## ReturnRequest

A customer's request to send back items of a delivered order (customer item 6, `modules/returns`).

| Field | Type | Notes |
|---|---|---|
| `returnNumber` | String | Required, unique. `RR-YYMMDD-NNNN` from the `Counter` key `return-YYMMDD`. |
| `orderId`, `orderNumber` | ObjectId → Order, String | Required. |
| `userId` | ObjectId → User | Required. The order's owner (a guest order's guest user). |
| `items[]` | Subdocument array | `{ index (place in order.items), variantId, productName, variantName, sku, image, kind, condition, quantity }`. At least one. |
| `reason` | String | `damaged`, `wrong_item`, `not_as_described`, `does_not_fit`, `changed_mind`, `other` (`RETURN_REASONS`). A vintage piece only the first three. |
| `details`, `images` | String, [String] | Up to 1,000 characters; up to 3 uploaded photos. |
| `status` | String | `requested` (default), `approved`, `rejected`, `cancelled` (withdrawn by the customer), `completed`. |
| `staffMessage` | String | Shown to the customer: how to send it back, or why not. |
| `refundAmount`, `refundNote`, `refundId` | Number, String, String | Set when completed. `refundId` is Razorpay's; `null` when the team paid it back by hand. |
| `wholeOrder` | Boolean | `true` when completing it returned the whole order. A whole return's credit note takes every unit still out (`quantity - returnedQuantity`) and the delivery line. An order marked returned on its own page without a request gets a completed one recorded (`reason: "other"`, details "Marked returned by the store"). |
| `history[]` | Array | `{ status, at, by, note }`. |

**Indexes:** `{ status, createdAt }` (admin list), `{ userId, createdAt }`, `{ orderId, createdAt }`, and `{ orderId }` unique for `status` in `requested`/`approved`: one open request per order.

## Watch Reborn (M11)

### Reservation (Part 4)

A vintage piece held for one shopper at checkout. `variantId` (unique), `holder` (`user:<id>` or `guest:<key>`), `expiresAt` (TTL index; every check also compares the time), `heldSince` (renewals stop at twice the hold length). Deleted when the order is placed or the shopper leaves checkout.

### Invoice (Part 4)

One per order (`orderId` unique; claimed first, then numbered), `number` unique when set (partial index; `WSC/26-27/00001`, counter `invoice-<fy>` in `Counter` without `lastUsedAt`, so it never expires), `issuedAt`, `seller` and `buyer` copies, `intraState`, `lines [{ description, sku, hsn, quantity, serialNumbers, rate, gross, taxable, cgst, sgst, igst }]`, `totals`. Written once, never updated.

### CreditNote (E51)

One per completed return request with a refund (`returnId` unique; claimed first, then numbered), `number` unique when set (`CN/26-27/00001`, counter `credit-note-<fy>` without `lastUsedAt`), `returnNumber`, `orderId`, `orderNumber`, `invoiceNumber`, `issuedAt`, `seller` and `buyer` (copied from the invoice), `intraState`, `lines` (as the invoice's), `totals` (`total` = the refund). Written once, never updated. Index `{ orderId }`.

### PromoTile (Part 2)

| Field | Type | Notes |
|---|---|---|
| `title`, `text` | String | Up to 80 and 200 characters |
| `image` | String | Optional background (uploaded or https) |
| `link`, `linkLabel` | String | A path on this site or https; button text (default "Shop now") |
| `placement` | String | `reborn-home`, `reborn-all`, `reborn-new`, `reborn-vintage` |
| `position` | Number | 0 to 48: shown after that many cards (first page of a listing) |
| `tone` | String | `dark` (white on brand green) or `light` |
| `startAt`, `endAt`, `isActive` | | Live when on and inside the dates |

Index: `{ placement, isActive, position }`. The listing itself has no collection of its own: `reborn/listing.service.js` reads the live watches, their variants, the ledger (when a vintage piece sold) and last week's counted orders (Trending), then filters and counts in memory. Fine for a few thousand watches; past that, move the counting into a `$facet` aggregation.

### Product (watch fields)

| Field | Type | Notes |
|---|---|---|
| `kind` | String | `strap` (default) or `watch`. Older products have none: strap queries use `kind: { $ne: "watch" }` (`utils/productKind.js`) |
| `condition` | String | `new` or `vintage`; `null` for straps |
| `categoryIds` | [ObjectId] | Required (at least one) for straps only; watches have none |
| `watch.makerId` | ObjectId → `WatchMaker` | Required |
| `watch.watchModelId`, `watch.lugWidthId` | ObjectId → `WatchModel`, `LugWidth` | Optional; they find the straps that fit (Part 3) |
| `watch.referenceNumber` | String | Uppercase, up to 40 |
| `watch.gender` | String | `men`, `women`, `unisex`; required |
| `watch.occasions`, `watch.functions` | [String] | From `constants/watches.js` |
| `watch.movement` | String | `quartz`, `automatic`, `hand-wound`, `solar`, `kinetic`, `smart`; required |
| `watch.displayType`, `watch.dialShape`, `watch.caseMaterial`, `watch.glass`, `watch.strapMaterial` | String | Enums in `constants/watches.js`; `strapMaterial` required |
| `watch.caseSizeMm` | Number | 10 to 70; required. `caseThicknessMm` optional |
| `watch.collectionName`, `watch.strapColour`, `watch.countryOfOrigin`, `watch.manufacturer` | String | |
| `watch.waterResistanceM`, `watch.warrantyMonths` | Number | |
| `watch.vintage` | Subdocument or `null` | Vintage only: `year` or `decade`, `grade` (`mint`, `excellent`, `very-good`, `good`, `fair`; required), `conditionReport`, `flawPhotos [{ url, caption }]`, `boxAndPapers` (`none`, `box`, `papers`, `both`), `serviceHistory`, `accuracy`, `originalParts`, `authenticatedBy`, `certificateNumber` |

A `pre("validate")` hook clears `condition` and `watch` on straps and requires them on watches. Indexes: `{ kind, condition, isActive }`, `{ "watch.makerId": 1 }` (partial, watches).

### ProductVariant (watch fields)

| Field | Type | Notes |
|---|---|---|
| `productKind` | String | Copied from the product (`strap` default, `watch`); variant queries use `productKind: { $ne: "watch" }` for straps |
| `dialColour` | String | Watches: `DIAL_COLOURS` in `constants/watches.js` (separate from strap colours) |
| `lugWidthId` | ObjectId | Not required for watch variants (the product carries the lug width) |

A vintage watch has exactly one variant with stock 0 or 1 (enforced by `reborn/watch.service.js`).

### WatchMaker

| Field | Type | Notes |
|---|---|---|
| `name`, `slug` | String | Unique (name ignoring case) |
| `description`, `logo`, `banner`, `countryOfOrigin` | String | Logo only with the brand's permission |
| `isAuthorised` | Boolean | The store is an authorised dealer: new watches carry the brand warranty |
| `sortOrder`, `isActive` | | |

## Newsletter

A newsletter email (`models/Newsletter.js`).

| Field | Type | Notes |
|---|---|---|
| `subject` | String | Required, 3 to 120. |
| `body` | String | Required, up to 20,000, light text format. |
| `status` | String | `draft` (default), `sending`, `sent`. |
| `recipientCount`, `sentCount`, `failedCount` | Number | Subscribers when sending started, and the outcome. |
| `lastError` | String | The last failure, for the admin. |
| `resumeAfter` | ObjectId → Subscriber | The last subscriber handled, saved after every email; a restart carries on after it. |
| `sendingAt`, `sentAt` | Date | |
| `createdBy`, `sentBy` | ObjectId → User | |

**Index:** `{ createdAt: -1 }`.

**Indexes:** `{ requestNumber: 1 }` unique; `{ status: 1, lastMessageAt: -1 }` (inbox); `{ userId: 1, lastMessageAt: -1 }` (My requests).

---

## RevokedToken

A signed-out token (`POST /auth/logout`).

| Field | Type | Notes |
|---|---|---|
| `jti` | String | The token's own id, unique. |
| `userId` | ObjectId → User | Required. |
| `expiresAt` | Date | The token's own expiry; the TTL index deletes the entry then, when the token would have stopped working anyway. |

**Indexes:** `{ jti: 1 }` unique; `{ expiresAt: 1 }` TTL. `middleware/auth.js` checks it on every signed-in request, next to the user's `tokenVersion`.

---

## AuthToken

A one-time link sent by email (`modules/auth/emailLinks.service.js`).

| Field | Type | Notes |
|---|---|---|
| `userId` | ObjectId → User | Required. |
| `purpose` | String | `password_reset` (30 minutes) or `email_verify` (24 hours). |
| `tokenHash` | String | SHA-256 of the 64-hex token in the link; the token itself is never stored. |
| `email` | String | The address the link went to; a verification link only counts while the account still uses it. |
| `expiresAt` | Date | Required. |
| `usedAt` | Date | Set when the link is used, or when a newer link of the same kind replaces it. |
| `createdAt` | Date | From `timestamps`. |

**Indexes:** `{ tokenHash: 1 }` unique; `{ userId: 1, purpose: 1, createdAt: -1 }` (one link a minute, five an hour); `{ expiresAt: 1 }` TTL, so MongoDB deletes expired links.

---

## OtpCode

A one-time sign-in code sent to a mobile number (`modules/auth/otp.service.js`).

| Field | Type | Notes |
|---|---|---|
| `phone` | String | Required, `^[6-9]\d{9}$`. |
| `codeHash` | String | Required. HMAC-SHA256 of `phone:code` keyed with `JWT_SECRET`; the code itself is never stored. |
| `attempts` | Number | Default `0`. Wrong guesses; the code stops working after 5. |
| `expiresAt` | Date | Required. 5 minutes after sending. |
| `consumedAt` | Date | Default `null`. Set when the code signs someone in, so it works only once. |
| `createdAt` | Date | From `timestamps` (no `updatedAt`). |

**Indexes**

- `{ phone: 1, createdAt: -1 }`: the latest code for a number, and how many were sent in the last hour (30 seconds between codes, 5 an hour).
- `{ expiresAt: 1 }` with `expireAfterSeconds: 0`: a TTL index, so MongoDB deletes each code soon after it expires.

**Rules**

- Only the latest unused code for a number is checked.
- A new number must send a name; without one the reply is `{ needsName: true }` and the code stays valid for the second try.

---

## CmsPage

A content page: About us, a guide or a policy.

| Field | Type | Notes |
|---|---|---|
| `title` | String | Required, up to 120. |
| `slug` | String | Required, unique, lowercase, up to 80. |
| `summary` | String | Up to 200. |
| `seoDescription` | String | Up to 160. For search results and link previews; the summary (then the text) is used when empty. |
| `shareImage` | String | Image for link previews, or `null` (the store's default image). |
| `body` | String | Required, up to 20,000. Light formatting (see the API reference). |
| `status` | String | `draft` (default), `published`, `archived`. |
| `placement` | String | `help`, `policy`, `guide`, `hidden` (default). Where it is linked: the footer's help column, the footer's policies, the "Brand guides" list in the Watch brands menu, or nowhere. |
| `sortOrder` | Number | 0 to 1000. |
| `publishedAt` | Date | Set on the first publish. |
| `updatedBy` | ObjectId -> `User` | |

**Indexes:** `{ slug: 1 }` unique; `{ status: 1, placement: 1, sortOrder: 1 }` for the footer and public list.

---

## BlogPost

| Field | Type | Notes |
|---|---|---|
| `title` | String | Required, up to 140. |
| `slug` | String | Required, unique, lowercase, up to 100. |
| `excerpt` | String | Up to 300. |
| `seoDescription` | String | Up to 160. For search results; the excerpt is used when empty. |
| `body` | String | Required, up to 30,000. |
| `coverImage` | String | An image address or `null`. |
| `tags` | [String] | Up to 8, lowercase. |
| `status`, `publishedAt` | | As for pages, but an admin may set `publishedAt`: a published post with a future date is **scheduled** and appears on that date (readers, tags, related posts and the sitemap only see `publishedAt <= now`). |
| `authorId`, `authorName` | ObjectId -> `User`, String | The name is copied when the post is written. |
| `readingMinutes` | Number | Set on validate: words / 200, at least 1. |

**Indexes:** `{ slug: 1 }` unique; `{ status: 1, publishedAt: -1 }` for the journal; `{ tags: 1, status: 1, publishedAt: -1 }` for a topic and related posts.

---

## Faq

| Field | Type | Notes |
|---|---|---|
| `question` | String | Required, up to 200. |
| `answer` | String | Required, up to 3,000. |
| `category` | String | Required, enum `FAQ_CATEGORIES` (its order is the page order). |
| `sortOrder` | Number | 0 to 1000. |
| `isActive` | Boolean | Default `true`. |

**Indexes:** `{ isActive: 1, category: 1, sortOrder: 1 }` for the FAQ page.

---

## Promotion

An automatic offer. The promotion engine (`modules/promotions/promotion.engine.js`) decides which ones apply to a cart.

| Field | Type | Notes |
|---|---|---|
| `name` | String | Required, up to 80. Admin only. |
| `title` | String | Required, up to 80. What customers see. |
| `description` | String | Up to 300. |
| `type` | String | Required, enum `PROMOTION_TYPES`. |
| `isActive` | Boolean | Default `true`. |
| `startAt`, `endAt` | Date | Default `null` (no limit). |
| `priority` | Number | 0 to 100, default 10. Lower wins a tie and picks the gift first. |
| `minSubtotal` | Number | Paise, default 0, on the straps in scope. |
| `appliesTo` | String | `straps` (default), `watches`, `both` (M11 Part 4). Missing: straps. |
| `scope` | `{ categoryIds, collectionIds, productIds }` | Refs. All empty: every product of its kind. |
| `percentOff`, `buyQuantity`, `getQuantity`, `bundleSize` | Number | Integers; only the ones the type uses are kept, the rest are `null`. |
| `bundlePrice`, `maxDiscount` | Number | Paise. |
| `giftVariantId` | ObjectId -> `ProductVariant` | `free_gift` only. |
| `usageLimit` | Number | Optional. Orders in all that may use the offer. |
| `perCustomerLimit` | Number | Optional. Orders per customer (not cancelled). |
| `usedCount` | Number | Default `0`. Taken at checkout with a conditional `$inc` (refused once `usageLimit` is reached), given back on cancellation. `npm run db:sync-indexes` recounts it from the orders. |
| `createdBy` | ObjectId -> `User` | |
| `createdAt`, `updatedAt` | Date | From `timestamps`. |

**Indexes**

- `{ isActive: 1, startAt: 1, endAt: 1 }`. Loading the offers live now, on every cart pricing.

Orders keep `promotionDiscount`, `promotions: [{ promotionId, title, type, discount }]` and gift items (`isGift: true`). `{ "promotions.promotionId": 1 }` on orders serves the usage counts in the admin list.

---

## StoreSettings

The store's own settings, in a single document with `key: "store"`. The settings service fills every missing field from `config/storeDefaults.js`, so the store works before an admin saves anything.

| Field | Type | Notes |
|---|---|---|
| `key` | String | Default `"store"`, unique, immutable. |
| `storeName` | String | 2 to 60 characters. |
| `tagline`, `supportHours` | String | Up to 120 and 80 characters. |
| `supportEmail` | String | Lowercased, up to 120. |
| `supportPhone` | String | Up to 20. |
| `announcement` | `{ isVisible: Boolean, messages: [String] }` | Up to 3 messages of 120 characters. |
| `freeShippingThreshold` | Number | Paise, integer, 0 to 10,000,000. |
| `shippingFee` | Number | Paise, integer, 0 to 100,000. |
| `newArrivalDays` | Number | 1 to 365. |
| `codLimit` | Number | Paise, 0 to 10,000,000 (default 1,500,000; 0 turns COD off). |
| `vintageHoldMinutes` | Number | 5 to 60 (15). |
| `returnDaysStrap`, `returnDaysWatch`, `returnHoursVintage` | Number | 0 to 30 days, 0 to 30 days, 0 to 168 hours (7, 7, 48). |
| `legalName`, `gstin`, `sellerAddress`, `sellerState` | String | The invoice's seller; GSTIN empty or 15 characters; same state as the delivery means CGST + SGST. |
| `hsnStrap`, `hsnWatch` | String | 4 to 8 digits (9113, 9102). |
| `gstRateStrap`, `gstRateWatch` | Number | 0, 5, 12, 18 or 28 (18). |
| `social` | `{ instagram, facebook, youtube }` | Strings up to 200. |
| `homepageSections` | `[{ type, title, eyebrow, order, isVisible, limit }]` | `type` enum `HOMEPAGE_SECTION_TYPES`; `limit` 4 to 12. No `_id` per section. |
| `updatedBy` | ObjectId -> `User` | The admin who last saved. |
| `createdAt`, `updatedAt` | Date | From `timestamps`. |

**Indexes**

- `{ key: 1 }` unique. Keeps the settings to one document; every read and write is `findOne({ key: "store" })`.

**Rules** (`settings/settings.service.js`)

- Read fresh on every request, with no cache. Pricing reads the shipping rules, and product search reads `newArrivalDays`.
- Saved homepage sections keep their order. A section type added to the code later is appended, hidden, until an admin places it.
- An update is written with one upsert (`findOneAndUpdate` with `runValidators`).

---

## ActivityLog

What admins changed in the back office. Written by `middleware/activityLog.js` after a successful admin write request, and never edited.

| Field | Type | Notes |
|---|---|---|
| `actorId` | ObjectId -> `User` | Required. |
| `actorName`, `actorEmail` | String | Copied when the entry is written. |
| `action` | String | Required, `<entityType>.<verb>`. |
| `entityType` | String | Required. |
| `entityId` | ObjectId | The record changed, or `null` (uploads). |
| `entityLabel` | String | Order number, SKU, code, email or name. |
| `summary` | String | Required, up to 300 characters, a readable sentence. |
| `details` | Mixed | Small, safe facts only: a status, a stock change, or the **names** of changed fields. Request values are never stored. |
| `createdAt` | Date | From `timestamps: { createdAt: true, updatedAt: false }`. |

**Indexes**

- `{ createdAt: -1 }`. The activity screen, newest first.
- `{ entityType: 1, entityId: 1, createdAt: -1 }`. One record's history, or one area.
- `{ actorId: 1, createdAt: -1 }`. One admin's changes.

---

## 4. Keeping indexes in sync

Indexes are declared only in the schemas, either as `schema.index(...)` or as `unique: true` on a field. Three mechanisms apply them to a database:

- **On application start.** Mongoose's default `autoIndex` is not turned off anywhere in the code. Each model therefore calls `createIndexes` when it is first used, which creates missing indexes. This never drops anything, and it cannot change an index that already exists with different options.
- **`npm run db:sync-indexes`** (`node seed/syncIndexes.js`):
  1. connects with `MONGODB_URI`;
  2. loads every file in `src/models/`;
  3. calls `Model.syncIndexes()` on each model, which creates the indexes the schema defines and **drops** indexes that the schema no longer defines;
  4. prints the dropped index names per model and exits with code 1 on failure.

  Run it after adding, removing or changing an index. It is the only way to remove an old index or change an index's options (for example making it unique or partial) on an existing database.
- **`npm run seed`** (`seed/seedDatabase.js`) wipes the database and then calls `syncIndexes()` on every model before inserting demo data. Warning: it deletes all existing data.

The tests call `Model.init()` on every model after connecting (`tests/helpers.js`), so the unique indexes exist before any test depends on them.

**`npm run db:migrate`** (`node seed/migrate.js`) runs one-off data migrations against `MONGODB_URI`. Each step is idempotent, so running the script again is safe. The current steps are:

1. **Rename `products.isNew` to `products.isNewArrival`.** This is `updateMany({ isNew: { $exists: true } }, { $rename: { isNew: "isNewArrival" } })`, needed because Mongoose reserves `isNew`.
2. **Add `tokenVersion` to users.** This is `updateMany({ tokenVersion: { $exists: false } }, { $set: { tokenVersion: 0 } })`.
3. **Give every newsletter subscriber an unsubscribe token.** Subscribers without `unsubscribeToken` get a random one each.

Migrations change data only. They do not touch indexes, so run `db:sync-indexes` separately.

## 5. Data integrity rules

The services enforce these rules across collections. Each one gives the code that enforces it.

### Stock and the inventory ledger

- **Stock never goes negative.** `inventory.service.js` `moveStock` changes stock with one conditional update: `findOneAndUpdate({ _id, stock: { $gte: -change } }, { $inc: { stock: change } })`. Mongoose does not run the `min: 0` validator on `$inc`, so this filter is what enforces the rule.
  - When two checkouts compete for the last unit, only one of the updates matches.
  - Checkout lines also require `isActive: true`.
  - A failed match becomes 409 at checkout and 400 for admin adjustments.
- **Every stock change writes a ledger row.** In the same `moveStock` call, an `InventoryTransaction` is written with the signed `quantity`, `previousStock`, `newStock`, `type`, `referenceId` (the order) and `performedBy`. The places that change stock are:

  | Event | Ledger row `type` |
  |---|---|
  | Checkout | `sale` |
  | Order cancellation | `cancellation` |
  | Order return | `return` |
  | Opening stock of a new variant | `restock` |
  | Admin adjustment or stock edited in the variant form | `adjustment` |

  No other code writes `ProductVariant.stock`. The exceptions are compensation steps that reverse a change from the same call.
- **Stock comes back exactly once.** Stock is restored only when an order moves to `cancelled` or `returned`. Both are terminal statuses, and the status update is conditional on the status that was read (see below).

### Orders

- **Order numbers.** The format is `WS-YYMMDD-NNNN`. The date is the Indian calendar date, and the number is a daily counter padded to 4 digits, starting at 1 each day (`orderNumber.js`). Uniqueness is guaranteed by the `orderNumber` unique index.
- **Checkout is all or nothing.** `placeOrder` runs these steps inside `runAtomic`:
  1. take stock for every line;
  2. redeem the coupon;
  3. create the order;
  4. create the payment;
  5. increase `soldCount`;
  6. empty the cart.

  On a standalone server, each step registers its reverse.
- **No double checkout.** The partial unique index `{ userId, idempotencyKey }` and the replay lookup make sure a retried request with the same `Idempotency-Key` returns the first order.
- **The price charged is the price quoted.** The checkout quote and order creation both use `priceCheckout` (`cart/pricing.js` `priceItems` and `coupon.service.js` `evaluateCoupon`). Checkout is refused with 409 if any cart line has an issue (unavailable, out of stock or limited stock).
- **Status changes cannot conflict.** `transition()` updates with `findOneAndUpdate({ _id, orderStatus: from }, ...)`. If someone else changed the order first, the update matches nothing and returns 409. Each change pushes a `statusHistory` entry.
- **Side effects of status changes** (in the same `runAtomic` call):
  - `cancelled` or `returned`: stock goes back with a ledger row and `soldCount` goes down. A paid order also becomes `paymentStatus: "refunded"`, and its `Payment` becomes `refunded` with `refundedAt` set.
  - `cancelled` only: the coupon use is released.
  - `delivered` with COD: the order becomes `paymentStatus: "paid"`. The `Payment` becomes `paid` with `paidAt` and `transactionId: "COD-<orderNumber>"`.
- **Which orders count as sales.** An order counts if it is not `cancelled` or `returned` and it is either COD or has `paymentStatus: "paid"` (`admin/salesFilter.js` `COUNTED_ORDERS`). The dashboard, the sales report and the per-customer "total spent" all use this rule, and count `total - refundedAmount` (`NET_TOTAL`) and units less `returnedQuantity` (`keptUnits`).
- **Partial returns** (return requests, customer item 6). Completing one runs in `runAtomic`: the request is claimed (`approved` → `completed`), each line's `returnedQuantity` grows only from the value read (a second completion cannot count twice), stock goes back with a `return` ledger row, `soldCount` drops, `refundedAmount` grows only while it stays within `total`, and a Razorpay refund is the last step. A later `returned` step restocks only `quantity - returnedQuantity` and refunds only `amount - refundedAmount` through Razorpay.

### Coupons

- **Usage limits.** `redeem()` increases `usedCount` only while it is below `usageLimit`, checked in the same update (`$or: [{ usageLimit: null }, { $expr: { $lt: ["$usedCount", "$usageLimit"] } }]`). Two customers cannot both take the last use. If the update matches nothing, the result is 409.
- **Giving a use back.** `release(code)` decreases `usedCount` only when it is above 0. It runs when an order is cancelled and as the rollback step of a failed checkout. A returned order keeps its coupon use.
- **Per-customer limit.** The per-customer count is taken from the `orders` collection (not cancelled), not from a stored counter.

### Payments

- **One payment per order.** This is the unique index on `Payment.orderId`. The payment is created at checkout inside `runAtomic`.
- **Online payment confirms the order.** Verification moves the order from `pending` to `confirmed` and `paid` with a conditional update (`orderStatus: "pending"`). The payment update is conditional on `status: "pending"` and the current `providerOrderId`, so a double verify is harmless.

### Reviews and ratings

- **One review per order item.** This is the unique index `{ userId, orderId, variantId }`, together with the checks in `createReview`: the order is the user's own, it is delivered, and the variant is in its items.
- **Ratings come only from approved reviews.** `refreshProductRating` runs after every moderation action and after an approved review is edited. Product ratings are never written from requests.

### Carts, wishlists and addresses

- **One cart and one wishlist per user.** These are the unique `userId` indexes, together with the atomic upsert get-or-create.
- **Limits** (`config/commerce.js`):

  | Limit | Value |
  |---|---|
  | Different variants in a cart | 30 |
  | Units of one variant in a line | 10, and never more than the stock |
  | Products in a wishlist | 100 |
  | Saved addresses per user | 10 |
  | Photos on a review | 3 |

- **One default address per user.** The address service keeps this rule: setting a default clears the others, and the default moves on when it is removed. No index enforces it.

### Catalog and Find My Strap

- **Unique names and slugs.** Unique indexes cover the slugs of products, categories, collections, materials, colours and brands, the names of materials and colours, variant SKUs, lug width `{value, unit}` and the scoped `{parent, slug|label}` keys of the watch hierarchy. Services check most of these before writing and return 409.
- **Products need a strap type.** At least one category must have `type: "strapType"`, and all referenced categories and collections must exist (`product.service.js`). Variant references (product, material, colour, lug width) must exist (`productVariant.service.js`).
- **Prices are consistent.** `compareAtPrice` is at least `price`. The derived `minPrice`, `maxPrice` and `onSale` are recalculated after every variant change.
- **Fitting decides how a strap matches.** `standard` straps need a lug width and match traditional watches by it. `proprietary` straps match only through compatibility mappings, and lug-width mode always filters `fitting: "standard"`.
- **Mappings follow the watch hierarchy.** A mapping only exists for an `explicit` brand, its levels must form a valid parent chain, and a brand cannot switch away from `explicit` while it has active mappings.
- **Deactivate, never delete.** Referenced catalog, watch, mapping, coupon and user records are deactivated with `isActive: false`. Public reads filter on `isActive: true`, and order snapshots keep history readable.

## 6. Known gaps

Found while writing these notes. None of them breaks the store at its current size. They are listed so they can be fixed deliberately.

**Indexes** (C32, 2026-10-14)

- Removed, because no query used them: Product `{isActive, minPrice}`, `{isActive, soldCount: -1}`, `{isActive, createdAt: -1}` (listings sort inside an aggregation on fields worked out after a `$lookup`) and Payment `{userId, createdAt: -1}` (nothing lists payments by customer).
- Added: ProductVariant `{stock: 1, sku: 1}` (admin inventory and the dashboard, lowest stock first: low and sold-out variants are at the start, so their lists stop early), User `{createdAt: -1, _id: -1}` (customers list and CSV), Coupon `{createdAt: -1}` (coupons list).
- Admin order search: a search that starts like an order number (`WS-2610`, `ws261014-0001`) is matched from the start and uses the unique `orderNumber` index. Names, emails, phones and number endings (`0011`) still use the slower text match, which is fine at this size.
- The low-stock count still compares two fields (`$expr`), which no index can serve; it reads the active variants, a few hundred.

**Rules kept only by services, not by a unique index**

None since C31 (2026-10-14): names of products, categories, collections, materials and colours have unique indexes that ignore case; one default address per user has a partial unique index; one cart line per variant is kept by optimistic locking (`Cart.revision`); a wishlist adds a product with one conditional update. A database made before C31 is repaired by `npm run db:sync-indexes` (`seed/dataRepair.js`), which also lists names used twice for an admin to rename.

**Smaller notes**
- Fixed in C33 (2026-10-15): checkout takes the order number before its transaction, so a failed checkout leaves a gap instead of handing its number to the next order. `LugWidth.unit` has the enum `["mm"]`. Counters record `lastUsedAt` and expire 30 days later (TTL index); activity log entries expire after a year (TTL on `createdAt`).
- On a standalone server, a failed checkout's undo steps delete the inventory ledger rows it wrote.
- A returned order does not give its coupon use back; a cancelled one does (decided 2026-10-15). Promotion uses follow the same rule.
