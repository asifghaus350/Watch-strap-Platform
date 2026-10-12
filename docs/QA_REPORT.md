# QA report

## M8 QA (account extras)

M8 Part 3, run on 12 October 2026 on the `watch-strap-dev` branch, against a freshly seeded separate database (`watch_strap_m8_qa`, dropped afterwards). The API ran with a placeholder `GOOGLE_CLIENT_ID` so Google's button appears.

| Check | How | Result |
|---|---|---|
| Automated tests | `npm test` in `backend/` (453 API tests) and `frontend/` (209 component tests), `npm run lint` and `npm run build` | Pass |
| API contract | The Postman collection with newman: 197 requests, 204 assertions | Pass |
| Dependencies | `npm audit` in both apps | Pass after fix 1 (production dependencies: 0 known vulnerabilities) |
| Every page | The browser sweep of 52 pages (24 storefront including forgot and reset password and email verification, 7 account, 21 admin) at 1440px, 390px and 360px: 156 page loads, checking overflow, console errors, failed requests, 5xx, leftover skeletons, blank pages and one `h1` | Pass |
| Password reset | On a 360px phone: forgot password, test-mode link, new password, signed in at My account; the same link refused a second time; the other device signed out | Pass |
| Email verification | Sign up, reminder in My account, "send again" too soon is refused with the wait, link confirmed, reminder gone, Profile shows "Verified" | Pass |
| Sessions | Sign-out on one device: that token gets 401 at once, the other device keeps working. "Sign out of all devices": every token gets 401 and the account goes to sign in | Pass |
| Mobile sign-in | New number with name, existing number, wrong code, resend too soon, admin search by mobile | Pass |
| Google sign-in | Button on sign-in, sign-up and the sign-in box at 1440px and 360px without layout problems. The token checks (signature, audience, issuer, expiry, verified email, linking) are covered by API tests with a test key; a real Google login needs a real client id | Pass (button and API) |
| Error states | Forgot password and email verification with the API failing, and an unknown verification link | Each shows the server message |
| Security | Reset and verification links stored only as hashes, one-time, replaced by newer links; the same answer for unknown emails; the link is never in a production response (API test); revoked tokens and older `tokenVersion` refused | Pass |

### M8 bugs found and fixed

| # | Problem | Fix | Test |
|---|---|---|---|
| 1 | `npm audit`: nodemailer 7 (added in M8 Part 1) had several high-severity advisories, Express's `proxy-addr` had a critical one, and the frontend build's `source-map-js` a high one | nodemailer 10.1.0, `proxy-addr` 2.0.8 and `source-map-js` updated through `npm audit fix` | All suites and newman pass on the new versions |

Still open: dev-only audit warnings (`braces`, `sprintf-js` inside jest and nodemon, backlog C34) and the storefront's main JavaScript file being 545 kB before gzip (160 kB gzipped), over Vite's 500 kB hint (backlog C41).

---

## M7 QA (Tier 2)

M7 Part 5, run on 9 October 2026 on the `watch-strap-dev` branch, against a freshly seeded separate database (`watch_strap_m7_qa`, dropped afterwards).

| Check | How | Result |
|---|---|---|
| Automated tests | `npm test` in `backend/` (426 API tests) and `frontend/` (197 component tests) plus `npm run lint` | Pass |
| API contract | The Postman collection with newman: 190 requests, 197 assertions | Pass |
| Every page | A browser sweep of 48 pages (20 storefront, 7 account, 21 admin) at 1440px, 390px and 360px: 144 page loads. It checks horizontal overflow, console errors, failed requests, 5xx answers, leftover loading skeletons, blank pages and exactly one `h1` | Pass after fix 1 |
| Error states | Gallery, watch pages, My requests and the admin support, gallery and newsletter screens with their API failing | Each shows the error with **Try again** |
| CSV downloads | Customers, inventory (out of stock), newsletter, sales and promotion usage downloaded in a real browser: file name from the server, header row, row count toast, and an activity log entry for each | Pass |
| M7 features | Built and browser-checked part by part: settings, homepage sections, activity log (Part 1); promotions (Part 2); pages, blog, FAQ (Part 3); gallery, newsletter, support requests (Part 4); mobile sign-in, profile, watch pages, brand guides (spec gaps A1–A5) | Pass |

### M7 bugs found and fixed

| # | Problem | Fix | Test |
|---|---|---|---|
| 1 | On a 360px phone every storefront page was 9px wider than the screen: the footer's newsletter row could not shrink below the email box | The row's grid column may now shrink (`grid-cols-1`) | Browser sweep (360px) |
| 2 | With Cloudinary turned on, review photos would have been refused, because only `/uploads/` links were accepted | One shared check (`isUploadedImage`) accepts our uploads and our own Cloudinary account, for reviews and the gallery | `community.test.js` |
| 3 | The activity log page had no names for gallery, support and newsletter entries | Names added, and support entries link to the request | Browser check |
| 4 | A failed file download showed "Something went wrong" instead of the server's message | The API client reads the JSON error inside a failed download | `AdminExports.test.jsx` |

---

## M6 QA (Tier 1)

M6 Part 3, run on 5 October 2026 on the `watch-strap-dev` branch, against a freshly seeded database.

## How it was tested

| Check | How |
|---|---|
| Automated tests | `npm test` in `backend/` (285 API tests on in-memory MongoDB) and `frontend/` (129 component tests) plus `npm run lint` |
| API contract | The Postman collection run with newman: 132 requests, 133 assertions |
| Every page | A browser sweep of 34 storefront, account and admin pages at 1440px, 390px and 360px. It checks horizontal overflow, console errors, failed requests, blank pages, leftover loading skeletons and a missing `h1` |
| Error states | The same pages loaded with every API call failing (except sign-in), to confirm each one shows an error with **Try again** |
| Empty states | Every account page, the cart and checkout as a brand new customer |
| Customer journey | On a 360px phone: register, search, sort, filter, Find My Strap, out-of-stock variant, wishlist, cart, address form, coupons, cash on delivery, mock online payment (fail, then pay), cancel with a reason, sign out |
| Admin journey | Add a colour, product (with photo), variant and coupon. Then the customer buys it and the admin confirms, packs, ships and delivers it. Stock, history, the sales report and CSV are checked |
| Reviews | A customer reviews a delivered strap with a photo. The admin publishes it and the product page rating updates |
| Status codes and security | A probe of Section 8 of the specification against the running API |

## Acceptance checklist (Section 12)

| Item | Result |
|---|---|
| App starts from the README on a clean machine | Pass (M6 Part 4): a fresh clone was set up with only the README's steps. `npm install`, copying `.env.example`, `npm run seed` and `npm run dev` worked in both apps, and `npm test` passed there (285 + 129). One frontend test timed out on that first cold run and has been fixed |
| Customer can register and log in; admin can log in | Pass |
| JWT-protected routes and role-based authorization work server-side | Pass. Every admin route rejects visitors (401) and customers (403) |
| Products can be browsed, searched, filtered and sorted | Pass |
| Server-side pagination defaults to 10 per page | Pass. The storefront asks for 12 per page so its grid stays even |
| Find My Strap returns compatibility-based results for smart and traditional watches | Pass (Apple Watch, Garmin, Samsung, Seiko) |
| Product detail shows price, stock, compatibility and specifications | Pass |
| Customer can manage wishlist, cart and addresses | Pass |
| Customer can place an order with COD and with mock online payment | Pass |
| Order status can be tracked with a timeline | Pass |
| Admin can manage products, variants, categories, collections, watch data and compatibility | Pass |
| Admin can manage inventory, customers, orders and coupons | Pass |
| Verified reviews and ratings work, with moderation | Pass |
| Frontend and backend validation match | Pass after fix 6 |
| Correct HTTP status codes (Section 8) | Pass |
| Loading, empty and error states on every page | Pass after fixes 1–4 |
| No passwords, tokens or secrets in responses, logs or Git history | Pass after fix 5. No `.env` file was ever committed, and there is no request logger |
| Automated tests pass with `npm test` | Pass |

### Seed data

The seed now matches the specification:
- 1 admin and 2 customers.
- 8 watch brands (4 smart, 4 traditional).
- 7 lug widths, 5 materials and 10 colours.
- 24 products, each with 2–6 variants (110 in all).
- Compatibility mappings.
- 9 orders across every status.
- 8 reviews and 3 coupons.

`seed.test.js` checks these counts.

### Status codes checked

| Code | Cases |
|---|---|
| 400 | Malformed ObjectId, quantity 0, unknown coupon, a register form with three bad fields, a fake image upload |
| 401 | No token, a garbage token, a wrong password |
| 403 | A customer creating a product or opening the dashboard |
| 404 | An unknown route, a missing product, another customer's order (its existence is not revealed) |
| 409 | Duplicate email, duplicate SKU, more units than in stock ("Only 2 left in stock") |
| 413 | An upload over 5 MB |

Other checks:
- Registering with `role: "admin"` creates a customer.
- `ratingAvg` and `soldCount` cannot be set through the API.
- Helmet headers are present.
- CORS answers only with `CLIENT_URL`.

## Bugs found and fixed

| # | Problem | Fix | Test |
|---|---|---|---|
| 1 | Find My Strap showed "Nothing listed here yet" or "Start with your watch brand" when the watch list failed to load | Each list (brands, series, models, sizes, lug widths) now shows "We could not load the …" with **Try again** | `ErrorStates.test.jsx` |
| 2 | My account overview said "No orders yet", "0 saved" and "Not set" when its data failed to load | It shows the error with **Try again** | `ErrorStates.test.jsx` |
| 3 | Wishlist and Addresses showed an error with no way to retry | Added **Try again** | `ErrorStates.test.jsx` |
| 4 | Checkout asked the server for prices even with an empty cart (a 400 in the console), the empty state had no heading, and a failed cart load left skeletons on screen | Checkout reads the cart first: an empty cart shows the empty state with a heading, and a failed cart shows the error | `CheckoutPage.test.jsx` |
| 5 | `GET /auth/profile` and the admin user detail returned the internal `tokenVersion` | Removed from every user response | `auth.test.js`, `adminUsers.test.js` |
| 6 | The address form let a customer type more than the API accepts, so long names failed only after submitting | Inputs now stop at the API limits (name, city and state 100; address lines 200) | Browser check |
| 7 | An old shop link with a material or colour that no longer exists showed "Something went wrong" with a retry that could never work | It shows "No straps match" with **Clear filters** | `ErrorStates.test.jsx` |
| 8 | On a 360px phone, checkout was 13px wider than the screen, so its cards were cut off | Page columns can now shrink below their content. The same change was made to cart, order detail and reports | Browser check (360px) |
| 9 | The seed had 18 products, and four of them had 9 variants | 24 products with 2–6 variants each | `seed.test.js` |

## Known limitations

- ~~Signing out does not revoke the token on the server.~~ Fixed in M8 Part 2: signing out revokes the token on the server, and "Sign out of all devices" ends every session.
- Online payment is a simulation. No real gateway is connected.
- Watch lug widths and products are illustrative demo data, not manufacturer specifications.
