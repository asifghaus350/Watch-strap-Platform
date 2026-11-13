# Watch Strap Platform API Reference

This is the full reference for the REST API in `backend/src`, built with Express 5 and Mongoose. It was written from the route, validator and service code. The short summary in the README links here.

## Conventions

### Base URL and format

| Item | Value |
|---|---|
| Base URL (local) | `http://localhost:5000/api` |
| Paths in this document | Relative to the base URL. `GET /auth/profile` means `GET http://localhost:5000/api/auth/profile` |
| Request bodies | JSON (`Content-Type: application/json`), up to 1 MB. Uploads use `multipart/form-data` |
| Auth header | `Authorization: Bearer <token>` |
| Token | A JWT from register, login or change-password. It lasts 7 days by default (`JWT_EXPIRES_IN`) |
| CORS | Only the origins in `CLIENT_URL` are allowed (default `http://localhost:5173`; several can be given, comma-separated), with credentials. With `NODE_ENV=development`, any `http://localhost:<port>` or `127.0.0.1` origin is allowed too |
| Uploaded files | Served outside `/api` at `GET http://localhost:5000/uploads/YYYY/MM/<uuid>.<ext>`. They are cached for 30 days and are not rate limited |

### Access levels

| Label | Meaning |
|---|---|
| Public | No token needed |
| Public (optional auth) | Works without a token. If a valid admin token is sent, `?includeInactive=true` is honoured. An invalid or expired token is ignored, not rejected |
| Signed in | Any active user (customer or admin) with a valid token. Data is limited to the caller's own records unless stated otherwise |
| Customer | Signed in. The route is meant for customers, but the server only checks that the user is signed in |
| Admin | Signed in with `role: "admin"`. A customer token gets `403` |
| Staff: *area* | Signed in as an admin, or as `operations` or `support` staff whose role covers the area (below). Anyone else gets `403` |

**Staff roles (D45).** `admin` is the owner and may use every route. The other staff roles (`constants/permissions.js`) may use these areas; routes marked **Admin** stay admin only (settings, coupons, promotions, content, newsletter, sales reports, the activity log, the customers, newsletter and promotion CSVs, creating staff and changing roles).

| Area | Routes | operations | support |
|---|---|---|---|
| dashboard | `GET /admin/dashboard` | yes | yes |
| orders | every order (`GET /orders`, `GET /orders/:id`), cancel, resend a WhatsApp update, `PATCH /orders/:id/status` with `cancelled` | yes | yes |
| fulfilment | `PATCH /orders/:id/status` with any other status | yes | no |
| catalog | products, variants, categories, collections, materials, colours, lug widths, watches, compatibility mappings, sets, `POST /uploads` | yes | no |
| inventory | `/inventory`, `GET /admin/exports/inventory` | yes | no |
| customers | `GET /users`, `GET /users/:id` (read only) | no | yes |
| reviews | review moderation | no | yes |
| community | the support inbox, gallery moderation | no | yes |

Staff see orders and payments the way an admin does, see inactive catalogue records with `includeInactive=true`, and their changes go into the activity log. Order `actions.nextStatuses` lists only the steps the caller's role may take (support: `cancelled`).

A token stops working when the account is deactivated or the password is changed. Each token carries a version number (`tokenVersion`), and the server re-reads the user on every request to compare it.

### Money

- In JSON bodies and responses, all amounts are **integer paise**. For example, ₹2,499.00 is `249900`. This covers `price`, `compareAtPrice`, `subtotal`, `total`, `minimumOrderValue`, and the rest.
- In query strings, prices are in **rupees**. `minPrice` and `maxPrice` on `GET /products` and `GET /compatibility/search` accept decimals like `1499` or `1499.50`, and the server converts them to paise.
- Prices include GST, so `tax` is always `0`.
- In the sales CSV export, amounts are plain rupee numbers such as `2499.00`.

### Response envelope

Success:

```json
{
  "success": true,
  "message": "Products retrieved successfully",
  "data": [ ],
  "meta": { "page": 1, "limit": 10, "total": 42, "totalPages": 5 }
}
```

`message`, `data` and `meta` are left out when they are empty. `meta` appears only on paginated lists.

Error:

```json
{
  "success": false,
  "message": "Validation failed",
  "errors": [{ "field": "email", "message": "Please provide a valid email address" }]
}
```

- `errors` appears only for validation failures. It lists the first failure for each field.
- Field names for array items look like `items[0].quantity`.
- In `NODE_ENV=development`, 500 responses also include `stack`.

### Validation and unknown fields

Every write route runs express-validator first. When validation passes, `req.body` is replaced by only the fields that have a rule and that the client actually sent. Unknown fields and server-controlled fields are dropped silently, so a client cannot set `role`, `usedCount`, `soldCount` or `ratingAvg`. Sending `null` for an optional field that allows it, such as `compareAtPrice: null`, clears that value.

### Pagination

Paginated lists accept `page` (an integer of 1 or more, default 1) and `limit` (the default and maximum depend on the endpoint and are listed with each one). They return:

```json
"meta": { "page": 1, "limit": 10, "total": 42, "totalPages": 5 }
```

Some lists add extra keys to `meta`:

- `GET /orders` adds `statusCounts` for admins.
- `GET /reviews` adds `pending`.

Lists without pagination return every match in `data`. These are reference data, watch levels, variants, addresses, wishlist and my reviews.

### Status codes

| Code | When the code produces it |
|---|---|
| 200 | Success |
| 201 | Created: register, admin create routes, add to cart, wishlist add (new), place order (new), payment create, stock adjust, review create, uploads |
| 400 | Validation failed (with `errors`). Body is not valid JSON. Invalid id format (`Invalid <field>`). Mongoose validation error (with `errors`). A broken business rule (for example an invalid coupon, an empty cart or a wrong status transition). Bad multipart upload (wrong field, too many files, non-file fields, not an image) |
| 401 | `Authentication required` (no header). `Invalid authorization format` (not `Bearer <token>`). `Invalid or expired authentication token` (bad, expired or revoked JWT, or a deactivated user). `Invalid email or password`. `Your account is inactive`. `Current password is incorrect` |
| 403 | Signed in without the required role (`You are not authorized to perform this action`). Also returned when reviewing an order that is not yours or not delivered |
| 404 | Record not found, including another customer's address, order or payment. Unknown route: `Route not found: <METHOD> <url>` |
| 409 | Duplicate (email, slug or name, SKU, coupon code, mapping, review). A MongoDB duplicate key gives `A record with the same <fields> already exists`. Stock conflict (out of stock, sold out during checkout). Concurrent update (order status changed meanwhile, coupon's last use taken) |
| 413 | `Request body is too large` (JSON over 1 MB). An upload file over 5 MB (`Each image must be 5 MB or smaller`) |
| 429 | Rate limit exceeded |
| 500 | `Internal server error` |

### Rate limits

Limits are counted per client IP over a fixed 15-minute window. They are switched off when `NODE_ENV=test` and multiplied by 10 when `NODE_ENV=development`. Responses carry the draft-7 `RateLimit` and `RateLimit-Policy` headers.

With `REDIS_URL` set (C35), the counts live in Redis (keys `ws:rl:<limiter>:<ip>`), so several API servers share them. While Redis is unreachable each server counts in its own memory again and logs a warning at most once a minute; a Redis outage never fails a request.

| Limiter | Applies to | Production | Development | 429 message |
|---|---|---|---|---|
| Global | Every `/api/*` route except `GET /api/health` (registered before the limiter) | 300 requests / 15 min | 3000 | `Too many requests, please try again later` |
| Auth | `POST /auth/register`, `POST /auth/login`, `POST /auth/otp/request`, `POST /auth/otp/verify`, `POST /auth/forgot-password`, `POST /auth/reset-password`, `POST /auth/verify-email` and `POST /auth/google`, with one shared counter | 10 requests / 15 min | 100 | `Too many authentication attempts, please try again in 15 minutes` |
| Orders | `POST /orders/guest` and `POST /orders/track` (D44), one shared counter | 30 requests / 15 min | 300 | `Too many tries, please wait 15 minutes and try again` |

### Deactivation instead of deletion and `includeInactive`

- Catalog and watch records are never deleted. Instead, `PATCH /<resource>/:id/status` with `{ "isActive": false }` deactivates them. Compatibility mappings use `DELETE`, which also only deactivates.
- Hard deletes exist only for a customer's own addresses, cart lines and wishlist entries.
- `?includeInactive=true` is honoured only when the caller is an admin, on these routes: products (list, by id, by slug), lug widths, watch brands, series, models and sizes (lists and `GET /:id`). Everyone else gets active records only, and an inactive record by id returns `404`.
- The four reference lists (categories, collections, materials, colors) and `GET /product-variants` behave differently: they return **active and inactive records by default, to everyone**. Pass `?isActive=true` to get only active ones. Their `GET /:id` routes also return inactive records.

### Order counted as a sale

An order counts as a sale in the dashboard, reports and user spend when it meets both conditions:

- It is not `cancelled` or `returned`.
- It is cash on delivery (`paymentMethod: "cod"`), or its `paymentStatus` is `paid`.

### Commerce limits (`config/commerce.js` and store settings)

| Rule | Value |
|---|---|
| Free shipping at or above (subtotal after discount) | Store settings `freeShippingThreshold`, default 199900 (₹1,999) |
| Shipping fee below the threshold | Store settings `shippingFee`, default 9900 (₹99). It is 0 when the subtotal is 0 |
| Most units of one variant per line | 10 |
| Most different variants in a cart | 30 |
| Most saved addresses per user | 10 |
| Most wishlist products | 100 |
| Most photos per review | 3 |

---

## Health

### GET /health

**Access:** Public. Not rate limited.

Liveness check.

```json
{ "success": true, "message": "Watch Strap API is healthy", "timestamp": "2026-10-05T06:30:00.000Z" }
```

---

## Auth

All responses that include a user return the public user object. It never contains `password` or `tokenVersion`:

```json
{
  "_id": "66f0c0ffee0000000000a001",
  "name": "Asha Rao",
  "email": "asha@example.com",
  "role": "customer",
  "isActive": true,
  "avatar": null,
  "lastLoginAt": "2026-10-05T06:30:00.000Z",
  "createdAt": "2026-09-01T10:00:00.000Z",
  "updatedAt": "2026-10-05T06:30:00.000Z"
}
```

### POST /auth/register

**Access:** Public. Auth rate limit.

Creates a **customer** account and signs it in. The role is never taken from the request.

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| name | body | string | yes | Trimmed, 2 to 100 characters |
| email | body | string | yes | Valid email. Trimmed and lowercased |
| password | body | string | yes | At least 8 characters |

```json
{ "name": "Priya Sharma", "email": "priya@example.com", "password": "Strap@2026" }
```

**Response 201:** `data: { user, token }`.

| Error | Status |
|---|---|
| Validation | 400 |
| `An account with this email already exists` | 409 |

### POST /auth/login

**Access:** Public. Auth rate limit.

Signs in with email and password and records `lastLoginAt`.

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| email | body | string | yes | Lowercased before lookup |
| password | body | string | yes | Must not be empty |

```json
{ "email": "asha@example.com", "password": "Customer@123" }
```

```json
{
  "success": true,
  "message": "Login successful",
  "data": { "user": { "_id": "66f0c0ffee0000000000a001", "name": "Asha Rao", "role": "customer" }, "token": "eyJhbGciOiJIUzI1NiIs..." }
}
```

| Error | Status |
|---|---|
| `Invalid email or password` (same message for an unknown email) | 401 |
| `Your account is inactive` | 401 |

**Two-step sign-in:** a staff account with two-step sign-in on gets no session here. The answer is `200 Enter the 6-digit code from your authenticator app` with `data: { twoFactorRequired: true, challenge }`. The same happens after `POST /auth/reset-password`, `POST /auth/google` and `POST /auth/otp/verify`, so no way in skips the code.

### Two-step sign-in (staff)

A time-based code (RFC 6238: HMAC-SHA1, 30 s, 6 digits) from an authenticator app. The secret is stored encrypted (AES-256-GCM, key derived from `JWT_SECRET`), each code is accepted once, and the 10 recovery codes are stored as hashes, each usable once.

| Route | Access | Body | Answer |
|---|---|---|---|
| `POST /auth/login/2fa` | Public, auth rate limit | `{ challenge, code }`: the challenge from the sign-in (5 minutes) and a 6-digit code or a recovery code | `{ user, token }`. `401 That code is not right`, `401 This sign-in has expired. Please sign in again.` The challenge is signed with its own key, so it never works as a session token |
| `GET /auth/2fa` | Staff | | `{ enabled, enabledAt, recoveryCodesLeft }` |
| `POST /auth/2fa/setup` | Staff | | `{ secret (grouped by 4), otpauthUrl }`. Not active until confirmed. `409` when already on; `403 Two-step sign-in is for staff accounts` |
| `POST /auth/2fa/enable` | Staff, auth rate limit | `{ code }` | `{ enabled: true, recoveryCodes: [10 × "xxxxx-xxxxx"] }`, shown this once. `400 That code is not right…`, `400 Start the set-up first` |
| `POST /auth/2fa/disable` | Staff, auth rate limit | `{ password?, code }` (password when the account has one; a code or a recovery code) | `{ enabled: false }`. `400 The password is not right`, `400 That code is not right` |
| `POST /auth/2fa/recovery-codes` | Staff, auth rate limit | `{ code }` | `{ recoveryCodes }`: a new set; the old ones stop working |

The profile (`GET /auth/profile`) shows only `twoFactor: { enabled }`. Turning it on or off and new recovery codes are written to the activity log.

### Emailed links: password reset and email verification

Links are `APP_URL` (or the first `CLIENT_URL`) + `/reset-password?token=...` or `/verify-email?token=...`. A token is 64 hex characters; only its SHA-256 hash is stored (`AuthToken`), and it works **once**. A new link of the same kind makes the older ones stop working. One link of a kind per account per minute, five an hour.

Emails are sent through `SMTP_URL` (from `EMAIL_FROM`). Without it, in development and tests nothing is sent: the email is printed in the API terminal and the link is returned as `devUrl`. In production without `SMTP_URL`, `forgot-password` and `verify-email/resend` answer `503 Email is not set up on this store yet...`; sign-up still works, without the email.

#### POST /auth/forgot-password

**Access:** Public. Auth rate limit. `{ email }`.

Always `200` `If an account uses this email, we have sent it a link to reset the password.` with `data: {}`, whether or not an active account uses the email, so the form cannot find accounts. A second request within a minute sends nothing. In development `data.devUrl` holds the link. The link is valid for **30 minutes**.

#### POST /auth/reset-password

**Access:** Public. Auth rate limit. `{ token, password }` (password at least 8 characters).

Sets the password, ends every other session (`tokenVersion`), marks the email verified (the link proved it) and signs in: `data: { user, token }`. A used, expired, unknown or replaced link is `400 This reset link has expired or was already used. Ask for a new one.`

#### POST /auth/verify-email

**Access:** Public. Auth rate limit. `{ token }`.

Confirms the email (`user.emailVerifiedAt`); returns `data: { user }`. The storefront page asks for a click first, so a mail app previewing the link cannot use it up. Errors (`400`): the link has expired or was already used; or `This link is for an email your account no longer uses.`

#### POST /auth/verify-email/resend

**Access:** Signed in.

Sends a new verification link (valid **24 hours**). `200` with `data.alreadyVerified: true` when there is nothing to do; `400 Add an email to your account first` for a mobile-only account; `429 Please wait N seconds before asking for another link` (or the hourly limit).

While Store settings' `confirmEmails` is on, a link is also sent on sign-up and whenever the email changes in `PUT /auth/profile` (which clears `emailVerifiedAt`), and My account shows a reminder. It is off by default: nothing is sent and nothing reminds. Nothing is ever blocked for an unverified email.

### POST /auth/otp/request

**Access:** Public. Auth rate limit.

Sends a 6-digit sign-in code to a mobile number. The reply is the same whether or not an account uses the number. No SMS provider is connected yet: in development the code is printed in the API terminal and returned as `devCode` (also in tests); in production the endpoint answers 503 until a provider is added in `modules/auth/sms.js`.

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| phone | body | string | yes | 10-digit Indian mobile. `+91`, `91`, a leading `0`, spaces and hyphens are removed first |

```json
{ "phone": "98450 12345" }
```

```json
{
  "success": true,
  "message": "We sent a 6-digit code to +91 9845012345",
  "data": { "phone": "9845012345", "expiresIn": 300, "resendIn": 30, "devCode": "482913" }
}
```

| Error | Status |
|---|---|
| Validation (`Enter a valid 10-digit mobile number`) | 400 |
| `Please wait N seconds before asking for a new code` (30 seconds between codes) | 429 |
| `Too many codes asked for this number. Please try again in an hour.` (5 an hour) | 429 |
| `Sign-in by mobile number is not available yet. Please use your email.` (production without SMS) | 503 |

### POST /auth/otp/verify

**Access:** Public. Auth rate limit.

Checks the latest code sent to the number. An existing account is signed in. A new number needs a `name`: without one the reply is `200` with `data: { needsName: true }` and the code stays valid, so the app asks for the name and sends the same code again. With a name, a customer account is created (no email, no password).

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| phone | body | string | yes | As above |
| code | body | string | yes | 6 digits |
| name | body | string | no | 2 to 100 characters. Needed only for a new number; ignored otherwise |

```json
{ "phone": "9845012345", "code": "482913", "name": "Meera Iyer" }
```

**Response 200** (`Login successful`) or **201** (`Account created successfully`): `data: { user, token, created }`. **Response 200** `Tell us your name to create your account`: `data: { needsName: true }`.

| Error | Status |
|---|---|
| `This code has expired. Ask for a new one.` (also for a used or missing code) | 400 |
| `That code is not right. N tries left.` | 400 |
| `Too many wrong tries. Ask for a new code.` (after 5) | 429 |
| `Your account is inactive` | 401 |

### POST /auth/logout

**Access:** Signed in.

Returns `Logout successful`. Every token carries its own id (`jti`); signing out stores that id in `RevokedToken` until the token's expiry, so **this token stops working on the server at once** (the next request with it is `401`). Other devices stay signed in. Older tokens issued without an id simply run out.

### POST /auth/logout-all

**Access:** Signed in.

Ends **every** session of the account, this one included, by raising `tokenVersion` (the same mechanism as a password change). Returns `Signed out on every device`. An admin doing this is written to the activity log.

### DELETE /auth/account

**Access:** Signed in (customers; staff get `403 Staff accounts are closed by the store owner from the customers list`). Auth rate limit.

Closes the account (customer item 7). Body `{ password }` for an account with a password; an account without one (mobile or Google sign-in) needs a token issued in the last 15 minutes instead (`403 For your safety, sign in again (in the last 15 minutes) before closing your account`).

- The account stays as an empty shell (`name: "Former customer"`, `deletedAt`, inactive, no email, phone, password, Google link or photo), so its orders and GST invoices still add up. Every session ends (`tokenVersion` goes up).
- Deleted: addresses, cart, wishlist, saved watches, stock alerts, the newsletter subscription, gallery photos, sign-in links and codes, checkout holds. Support requests stay without the name and contact. Reviews stay, shown as "Verified buyer". WhatsApp order updates stop.
- An email to the old address confirms it. The email (and mobile) can be used for a new account.

Answer: `200 Your account is closed` with `{ keptOrders }`.

| Error | Status |
|---|---|
| `The password is not right` | 400 |
| `Order <number> is still on its way. You can close your account once it is delivered or cancelled.` | 409 |
| `Return <number> is still open. You can close your account once it is finished.` | 409 |

### GET /auth/google/config

**Access:** Public. `data: { enabled, clientId }`. Google sign-in is on when the server has `GOOGLE_CLIENT_ID`; the storefront then shows Google's "Continue with Google" button on sign-in, sign-up and the sign-in box.

### POST /auth/google

**Access:** Public. Auth rate limit. `{ credential }`: the ID token Google's button returns.

The server checks the token itself against Google's published keys (`https://www.googleapis.com/oauth2/v3/certs`, cached as long as Google allows, fetched again for an unknown key id): RS256 signature, issuer `accounts.google.com`, audience = `GOOGLE_CLIENT_ID`, not expired, and `email_verified: true`. Then:

1. an account with this Google id signs in;
2. otherwise an account with the same email is **linked** (it keeps its password, and its email counts as verified);
3. otherwise a customer account is created with the Google name, email and photo, and no password (it can set one later in Profile).

**Response 200** (`Login successful`) or **201** (`Account created successfully`): `data: { user, token, created }`.

| Error | Status |
|---|---|
| `Google sign-in failed. Please try again.` (bad signature, audience, issuer or expired) | 401 |
| `Your Google account's email is not verified...` | 401 |
| `Your account is inactive` | 401 |
| `This email is linked to a different Google account.` | 409 |
| Google's keys could not be fetched | 502 |
| `Google sign-in is not set up on this store.` | 503 |

### GET /auth/profile

**Access:** Signed in.

Returns `data: { user }` for the caller.

### PUT /auth/profile

**Access:** Signed in.

Updates the caller's own name, email, mobile number and/or avatar. The role cannot be changed here. `GET /auth/profile` and this route return `user.hasPassword`, so the profile page knows whether to ask for the current password.

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| name | body | string | no | 2 to 100 characters |
| email | body | string | no | Lowercased. An account with a password must also send `currentPassword`; a mobile-only account can add an email without one |
| phone | body | string | no | A 10-digit Indian mobile (`+91`, spaces and dashes are removed); `""` removes it. Only for an account with an email (a mobile-only account signs in with its number). It is saved with `phoneVerifiedAt: null`: a contact number for orders, never used by `POST /auth/otp/verify`, which takes it off this account and signs the code's owner in to their own account |
| currentPassword | body | string | with a new email | Only when the account has a password |
| avatar | body | string or null | no | Image URL (up to 500 characters), for example from `POST /uploads/avatar`. `null` clears it |

**Response:** `data: { user }`.

| Error | Status |
|---|---|
| `At least one profile field must be provided` | 400 |
| `Enter your current password to change your email` | 400 |
| `Current password is incorrect` | 401 |
| `An account with this email already exists` | 409 |
| `Enter a valid 10-digit mobile number` | 400 |
| `You sign in with this number, so it cannot be changed here` (mobile-only account) | 400 |
| `This mobile number is already on another account` | 409 |

### PUT /auth/change-password

**Access:** Signed in.

Changes the password. This logs out every other session because `tokenVersion` is bumped. The response carries a fresh token for the current session.

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| currentPassword | body | string | when the account has a password | A mobile-only account sets its first password without it |
| newPassword | body | string | yes | At least 8 characters. Must differ from `currentPassword` |

**Response:** `data: { user, token }`. Store the new token, because the old one stops working.

| Error | Status |
|---|---|
| Validation, including `New password must be different from current password` | 400 |
| `Current password is required` | 400 |
| `Current password is incorrect` | 401 |

---

## Users (admin)

All routes are **Admin**.

### GET /users

Lists users, newest first, with order statistics.

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| search | query | string | no | Max 100. Case-insensitive match on name or email |
| role | query | `customer` \| `admin` \| `operations` \| `support` \| `staff` \| `guest` | no | `guest` lists guest checkouts (one per order). Without it, guests are left out unless a search is given |
| isActive | query | `true` \| `false` | no | |
| page | query | int | no | Default 1 |
| limit | query | int | no | Default 20, max 50 |

Each item has these fields:

- `_id`, `name`, `email` (a guest's checkout email), `isGuest`, `role`, `isActive`, `lastLoginAt`, `createdAt`
- `orderCount`: all orders
- `totalSpent`: paise, counted orders only
- `lastOrderAt`

### POST /users

Creates a customer or admin account directly.

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| name | body | string | yes | 2 to 100 characters |
| email | body | string | yes | Valid email |
| password | body | string | yes | At least 8 characters |
| role | body | `customer` \| `admin` | yes | |

**Response 201:** `data: { user }`, with statistics.

| Error | Status |
|---|---|
| Duplicate email | 409 |

### GET /users/:id

Returns `data: { user }` with `orderCount`, `totalSpent` and `lastOrderAt`.

| Error | Status |
|---|---|
| Invalid id | 400 |
| `User not found` | 404 |

### PUT /users/:id

Changes a user's name and/or role. Email and password stay with the user.

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| id | path | ObjectId | yes | |
| name | body | string | no | 2 to 100 characters |
| role | body | `customer` \| `admin` | no | |

| Error | Status |
|---|---|
| `You cannot remove your own admin role` | 400 |
| Not found | 404 |

### PATCH /users/:id/status

Activates or deactivates an account. Deactivating revokes all of that user's tokens at once.

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| isActive | body | boolean | yes | Must be strict `true` or `false` |

| Error | Status |
|---|---|
| `You cannot deactivate your own account` | 400 |
| Not found | 404 |

### POST /users/:id/close

**Access:** Admin (owner) only.

Closes a customer's account when they ask for it by phone or email (a privacy request), with the same clean-up as `DELETE /auth/account` but no password: personal details deleted, orders and invoices kept, every session ended, the customer emailed. The activity log keeps who did it and the customer's name (`Closed the account of <name> at their request`). Answer: `{ keptOrders, closedName }`, message `The account of <name> is closed`.

| Error | Status |
|---|---|
| `Change this account's role to customer before closing it` | 403 |
| `This account is already closed` | 400 |
| `A guest checkout has no account to close` | 400 |
| `Order <number> is still on its way. Close the account once it is delivered or cancelled.` | 409 |
| `Return <number> is still open. Close the account once it is finished.` | 409 |

---

## Addresses

All routes are **Signed in** and work only on the caller's own addresses. Another user's address id returns `404 Address not found`. The list is sorted with the default address first, then newest.

### Address body fields

These fields are used by create and update.

| Name | Type | Required on create | Notes |
|---|---|---|---|
| fullName | string | yes | Max 100 |
| phone | string | yes | Normalised: spaces, `()` and `-` removed, and a leading `+91`, `91` or `0` dropped. It must then be a 10-digit Indian mobile number starting with 6 to 9 |
| addressLine1 | string | yes | Max 200 |
| addressLine2 | string or null | no | Max 200 |
| city | string | yes | Max 100 |
| state | string | yes | Max 100 |
| postalCode | string | yes | Spaces removed. Must be a 6-digit PIN code not starting with 0 |
| country | string | no | Only `India` is accepted (the default) |
| isDefault | boolean | no | |

### GET /addresses

Returns `data`: an array of addresses.

### POST /addresses

Saves a new address.

- The caller's first address always becomes the default.
- `isDefault: true` makes the new address the default and clears the previous one.

```json
{
  "fullName": "Asha Rao",
  "phone": "+91 98765 43210",
  "addressLine1": "14, 2nd Cross, Indiranagar",
  "city": "Bengaluru",
  "state": "Karnataka",
  "postalCode": "560038"
}
```

**Response 201:** `data` is the saved address. In this example `phone` is stored as `9876543210`.

| Error | Status |
|---|---|
| Validation (`Enter a valid 10-digit Indian mobile number`, `Enter a valid 6-digit PIN code`, `We currently deliver only within India`) | 400 |
| `You can save up to 10 addresses` | 400 |

### GET /addresses/:id

Returns one address. Errors: `404` when it does not exist or is not the caller's.

### PUT /addresses/:id

Partial update. All fields are optional and use the same rules as create.

- `isDefault: true` takes the default from the other addresses.
- `isDefault: false` on the current default hands the default to the newest other address. If there is no other address, it stays the default.

### PATCH /addresses/:id/default

Makes this address the default. Takes no body.

### DELETE /addresses/:id

**Hard delete.** Orders keep their own copy of the address, so order history is not affected. If the deleted address was the default, the newest remaining address becomes the default. The response has no `data`.

---

## Catalog reference data

Four resources share the same routes and rules:

- `/categories`
- `/collections`
- `/materials`
- `/colors`

Name and slug must each be unique within the resource. The lists are sorted by `sortOrder` ascending, then newest.

### Fields per resource

These fields are used by create (`POST`) and update (`PUT`).

| Field | categories | collections | materials | colors | Notes |
|---|---|---|---|---|---|
| name | required | required | required | required | Trimmed string, not empty |
| slug | required | required | required | required | Lowercased. Only `a-z`, `0-9` and single hyphens (`^[a-z0-9]+(?:-[a-z0-9]+)*$`) |
| type | required | – | – | – | `strapType` \| `device` |
| description | optional | optional | optional | optional | String or null |
| image | optional | optional | optional | optional | String or null (URL) |
| hexCode | – | – | – | optional | `#RGB` or `#RRGGBB`, or null |
| featured | – | optional | – | – | Boolean |
| sortOrder | optional | optional | optional | optional | Integer of 0 or more |
| isActive | optional | optional | optional | optional | Boolean |

On `PUT`, every field is optional.

### GET /categories · /collections · /materials · /colors

**Access:** Public.

Lists the records, **including inactive ones unless you filter**. There is no pagination.

| Name | In | Type | Notes |
|---|---|---|---|
| isActive | query | `true` \| `false` | All four resources. Other values are ignored |
| type | query | string | `/categories` only, e.g. `strapType` |
| featured | query | `true` \| `false` | `/collections` only |

### GET /categories/:id · /collections/:id · /materials/:id · /colors/:id

**Access:** Public.

Returns one record, whether active or not. Errors: `400` invalid id, `404 <Label> not found`.

### POST /categories · /collections · /materials · /colors

**Access:** Admin.

Creates a record. **Response 201.**

```json
{ "name": "Leather", "slug": "leather", "type": "strapType", "sortOrder": 1 }
```

| Error | Status |
|---|---|
| Validation | 400 |
| `<Label> with the same name or slug already exists` | 409 |

### PUT /categories/:id · /collections/:id · /materials/:id · /colors/:id

**Access:** Admin.

Partial update. Errors: `400`, `404`, `409` (name or slug taken by another record).

### PATCH /categories/:id/status · /collections/:id/status · /materials/:id/status · /colors/:id/status

**Access:** Admin.

Activates or deactivates the record. The body is `{ "isActive": true|false }` (required, strict boolean). Errors: `400`, `404`.

---

## Products

A product groups variants. Variants hold the price, stock, lug width, colour and material. Product fields that the server keeps up to date are listed below. They cannot be set through the API.

| Field | Meaning |
|---|---|
| `minPrice` / `maxPrice` | Lowest and highest price among active variants. `null` when there are none |
| `onSale` | True when an active variant has `compareAtPrice > price` |
| `soldCount` | Units sold (counted orders; drops on cancel or return) |
| `ratingAvg` / `ratingCount` | From approved reviews only |

### GET /products

**Access:** Public (optional auth).

Storefront and admin listing with search, filters, sorting and pagination.

| Name | In | Type | Notes |
|---|---|---|---|
| search | query | string | 1 to 100 characters, case-insensitive. Up to 6 words; **every** word must match, in any order, at the start of a word (so `tan` finds "Classic Tan" but not "Titanium"), in the product name or short description, a variant SKU, or the name of a category, collection, material or colour. A plural finds the singular (`straps` → strap). With no result, the closest known words are tried once ("lether" → "leather") and `meta.didYouMean` says so |
| ids | query | string | Up to 24 product ids, comma-separated: only those products (used by "Recently viewed"; the order is the API's, the storefront re-orders) |
| category | query | slug | Unknown or inactive slug → `404 Category not found` |
| collection | query | slug | Unknown slug → `404` |
| material | query | slug | Variant-level filter. Unknown slug → `404` |
| color | query | slug | Variant-level filter. Unknown slug → `404` |
| lugWidth | query | string | `20`, `20mm` or `20 mm`. Variant-level filter. Unknown width → `404 Lug width not found` |
| minPrice, maxPrice | query | number (rupees) | 0 or more. `maxPrice` must not be lower than `minPrice`. Checked against variant price |
| minRating | query | number | 0 to 5. Compared with `ratingAvg` |
| inStock | query | `true` \| `false` | `true`: a matching variant has stock > 0 |
| onSale | query | `true` \| `false` | `true`: a matching variant has `compareAtPrice > price` |
| newArrival | query | `true` \| `false` | `true`: `isNewArrival` is set, or the product was created within `newArrivalDays` (store settings, default 30) |
| bestSeller | query | `true` \| `false` | `true`: `bestSellerOverride` is set, or `soldCount` is at least 10 |
| featured | query | `true` \| `false` | `true`: `isFeatured` |
| sort | query | enum | `relevance` (default when `search` is given: each word scores 4 in the name, 1.5 in the short description and 1 through a link, the whole query in the name adds 5, a name starting with the first word adds 1; ties go to the better seller), `newest` (default otherwise), `oldest`, `price_asc`, `price_desc`, `best_selling`, `top_rated`, `featured` |
| page | query | int | Default 1 |
| limit | query | int | Default 10, max 50 |
| includeInactive | query | `true` \| `false` | Admin only. Includes inactive products and variants, and products with no variants (unless a variant-level filter is used) |

**Behaviour:**

- Variant-level filters must all match **the same variant**. A tan 20 mm variant matches; a tan 22 mm variant plus a black 20 mm variant does not.
- Public results contain only active products with at least one matching active variant.
- `false` for a flag is the same as leaving it out.

**Response item:**

```json
{
  "_id": "66f0c0ffee0000000000b001",
  "name": "Heritage Tan Leather",
  "slug": "heritage-tan-leather",
  "shortDescription": "Full-grain leather, quick release",
  "image": "http://localhost:5000/uploads/2026/09/1f2e....jpg",
  "fromPrice": 149900,
  "variantCount": 3,
  "inStock": true,
  "onSale": false,
  "isNewArrival": true,
  "isBestSeller": false,
  "isFeatured": true,
  "ratingAvg": 4.5,
  "ratingCount": 12
}
```

Admins who use `includeInactive=true` also get `isActive`.

### GET /products/slug/:slug

**Access:** Public (optional auth).

Product page data. Returns the product with:

- `categoryIds` populated (`name slug type`) and `collectionIds` populated (`name slug`).
- `variants`, cheapest first, with `materialId`, `colorId` (with `hexCode`) and `lugWidthId` populated.

Public callers get only an active product and its active variants. Admins with `includeInactive=true` get everything.

| Error | Status |
|---|---|
| Slug format | 400 `Invalid slug` |
| `Product not found` | 404 |

### GET /products/:id

**Access:** Public (optional auth).

Same response as the slug route, looked up by id.

### GET /products/:id/reviews

**Access:** Public.

Approved reviews and the rating summary. Documented under [Reviews](#get-productsidreviews).

### POST /products

**Access:** Admin.

Creates a product. Prices and stock belong to variants, so they are not set here.

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| name | body | string | yes | Unique |
| slug | body | slug | yes | Unique |
| description | body | string | yes | |
| shortDescription | body | string or null | no | |
| categoryIds | body | ObjectId[] | yes | At least 1. Every id must exist, and at least one must be a `strapType` category |
| collectionIds | body | ObjectId[] | no | Every id must exist |
| images | body | string[] | yes | At least 1 non-empty URL (from `POST /uploads`) |
| careInstructions | body | string or null | no | |
| warranty | body | string or null | no | |
| isFeatured | body | boolean | no | Default false |
| isNewArrival | body | boolean | no | Default false |
| bestSellerOverride | body | boolean | no | Default false |
| isActive | body | boolean | no | Default true |

```json
{
  "name": "Heritage Tan Leather",
  "slug": "heritage-tan-leather",
  "description": "Full-grain Italian leather strap with quick-release spring bars.",
  "shortDescription": "Full-grain leather, quick release",
  "categoryIds": ["66f0c0ffee0000000000c001"],
  "collectionIds": ["66f0c0ffee0000000000c101"],
  "images": ["http://localhost:5000/uploads/2026/09/1f2e7c1a-0000-4000-8000-000000000001.jpg"],
  "isFeatured": true
}
```

**Response 201:** the product.

| Error | Status |
|---|---|
| Validation | 400 |
| `One or more provided category ids are invalid` | 400 |
| `Products need at least one category of type strapType` | 400 |
| `One or more provided collection ids are invalid` | 400 |
| `Product with the same name or slug already exists` | 409 |

### PUT /products/:id

**Access:** Admin.

Partial update. All fields are optional and use the same rules as create. If `categoryIds` is sent, it must still include a `strapType` category. Errors: `400`, `404 Product not found`, `409`.

### PATCH /products/:id/status

**Access:** Admin.

Activates or deactivates the product. The body is `{ "isActive": boolean }`. Inactive products disappear from the storefront and from Find My Strap. They cannot be added to carts or wishlists, and their existing cart lines show `issue: "unavailable"`.

---

## Product variants

A variant is the purchasable strap: SKU, price, stock, fitting, lug width, colour and material. Responses populate:

- `productId` (`name slug`)
- `materialId` (`name slug`)
- `colorId` (`name slug`)
- `lugWidthId` (`value unit label`)

### GET /product-variants

**Access:** Public.

Lists variants, newest first. There is no pagination. **Inactive variants are included unless `isActive=true` is sent.**

| Name | In | Type | Notes |
|---|---|---|---|
| productId | query | ObjectId | |
| materialId | query | ObjectId | |
| colorId | query | ObjectId | |
| lugWidthId | query | ObjectId | |
| isActive | query | `true` \| `false` | |

These query values are not validated. A malformed id returns `400 Invalid <field>`.

### GET /product-variants/sku/:sku

**Access:** Public.

Looks up a variant by SKU (case-insensitive). The SKU must match `[A-Za-z0-9_-]+`. Errors: `400 Invalid SKU`, `404 Product variant not found`.

### GET /product-variants/:id

**Access:** Public.

Returns one variant, whether active or not. Errors: `400`, `404`.

### GET /product-variants/:id/compatibility

**Access:** Public.

The "Fits" list for the product page.

- `watches` lists the explicit mappings, with the scope of each one. Mappings whose brand, series, model or size is inactive are hidden.
- `lugWidth` is set for standard straps. They also fit any traditional watch with that lug width.

```json
{
  "variantId": "66f0c0ffee0000000000d001",
  "fitting": "proprietary",
  "lugWidth": null,
  "watches": [
    {
      "scope": "series",
      "brand": { "_id": "...", "name": "Apple", "slug": "apple" },
      "series": { "_id": "...", "name": "Series 9", "slug": "series-9" },
      "model": null,
      "size": null
    }
  ]
}
```

`scope` is one of `brand`, `series`, `model` or `size`. Errors: `404 Product variant not found`, including for inactive variants.

### POST /product-variants

**Access:** Admin.

Creates a variant.

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| productId | body | ObjectId | yes | Must exist |
| sku | body | string | yes | `[A-Za-z0-9_-]+`, stored uppercase, unique |
| price | body | int (paise) | yes | 0 or more |
| compareAtPrice | body | int (paise) or null | no | Must be at least `price`. When it is higher, the variant is on sale |
| fitting | body | `standard` \| `proprietary` | no | Default `standard` |
| lugWidthId | body | ObjectId | required when `fitting` is `standard` | Must exist. Optional for proprietary straps |
| materialId | body | ObjectId or null | no | Must exist |
| colorId | body | ObjectId or null | no | Must exist |
| optionLabel | body | string or null | no | Size option shown to customers, e.g. `S/M · 130–180mm` |
| strapLength | body | string or null | no | |
| wristSizeMin, wristSizeMax | body | int (mm) or null | no | 100 to 300. Max must be at least min |
| closureType | body | string or null | no | |
| thickness | body | number or null | no | 0 or more |
| images | body | string[] | no | Non-empty strings |
| stock | body | int | no | 0 or more, default 0. Recorded as a `restock` ledger entry with the reason "Opening stock" |
| lowStockThreshold | body | int | no | 0 or more, default 5 |
| isActive | body | boolean | no | Default true |

```json
{
  "productId": "66f0c0ffee0000000000b001",
  "sku": "WS-LTH-TAN-20",
  "price": 149900,
  "compareAtPrice": 199900,
  "fitting": "standard",
  "lugWidthId": "66f0c0ffee0000000000e020",
  "materialId": "66f0c0ffee0000000000c201",
  "colorId": "66f0c0ffee0000000000c301",
  "strapLength": "120/75 mm",
  "stock": 25
}
```

**Response 201:** the variant, populated. The product's `minPrice`, `maxPrice` and `onSale` are recalculated.

| Error | Status |
|---|---|
| Validation, including `lugWidthId is required for standard straps` | 400 |
| `Provided product id is invalid` (also material, color, lug width) | 400 |
| `compareAtPrice cannot be lower than price` | 400 |
| `wristSizeMax cannot be smaller than wristSizeMin` | 400 |
| `Product variant with the same SKU already exists` | 409 |

### PUT /product-variants/:id

**Access:** Admin.

Partial update. Every field is optional and uses the create rules.

- **`stock` is applied as a difference** from the current stock and written to the ledger as an `adjustment` with the reason "Stock set from the variant edit form". This means a sale made while the form was open is not overwritten.
- Moving the variant to another `productId` recalculates the pricing of both products.
- Switching a variant to `standard` without a lug width fails model validation with `400`.

Errors: `400`, `404 Product variant not found`, `409` (SKU).

### PATCH /product-variants/:id/status

**Access:** Admin.

Activates or deactivates the variant. The body is `{ "isActive": boolean }`. The product's derived pricing is recalculated.

---

## Watches

The watch catalogue is a hierarchy of brand, series, model and size, plus a separate list of lug widths. Children are created under their parent's route.

On every `GET /:id` for these resources:

- Public callers get active records only. An inactive record returns `404 <Label> not found`.
- Admins can add `?includeInactive=true`.

`PUT /:id` and `PATCH /:id/status` (Admin) also work on inactive records.

### Lug widths

#### GET /lug-widths

**Access:** Public (optional auth).

Returns active lug widths, narrowest first. Admins can add `includeInactive=true`.

#### POST /lug-widths

**Access:** Admin.

Creates a lug width.

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| value | body | number | yes | Greater than 0, e.g. `20` |
| unit | body | string | no | Only `mm` (the default) |
| label | body | string | yes | e.g. `20mm` |
| image | body | string or null | no | |

**Response 201.** Errors: `400`, `409 Lug width with this value and unit already exists`.

#### GET /lug-widths/:id

**Access:** Public (optional auth).

Returns one lug width.

#### PUT /lug-widths/:id

**Access:** Admin.

Partial update of `value`, `unit`, `label` and `image`. Errors: `404`, `409` when the value and unit pair is taken.

#### PATCH /lug-widths/:id/status

**Access:** Admin.

The body is `{ "isActive": boolean }`.

### Watch brands

#### GET /watch-brands

**Access:** Public (optional auth).

Returns active brands sorted by name. Admins can add `includeInactive=true`.

#### POST /watch-brands

**Access:** Admin.

Creates a brand.

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| name | body | string | yes | |
| slug | body | slug | yes | Unique |
| type | body | `smart` \| `traditional` | yes | |
| compatibilityMode | body | `lugWidth` \| `explicit` | no | Defaults from `type`: `smart` → `explicit`, `traditional` → `lugWidth` |
| logo | body | string or null | no | |

**Response 201.** Errors: `400`, `409 Watch brand with this slug already exists`.

#### GET /watch-brands/:id

**Access:** Public (optional auth).

Returns one brand.

#### PUT /watch-brands/:id

**Access:** Admin.

Partial update of `name`, `slug`, `logo`, `type` and `compatibilityMode`. Changing `type` does not change an existing `compatibilityMode`.

| Error | Status |
|---|---|
| Switching from `explicit` while the brand has active mappings: `Deactivate this brand's N compatibility mapping(s) before switching it to lug-width matching` | 400 |
| Not found | 404 |
| Slug taken | 409 |

#### PATCH /watch-brands/:id/status

**Access:** Admin.

The body is `{ "isActive": boolean }`.

#### GET /watch-brands/:id/series

**Access:** Public (optional auth).

Returns the brand's active series, sorted by name. Errors: `404 Watch brand not found` when the brand is unknown or inactive. Admins with `includeInactive=true` can browse inactive brands.

#### POST /watch-brands/:id/series

**Access:** Admin.

Creates a series under the brand.

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| id | path | ObjectId | yes | The brand. Must be active |
| name | body | string | yes | |
| slug | body | slug | yes | Unique within the brand |

**Response 201.** Errors: `404 Watch brand not found`, `409 Watch series with this slug already exists for this brand`.

### Watch series

There is no `POST /watch-series`. Create series with `POST /watch-brands/:id/series`.

#### GET /watch-series/:id

**Access:** Public (optional auth).

Returns one series.

#### PUT /watch-series/:id

**Access:** Admin.

Partial update of `name` and `slug`, plus `brandId`, which moves the series to another active brand (`404` if that brand is not found). Errors: `409` when the brand and slug pair is taken.

#### PATCH /watch-series/:id/status

**Access:** Admin.

The body is `{ "isActive": boolean }`.

#### GET /watch-series/:id/models

**Access:** Public (optional auth).

Returns the series' active models, sorted by name, with `seriesId` and its `brandId` populated. Errors: `404 Watch series not found`.

### Watch models

#### GET /watch-models

**Access:** Public (optional auth).

Returns active models, sorted by name. `seriesId` is populated (`name slug brandId`, with the brand's `name slug`).

| Name | In | Type | Notes |
|---|---|---|---|
| seriesId | query | ObjectId | Optional filter. Unknown or inactive series → `404 Watch series not found` |
| includeInactive | query | `true` | Admin only |

#### POST /watch-models

**Access:** Admin.

Creates a model.

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| seriesId | body | ObjectId | yes | Must be an active series |
| name | body | string | yes | |
| slug | body | slug | yes | Unique within the series |
| image | body | string or null | no | |

**Response 201.** Errors: `404 Watch series not found`, `409 Watch model with this slug already exists for this series`.

#### GET /watch-models/:id

**Access:** Public (optional auth).

Returns one model.

#### PUT /watch-models/:id

**Access:** Admin.

Partial update of `name`, `slug` and `image`, plus `seriesId`, which moves the model to another active series. Errors: `404`, `409`.

#### PATCH /watch-models/:id/status

**Access:** Admin.

The body is `{ "isActive": boolean }`.

#### GET /watch-models/:id/sizes

**Access:** Public (optional auth).

Returns the model's active sizes, sorted by label, with `lugWidthId` populated. Errors: `404 Watch model not found`.

#### POST /watch-models/:id/sizes

**Access:** Admin.

Creates a size under the model.

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| id | path | ObjectId | yes | The model. Must be active |
| label | body | string | yes | Unique within the model, e.g. `45mm` |
| dimensions | body | string or null | no | e.g. `45 x 38 mm` |
| lugWidthId | body | ObjectId or null | no | Must be an active lug width (`404 Lug width not found`) |

**Response 201.** Errors: `404`, `409 Watch size with this label already exists for this model`.

### Watch sizes

There is no `POST /watch-sizes`. Create sizes with `POST /watch-models/:id/sizes`.

#### GET /watch-sizes/:id

**Access:** Public (optional auth).

Returns one size.

#### PUT /watch-sizes/:id

**Access:** Admin.

Partial update of `label` and `dimensions`, plus:

- `lugWidthId`: must be active. `null` clears it.
- `modelId`: moves the size to another active model.

Errors: `404`, `409`.

#### PATCH /watch-sizes/:id/status

**Access:** Admin.

The body is `{ "isActive": boolean }`.

---

## Find My Strap and compatibility

### How matching works

Each watch brand has a `compatibilityMode`:

- **`lugWidth`** (traditional watches). A strap fits when it is a `standard` variant whose lug width equals the watch's. No mapping rows are needed.
- **`explicit`** (smart watches with proprietary connectors). A strap fits only when it has an active compatibility mapping for that brand.
  - A mapping can cover the whole brand, one series, one model or one size.
  - A selected level matches mappings for that exact level or wider ones. For example, a "Series 9, any size" mapping matches a 45 mm Series 9.

### GET /compatibility/search

**Access:** Public.

Find My Strap. You can choose a watch from the catalogue, or give only a lug width.

| Name | In | Type | Notes |
|---|---|---|---|
| brand | query | slug | Watch brand slug |
| series | query | slug | Requires `brand` |
| model | query | slug | Requires `series` |
| size | query | string | Size label, 1 to 30 characters, e.g. `45mm`. Requires `model` |
| lugWidth | query | string | `20`, `20mm` or `20 mm`. Needed for lug-width brands when no size is chosen. With explicit brands it narrows the results further |
| material | query | slug | Narrows results |
| color | query | slug | Narrows results |
| strapType | query | slug | A category of type `strapType` |
| minPrice, maxPrice | query | number (rupees) | 0 or more. `maxPrice` must be at least `minPrice` |
| inStock | query | `true` \| `false` | |
| sort | query | `newest` (default) \| `price_asc` \| `price_desc` | |
| page | query | int | Default 1 |
| limit | query | int | Default 10, max 50 |

**Lug width used in `lugWidth` mode**, in priority order:

1. The `lugWidth` parameter.
2. The selected size's lug width.
3. The model's sizes, when they all share one lug width.

Example: `GET /compatibility/search?brand=seiko&series=presage&model=cocktail-time&size=40.5mm&inStock=true`

**Response:**

- `data.resolved`: what each slug resolved to. It contains `brand` (with `compatibilityMode`), `series`, `model`, `size` and `lugWidth`, and each one is `null` when not used.
- `data.mode`: `lugWidth` or `explicit`.
- `data.items`: one card per product. Results are paginated by product.
- `data.suggestions`: nearby widths, filled only when nothing matches in `lugWidth` mode. These are active lug widths within ±2 mm that have at least one in-stock standard strap, given as `{ value, unit, label, productCount }`.
- `meta`: pagination.

```json
{
  "success": true,
  "message": "Compatible straps retrieved successfully",
  "data": {
    "resolved": {
      "brand": { "_id": "...", "name": "Seiko", "slug": "seiko", "compatibilityMode": "lugWidth" },
      "series": { "_id": "...", "name": "Presage", "slug": "presage" },
      "model": { "_id": "...", "name": "Cocktail Time", "slug": "cocktail-time", "image": null },
      "size": { "_id": "...", "label": "40.5mm", "dimensions": null },
      "lugWidth": { "_id": "...", "value": 20, "unit": "mm", "label": "20mm" }
    },
    "mode": "lugWidth",
    "suggestions": [],
    "items": [
      {
        "_id": "66f0c0ffee0000000000b001",
        "name": "Heritage Tan Leather",
        "slug": "heritage-tan-leather",
        "shortDescription": "Full-grain leather, quick release",
        "image": "http://localhost:5000/uploads/2026/09/1f2e....jpg",
        "isNewArrival": false,
        "ratingAvg": 4.5,
        "ratingCount": 12,
        "fromPrice": 149900,
        "onSale": true,
        "inStock": true,
        "matchingVariantIds": ["66f0c0ffee0000000000d001"]
      }
    ]
  },
  "meta": { "page": 1, "limit": 10, "total": 1, "totalPages": 1 }
}
```

| Error | Status |
|---|---|
| `Select a watch brand or a lug width to find straps` | 400 |
| `series requires brand` (also `model requires series`, `size requires model`) | 400 |
| `The lug width of this watch size is not known yet. Choose a lug width instead.` | 400 |
| `Select a watch size or a lug width to find straps` (lug-width brand with no size or width that can be resolved) | 400 |
| `Watch brand not found` (also series, model, size, lug width, material, color, strap type), for unknown or inactive values | 404 |

### Compatibility mappings (admin)

All `/compatibility/mappings` routes are **Admin**. A mapping links one variant to a watch scope, made of a brand and optionally a series, model and size. Mappings are allowed only for brands in `explicit` mode.

#### Mapping rules

These rules apply to create, update and bulk create:

- The variant must exist and be active (`404 Product variant not found or inactive`).
- The brand must be active (`404`) and in `explicit` mode (`400 <Brand> is matched by lug width, so it does not use compatibility mappings`).
- Each level must be active (`404 ... not found or inactive`) and belong to its parent (`400 Watch series does not belong to the selected watch brand`, and the same for model and size).
- A level requires its parent: `400 Watch series is required when watch model is provided`, and `Watch model is required when watch size is provided`.
- The same variant and scope combination cannot exist twice: `409 This compatibility mapping already exists`.

#### GET /compatibility/mappings

Lists mappings, newest first.

- `variantId` is populated (`sku optionLabel fitting isActive`, with the product's `name slug` and the colour's `name`).
- The brand, series, model and size are also populated.

| Name | In | Type | Notes |
|---|---|---|---|
| variantId, watchBrandId, watchSeriesId, watchModelId, watchSizeId | query | ObjectId | Exact filters |
| isActive | query | `true` \| `false` | |
| page | query | int | Default 1 |
| limit | query | int | Default 10, max 100 |

#### POST /compatibility/mappings

Creates one mapping.

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| variantId | body | ObjectId | yes | |
| watchBrandId | body | ObjectId | yes | |
| watchSeriesId | body | ObjectId or null | no | `null` or left out means all series |
| watchModelId | body | ObjectId or null | no | Requires `watchSeriesId` |
| watchSizeId | body | ObjectId or null | no | Requires `watchModelId` |
| isActive | body | boolean | no | Default true |

**Response 201.**

#### POST /compatibility/mappings/bulk

Creates up to 200 mappings in one request, for example one Apple band for ten models.

- Every entry is validated first. If any entry is invalid, **nothing is written**, and the error is prefixed with the entry's 1-based position, e.g. `Mapping 3: Watch model not found or inactive`. The status is that of the underlying error.
- Mappings that already exist, or that repeat inside the request, are skipped and do not count as errors.

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| mappings | body | array | yes | 1 to 200 items |
| mappings[].variantId | body | ObjectId | yes | |
| mappings[].watchBrandId | body | ObjectId | yes | |
| mappings[].watchSeriesId, watchModelId, watchSizeId | body | ObjectId or null | no | |

```json
{
  "mappings": [
    { "variantId": "66f0c0ffee0000000000d101", "watchBrandId": "66f0c0ffee0000000000f001", "watchSeriesId": "66f0c0ffee0000000000f101" },
    { "variantId": "66f0c0ffee0000000000d101", "watchBrandId": "66f0c0ffee0000000000f001", "watchSeriesId": "66f0c0ffee0000000000f102" }
  ]
}
```

**Response 201:** the message is `<n> mapping(s) created, <m> already existed`, and `data` is `{ created: [...], createdCount, skippedCount }`.

#### GET /compatibility/mappings/:id

Returns one mapping, not populated. Errors: `404 Compatibility mapping not found`.

#### PUT /compatibility/mappings/:id

Partial update. Fields that are not sent keep their current values, and `null` clears a level, which widens the mapping. The final combination is validated again with the mapping rules. `isActive` can also reactivate a mapping.

#### DELETE /compatibility/mappings/:id

**Deactivates** the mapping (`isActive: false`). It is never deleted. The response returns the mapping.

---

## Uploads

Images are checked by their content (magic bytes), not by file name or `Content-Type`. Only JPEG, PNG and WebP are accepted.

Every image is then processed (`uploads/imageProcessor.js`, with sharp): turned upright from its EXIF rotation, stripped of all metadata (camera, GPS), scaled down to fit 1600 px (512 px for `POST /uploads/avatar`; never scaled up) and saved as **WebP**. Photos also get a **480 px thumbnail**. A file that starts like an image but cannot be decoded is refused (`400 <name> could not be read as an image. Try another photo.`), as is one over 40 megapixels.

- Files get random names under `uploads/YYYY/MM/`: `<id>-1600.webp` and its thumbnail `<id>-480.webp` (avatars `<id>-512.webp`). On Cloudinary only the 1600 px WebP is stored; the thumbnail is a Cloudinary URL transformation (`c_limit,w_480,q_auto,f_auto`).
- Text fields are not allowed in the multipart body.
- If any file in a batch is rejected, nothing is saved.

The response URL uses `PUBLIC_BASE_URL` when set, otherwise the request's own host.

### POST /uploads

**Access:** Admin.

Uploads product or variant images.

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| images | body (multipart) | file[] | yes | 1 to 10 files, 5 MB each |

**Response 201:**

```json
{
  "success": true,
  "message": "1 image(s) uploaded successfully",
  "data": [
    {
      "url": "http://localhost:5000/uploads/2026/10/3b9c2f0e-7a1d-4c55-9a51-6c1f8f0d2e11-1600.webp",
      "thumbUrl": "http://localhost:5000/uploads/2026/10/3b9c2f0e-7a1d-4c55-9a51-6c1f8f0d2e11-480.webp",
      "path": "/uploads/2026/10/3b9c2f0e-7a1d-4c55-9a51-6c1f8f0d2e11-1600.webp",
      "mimeType": "image/webp",
      "size": 96210,
      "originalSize": 2843110,
      "width": 1200,
      "height": 1600,
      "originalName": "tan-strap.jpg"
    }
  ]
}
```

| Error | Status |
|---|---|
| `Attach at least one image in the 'images' field` | 400 |
| `<name> is not a supported image. Allowed: jpg, png, webp` | 400 |
| `Upload at most 10 images at a time` | 400 |
| `Send images in the 'images' field` (wrong field name) | 400 |
| `Only image files are accepted` (text fields sent) | 400 |
| `Each image must be 5 MB or smaller` | 413 |

### POST /uploads/reviews

**Access:** Signed in.

Uploads review photos. It works the same way as `POST /uploads`, but takes **at most 3 files**. More files, or a wrong field name, give `400 Add up to 3 photos to a review`. Put the returned `url` values in the review's `images`.

### POST /uploads/avatar

**Access:** Signed in.

Uploads one profile photo, checked the same way. More than one file gives `400 Choose one photo for your profile`. Save the returned `url` with `PUT /auth/profile` `{ avatar }`.

### Where images are stored

On the server's disk (`UPLOAD_DIR`, served under `/uploads`) by default. When `CLOUDINARY_URL` (`cloudinary://<api_key>:<api_secret>@<cloud_name>`) is set, every upload goes to Cloudinary instead, in the folder `CLOUDINARY_FOLDER/YYYY/MM` (default `watch-strap`); `url` is then Cloudinary's https address and `path` its public id. A malformed `CLOUDINARY_URL` stops the server at start. If Cloudinary refuses or cannot be reached, the upload answers `502`.

---

## Cart

### Priced cart shape

Every cart route, plus checkout quote and coupon validate, returns the same priced cart, built from the live catalogue:

```json
{
  "items": [
    {
      "variantId": "66f0c0ffee0000000000d001",
      "quantity": 2,
      "issue": null,
      "product": { "_id": "66f0c0ffee0000000000b001", "name": "Heritage Tan Leather", "slug": "heritage-tan-leather" },
      "sku": "WS-LTH-TAN-20",
      "image": "http://localhost:5000/uploads/2026/09/1f2e....jpg",
      "color": { "name": "Tan", "hexCode": "#B5651D" },
      "material": "Leather",
      "lugWidth": "20mm",
      "strapLength": "120/75 mm",
      "size": "20mm",
      "unitPrice": 149900,
      "compareAtPrice": 199900,
      "lineTotal": 299800,
      "maxQuantity": 10
    }
  ],
  "summary": {
    "itemCount": 2,
    "subtotal": 299800,
    "promotionDiscount": 0,
    "promotions": [],
    "promotionHints": [],
    "discount": 0,
    "coupon": null,
    "shipping": 0,
    "tax": 0,
    "total": 299800,
    "freeShippingThreshold": 199900,
    "amountToFreeShipping": 0,
    "hasIssues": false
  }
}
```

**`issue` values.** A line with an issue stays in the cart, so the customer can see it, but it is left out of the totals.

| Issue | Meaning |
|---|---|
| `null` | The line can be bought |
| `unavailable` | The variant or its product is inactive or no longer exists |
| `out_of_stock` | Stock is 0 |
| `limited_stock` | The quantity is more than the stock left |

**How the summary is calculated:**

- `maxQuantity` = min(stock, 10).
- `total` = subtotal − promotionDiscount − discount + shipping. `discount` is the coupon's part. Promotions apply first; see [Promotions](#promotions).
- Shipping is calculated on the subtotal **after** both discounts, using the free-shipping threshold and fee in store settings. A free-shipping promotion makes it 0.
- `amountToFreeShipping` = max(0, threshold − (subtotal − promotionDiscount − discount)), or 0 with a free-shipping promotion.
- The priced cart also has `gift` (a free-gift line at ₹0, or `null`).
- `coupon` is `{ code, description, discountType, discountValue }` when a coupon is applied.

### POST /cart/preview

**Access:** Public.

Prices a guest cart that is kept in the browser. Nothing is saved.

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| items | body | array | yes | Up to 30 entries. May be empty |
| items[].variantId | body | ObjectId | yes | |
| items[].quantity | body | int | yes | 1 to 10 |

**Response:** a priced cart. Unknown variants appear with `issue: "unavailable"`.

### GET /cart

**Access:** Signed in.

Returns the caller's cart, priced. The cart is created on first use.

### POST /cart/items

**Access:** Signed in.

Adds a variant to the cart. If the variant is already there, the quantity is **added** to the existing quantity.

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| variantId | body | ObjectId | yes | |
| quantity | body | int | no | 1 to 10, default 1 |

**Response 201:** the priced cart.

| Error | Status |
|---|---|
| `This strap is no longer available` (also for an unknown variant) | 400 |
| `Your cart can hold up to 30 different straps` | 400 |
| `This strap is out of stock` | 409 |
| `Only N left in stock` / `You can buy up to 10 of each strap` (new total too high) | 409 |

### PUT /cart/items/:variantId

**Access:** Signed in.

Sets the line's quantity.

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| variantId | path | ObjectId | yes | |
| quantity | body | int | yes | 1 to 10 |

Errors: `404 This strap is not in your cart`, plus the same `400` and `409` stock errors as add.

### POST /cart/items/bulk

**Access:** Signed in.

Adds several straps at once (a strap set). Every strap is checked first, so either all of them are added or none are. Quantities add to lines already in the cart.

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| items | body | array | yes | 1 to 10 `{ variantId, quantity }` (quantity 1 to 10) |

**Response 201:** the priced cart.

Errors: the same as `POST /cart/items`, with the strap's name in front, for example `409 Regatta Sailcloth: This strap is out of stock`. Nothing is added.

### DELETE /cart/items/:variantId

**Access:** Signed in.

Removes the line and returns the priced cart. A variant that is not in the cart is not an error.

### DELETE /cart

**Access:** Signed in.

Empties the cart and returns the empty priced cart.

### POST /cart/merge

**Access:** Signed in.

Moves a guest cart into the account after login. The body is the same as `POST /cart/preview`. This call never fails because of stock:

- Quantities are added to existing lines and capped at what can be bought.
- Unavailable or out-of-stock items, and items beyond the 30-line limit, are skipped.

**Response:** the priced cart plus `skipped` (a count). The message is `Cart merged` or `Cart merged; N unavailable item(s) were not added`.

### Cart reminder emails (E50)

A signed-in customer whose cart has not changed for Store settings' `cartReminderHours` (default 6, 1 to 72) gets **one** email listing what is in it, with the cart total and a link to the cart (`cartReminders` on by default). The API checks every 15 minutes (`cart/cartReminder.service.js`, started by `server.js`). A cart is claimed (`Cart.reminderSentAt`) before its email goes, so two servers never send it twice; any change to the cart clears it, so a changed cart can be reminded once more. Carts left longer than 72 hours, staff, guests, closed accounts and customers who turned reminders off are skipped. Needs email (SMTP) like every other email.

| Route | Access | Body | Answer |
|---|---|---|---|
| `POST /cart/reminders/off` | Public, form rate limit | `{ userId, key }` from the email's link (`/cart-reminders/off?u=&key=`; the key is an HMAC of the id with `JWT_SECRET`, nothing stored) | `Cart reminder emails are off`; `400 This link is not valid` |

A customer turns them back on (or off) with `PUT /auth/profile { cartReminders }`.

---

## Wishlist

All routes are **Signed in**. Saved products come back as cards, newest saved first:

```json
{
  "_id": "66f0c0ffee0000000000b001",
  "name": "Heritage Tan Leather",
  "slug": "heritage-tan-leather",
  "image": "http://localhost:5000/uploads/2026/09/1f2e....jpg",
  "fromPrice": 149900,
  "onSale": true,
  "ratingAvg": 4.5,
  "ratingCount": 12,
  "inStock": true,
  "available": true,
  "addedAt": "2026-10-01T09:12:00.000Z"
}
```

`available` is false when the product was deactivated or has no active variant (`fromPrice: null`).

### GET /wishlist

Returns `data`: the array of cards.

### POST /wishlist/:productId

Saves a product.

- The product must be active, otherwise `404 Product not found`.
- Saving a product twice is a no-op.

**Response:**

- `201 Saved to wishlist`, or `200 Already in your wishlist`. Both return the cards array.
- Errors: `400 Invalid productId`, `400 Your wishlist can hold up to 100 products`.

### DELETE /wishlist/:productId

Removes the product and returns the cards array. A product that is not saved is not an error.

---

## Coupons

### Coupon rules

At most one coupon applies per order. A code is checked in this order, and the first failure is returned as `400`:

| Check | Message |
|---|---|
| Exists and `isActive` (the code is matched case-insensitively) | `This coupon code is not valid` |
| `startAt` has passed | `This coupon is not active yet` |
| `endAt` has not passed | `This coupon has expired` |
| `usedCount < usageLimit` (when set) | `This coupon has reached its usage limit` |
| Cart subtotal (before discount) is at least `minimumOrderValue` | `Add items worth ₹X more to use this coupon` |
| The caller's non-cancelled orders with this code number fewer than `perUserLimit` (when set). Returned orders still count | `You have already used this coupon` |

**Discount calculation:**

- `percentage`: floor(subtotal × value / 100) rounded **down to whole rupees**. For example, 10% of ₹2,499 is ₹249.
- `fixed`: `discountValue` paise.
- The result is then capped at `maximumDiscount` (when set) and at the subtotal.

**When uses are counted:**

- A use is counted when the order is placed. That update re-checks the limit at the same moment, so two customers cannot both take the last use. The loser gets `409 This coupon has just reached its usage limit`.
- The use is given back when the order is cancelled, but not when it is returned.

### GET /coupons/offers

**Access:** Public.

The coupons the store shows on the site ("Offers available" on product and watch pages, "Available offers" at checkout): `isActive` and `showOnSite`, started, not ended, and with uses left. Up to 10, lowest minimum first. Each is `{ _id, code, description, discountType, discountValue, appliesTo, minimumOrderValue, maximumDiscount, endAt }`; limits and counts are left out, and per-customer limits are still checked at checkout. Admins set `showOnSite` (boolean, default `false`) with `POST`/`PUT /coupons`.

### POST /coupons/validate

**Access:** Signed in.

Prices the caller's saved cart with a code. Nothing is saved.

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| code | body | string | yes | Not empty. Max 30 after trimming (longer gives `This coupon code is not valid`) |

**Response:** a priced cart with `summary.coupon` set. The message is `Coupon <CODE> applied`.

Errors: `400 Enter a coupon code`, `400 Your cart is empty`, and the `400` coupon rule messages.

### GET /coupons

**Access:** Admin.

Lists coupons, newest first.

| Name | In | Type | Notes |
|---|---|---|---|
| search | query | string | Max 30. Partial match on the code |
| isActive | query | `true` \| `false` | |
| page | query | int | Default 1 |
| limit | query | int | Default 10, max 50 |

### POST /coupons

**Access:** Admin.

Creates a coupon.

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| code | body | string | yes | Trimmed and uppercased. 3 to 30 of `A-Z 0-9 _ -`. Unique |
| description | body | string or null | no | Max 200 |
| discountType | body | `percentage` \| `fixed` | yes | |
| discountValue | body | int | yes | At least 1. For a percentage, 1 to 100. For fixed, paise |
| minimumOrderValue | body | int (paise) or null | no | Default 0 |
| maximumDiscount | body | int (paise) or null | no | Cap on the discount. `null` means no cap |
| usageLimit | body | int or null | no | At least 1. Total uses. `null` means unlimited |
| perUserLimit | body | int or null | no | At least 1. `null` means unlimited |
| startAt | body | ISO 8601 date or null | no | |
| endAt | body | ISO 8601 date or null | no | Must be after `startAt` |
| isActive | body | boolean | no | Default true |

```json
{ "code": "FESTIVE10", "description": "10% off, up to ₹500", "discountType": "percentage", "discountValue": 10, "minimumOrderValue": 149900, "maximumDiscount": 50000, "perUserLimit": 1, "endAt": "2026-11-15T18:29:59.000Z" }
```

**Response 201.** `usedCount` is maintained by the server.

| Error | Status |
|---|---|
| Validation (`A percentage discount cannot exceed 100`, `endAt must be after startAt`) | 400 |
| Duplicate code: `A record with the same code already exists` | 409 |

### GET /coupons/:id

**Access:** Admin.

Returns one coupon. Errors: `404 Coupon not found`.

### PUT /coupons/:id

**Access:** Admin.

Partial update. Uses the create rules, and the model validates again when the coupon is saved.

### PATCH /coupons/:id/status

**Access:** Admin.

The body is `{ "isActive": boolean }`.

---

## Orders

All routes need **Signed in**, except guest checkout and tracking (below). A customer only ever sees their own orders, and another customer's order id returns `404 Order not found`. Admins see every order.

### Guest checkout (D44)

A visitor can order without an account. The order belongs to a **guest user** made for that one order: it has `isGuest: true` and the buyer's email in `guestEmail`, but no email, phone or password, so nobody can sign in to it. The answer carries a `guestToken` (a JWT valid for 30 days) that opens only `/api/orders/...` and `/api/payments/...` for that user; any other route answers `403`. The storefront keeps it in the browser to pay online, show the confirmation and cancel.

- Signup offers never apply to a guest.
- Per-customer limits (coupon `perUserLimit`, promotion `perCustomerLimit`) count the orders placed with the same email.
- Every guest order makes a new guest user (reusing one would let anyone who types an email see that person's earlier orders). Admin → Customers lists them under "Guest checkouts".

#### POST /orders/guest/quote

**Access:** Public.

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| items | body | `[{ variantId, quantity }]` | yes | The browser cart, at least one line. Repeated straps are added together |
| couponCode | body | string | no | Max 30 |
| email | body | string | no | When given, per-customer limits are checked now instead of when the order is placed |

**Response:** a priced cart, as for `POST /orders/quote`.

#### POST /orders/guest

**Access:** Public. Rate limited like sign-in.

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| Idempotency-Key | header | string | no | A retry with the same key and email returns the first order (with a fresh `guestToken`) |
| items | body | `[{ variantId, quantity }]` | yes | As for the quote |
| email | body | string | yes | Valid email, max 254. Lowercased |
| fullName, phone, addressLine1, addressLine2, city, state, postalCode | body | | | The address fields and rules of `POST /addresses` |
| paymentMethod, couponCode, notes, whatsappUpdates | body | | | As for `POST /orders` |

**Response:** `201 Order WS-... placed` with `data: { order, guestToken }`, where `order` is the order detail. Errors: the address and email field errors (`400`), `Your cart is empty`, the coupon messages and the stock `409`s of `POST /orders`. A failed checkout removes the guest user it made.

#### POST /orders/track

**Access:** Public. Rate limited like sign-in.

Finds an order by its number and the email or mobile number used for it (a guest's email, an account's email or phone, or the delivery phone).

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| orderNumber | body | string | yes | `WS-YYMMDD-NNNN`, any case |
| contact | body | string | yes | An email, or a mobile number in any common form (`+91 98450-12345`) |

**Response:** `orderNumber`, `createdAt`, `orderStatus`, `paymentStatus`, `paymentMethod`, `items`, the totals, `shippingAddress` with only `city`, `state` and `postalCode`, `statusHistory` (`status`, `note`, `at`), `isGuestOrder` and `actions.canPay`. No street address, phone or payment ids. A wrong contact gets the same `404 We could not find an order with that number and email or mobile number` as an unknown number.

### POST /orders/quote

**Access:** Signed in.

Prices the saved cart for checkout. The same function prices the order when it is placed.

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| couponCode | body | string | no | Max 30. An empty string means no coupon |

**Response:** a priced cart. Errors: `400 Your cart is empty`, and the `400` coupon rule messages.

### POST /orders

**Access:** Signed in.

Places an order from the saved cart. It is all or nothing.

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| Idempotency-Key | header | string | no | 8 to 100 of `A-Z a-z 0-9 _ -`. A retry with the same key returns the first order instead of placing it twice |
| addressId | body | ObjectId | yes | One of the caller's addresses (`Choose a delivery address`) |
| paymentMethod | body | `cod` \| `mock` | yes | `mock` is the simulated online payment |
| couponCode | body | string | no | Max 30 |
| notes | body | string | no | Delivery notes, max 300 |

```http
POST /api/orders
Authorization: Bearer <token>
Idempotency-Key: chk-2f6c1a9e-5b7d-4e1f
Content-Type: application/json

{ "addressId": "66f0c0ffee0000000000a101", "paymentMethod": "cod", "couponCode": "FESTIVE10", "notes": "Please call before delivery" }
```

**Side effects.** All of these happen together. They run in one MongoDB transaction on a replica set; on a standalone server, each step is undone if a later one fails.

1. Stock is taken for every line. A `sale` ledger entry is written, and the update only succeeds while enough stock is left.
2. The coupon use is counted.
3. The order is created:
   - Its number has the form `WS-YYMMDD-NNNN`, numbered per Indian calendar day.
   - The address and item details are copied into the order.
   - `orderStatus` is `pending` and `paymentStatus` is `pending`.
   - `statusHistory` starts with `pending` and the note "Order placed".
4. A payment record is created with provider `cod` or `mockpay`, status `pending` and the order total as the amount.
5. Each product's `soldCount` is increased.
6. The cart is emptied.

**Response:**

- `201 Order WS-261005-0003 placed`, or `200 Order ... was already placed` for an idempotent replay.
- `data` is the order detail (see `GET /orders/:id`).

```json
{
  "success": true,
  "message": "Order WS-261005-0003 placed",
  "data": {
    "_id": "66f0c0ffee0000000000aa01",
    "orderNumber": "WS-261005-0003",
    "orderStatus": "pending",
    "paymentStatus": "pending",
    "paymentMethod": "cod",
    "subtotal": 299800,
    "discount": 29900,
    "shippingFee": 0,
    "tax": 0,
    "total": 269900,
    "couponCode": "FESTIVE10",
    "items": [{ "productName": "Heritage Tan Leather", "variantName": "Tan · 20mm", "sku": "WS-LTH-TAN-20", "quantity": 2, "unitPrice": 149900, "lineTotal": 299800 }],
    "shippingAddress": { "fullName": "Asha Rao", "phone": "9876543210", "city": "Bengaluru", "state": "Karnataka", "postalCode": "560038", "country": "India" },
    "payment": { "method": "cod", "provider": "cod", "status": "pending", "amount": 269900 },
    "actions": { "nextStatuses": [], "canCancel": true, "canPay": false }
  }
}
```

| Error | Status |
|---|---|
| Validation | 400 |
| `Your cart is empty` | 400 |
| Coupon rule messages | 400 |
| `Address not found` | 404 |
| `Some items in your cart are no longer available in that quantity. Please review your cart.` (any line has an `issue`) | 409 |
| `<Product> sold out while you were checking out. Please review your cart.` | 409 |
| `This coupon has just reached its usage limit` | 409 |

### GET /orders

**Access:** Signed in.

Lists orders. Customers get their own orders, newest first. Admins get all orders, with filters.

| Name | In | Type | Who | Notes |
|---|---|---|---|---|
| status | query | order status | both | `pending`, `confirmed`, `processing`, `shipped`, `delivered`, `cancelled`, `returned` |
| paymentStatus | query | `pending` \| `paid` \| `failed` \| `refunded` | admin | Ignored for customers |
| paymentMethod | query | `cod` \| `mock` | admin | Ignored for customers |
| search | query | string | admin | Max 100. Part of an order number, or a customer's name or email |
| from, to | query | `YYYY-MM-DD` | admin | Placed date as Indian calendar days, both included |
| sort | query | `newest` \| `oldest` \| `total_desc` \| `total_asc` | admin | Customers always get `newest` |
| userId | query | ObjectId | admin | One customer's orders |
| page | query | int | both | Default 1 |
| limit | query | int | both | Default 10, max 50 |

**List item fields:**

- `_id`, `orderNumber`, `createdAt`, `orderStatus`, `paymentStatus`, `paymentMethod`, `total`
- `itemCount`: total units
- `preview`: up to 3 entries of `{ productName, image }`
- `customer`: `{ _id, name, email }`, for admins only

For admins, `meta.statusCounts` gives the number of orders per status under the current filters, ignoring `status`. For example: `{ "pending": 3, "confirmed": 1, ... }`.

### GET /orders/:id

**Access:** Signed in (own orders; admins any).

Returns the order detail:

- All order fields: `items`, `shippingAddress`, the totals, `couponCode`, `notes`, `statusHistory[]` (each entry is `{ status, by, note, at }`), and timestamps. `idempotencyKey` is not included.
- `payment`: `{ method, provider, status, transactionId, amount, paidAt, refundedAt, failureReason }`.
- `expectedDelivery`: `{ from, by }` (India days, `"2026-11-18"`) from the delivery PIN by the rules of `GET /delivery/estimate`, counted from the day it shipped or, before that, from now; `null` once delivered, cancelled or returned. `POST /orders/track` returns it too, with the order's `returns` (as the customer sees them).
- `actions`: what the viewer can do next.
  - Customer: `nextStatuses: []`. `canCancel` is true when the order is `pending` or `confirmed`. `canPay` is true for an unpaid, pending `mock` order.
  - Admin: `nextStatuses` follows the transition table, minus `confirmed` for an unpaid `mock` order. `canCancel` is true when `cancelled` is an allowed next step. `canPay: false`.
- Admins also get `userId` populated (`name email`), `statusHistory.by` populated (`name role`; `null` means the system) and `customerOrderCount`.

Errors: `400` invalid id, `404 Order not found`.

### PATCH /orders/:id/cancel

**Access:** Signed in (own orders; admins any).

Cancels an order.

- Customers can cancel only while the order is `pending` or `confirmed`.
- Admins can cancel from any status that allows `cancelled`: `pending`, `confirmed` or `processing`.
- The history note is "Cancelled by customer" or "Cancelled by the store", followed by `: <reason>` when a reason is given.

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| reason | body | string | no | Max 200 |

Side effects are described under [Order and payment states](#order-and-payment-states).

| Error | Status |
|---|---|
| `This order is already <status> and can no longer be cancelled. Please contact support.` (customer) | 400 |
| `An order that is <status> cannot be cancelled` | 400 |
| Not found | 404 |
| `This order was just updated by someone else. Refresh and try again.` | 409 |

### Return requests (customer item 6)

A customer asks to send back items of a **delivered** order that are still inside their return window (straps and new watches in days, vintage pieces in hours, from Store settings, counted from delivery). The team approves or rejects; once the parcel is back, operations complete it, which puts the stock back and refunds the money.

`GET /orders/:id` carries `returns` (this order's requests), `returnable` (customer only: `[{ index, productName, variantName, sku, kind, condition, policy, left, until, open }]`, the lines that can still be asked back) and `actions.canRequestReturn` (one open request per order).

| Route | Access | Body | Answer |
|---|---|---|---|
| `POST /orders/:id/returns` | Owner or guest order link, form rate limit | `{ items: [{ index, quantity }], reason, details? (up to 1,000), images? (up to 3, uploaded through /uploads/reviews) }`. `reason`: `damaged`, `wrong_item`, `not_as_described`, `does_not_fit`, `changed_mind`, `other`; a vintage piece only the first three | `201` the request (`returnNumber` `RR-YYMMDD-NNNN`, `status: "requested"`). The customer gets an email; the team gets one too (with the new-order alerts). `400 A return can be asked for once the order is delivered`, `400 The return window for <item> has closed`, `400 <item>: you can return up to <n>`, `409 This order already has a return request (RR-...)` |
| `PATCH /orders/:id/returns/:returnId/cancel` | Owner or guest order link | | The request, `cancelled`. Only while `requested` (`400` after the team answered) |
| `GET /returns` | Staff: orders area | `?status=&search=&page=&limit=` | Newest first; `meta.statusCounts`. `search` matches an `RR-`/`WS-` number from its start, or a customer's name or email |
| `GET /returns/:id` | Staff: orders area | | The request with `customer`, `order` (status, payment, total, `refundedAmount`, items with `returnedQuantity`) and `completion: { wholeOrder, refund, maxRefund, byRazorpay }` (`refund` is the suggested amount in paise) |
| `PATCH /returns/:id/approve` | Staff: orders area | `{ message? }`: how to send it back | The request, `approved`; the message is emailed to the customer |
| `PATCH /returns/:id/reject` | Staff: orders area | `{ message }` (5 to 1,000 characters, required) | `rejected` (from `requested` or `approved`); emailed |
| `PATCH /returns/:id/complete` | Staff: fulfilment area (admin, operations) | `{ refundAmount? (paise), note? }` | `completed`. **Every unit of the order back** (and no earlier partial refund): the order moves to `returned` through the normal step (all stock back, full refund, the customer's "returned" update). **Only some units:** those units go back into stock (ledger type `return`), `soldCount` drops, `items[i].returnedQuantity` grows, `refundAmount` (default: the units' share of what was paid for the goods, rounded to rupees; up to what is left of the total) is added to `order.refundedAmount` and refunded through Razorpay when the order was paid with Razorpay (`refundId` kept on the request), otherwise the team pays it back by hand (UPI or bank) and the customer is told so |

**GST credit notes (E51).** A completed return with a refund gets a credit note (`CN/YY-YY/NNNNN`, numbered per financial year like invoices) against the order's invoice (issued first if it was not yet): the returned units' part of the invoice lines (a whole return also takes back delivery), with the refund shared over them so the note adds up to exactly what was refunded, tax worked back at the invoice's rates. It is issued when the return completes, or on first download.

| Route | Access | Answer |
|---|---|---|
| `GET /orders/:id/returns/:returnId/credit-note` | Owner or guest order link | `application/pdf`, file `CN-YY-YY-NNNNN.pdf`. `400 A credit note is made once the return is complete with a refund` |
| `GET /returns/:id/credit-note` | Staff: orders area | The same |

`GET /orders/:id` shows each return's `creditNoteNumber`; `GET /returns/:id` has `creditNote: { number, issuedAt }`.

### POST /orders/:id/buy-again (E49)

**Access:** The order's owner (a guest order link gets `403 Sign in or create an account to buy again`).

Puts the order's items back in the cart, never failing for one item: free gifts and vintage pieces (one of a kind) are left out, an item switched off or sold out is skipped, and a quantity is capped at what can be bought next to what is already in the cart. Answer: `{ cart (priced), added: [{ name, quantity, short }], skipped: [{ name, reason }] }`, message `N items added to your cart` or `Nothing from this order can be added now`.

Staff actions are written to the activity log. Marking an order `returned` on its own page completes its open request, or, when it had none, records a completed request (`reason: "other"`, the units still out) so the return shows on the Returns screen and the customer's order page; either way `refundAmount` is what the step paid back (`total - refundedAmount`) and the GST credit note is issued. Reports, the dashboard and customers' total spent count an order's total less `refundedAmount`; marking an order returned after a partial return restocks and refunds only what is still out.

### WhatsApp order updates

`POST /orders` takes `whatsappUpdates` (boolean, optional). When it is `true`, the order's `whatsapp.phone` is the delivery address's mobile number and the customer gets a WhatsApp message (an approved template) when the order is:

| Event | When |
|---|---|
| `placed` | COD: when placed. Online: when the payment succeeds |
| `shipped` | Moved to shipped; the admin's note (courier, AWB) is part of the message |
| `delivered` | Moved to delivered |
| `cancelled` | Cancelled by the customer or the store (says whether a refund is on its way) |
| `returned` | Marked returned |

Each event is sent at most once per order, in the background after the change is saved; a provider failure never fails the request. The value of `whatsappUpdates` is also saved as the customer's preference (`user.whatsappUpdates`, also changed with `PUT /auth/profile`). `GET /settings` returns `features.whatsappUpdates`: whether the store sends them (set up, or development).

Order detail adds `whatsapp: { phone, optedInAt }` and `whatsappUpdates: [{ _id, event, status, to, sentAt, createdAt, attempts }]` (admins also get `error` and `text`). `status` is `sent`, `failed`, `logged` (development: printed in the API terminal), `skipped` (production without WhatsApp set up) or `sending`.

| Route | Access | Notes |
|---|---|---|
| `PATCH /orders/:id/whatsapp` | Owner or admin | `{ enabled }`. Off: no more updates for this order. On again: to the delivery phone (missed updates are not sent later) |
| `POST /orders/:id/whatsapp/:event/resend` | Staff: orders | Sends a `failed` or `skipped` update again, now. `400 This update has already gone out`, `400 WhatsApp updates are turned off for this order`, `404 This update was never due for this order` |

### Order emails and SMS (D43)

The same five events also go out:

- **by email** to every order: the account's email, or a guest's checkout email (accounts with only a phone get none). The email lists the straps, total and expected delivery days ("placed"), the courier, tracking number and expected delivery with a "Track your parcel" button ("shipped"), and the refund ("cancelled", "returned"). Links lead to the order page, or `/track-order?order=<number>` for a guest. Sent through `SMTP_URL`; in development printed in the API terminal (`logged`); in production without SMTP: `skipped`.
- **by SMS** to the delivery phone, only when an SMS provider is set up (`SMS_PROVIDER=msg91`, `MSG91_AUTH_KEY` and a DLT-approved flow template per event, `MSG91_TEMPLATE_PLACED` … `_RETURNED`, whose `##var1##`… get the WhatsApp template's values) **and** the customer did not choose WhatsApp. Off otherwise, development included.

Order detail adds `orderUpdates`: every update on every channel (`channel` is `whatsapp`, `email` or `sms`); `whatsappUpdates` keeps only the WhatsApp ones.

| Route | Access | Notes |
|---|---|---|
| `POST /orders/:id/updates/:channel/:event/resend` | Staff: orders | Any channel. Same answers as the WhatsApp resend, plus `400 This order has no email address (SMS number) to send to` |

### Courier and tracking (D43)

An order gets `shipment` once its parcel is booked (else `null`): `{ provider: "manual" | "shiprocket", courier, awb, trackingUrl, lastStatus, lastEventAt, bookedAt, shiprocketOrderId, shiprocketShipmentId }`. Customers see the courier, tracking number and link on their order page and on Track order (`POST /orders/track` returns `shipment: { courier, awb, trackingUrl, lastStatus }`).

| Route | Access | Notes |
|---|---|---|
| `PATCH /orders/:id/shipment` | Staff: fulfilment | `{ courier?, awb?, trackingUrl? }`: type in or correct the parcel. `awb` is 4 to 40 letters, digits or hyphens; `trackingUrl` starts with `http(s)://`; empty clears a field. Only for confirmed, processing, shipped or delivered orders (`400 An order that is pending has no parcel to track`). Changing it sends no new message |
| `POST /orders/:id/shipment/book` | Staff: fulfilment | Books the parcel with Shiprocket: creates the order there (pickup `SHIPROCKET_PICKUP_LOCATION`, parcel `SHIPROCKET_PARCEL`) and assigns a courier and AWB. Confirmed or processing orders only. `400 Shiprocket is not set up on this store`, `409` when the order already has a tracking number, `400 Shiprocket: <reason>` when Shiprocket refuses, `502` when it cannot be reached |
| `POST /shipping/courier-updates` | Courier webhook | Shiprocket's tracking webhook (its URL must not contain "shiprocket"). Header `x-api-key` must equal `SHIPROCKET_WEBHOOK_TOKEN` (else `401`). Body `{ awb, current_status, current_timestamp }`. Saves `shipment.lastStatus`; `PICKED UP`, `SHIPPED`, `IN TRANSIT`, `REACHED AT DESTINATION HUB` and `OUT FOR DELIVERY` move a confirmed or processing order to shipped, `DELIVERED` to delivered (the note is "Courier update: …", by the system, and the customer gets the usual updates). `data.known` is false for an unknown tracking number |

`GET /settings` returns `features.courierBooking`: whether Shiprocket is set up (the admin then sees "Book with Shiprocket").

### PATCH /orders/:id/status

**Access:** Staff: fulfilment (support staff may only send `cancelled`).

Moves the order one step along the lifecycle.

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| status | body | order status | yes | Must be allowed from the current status |
| note | body | string | no | Max 300. Stored in `statusHistory` |
| shipment | body | `{ courier?, awb?, trackingUrl? }` | no | With `shipped` only: the parcel, saved before the customer is told (rules as for `PATCH /orders/:id/shipment`) |

```json
{ "status": "shipped", "shipment": { "courier": "Delhivery", "awb": "1234567890", "trackingUrl": "https://www.delhivery.com/track/package/1234567890" } }
```

**Response:** the order detail. The message is `Order <number> is now <status>`.

| Error | Status |
|---|---|
| `An order that is <from> cannot be <verb>` (transition not allowed) | 400 |
| `This order is confirmed automatically once its online payment succeeds` (confirming an unpaid `mock` order) | 400 |
| Customer token | 403 |
| Not found | 404 |
| Concurrent change | 409 |

---

## Payments

Online payment goes through **Razorpay** when `RAZORPAY_KEY_ID` and `RAZORPAY_KEY_SECRET` are set (D42; test keys take no money). Without them, development and tests use a **simulated** provider, `mockpay` (no money, no signature check), and production has no online payment: `GET /settings` tells the storefront which one in `features.onlinePayment` (`"razorpay"`, `"demo"` or `null`), and checkout refuses `paymentMethod: "mock"` when it is `null`. Orders paid online keep `paymentMethod: "mock"` whichever provider is used. All routes except the webhook need **Signed in**.

### POST /payments/create

**Access:** Signed in (own order only; this applies to admins too).

Opens a new payment attempt for an unpaid online order.

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| orderId | body | ObjectId | yes | |

**Behaviour:**

- The payment gets a new `providerOrderId`, its status becomes `pending`, and `attempts` goes up by one. With Razorpay it is a Razorpay order (`order_...`) for the order total, created through Razorpay's API; otherwise `mockpay_order_<hex>`.
- If the order's `paymentStatus` was `failed`, it goes back to `pending`.

**Response 201:** `data: { paymentId, orderId, orderNumber, amount, currency: "INR", provider: "razorpay" | "mockpay", providerOrderId }`. With Razorpay it also has `keyId` (public) and `prefill: { name, contact, email }` for Razorpay's checkout.

| Error | Status |
|---|---|
| `This order is paid in cash on delivery` | 400 |
| `This order is already paid` | 400 |
| `This order is <status> and cannot be paid` (not `pending`) | 400 |
| `Order not found` | 404 |
| `This order cannot be paid right now` (no pending or failed payment record) | 409 |
| `Online payment is not available right now.` (production without Razorpay keys) | 503 |
| Razorpay's error, or `The payment service could not be reached` | 502 |

### POST /payments/verify

**Access:** Signed in (the payment owner).

Records the gateway's result for the current attempt.

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| paymentId | body | ObjectId | yes | From create |
| providerOrderId | body | string | yes | 1 to 100 characters. Must match the current attempt |
| outcome | body | `success` \| `failure` | yes | Razorpay: `success` after its checkout's handler, `failure` when it reports a failed payment. Simulated: the chosen result |
| gatewayPaymentId | body | string | Razorpay success | `razorpay_payment_id` from the checkout |
| signature | body | string | Razorpay success | `razorpay_signature` from the checkout |

**Outcome `success`:**

- With Razorpay, the signature (HMAC-SHA256 of `<order id>|<payment id>` with the key secret) must match, and the payment, fetched from Razorpay, must belong to this Razorpay order and be for its amount; an authorised payment is captured. A simulated attempt is refused once Razorpay is on (or in production).
- The payment becomes `paid`, with `paidAt` and a `transactionId` (Razorpay's `pay_...`, or `mockpay_txn_<hex>`).
- If the order was cancelled meanwhile, a Razorpay payment is refunded straight away and the answer is 400 `This order can no longer be paid. The money taken will be refunded.`
- The order becomes `paymentStatus: paid` and `orderStatus: confirmed`, with a history entry where `by` is `null` and the note is "Online payment received".

**Outcome `failure`:**

- The payment becomes `failed`, with `failureReason`.
- The order's `paymentStatus` becomes `failed`.
- The customer can retry with `POST /payments/create`.

Verifying a payment that is already `paid` changes nothing and returns it, so a double click is safe.

**Response:** `data: { payment, order: { orderNumber, orderStatus, paymentStatus } }`. The message is `Payment successful` or `Payment failed`.

| Error | Status |
|---|---|
| `This payment attempt has ended. Start a new payment.` (not pending, or a stale `providerOrderId`) | 400 |
| `We could not confirm this payment...` (bad signature) or `This payment does not match the order.` | 400 |
| `This order can no longer be paid` (order not `pending`) | 400 |
| `Payment not found` | 404 |

### POST /payments/razorpay-webhook

**Access:** Public, but only Razorpay can sign it: the `X-Razorpay-Signature` header must be the HMAC-SHA256 of the raw body with `RAZORPAY_WEBHOOK_SECRET`.

Set it up in Razorpay's dashboard (Webhooks) with the events `payment.captured` and `order.paid`. A captured payment for a pending attempt confirms its order exactly as verify does, so an order is confirmed even when the customer closed the tab before our page heard back; for an order that was cancelled meanwhile, the money is refunded. Other events, unknown orders, amounts that do not match and payments already recorded are acknowledged and ignored.

**Response 200:** `data: { handled: true | false }`.

| Error | Status |
|---|---|
| `Invalid signature` | 400 |

**Refunds:** cancelling or returning an order paid through Razorpay (`PATCH /orders/:id/cancel`, `PATCH /orders/:id/status`) refunds the full amount through Razorpay's API and stores its `refundId` on the payment. If Razorpay refuses, the change is rolled back and the answer is 502 with Razorpay's message.

### GET /payments/:id

**Access:** Signed in (own payment; admins any).

Returns the payment:

- `orderId`, `method`, `provider`, `providerOrderId`, `transactionId`
- `amount`, `currency`, `status`, `attempts`, `failureReason`
- `paidAt`, `refundedAt`, `createdAt`

Errors: `404 Payment not found`.

---

## Inventory

All routes are **Admin**. Every stock change writes a ledger row (`InventoryTransaction`) with these fields:

- `variantId`, `type`, `quantity` (signed)
- `previousStock`, `newStock`
- `reason`, `referenceId` (the order, for sales, cancellations and returns), `performedBy`, `createdAt`

Ledger types:

| Type | Written by |
|---|---|
| `sale` | Placing an order |
| `cancellation` | Cancelling an order |
| `return` | Marking an order returned |
| `restock` | Opening stock on a new variant, or `POST /inventory/adjust` with `type: "restock"` |
| `adjustment` | `POST /inventory/adjust` (the default type), or a stock change in `PUT /product-variants/:id` |

### GET /inventory

Lists variants with their stock, lowest stock first, then by SKU. Inactive variants are included.

| Name | In | Type | Notes |
|---|---|---|---|
| lowStock | query | `true` \| `false` | `true`: only variants where `stock <= lowStockThreshold` |
| outOfStock | query | `true` \| `false` | `true`: only variants with no stock left (`stock <= 0`). Wins over `lowStock` |
| search | query | string | Max 100. Matches the SKU or the product name |
| page | query | int | Default 1 |
| limit | query | int | Default 10, max 50 |

Each item has these fields:

- `variantId`, `sku`, `product: { _id, name }`
- `option`: e.g. `Tan · 20mm`
- `price`, `stock`, `lowStockThreshold`
- `isLowStock`, `isActive`

### POST /inventory/adjust

Manually changes stock. The change is applied atomically, and a decrease only succeeds while enough stock is left.

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| variantId | body | ObjectId | yes | |
| change | body | int | yes | Signed, −10000 to 10000. Must not be 0 |
| type | body | `adjustment` \| `restock` | no | Default `adjustment` |
| reason | body | string | yes | 3 to 300 characters |

```json
{ "variantId": "66f0c0ffee0000000000d001", "change": 20, "type": "restock", "reason": "Received batch from supplier, invoice 4471" }
```

**Response 201 `Stock updated`:** the ledger row.

```json
{ "variantId": "66f0c0ffee0000000000d001", "type": "restock", "quantity": 20, "previousStock": 5, "newStock": 25, "reason": "Received batch from supplier, invoice 4471", "referenceId": null, "performedBy": "66f0c0ffee0000000000a000" }
```

| Error | Status |
|---|---|
| Validation (`change cannot be zero`, `A reason is required for every stock change`) | 400 |
| `Stock cannot go below zero` | 400 |
| `Variant not found` | 404 |

### GET /inventory/:variantId/history

Returns the variant's ledger, newest first, with `performedBy` (`name email`) and `referenceId` (`orderNumber`) populated.

| Name | In | Type | Notes |
|---|---|---|---|
| variantId | path | ObjectId | |
| page | query | int | Default 1 |
| limit | query | int | Default 20, max 50 |

Errors: `400 Invalid variantId`, `404 Variant not found`.

### POST /inventory/bulk-update/preview and POST /inventory/bulk-update

**Access:** Staff with the inventory area (admin, operations).

`{ csv }`: the text of a CSV file, up to 2,000 rows. The inventory CSV (`GET /admin/exports/inventory`) is the template: its `SKU` column finds the variant, and these columns are read when present: `Stock` (whole number; a vintage watch 0 or 1), `Low-stock alert at`, `Price (INR)`, `Was price (INR)` (0 clears it) and `Active` (yes/no). Short headers work too (`sku`, `stock`, `price`, `mrp`, `active`). An empty cell leaves the value as it is; other columns are ignored.

**Preview** saves nothing and answers `{ summary: { rows, changed, unchanged, problems }, rows: [{ line, sku, product, error, changes: [{ field, label, from, to }] }] }`. Problems: no SKU, an unknown SKU, a SKU twice, a value that is not a number or yes/no, a was price not above the price, more than one vintage piece.

**Apply** checks the file again and changes nothing while any row has a problem (`400 Fix the N row(s) with problems first; nothing was changed`). Otherwise it saves price, was price and alert level through the variant service (the product's prices follow), moves stock through the ledger (reason `CSV bulk update`) and sets Active; the answer adds `updated`. One activity-log entry: `Updated N variant(s) from a CSV file`.

---

## Reviews

### Review rules

- Reviews are verified: a customer can review one item of **their own delivered order**. A variant can be reviewed only once per order.
- A new or edited review starts as `pending` and is shown only once an admin approves it.
- A product's `ratingAvg` (rounded to 1 decimal) and `ratingCount` come from approved reviews only. They are recalculated on every moderation change, and when an approved review is edited.
- Public reviews show the author as first name plus initial (for example `Asha R.`) and `verified: true`.

### GET /reviews/highlights

**Access:** Public. For the homepage "What customers say" section.

`?limit=` 1 to 6 (default 3). Returns `data: { summary: { count, average }, items }`: the store-wide count and average of **approved** reviews, and the latest approved 4 and 5 star reviews of active products, each with `rating, title, content, createdAt, author, product: { name, slug }, verified`.

Review statuses:

| Status | Meaning |
|---|---|
| `pending` | Waiting for moderation. Not shown |
| `approved` | Shown and counted in the rating |
| `rejected` | Refused at moderation |
| `hidden` | Was approved, taken down later |

### Review body fields

These fields are used by create and update.

| Name | Type | Required on create | Notes |
|---|---|---|---|
| rating | int | yes | 1 to 5 (`Choose a rating from 1 to 5 stars`) |
| title | string | no | Max 100 |
| content | string | yes | 10 to 2000 characters |
| images | string[] | no | Up to 3. Each must be an absolute URL whose path starts with `/uploads/` (from `POST /uploads/reviews`) |

### GET /products/:id/reviews

**Access:** Public.

Returns a product's approved reviews with the rating summary. The product must be active.

| Name | In | Type | Notes |
|---|---|---|---|
| id | path | ObjectId | Product id |
| sort | query | `newest` (default) \| `highest` \| `lowest` | |
| rating | query | int 1 to 5 | Only reviews with this rating. The summary still covers all approved reviews |
| page | query | int | Default 1 |
| limit | query | int | Default 5, max 20 |

```json
{
  "success": true,
  "message": "Reviews retrieved",
  "data": {
    "summary": { "average": 4.5, "count": 12, "distribution": { "1": 0, "2": 1, "3": 0, "4": 3, "5": 8 } },
    "items": [
      {
        "_id": "66f0c0ffee0000000000ab01",
        "rating": 5,
        "title": "Fits my Seiko perfectly",
        "content": "Soft leather, the quick-release pins make swapping easy.",
        "images": [],
        "variantName": "Tan · 20mm",
        "createdAt": "2026-09-28T11:20:00.000Z",
        "author": "Asha R.",
        "verified": true
      }
    ]
  },
  "meta": { "page": 1, "limit": 5, "total": 12, "totalPages": 3 }
}
```

Errors: `400`, `404 Product not found`.

### POST /reviews

**Access:** Signed in (customer, own delivered order).

Creates a review.

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| orderId | body | ObjectId | yes | The caller's own order |
| variantId | body | ObjectId | yes | Must be an item of that order |
| rating, title, content, images | body | | | See the body fields above |

```json
{
  "orderId": "66f0c0ffee0000000000aa01",
  "variantId": "66f0c0ffee0000000000d001",
  "rating": 5,
  "title": "Fits my Seiko perfectly",
  "content": "Soft leather, the quick-release pins make swapping easy.",
  "images": ["http://localhost:5000/uploads/2026/10/7d1e0c55-2b8f-4a3e-9c11-0f4b7a2d9e01.jpg"]
}
```

**Response 201:** the review. With Store settings' `autoPublishReviews` on (the default) it has `status: "approved"`, counts in the product's rating at once and the message is `Thanks! Your review is now live on the product page.`; staff can still hide it later. With it off, `status: "pending"` and the message is `Thanks! Your review will appear once it is approved.`

| Error | Status |
|---|---|
| Validation | 400 |
| `This strap is not part of that order` | 400 |
| `You can only review straps from your own orders` (another user's order, or none) | 403 |
| `You can review this strap once your order is delivered` | 403 |
| `You have already reviewed this strap from this order` | 409 |

### GET /reviews/mine

**Access:** Signed in.

Returns the caller's reviews in any status, newest first, with `productId` populated (`name slug images`). Rejected or hidden reviews include the `moderationNote`. There is no pagination.

### PUT /reviews/:id

**Access:** Signed in (the author).

Partial edit of `rating`, `title`, `content` and `images`.

- The moderation note and moderator are cleared.
- With `autoPublishReviews` on, a pending or approved review is `approved` (live) after the edit; one staff rejected or hid goes back to `pending`.
- With it off, the review always goes back to `pending`, so an approved review leaves the product page and the rating until it is approved again.

Errors: `400`, and `404 Review not found` when the review does not exist or belongs to someone else.

### GET /reviews

**Access:** Admin.

The moderation queue.

| Name | In | Type | Notes |
|---|---|---|---|
| status | query | `pending` \| `approved` \| `rejected` \| `hidden` | With `pending`, oldest come first. Otherwise newest come first |
| rating | query | int 1 to 5 | |
| search | query | string | Max 100. Matches the product name |
| page | query | int | Default 1 |
| limit | query | int | Default 20, max 50 |

Items have `productId` (`name slug`), `userId` (`name email`), `orderId` (`orderNumber`) and `moderatedBy` (`name`) populated. `meta.pending` is the total number of pending reviews.

### PATCH /reviews/:id/status

**Access:** Admin.

Moderates a review.

- Any status can be set from any status.
- `note` is stored as `moderationNote`, except for `approved`, which clears it.
- `moderatedBy` and `moderatedAt` are recorded, and the product's rating is recalculated.

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| status | body | review status | yes | |
| note | body | string | no | Max 300 |

**Response:** the review. The message is `Review <status>`. Errors: `400`, `404 Review not found`.

---

## Admin dashboard and reports

All routes are **Admin**. Amounts are in paise. "Today" and date ranges are Indian calendar days (IST). Revenue counts only [counted orders](#order-counted-as-a-sale).

### GET /admin/dashboard

Returns everything the admin home page shows, in one request.

| Key | Contents |
|---|---|
| `today` | `YYYY-MM-DD` (IST) |
| `sales.today`, `sales.last7Days` | `{ orders, revenue }` |
| `sales.last30Days` | `{ orders, revenue, averageOrderValue, revenueChange, ordersChange }`. The changes are percentages against the previous 30 days, or `null` when that period had nothing |
| `revenueByDay` | 30 entries of `{ date, orders, revenue }` |
| `topProducts` | Top 5 over the last 30 days: `{ productId, name, slug, image, units, revenue }` |
| `lowStock` | `{ count, items }`, with up to 5 active variants at or below their threshold: `{ variantId, sku, productName, stock, lowStockThreshold }` |
| `needsAction` | `{ toConfirm, toPack, toShip, awaitingPayment, reviewsToModerate }`. `toConfirm` counts pending COD orders. `toPack` counts confirmed orders. `toShip` counts processing orders. `awaitingPayment` counts pending unpaid `mock` orders. `reviewsToModerate` counts pending reviews |
| `recentOrders` | The latest 6 orders: `{ _id, orderNumber, createdAt, orderStatus, paymentStatus, paymentMethod, total, customer: { name, email } }` |
| `customers` | `{ total, newLast30Days }` (customer role only) |

### GET /admin/reports/sales

Returns a sales report for a period. Both dates are Indian calendar days and both are included.

| Name | In | Type | Notes |
|---|---|---|---|
| from | query | `YYYY-MM-DD` | Default: 29 days before `to` |
| to | query | `YYYY-MM-DD` | Default: today (IST) |
| format | query | `json` (default) \| `csv` | |

**JSON** `data`:

- `range`: `{ from, to }`
- `summary`:
  - `orders`, `units`, `grossSales` (sum of subtotals), `discounts`, `shipping`, `revenue` (sum of totals), `couponOrders`, `averageOrderValue`: counted orders only
  - `cancelledOrders`, `returnedOrders`, `refunded` (paise refunded on those orders)
- `byDay`: `[{ date, orders, revenue }]`
- `byPaymentMethod`: `[{ method, orders, revenue }]`, highest revenue first
- `topProducts`: the top 10 by units

**CSV** (`format=csv`):

- `Content-Type: text/csv; charset=utf-8` and `Content-Disposition: attachment; filename="sales-<from>-to-<to>.csv"`.
- The file starts with a UTF-8 byte order mark and uses CRLF line endings.
- One row per order placed in the period, **counted or not**, oldest first. The last column says whether the order counts in revenue.
- Columns: Date (IST), Order number, Customer, Email, Status, Payment method, Payment status, Items, Subtotal (INR), Discount (INR), Coupon, Shipping (INR), Total (INR), Counted in revenue.
- Amounts are rupees with 2 decimals.
- Cells that start with `= + - @` are prefixed with `'` so spreadsheets do not treat them as formulas.

| Error | Status |
|---|---|
| `from must be a date like 2026-09-30` / `format must be json or csv` | 400 |
| `Dates must look like 2026-09-30` (impossible date such as `2026-02-30`) | 400 |
| `The start date must be on or before the end date` | 400 |
| `Choose a period of up to 366 days` | 400 |

---

### CSV exports

All **Admin**, `GET`, each with the same filters as its admin screen. They answer `200` with `Content-Type: text/csv; charset=utf-8`, `Content-Disposition: attachment; filename="..."` and `X-Row-Count` (both headers are exposed to the browser by CORS). Files start with a byte-order mark so Excel reads Indian names correctly, use CRLF line ends, and prefix a cell starting with `= + - @` with `'` so it cannot run as a formula. Dates are Indian calendar days and amounts plain rupees (`2499.00`). An export larger than 50,000 rows is refused with `413` (narrow the filters). Every download is written to the activity log (`entityType: "export"`, with the filters used).

| Route | Filters | Columns |
|---|---|---|
| `/admin/exports/customers` → `customers-YYYY-MM-DD.csv` | `search`, `role`, `isActive` | Name, Email, Mobile, Role, Active, Joined, Last sign-in, Orders, Spent (counted sales only), Last order |
| `/admin/exports/inventory` → `inventory-YYYY-MM-DD.csv` | `search`, `lowStock`, `outOfStock` | SKU, Product, Colour, Size or lug width, Stock, Low-stock alert at, Stock state (`in stock`, `low`, `out of stock`), Price, Was price, Active. Lowest stock first |
| `/admin/exports/subscribers` → `newsletter-subscribers-YYYY-MM-DD.csv` | `status` | Email, Status, Signed up from, Subscribed, Unsubscribed. Never the unsubscribe token |
| `/admin/exports/promotion-usage` → `promotion-usage-FROM-to-TO.csv` | `from`, `to` (default last 30 days, up to 366), `promotionId` | One row per offer an order used: Date, Order number, Order status, Promotion, Type, Promotion discount, Free gift, Order subtotal, Order total, Customer |

The sales report CSV (`GET /admin/reports/sales?format=csv`) is also logged as a download.

### GET /admin/activity

**Admin.** What admins changed in the back office, newest first. An entry is written after every successful write by an admin to the routes below, once the response has been sent, so logging never slows down or fails a request.

| Name | In | Type | Notes |
|---|---|---|---|
| actorId | query | ObjectId | One admin's changes |
| entityType | query | enum | `product`, `variant`, `category`, `collection`, `material`, `color`, `lugWidth`, `watchBrand`, `watchSeries`, `watchModel`, `watchSize`, `compatibilityMapping`, `coupon`, `order`, `inventory`, `review`, `user`, `settings`, `upload`, `account` |
| entityId | query | ObjectId | One record's history |
| search | query | string up to 100 | Case-insensitive match on the summary (order number, SKU, coupon code...) |
| from, to | query | `YYYY-MM-DD` | Indian calendar days, both included |
| page, limit | query | integer | Default 1 and 20, `limit` up to 100 |

Each entry: `{ _id, actorId, actorName, actorEmail, action, entityType, entityId, entityLabel, summary, details?, createdAt }`.

- `action` is `<entityType>.<verb>`, for example `order.status`, `product.update`, `inventory.adjust`, `review.approved`, `account.change_password`.
- `summary` reads as a sentence: "Moved order WS-261005-0001 to shipped", "Changed stock of HFL-20-TAN by +25 (Supplier delivery)".
- `details` holds only safe facts: a new status, a stock change, or `fields`, the **names** of the changed fields (for settings, only those whose value really changed). Field values from request bodies are never stored, so passwords cannot reach the log.
- `meta` adds `entityTypes`, the list of types the filter accepts.

Recorded:
- Creates, updates, status changes and deactivations of catalog, watch, compatibility, coupon and user records.
- Admin order status changes and cancellations.
- Stock adjustments and review moderation.
- Store settings and image uploads.
- An admin's own profile and password changes.

Not recorded: reads, failed requests, and anything a customer does.

| Error | Status |
|---|---|
| Invalid `actorId`, `entityId`, `entityType`, date or page | 400 |

---

## Content: pages, blog and FAQ

Text fields (`body`, FAQ `answer`) use light formatting that the storefront renders without raw HTML: `## ` and `### ` headings, `- ` and `1. ` lists, `**bold**`, `*italic*`, `[text](/path)` links (internal paths, `https://` and `mailto:` only; anything else shows as plain text), and `![caption](image address)` on a line of its own for an image (our `/uploads/` or `http(s)` addresses only; the admin editor's "Insert image" uploads one and adds the line). `{freeShipping}` and `{shippingFee}` are filled in from store settings.

Guest orders (D44) move into an account with the same email once the account has proved that email is theirs (the emailed verification link, a password reset or Google): at that moment and at every sign-in. `POST /auth/login`, `/auth/google`, `/auth/otp/verify`, `/auth/reset-password` and `/auth/verify-email` return `claimedOrders`, how many moved.

Pages and posts have `status`: `draft` (admins only), `published` (live) or `archived` (taken down). `publishedAt` is set the first time something is published and kept after that. Posts also accept `publishedAt`: a future date schedules a published post (readers get 404 until then; the admin list marks it `scheduled: true`).

Search details (C37): pages take `seoDescription` (up to 160) and `shareImage`; posts take `seoDescription`. The storefront puts them in the page's meta description and link-preview (Open Graph) tags, with structured data (JSON-LD) for products, posts and the FAQ.

### Sitemap and robots

| Route | Notes |
|---|---|
| `GET /sitemap.xml` | Not under `/api`. Every public page: the fixed pages, strap types, active products (with `lastmod`), watch brand/series/model pages, live sets, published pages and live (not scheduled) posts. Addresses start with `APP_URL` (else the first `CLIENT_URL`). Cached for an hour |
| `GET /robots.txt` | Not under `/api`. Keeps `/admin`, `/account`, `/cart`, `/checkout` and other private pages out of search results and points to the sitemap |

The storefront's host must forward `/sitemap.xml` and `/robots.txt` to the API (the Vite dev server already does).

### Pages

| Route | Access | Notes |
|---|---|---|
| `GET /pages` | Public (optional auth) | Published pages: `title, slug, summary, placement, sortOrder, status, publishedAt, updatedAt` (no body). Admins with `?includeDrafts=true` get every page, filtered by `status` and `search` (title or address) |
| `GET /pages/slug/:slug` | Public (optional auth) | A published page with its body. Admins also get drafts and archived pages (preview). Otherwise 404 |
| `GET /pages/:id` | Admin | |
| `POST /pages` | Admin | `title` (1-120), `slug`, `summary` (up to 200), `body` (up to 20,000), `status` (default `draft`), `placement` (`help` \| `policy` \| `guide` \| `hidden`, default `hidden`; `guide` pages are listed as "Brand guides" in the Watch brands menu), `sortOrder` (0-1000) |
| `PUT /pages/:id` | Admin | Partial |
| `PATCH /pages/:id/status` | Admin | `{ status }` |

`placement` decides the footer link: `help` pages join the Help column, `policy` pages the bottom bar. A taken `slug` is a 409.

### Blog

| Route | Access | Notes |
|---|---|---|
| `GET /blog` | Public (optional auth) | Published posts, newest first: `title, slug, excerpt, coverImage, tags, status, publishedAt, authorName, readingMinutes`. `?tag=` (case-insensitive), `?search=` (title or excerpt), `page`, `limit` (default 9, up to 30). Admins with `?includeDrafts=true` get every post, newest change first |
| `GET /blog/tags` | Public | `[{ tag, count }]` for published posts, most used first |
| `GET /blog/slug/:slug` | Public (optional auth) | A published post with its body and `related`: up to 3 published posts, sharing a tag first. Admins also get drafts |
| `GET /blog/:id` | Admin | |
| `POST /blog` | Admin | `title` (1-140), `slug`, `excerpt` (up to 300), `body` (up to 30,000), `coverImage` (an `http(s)://` or `/uploads/` address, or null), `tags` (up to 8, 1-30 letters, numbers, spaces or hyphens; saved lowercased and unique), `authorName` (default: the admin's name), `status` |
| `PUT /blog/:id` | Admin | Partial |
| `PATCH /blog/:id/status` | Admin | `{ status }` |

`readingMinutes` is the word count / 200, at least 1.

### FAQ

| Route | Access | Notes |
|---|---|---|
| `GET /faqs` | Public (optional auth) | Active questions, in category order then `sortOrder`. `?category=`, `?search=`. Admins with `?includeInactive=true` also get hidden ones |
| `POST /faqs` | Admin | `question` (5-200), `answer` (2-3,000), `category` (one of `Orders & delivery`, `Fit & sizing`, `Payments`, `Returns & warranty`, `Strap care`, `Account`), `sortOrder`, `isActive` |
| `PUT /faqs/:id` | Admin | Partial |
| `PATCH /faqs/:id/status` | Admin | `{ isActive }` |

---

## Promotions

Automatic offers: no code to type. The cart, the guest preview, the checkout quote and order creation all run them, in the same pricing function.

**How offers combine**

1. Only the **best discount offer** applies (the one that takes the most off; a tie goes to the lower `priority`). Discount offers never stack on the same straps.
2. **Free delivery** and **one free gift** can apply on top of that discount. Their minimum is checked on what is **paid** for the straps in their scope: after the discount offer's share on those straps (2026-11-11). Example: two straps at ₹5,098 in a ₹4,300 set do not reach "free gift over ₹4,999"; the cart says "Add ₹699 more".
3. The **coupon** then applies to what is left (its minimum order is checked against the subtotal after promotions). If the coupon takes the order under a free-delivery or free-gift offer's minimum (the coupon shared over the order by value), that offer is left out of the quote and the order, with a hint saying how much more to add.
4. Delivery is charged on the amount after both discounts, unless a free-shipping offer applies.
5. **Limits:** an offer can have `usageLimit` (orders in all) and `perCustomerLimit` (orders per customer). A used-up offer leaves `GET /promotions/live` and stops applying; one a customer has used up stops applying to that customer's cart. Checkout takes one use of each offer the order got (`usedCount`); if another order took the last use meanwhile, it answers `409 The offer "<title>" has just run out. Please review your cart.` A cancellation gives the use back.
6. **Free gift sold out during checkout:** the order is placed without it (and without the gift offer), instead of failing.

| Type | Settings | What it does |
|---|---|---|
| `second_item_discount` | `percentOff` | Eligible units sorted dearest first, in pairs: the cheaper unit of each pair gets `percentOff` |
| `buy_x_get_y` | `buyQuantity`, `getQuantity`, `percentOff` (default 100) | In each group of X + Y units, the Y cheapest get `percentOff` (100 = free) |
| `bundle` | `bundleSize`, `bundlePrice` (paise) | Each full group of N units costs `bundlePrice` (never more than they cost) |
| `signup` | `percentOff`, `maxDiscount` (optional) | A signed-in customer's first order (no earlier order that was not cancelled). Never for guests |
| `free_shipping` | | Delivery is free |
| `free_gift` | `giftVariantId` | One unit of the variant is added at ₹0, while it is in stock beyond what the cart already holds |

Every offer also has `minSubtotal` (paise, on the eligible straps only), `scope` (`categoryIds`, `collectionIds`, `productIds`; all empty = every product; a product counts when it matches any of them), `startAt`, `endAt`, `priority` (0 to 100, default 10) and `isActive`. Percentage discounts are rounded down to whole rupees.

**In the priced cart** (`summary`):
- `promotionDiscount`: what the offers took off, in paise.
- `promotions`: the offers that applied, `[{ promotionId, title, type, discount }]`.
- `promotionHints`: up to 2 nudges for offers the cart almost reaches, `[{ promotionId, title, message }]`, for example "Add 1 more strap to get: Buy 2 straps, get 20% off the second".
- The priced cart also has `gift`: the gift line (`unitPrice: 0`, `isGift: true`, `promotionTitle`), or `null`.

**On the order:**
- `promotionDiscount` and `promotions` are saved as they were at checkout.
- The gift is an order item with `isGift: true`: its stock is taken and given back like any other line, but it is not counted as a sale (sold counts, units in reports, best sellers).

### GET /promotions/live

**Access:** Public. Offers running now, for product pages: `_id, title, description, type, minSubtotal, scope, percentOff, buyQuantity, getQuantity, bundleSize, bundlePrice, maxDiscount, giftVariantId, endAt`. Internal names are left out.

### GET /promotions

**Access:** Admin.

| Name | In | Type | Notes |
|---|---|---|---|
| search | query | string up to 80 | Name or title |
| type | query | enum | One of the types above |
| state | query | `live` \| `scheduled` \| `ended` \| `off` | |
| page, limit | query | int | Default 1 and 20, `limit` up to 50 |

Each item adds `state` and `usage: { orders, discount }`, counted from orders that were not cancelled. `giftVariantId` is populated with `sku` and the product name.

### POST /promotions

**Access:** Admin. Body: the fields above. `name` (admin only) and `title` (what customers see) are 1 to 80 characters; `description` up to 300. Settings a type does not use are cleared.

```json
{ "name": "Pair deal", "title": "Buy 2 straps, get 20% off the second", "type": "second_item_discount", "percentOff": 20 }
```

| Error | Status |
|---|---|
| `Percent off is required for this type of offer` (and the same for each type's settings) | 400 |
| `The end date must be after the start date` | 400 |
| `The gift variant was not found or is not active` | 400 |
| `A category in the offer's scope was not found` (also collection, product) | 400 |

### GET /promotions/:id · PUT /promotions/:id · PATCH /promotions/:id/status

**Access:** Admin. `PUT` is partial, and its result is checked again as a whole. `PATCH` takes `{ isActive }`. Unknown id: 404.

---

## Strap sets

A few straps (2 to 4 products) sold together for one price, one strap of each in any size and colour. Stored as `Bundle` (`modules/bundles`).

**In the cart:** every live set runs in the promotion engine as an offer of type `set`, next to the promotions. A set applies once per complete set in the cart (one unit of each of its products; the dearest units are grouped first). It is a discount offer, so the **best discount wins** rule applies: a set never adds to another discount. The cart shows it in `summary.promotions` (`{ promotionId: <set id>, title: <set name>, type: "set", discount }`) and hints at a missing strap (`Add Regatta Sailcloth to get: Desk to Weekend`). Orders keep that entry. A set is shown and priced only while all its straps are active.

| Route | Access | Notes |
|---|---|---|
| `GET /bundles?productId=` | Public | Live sets, or the live sets that include one product. Each: `{ _id, name, slug, description, image, price, endAt, products: [{ _id, name, slug, image, minPrice, maxPrice }], separately, saving }`. `separately` is the cheapest variant of each strap added up; `saving = separately − price` (never below 0) |
| `GET /bundles/slug/:slug` | Public | One live set; `products` are full product details with their active variants (as `GET /products/slug/:slug`). `404 Set not found` when it is off, outside its dates, or one of its straps is hidden |
| `GET /bundles/all?search=&state=&page=&limit=` | Admin | Every set with `state` (`live`, `scheduled`, `ended`, `off`), `products`, `separately`, `saving` and `usage: { orders, discount }` (orders that were not cancelled) |
| `POST /bundles` | Admin | `{ name, slug, productIds: [2–4 ids], price (paise), description?, image?, isActive?, startAt?, endAt?, sortOrder? }`. `201` |
| `GET /bundles/:id` | Admin | One set, as in the admin list |
| `PUT /bundles/:id` | Admin | Partial update, same fields |
| `PATCH /bundles/:id/status` | Admin | `{ isActive }` |
| `DELETE /bundles/:id` | Admin | Deletes the set. Orders keep its name and saving |

| Error | Status |
|---|---|
| `The set price must be below buying the straps separately (from ₹X)` | 400 |
| `A strap can be in the set only once` · `A set needs 2 to 4 straps` · `A strap in the set was not found` · `<name> has no sizes on sale yet` | 400 |
| `The end date must be after the start date` | 400 |
| `Another set already uses this address` | 409 |

---

## Store settings

The store's own settings live in one document. Anything an admin has not saved yet comes from the defaults in `backend/src/config/storeDefaults.js`.

### GET /settings

**Public.** Returns the settings the storefront needs. They are not cached on the server, so a change shows on the next request.

| Key | Contents |
|---|---|
| `storeName`, `tagline` | Shown in the header, footer and page titles |
| `supportEmail`, `supportPhone`, `supportHours` | Footer contact details |
| `confirmEmails` | Off (default): a new account shops at once and no confirmation link is sent. On: the link goes out on sign-up and email changes, and My account reminds until it is opened |
| `autoPublishReviews` | On (default): a verified buyer's review goes live at once (staff can still hide it). Off: each review waits for approval |
| `cartReminders`, `cartReminderHours` | Cart reminder emails (E50): on (default) or off, and the hours after the last change to a cart (1 to 72, default 6) |
| `alertEmail`, `alertNewOrders`, `alertLowStock` | Team alerts: an email for every new order (COD when placed, online once paid; once per order, `Order.staffAlertedAt`) and one when a variant falls to its low-stock level (and again if it sells out; vintage pieces are left out). They go to `alertEmail`, else `supportEmail`; each switch defaults to on. `alertEmail` is sent to the owner only (an admin's token), never to shoppers |
| `announcement` | `{ isVisible, messages }`: up to 3 messages for the bar above the header. The storefront replaces `{freeShipping}` in a message with the free-shipping amount |
| `freeShippingThreshold`, `shippingFee` | Paise. Orders whose subtotal **after discounts** reaches the threshold ship free; others pay the flat fee. Used by the cart, the checkout quote and order creation |
| `newArrivalDays` | A product counts as a new arrival for this many days after it is created (or while `isNewArrival` is set) |
| `social` | `{ instagram, facebook, youtube }`: `https://` links or `""` |
| `homepageSections` | All 9 sections in display order: `{ type, title, eyebrow, order, isVisible, limit? }`. Types: `hero`, `strap_types`, `best_sellers`, `lug_widths`, `new_arrivals`, `smartwatch_brands`, `craft_story`, `on_sale`, `trust`. Only `best_sellers`, `new_arrivals` and `on_sale` have `limit` (4 to 12 products); only `hero` has `image` (its photo, `""` for the store's own drawing) |
| `rebornHomeSections` | The Watch Reborn home (`/reborn`), all 7 sections in display order: `{ type, title, eyebrow, text, order, isVisible, limit? }`. Types: `hero`, `conditions` (New and Vintage cards), `brands`, `highlights` (promo tiles placed on `reborn-home`), `new_arrivals`, `best_sellers`, `vintage_picks`. The last three have `limit` (4 to 12 watches, used by `GET /reborn/home`); only `hero` has `image`; `conditions` has `images: [newCardPhoto, vintageCardPhoto]` (`""` for none); without one, the storefront shows `GET /reborn/home`'s `cardImages.new` / `cardImages.vintage` (the newest watch photo of each); `text` is the line under the heading. The `conditions` and `highlights` titles name the section for screen readers only |
| `updatedAt` | When an admin last saved, or `null` |

### PUT /settings

**Admin.** Partial update: send only what changes.

| Name | In | Type | Notes |
|---|---|---|---|
| storeName | body | string | 2 to 60 characters |
| tagline | body | string | Up to 120 |
| supportEmail | body | email | |
| supportPhone | body | string | `""`, or 8 to 20 digits, spaces and hyphens with an optional leading `+` |
| supportHours | body | string | Up to 80 |
| announcement.isVisible | body | boolean | |
| announcement.messages | body | string[] | Up to 3, each 1 to 120 characters |
| freeShippingThreshold | body | integer (paise) | 0 to 10,000,000 (₹1,00,000). 0 makes every order ship free |
| shippingFee | body | integer (paise) | 0 to 100,000 (₹1,000) |
| newArrivalDays | body | integer | 1 to 365 |
| social.instagram / facebook / youtube | body | string | `""` or a link starting with `https://`, up to 200 |
| homepageSections | body | array | **All 9 sections**, each type once, in the new order. Each is `{ type, title (1 to 120), eyebrow? (up to 60), isVisible, limit? (4 to 12, product sections only), image? (hero only: an uploaded image, an https address or "") }`. `order` is set from the position in the array |
| rebornHomeSections | body | array | **All 7 Watch Reborn sections**, each type once, in the new order, with the same fields as `homepageSections` plus `text?` (up to 300 characters). `text` is refused on `homepageSections` |

`announcement` and `social` merge field by field, so `{ "announcement": { "isVisible": false } }` keeps the messages. Returns the full settings.

```json
{ "freeShippingThreshold": 149900, "shippingFee": 7900, "announcement": { "messages": ["Free delivery over {freeShipping}", "Cash on delivery available"] } }
```

| Error | Status |
|---|---|
| Any rule above, with `errors` naming the field (for example `homepageSections[0].limit`) | 400 |
| No token / customer token | 401 / 403 |

---

## Search suggestions

### GET /search/suggest?q=

**Access:** Public. `q`: 2 to 60 characters. Answers `Cache-Control: public, max-age=60`.

Suggestions for the search box while typing. Every word must appear, in any order, at the start of a word (plurals find the singular). When nothing matches, the closest known words (product, strap type, material, colour, collection and watch names) are tried and `didYouMean` holds them (`"lether"` → `"leather"`), else `null`.

| Key | Contents |
|---|---|
| `watches` | Up to 5, general to specific: `{ kind: "brand", label, brand, smart }`, `{ kind: "series", label, brand, series }`, `{ kind: "model", label, brand, series, model }`. Matched on the full name ("presage" also finds Presage models), ignoring accents ("fenix" finds "fēnix"). Labels do not repeat words ("Apple Watch Series 9", not "Apple Apple Watch Series 9 Series 9") |
| `lugWidths` | For a query like `20` or `20mm`: `[{ label: "20mm" }]` |
| `categories` | Up to 3 strap types: `{ _id, name, slug }` |
| `products` | Up to 5 active straps by name, best sellers first: `{ _id, name, slug, image, fromPrice }` |

---

## Watch Reborn (M11)

Watches are products with `kind: "watch"`, `condition` (`new` or `vintage`) and their specifications in `watch` (see DATABASE.md). Every strap route leaves them out: `GET /products` (shop and admin strap list), search and suggestions, Find My Strap, compatibility mappings, strap sets and the sitemap. `PUT /products/:id`, `PATCH /products/:id/status` and the `/product-variants` writes refuse a watch (`400 This product is a watch: edit it in Watch Reborn`). Products saved before M11 have no `kind` and count as straps.

### Storefront (Part 2)

**Access:** Public.

| Route | Notes |
|---|---|
| `GET /reborn/watches` | The listing. Filters, each a comma list (any value matches): `condition`, `brand` (maker slug), `price` (`under-2000`, `2000-5000`, `5000-10000`, `10000-20000`, `20000-50000`, `above-50000`), `gender`, `occasion`, `strapMaterial`, `strapColour`, `discount` (one of 10, 20, 30, 40: that much off the MRP or more), `function`, `collection`, `dialColour`, `dialShape`, `dialSize` (`under-32`, `32-38`, `38-42`, `over-42`), `movement`, `displayType`, `decade`, `grade`, `boxAndPapers`. Also `search`, `inStock=true`, `sort` (`featured` default, `newest`, `best_selling`, `top_rated`, `price_asc`, `price_desc`, `discount`), `page`, `limit` (1 to 48, default 24). Price, discount and dial colour are checked per dial colour (one variant must pass them all). Watches you can buy come first. `meta.facets`: `[{ key, label, single, options: [{ value, label, count, selected, hex? }] }]`, each count with every other filter applied |
| `GET /reborn/watches/:slug` | The watch page (Part 3): `maker`, `watch` specs (lug width populated), active `variants`, `inStock`, `sold`, `soldAt`; `straps` (straps that fit: `{ items (strap cards with matchingVariantIds), total, lugWidth, link }`, or null when the watch has no lug width or finder model; a finder model of a smartwatch brand uses its mapped straps and links to Find My Strap, otherwise standard straps of the lug width, in stock, best sellers first); `recommended` (8 watch cards: same type, brand, similar price, gender); `alsoBought { watches, straps }` from counted orders that had this watch; `boughtThisWeek` (units in the last 7 days when 5 or more, else null) |
| `GET /reborn/home` | `counts { new, vintage }`, `makers` (with counts), `newArrivals`, `bestSellers`, `vintagePicks` (8 cards each), `tiles` (home) |
| `GET /reborn/brands` · `GET /reborn/brands/:slug` | Brands with watches on sale, with `counts`; `404 Brand not found` |

A card: `_id, name, slug, condition, image, maker { name, slug, isAuthorised }, gender, referenceNumber, caseSizeMm, price, compareAtPrice (MRP, only when higher), discountPercent, priceVaries, variantId (the matching dial colour when filtered by one), dialColours, inStock, sold, ratingAvg, ratingCount, badge, vintage { grade, year, decade, boxAndPapers }`. At most one `badge`, always true: `sold`, `out` (out of stock), `few` ("Only N left", new watches with 2 or fewer), `best` (best seller), `trending` (5 or more sold in counted orders in the last 7 days), `new` ("New", or "Just in" for vintage).

Vintage pieces: a piece at stock 0 is listed as sold for 30 days after the ledger recorded its last move to 0, then leaves the listings (its page still opens). Inactive watches, watches of an inactive brand and watches without an active variant are never listed.

### Delivery estimate

`GET /delivery/estimate?pin=560001` (public): `{ pin, zone (metro, standard, remote), zoneLabel, dispatchOn, deliveryDays { min, max }, deliverFrom, deliverBy }`, dates as `YYYY-MM-DD` in India time. Rules (`shipping/delivery.service.js`) until a courier serviceability API is used: before 2 pm the order leaves the same working day, else the next; nothing leaves or arrives on a Sunday; metro PIN areas 2 to 3 working days, most of India 3 to 5, Jammu and Kashmir, Ladakh, the north-east and the islands 5 to 8. `400` for anything but a 6-digit PIN starting 1 to 8.

### Cart and orders with watches

Cart lines carry `kind` (`strap` or `watch`); a watch's `color` is its dial (`{ name: "Blue dial", hexCode }`), so cart, checkout and order names read "Blue dial". Order items keep `kind`. Watches and straps share one cart, one checkout and one order. Order items also keep `condition` (`new`, `vintage`, null for straps) and `serialNumbers`.

### Selling rules (Part 4)

| Rule | How |
|---|---|
| Cash on delivery limit | `POST /orders` and `/orders/guest` with `paymentMethod: "cod"` and a total above settings `codLimit` (₹15,000) answer `400 Cash on delivery is available on orders up to ₹15,000. Please pay online.`; `codLimit: 0` turns COD off (`400 Cash on delivery is not available right now…`) |
| Vintage hold | `POST /orders/hold` (public, optional token, rate limited: 30 per 15 minutes) `{ items?: [{ variantId }], holdKey? }`: a signed-in shopper's cart pieces (items sent are kept only when in the cart), or a guest's items with its browser `holdKey` (8 to 64 letters, digits, -). At most 3 pieces per shopper; pieces not sent again are let go; a hold is renewed only up to twice `vintageHoldMinutes` from when it started. Vintage pieces are held for `vintageHoldMinutes` (15) → `{ minutes, holds: [{ variantId, productName, expiresAt }], reserved: [{ variantId, productName, until }] }`. `DELETE /orders/hold` `{ holdKey? }` releases. An order with a piece someone else holds answers `409 <name> is reserved: another shopper is checking out with it…`; the order ends its holds. Guest orders send `holdKey`. Listings and the watch page show `reserved: true` (badge `reserved`) |
| Serial numbers | `PATCH /orders/:id/serials` (staff: fulfilment) `{ items: [{ index, serialNumbers: [..] }] }`: one per unit, 3 to 40 of A-Z 0-9 - /, upper-cased, unique in the order; not once delivered, cancelled, returned or invoiced. Marking a watch order `shipped` or booking its courier without them: `400 Add the serial number of each watch before shipping: <names>`. Order detail has `missingSerials` |
| Packing slip | `GET /orders/:id/packing-slip` (staff: fulfilment): `application/pdf`, file `packing-slip-<order number>.pdf`. What goes in the box (a tick box, SKU and quantity per line, each watch's serial numbers, free gifts), the delivery address and phone, the customer's note, the courier and AWB when known, and "Collect Rs. <total>" for an unpaid cash-on-delivery order (else "Paid online"). No prices per line. Confirmed, processing, shipped or delivered orders only (`400 The order is not confirmed yet: there is nothing to pack`) |
| GST invoice | `GET /orders/:id/invoice` (owner, guest link or staff): `application/pdf`, file `WSC-26-27-00001.pdf`. Issued on the first request once the order is confirmed or paid (`400 The invoice is ready once your order is confirmed`; cancelled: `400`) and, for a watch order, once every serial number is in (`400 The invoice is ready once the order is packed with its watch serial numbers`), numbered `WSC/<financial year>/<5 digits>` and never changed after. Lines: each item's GST worked back from the GST-inclusive amount after its share of the order discounts (each offer and the coupon shared only over the lines it was for) (HSN and rate per kind from settings), gifts at ₹0, delivery (SAC 996812, 18%); CGST + SGST when the delivery state equals settings `sellerState`, else IGST. Order detail has `invoice { number, issuedAt, ready }` |
| Offers for straps, watches or both | Promotions and coupons have `appliesTo` (`straps` default, `watches`, `both`); offers saved before have none and count as straps. Promotion lines outside it never count; a coupon's discount and minimum use only the lines it is for (`400 This coupon is for straps only` / `…watches only` when there are none) |
| Returns | Settings `returnDaysStrap` (7), `returnDaysWatch` (7), `returnHoursVintage` (48), counted from delivery; the order page shows them and links "Request a return" to the contact form (`/contact?topic=return&order=<id>&subject=…`) |
| Emails | The placed and shipped emails of an order with a watch mention the warranty and the GST invoice |
| Low stock | Sold vintage pieces (alert at 0) are not listed as low stock |
| Vintage stock | Every stock move (inventory adjust, cancellation, return) keeps a vintage piece at 0 or 1 (`400 A vintage watch is a single piece: stock can only be 0 or 1` for an adjustment); "Sold" on listings means a sale in the ledger |
| Courier updates | A watch order without its serial numbers is not moved to shipped by the courier webhook (the courier's status is still saved) |

### Promo tiles

| Route | Access | Notes |
|---|---|---|
| `GET /promo-tiles?placement=` | Public | Live tiles (on, started, not ended) of `reborn-home`, `reborn-all` (All watches page), `reborn-new` or `reborn-vintage`, by `position` |
| `GET /promo-tiles/admin?placement=` | Staff: catalog | Every tile |
| `POST /promo-tiles/admin` | Staff: catalog | `{ title, text?, image?, link, linkLabel?, placement, position? (0 to 48: shown after that many cards), tone? (dark, light), startAt?, endAt?, isActive? }`. `link` is a path on this site or https (`400` otherwise); the end must be after the start |
| `PUT /promo-tiles/admin/:id` · `PATCH /promo-tiles/admin/:id/status` · `DELETE /promo-tiles/admin/:id` | Staff: catalog | Partial edit, switch on or off, delete. All three are in the activity log |

### Brands

`/api/watch-makers` works like the other catalogue lists (`GET /`, `GET /:id`; staff with the catalogue area: `POST /`, `PUT /:id`, `PATCH /:id/status`). Fields: `name`, `slug`, `description`, `logo`, `banner`, `countryOfOrigin`, `isAuthorised` (authorised dealer: new watches carry the brand warranty), `sortOrder`, `isActive`. Filter `?isAuthorised=true`.

### Back office

**Access:** Staff: catalog (admin, operations).

| Route | Notes |
|---|---|
| `GET /reborn/admin/watches` | `?condition=&makerId=&search=&isActive=&page=&limit=`. Rows: `_id, name, slug, image, condition, isActive, maker, referenceNumber, gender, grade, fromPrice, stock, variantCount` |
| `POST /reborn/admin/watches` | `{ name, slug, description, shortDescription?, images (1 to 12), condition, watch, isActive?, isFeatured?, isNewArrival? }`. `watch` needs `makerId`, `gender`, `movement`, `caseSizeMm`, `strapMaterial`; a vintage watch needs `watch.vintage.grade`. `400 Choose a valid brand`, `409` for a name or slug in use |
| `GET /reborn/admin/watches/:id` | The watch with maker, lug width and every variant |
| `PUT /reborn/admin/watches/:id` | Partial; `watch` and `watch.vintage` are merged field by field. `condition` cannot change |
| `PATCH /reborn/admin/watches/:id/status` | `{ isActive }` |
| `POST /reborn/admin/watches/:id/variants` | `{ sku, dialColour?, price, compareAtPrice? (MRP), stock?, lowStockThreshold?, images? }` in paise; opening stock through the ledger. Vintage: one variant only, stock 0 or 1 (`400 A vintage watch is a single piece: stock can only be 0 or 1`) |
| `PUT /reborn/admin/variants/:id` | Partial; a new `stock` is applied as a ledger adjustment |
| `PATCH /reborn/admin/variants/:id/status` | `{ isActive }` |

Each answers with the whole watch (variants included).

---

## Guest support conversations

`POST /support` from a guest (no token) also returns `followPath`: `/support/requests/<number>?key=<key>`, the guest's private page for the request. The key is made from the request id and the server secret (nothing stored; a new `JWT_SECRET` makes old links stop working). Everyone who left an email gets a "We have your message" email with their link (accounts: `/account/support/:id`), and an email with the reply whenever staff answer.

| Route | Access | Notes |
|---|---|---|
| `GET /support/requests/:number?key=` | Public | The conversation, as in My requests. A wrong key or an account's request is `404 Request not found` |
| `POST /support/requests/:number/replies` | Public, form rate limit | `{ key, message }` (10 to 3,000 characters). A resolved request opens again |

---

## Newsletters

**Access:** Admin. Written as drafts, tried on the admin's own inbox, then sent once to every subscriber.

| Route | Notes |
|---|---|
| `GET /newsletters` | Newest first: `{ _id, subject, status, recipientCount, sentCount, failedCount, sentAt, createdAt }`; `meta.subscribers` |
| `POST /newsletters` | `{ subject (3 to 120), body (10 to 20,000) }` in the light text format of pages; a draft |
| `GET /newsletters/:id` · `PUT /newsletters/:id` · `DELETE /newsletters/:id` | Change or delete drafts only (`400` once sent) |
| `POST /newsletters/:id/test` | `{ email? }`: to the admin's own email by default; subject starts with `[Test]` |
| `POST /newsletters/:id/send` | `draft` → `sending` in one step (`409 This newsletter was already sent`), then the emails go out in the background and it becomes `sent` with the counts. `400` without subscribers, `503` without email set up |

Each email has the reader's own unsubscribe link and a `List-Unsubscribe` header; `{freeShipping}` and `{shippingFee}` are filled in from the store settings. Progress is saved after every email (`resumeAfter`, the last subscriber reached); after a restart the server carries on from there, so nobody gets it twice. Only people subscribed when sending began get it.

---

## Back-in-stock alerts

| Route | Access | Notes |
|---|---|---|
| `POST /stock-alerts` | Public (optional auth), form rate limit | `{ variantId, email? }`. Only for a sold-out variant (`400 This strap is in stock. You can order it now.`). A signed-in customer's email comes from the account; guests and mobile-only accounts send `email` (`400 Enter the email to tell you on` without one). `201`, or `200` when that email already waits for that variant. Up to 20 waiting alerts per email |
| `GET /stock-alerts/mine` | Signed in | Waiting and sent alerts, newest first: `{ _id, status, email, createdAt, notifiedAt, variant: { _id, name, inStock }, product: { name, slug } }` |
| `DELETE /stock-alerts/:id` | Signed in | Stops a waiting alert (someone else's, or one already sent, is `404`) |

**When the email goes out:** every stock change goes through the inventory ledger (`moveStock`). When a variant goes from 0 (or less) to more than 0 (a restock, an adjustment, a cancelled or returned order), the waiting alerts are emailed in the background, after the change is saved. Stock is checked again at that moment, so a change that was rolled back sends nothing. Each alert is emailed **once** (`status: "sent"`); an email that fails stays waiting for the next restock. The admin inventory list shows `waitingAlerts` per variant.

---

## My Watches

**Access:** Signed in (customer's own watches). Up to 10 per customer.

| Route | Notes |
|---|---|
| `GET /my-watches` | Oldest first. Each: `{ _id, nickname, label, brand, series, model, size, lugWidth, finder, available }`. `finder` is the Find My Strap query for that watch (`{ brand, series, model, size }` or `{ lugWidth }`); `available` is false when part of the watch has been taken out of the catalogue |
| `POST /my-watches` | `{ nickname?, brand?, series?, model?, size?, lugWidth? }`: slugs (size by label) as far down as the customer knows, or only `lugWidth` ("20mm") for a watch we do not list. Each level must belong to the one above (`404` otherwise). `201`; `409 This watch is already in My Watches`; `400` past 10 |
| `PATCH /my-watches/:id` | `{ nickname }` (up to 60 characters) |
| `DELETE /my-watches/:id` | Someone else's watch is `404` |
| `GET /my-watches/fits?variantId=` | For each saved watch: `{ watch, fits }`, with `fits` true, false, or null when the lug width is not known (for example a model with several sizes and none chosen). Same rules as Find My Strap: smartwatch brands by explicit mapping, other watches by lug width and standard fitting |

---

## Newsletter

### POST /newsletter/subscribe

**Access:** Public. Form rate limit (20 requests / 15 min per IP, ten times more in development).

| Name | In | Type | Required | Notes |
|---|---|---|---|---|
| email | body | string | yes | Lowercased |
| source | body | string | no | `homepage` (default), `footer` or `other` |

| Result | Status | Message | `data.status` |
|---|---|---|---|
| New subscriber | 201 | `Thanks for subscribing` | `subscribed` |
| Already subscribed | 200 | `You are already subscribed` | `already_subscribed` |
| Had unsubscribed | 200 | `Welcome back, you are subscribed again` | `resubscribed` |

### POST /newsletter/unsubscribe

**Access:** Public. Form rate limit. The storefront page `/newsletter/unsubscribe?token=...` calls it after the reader clicks **Unsubscribe**, so a link preview cannot unsubscribe anyone.

`{ token }`: the subscriber's 48-character `unsubscribeToken` (never listed by the API; it goes into each newsletter email's link). Returns `data: { email, status: "unsubscribed" }`; asking again is also `200`. An unknown token is `404 This unsubscribe link is not valid`, a malformed one `400`.

### Subscribers (admin)

| Route | Notes |
|---|---|
| `GET /newsletter/subscribers?status=&search=&page=&limit=` | Newest sign-ups first. `search` matches the email. `meta.subscribed` is the number subscribed now |
| `PATCH /newsletter/subscribers/:id/status` | `{ status: "subscribed" \| "unsubscribed" }`, for example when someone asks by phone. Logged in the activity log |

No newsletter emails are sent yet; a sending service must add the unsubscribe link to every email.

---

## Customer gallery

Photos customers send of their strap. A photo is shown only after an admin approves it. Customers can tag a strap from their **delivered** orders.

| Route | Access | Notes |
|---|---|---|
| `GET /gallery?productId=&page=&limit=` | Public | Approved photos, newest first (limit up to 48, default 12): `image, caption, watchName, createdAt, author` ("Asha R."), `product: { _id, name, slug }` or `null` |
| `POST /uploads/gallery` | Signed in | One photo (multipart field `images`), checked like other uploads. More than one gives `400 Choose one photo` |
| `POST /gallery` | Signed in | `{ image, caption?, watchName?, productId? }`. `image` must be an uploaded image (our `/uploads/` or our Cloudinary account); `caption` up to 200, `watchName` up to 80 characters. `201`, status `pending` |
| `GET /gallery/mine` | Signed in | The customer's photos with `status` and, when rejected, `moderationNote` |
| `GET /gallery/my-straps` | Signed in | Straps from delivered orders, to tag a photo with |
| `DELETE /gallery/:id` | Signed in | Removes the customer's own photo (any status). Someone else's photo is `404` |
| `GET /gallery/manage?status=&page=&limit=` | Admin | The moderation queue: oldest pending first, otherwise newest first; with the customer, strap and moderator. `meta.pending` counts the queue |
| `PATCH /gallery/:id/status` | Admin | `{ status: "pending" \| "approved" \| "rejected", note? }`. The note (up to 300) is kept for rejections and shown to the customer |

| Error | Status |
|---|---|
| `The photo must be uploaded first` (a link to another site) | 400 |
| `Choose a strap from your delivered orders` | 400 |
| `You have 5 photos waiting for approval...` | 429 |

---

## Support requests

The contact form (`/contact`). Signed-in customers follow the conversation in **My requests**; guests leave an email or mobile number for the reply. Request numbers are `SR-YYMMDD-NNNN`, numbered from 1 each day (Indian time).

Statuses: `open` (new, or the customer wrote again), `in_progress` (staff are on it), `resolved`. A customer message on a resolved request opens it again.

| Route | Access | Notes |
|---|---|---|
| `POST /support` | Public (optional auth), form rate limit | `{ name?, email?, phone?, topic?, orderId?, subject, message }`. A signed-in customer's name, email and phone come from the account. A guest must give `name` and an `email` or `phone`. `topic`: `order`, `product`, `fit`, `return`, `payment`, `account` or `other` (default). `orderId` must be one of the customer's own orders. `subject` 3 to 120, `message` 10 to 3,000 characters. `201` with the request |
| `GET /support/mine` | Signed in | The customer's requests, latest activity first, without messages |
| `GET /support/mine/:id` | Signed in | One request with its `messages` (`from: "customer" \| "staff"`, `body`, `createdAt`). Staff are not named |
| `POST /support/mine/:id/replies` | Signed in | `{ message }`. Reopens a resolved request |
| `GET /support?status=&topic=&waiting=true&search=` | Admin | The inbox, latest activity first. `waiting=true`: the customer wrote last and it is not resolved. `search` matches the number, name, email, phone or subject. `meta.waiting` counts those |
| `GET /support/:id` | Admin | With the account, the order and each message's author |
| `POST /support/:id/replies` | Admin | `{ message, status? }`. Without `status`, an open request moves to `in_progress` |
| `PATCH /support/:id/status` | Admin | `{ status }` |

Staff replies and status changes are written to the activity log. No emails are sent yet, so a guest's reply must also go by email or phone.

---

## Order and payment states

### Order status transitions

Defined in `constants/enums.js` (`ORDER_TRANSITIONS`) and enforced in `order.service.js`. Each change only applies if the status is still the one that was read, otherwise the server returns `409`.

| From | Allowed next | Who and how |
|---|---|---|
| `pending` | `confirmed`, `cancelled` | `confirmed`: admin with `PATCH /orders/:id/status`, **COD only**. A `mock` order is confirmed automatically by a successful `POST /payments/verify`. `cancelled`: the customer or an admin |
| `confirmed` | `processing`, `cancelled` | `processing`: admin. `cancelled`: the customer or an admin |
| `processing` | `shipped`, `cancelled` | Admin only. Customers can no longer cancel |
| `shipped` | `delivered` | Admin |
| `delivered` | `returned` | Admin |
| `cancelled` | none (terminal) | |
| `returned` | none (terminal) | |

Customers can cancel only from `pending` or `confirmed`, with `PATCH /orders/:id/cancel`. Admins can cancel with either `PATCH /orders/:id/cancel` or `PATCH /orders/:id/status` and `status: "cancelled"`.

Every change appends `{ status, by, note, at }` to `statusHistory`.

### Side effects of a transition

| Transition to | Side effects |
|---|---|
| `cancelled` | Stock goes back (`cancellation` ledger rows). Product `soldCount` goes down. The coupon use is given back. If the order was `paid`, `paymentStatus` and the payment become `refunded` (with `refundedAt`) |
| `returned` | Stock goes back (`return` ledger rows). Product `soldCount` goes down. If the order was `paid`, both become `refunded`. The coupon use is **not** given back |
| `delivered` (COD) | `paymentStatus` becomes `paid`. The payment becomes `paid` with `paidAt` and `transactionId: "COD-<orderNumber>"` |
| `confirmed` (by `mock` payment) | Set together with `paymentStatus: paid`. History `by: null` and the note "Online payment received" |

An unpaid order that is cancelled keeps its `paymentStatus` (`pending` or `failed`). Nothing is refunded because nothing was paid.

### Payment statuses

The values are `pending`, `paid`, `failed` and `refunded`. The order's `paymentStatus` and the payment record's `status` move together.

| From | To | Trigger |
|---|---|---|
| (new) | `pending` | Order placed, for both COD and `mock` |
| `pending` | `paid` | COD: the order is marked `delivered`. `mock`: `POST /payments/verify` with `outcome: "success"` while the order is `pending` |
| `pending` | `failed` | `mock`: `POST /payments/verify` with `outcome: "failure"` |
| `failed` | `pending` | `mock`: a new attempt with `POST /payments/create` (the order must still be `pending`) |
| `paid` | `refunded` | The order is `cancelled` or `returned` |

Payment methods:

| Method | Meaning |
|---|---|
| `cod` | Cash on delivery. Provider `cod`. Counted as a sale as soon as it is placed |
| `mock` | Simulated online payment. Provider `mockpay`. Counted as a sale only once `paid`. An admin cannot confirm it by hand before it is paid |
