# QA report

## Launch preparation QA (UI sweep, payments, Watch Reborn admin)

Run on 20 and 21 October 2026 on the `watch-strap-dev` branch, against freshly seeded separate databases (one per check, each dropped afterwards) and `watch_strap_e2e`.

What was added in this round:

- **Online payment with Razorpay** (D42): Razorpay checkout on the payment page, signature and payment check on the server, capture of authorised payments, a signed webhook for payments whose tab was closed, refunds through Razorpay when a paid order is cancelled or returned. Without keys, development keeps the simulated page and production offers cash on delivery only.
- **Mobile sign-in codes by SMS** (D46): MSG91 flow template `MSG91_TEMPLATE_OTP`; an unsent code no longer blocks a retry.
- **Policy pages for watches** (D41, text still to be reviewed): returns by kind (straps, new watches, vintage), a Warranty page, the COD limit on Shipping, numbers filled from Settings; `npm run db:migrate` adds them to an existing database without touching pages an admin has edited.
- **Watch Reborn home edited from the admin**: Homepage has a Straps | Watches switch; every Watch Reborn section can be shown, hidden, reordered and renamed, with a line under its heading, a hero photo running to the page edge, gold accent words (`*with a story*`), photos on the New and Vintage cards and how many watches each grid shows. Brand tiles take a tile photo (Watch brands), else the brand's newest watch photo, on the home and on All watches.
- **Brands menu, footer and wishlist**: the Watch Reborn Brands menu shows brand cards (photo, count) with the vintage makers beside them and a "Shop all watches" panel; the Watch Reborn footer groups brands by new and vintage, links to a matching strap, puts Returns and Warranty under About and shows the store hours; hearts on strap and watch cards save to the wishlist.

| Check | How | Result |
|---|---|---|
| Automated tests | `npm test` in `backend/` (619 API tests, new: `razorpay.test.js`, MSG91 sign-in codes, Watch Reborn sections, card and tile photos, watches in the wishlist) and `frontend/` (341 component tests), `npm run lint` | Pass |
| Browser journeys | `cd e2e && npm test`: 54 tests with axe (light and dark) and 390px widths, run again after every visual change | Pass after fix 18 |
| API contract | The Postman collection with newman on fresh data: 263 requests (new: Razorpay webhook), 270 assertions; examples recorded again, no tokens in them | Pass |
| Dependencies | `npm audit --omit=dev` in `backend/` and `frontend/`, `npm audit` in `e2e/` | 0 known vulnerabilities after fix 19 |
| UI sweep | Screenshots of every storefront, account and admin page at 1440px and 390px, light and dark, plus open menus, drawers, search, compare, cart and checkout; a script counting landmarks (one header, footer, main and h1), duplicate ids, console errors and phone overflow on every page | 40 findings checked against the code; the real ones fixed (below) |
| Payments | Simulated payment end to end in the browser; Razorpay against a mocked API: order creation, forged signature, wrong amount, capture, webhook (bad and good signature, sent twice), refund on cancel, refused refund rolling the cancel back, production without keys | Pass |
| Watch Reborn admin home | A heading changed and a section moved in the admin, then checked on `/reborn`; a test hero photo (our own drawing) at 1440px, 1900px and 390px | Pass after fix 17 |

### Bugs found and fixed

| # | Problem | Fix |
|---|---|---|
| 1 | On phones the home page newsletter box collapsed to nothing | It takes the full width on phones |
| 2 | The home page had two newsletter sign-ups | The footer one is hidden on the home page while its own section shows |
| 3 | A strap set opened with different lug widths for its straps | It opens with one width shared by every strap |
| 4 | Card badges ran under the compare button, and the button disappeared on dark photos | Badges stop before it; buttons and badges have an edge |
| 5 | Sign-in and Find My Strap tabs: the chosen tab was hard to see in dark mode | The chosen tab is dark on light (light on dark) |
| 6 | "Welcome back to Watch Strap Co.." (two full stops) | One full stop |
| 7 | The compare bar showed straps on Watch Reborn pages reached from the cart, and covered the last buttons of a page | It follows the section and leaves room under the footer |
| 8 | The "Need help?" menu stayed light in dark mode | `theme-follow` gives it the dark tokens again |
| 9 | Watch Reborn's announcement bar promised "1 year warranty on every strap" | Strap promises become the watch warranty there |
| 10 | A sold vintage piece still offered the wishlist and warranty list; vintage pieces asked for reviews | Hidden for sold pieces; no review section on vintage |
| 11 | "Add ₹X more" offer hints did not say that only straps (or only watches) count when the cart has both | "Add ₹500 more of straps" |
| 12 | Admin: order numbers and newsletter emails broke across lines, the FAQ list showed formatting marks, promo tiles read "after 0", the settings Save button was far below | Kept on one line, plain text, "first", a sticky save bar; GST fields paired; the sidebar keeps the open screen in view |
| 13 | Account: order lists repeated product names, the tabs did not show the open one on phones, the default address looked like a focus ring | "Name ×2", the open tab scrolls into view, a quiet accent |
| 14 | A watch saved to the wishlist opened at `/products/…` | Wishlist entries carry `kind`; watches open at `/reborn/watch/…` |
| 15 | The Watch Reborn Brands menu was a bare list of names | Brand cards with photo and count, vintage makers beside them, a "Shop all watches" panel |
| 16 | The Watch Reborn footer listed "Seiko (vintage)", strap care pages, and left a gap where an empty column had been | Brands by new and vintage, watch policies under About, store hours, columns sized to what is shown, two columns on phones |
| 17 | The hero photo showed a hard edge where it met the green | The fade is drawn over the photo itself |
| 18 | axe: the footer's "New" and "Vintage" labels were too faint | Stronger colour |
| 19 | New advisories in `follow-redirects` (through axios) and `vite` | `npm audit fix` (follow-redirects 1.16.1, vite 8.3.5, no breaking changes) |

## M11 QA (Watch Reborn)

M11 Part 5, run on 19 October 2026 on the `watch-reborn` branch, against freshly seeded separate databases (`watch_strap_m11_check` and `watch_strap_e2e`, both dropped afterwards).

| Check | How | Result |
|---|---|---|
| Automated tests | `npm test` in `backend/` (606 API tests) and `frontend/` (333 component tests), `npm run lint` | Pass |
| Browser journeys | `cd e2e && npm test`: 54 tests, including three new Watch Reborn journeys (a guest filters new watches and pays online for one above the COD limit; two shoppers and one vintage piece, held then sold; operations ship a watch only with its serial number, then staff and customer download the GST invoice), axe on 9 Watch Reborn pages (light and dark) and 390px widths | Pass after fixes 1–2 |
| Lighthouse | `npm run lighthouse`, throttled phone, now with `/reborn`, `/reborn/watches` and a watch page | Pass after fixes 3–5: Watch Reborn 82–84 performance, 100 accessibility, best practices and SEO, layout shift 0 |
| API contract | The Postman collection with newman on fresh data: 262 requests, 269 assertions; examples recorded again (no tokens in them) | Pass |
| Dependencies | `npm audit --omit=dev` in both apps (pdfkit 0.20.2 added in Part 4) | 0 known vulnerabilities |
| Code review | A separate reviewer read every M11 change (watch listings, holds, invoices, offers, stock) | 8 problems, all fixed (6–13) |
| Straps and watches apart | Shop, search, suggestions, Find My Strap, sets, sitemap, compare and offers: no watch in strap lists; strap offers and coupons do not touch watches | Pass |
| Watch Reborn sweep | The part checks of Parts 1–4 run again: admin watches and brands, every listing filter's count against the API (80 options), home, brand pages, compare, Straps/Watches switch, menus, search, footers, watch page with straps that fit, one order for a watch and a strap, COD limit, vintage hold, serials, invoice, returns, settings; 1440px and 390px, light and dark | Pass |

### M11 bugs found and fixed

| # | Problem | Fix | Test |
|---|---|---|---|
| 1 | Ticking a watch filter showed the tick only after the new counts came back | Ticks are read from the address, so they show at once | `e2e/tests/reborn.spec.js` |
| 2 | Screen readers heard "1 watches" next to a filter option | "1 watch" | Browser check |
| 3 | `/reborn` and the watch page jumped while loading (the footer's promises showed, then moved down: layout shift 0.22) | The loading screen fills the window | Lighthouse |
| 4 | On phones the watch photo box shrank until the photo loaded, pushing the details down (layout shift 0.23) | Full width on phones | Lighthouse |
| 5 | "See more" link on the Watch Reborn home (vague link text, SEO 92) | "All best sellers" | Lighthouse |
| 6 | An invoice downloaded before the serial numbers were entered locked them, so the watch order could never ship | A watch order's invoice is ready only once every serial number is in | `sellingRules.test.js` |
| 7 | Anyone could keep every vintage piece "Reserved" with a script | Hold requests are rate limited; a signed-in shopper holds only what is in the cart; three pieces at most per shopper; a hold is renewed only up to twice its length; pieces no longer at checkout are let go | `sellingRules.test.js` |
| 8 | A vintage piece could reach stock 2 through the inventory screen or a return, so two people could buy it | Every stock move keeps a vintage piece at 0 or 1 | `sellingRules.test.js` |
| 9 | Straps-only or watches-only discounts were shared over every line of the invoice, so the GST per line was wrong | Each offer and coupon is shared only over the lines it was for | `sellingRules.test.js` |
| 10 | Two invoice downloads at the same moment could skip an invoice number | The order is claimed first; only the winner takes a number | `sellingRules.test.js` |
| 11 | Cancelling an order with a free gift lowered the gift product's sold count, which was never raised | Gifts are left out | Code review |
| 12 | The courier's tracking update could mark a watch order shipped without serial numbers | It waits for them (the courier's status is still recorded) | `sellingRules.test.js` |
| 13 | A vintage piece taken off sale by hand (repair) showed as "Sold" | "Sold" means a sale | `sellingRules.test.js` |

## M9 QA (shopping extras)

M9 Part 4, run on 12 October 2026 on the `watch-strap-dev` branch, against a freshly seeded separate database (`watch_strap_m9_qa`, dropped afterwards).

| Check | How | Result |
|---|---|---|
| Automated tests | `npm test` in `backend/` (485 API tests) and `frontend/` (246 component tests), `npm run lint` and `npm run build` | Pass |
| API contract | The Postman collection with newman on fresh data: 219 requests, 226 assertions | Pass |
| Dependencies | `npm audit` in both apps | Production dependencies: 0 known vulnerabilities. Dev-only warnings unchanged (C34) |
| Every page | The browser sweep of 61 pages (31 storefront including sets, a missing set, the lug width guide and compare; 8 account including My Watches; 22 admin including Sets) at 1440px, 390px and 360px: 183 page loads, checking overflow, console errors, failed requests, 5xx, leftover skeletons, blank pages and one `h1` | Pass after fix 1 |
| Search suggestions | "presage", "fenix" (finds "fēnix"), "20mm", "cordovan"; arrow key and Enter open the chosen suggestion; with the suggestions API down, Enter still searches the shop | Pass |
| Recently viewed and compare | Third product lists the two before it; the list is cleared on sign-out. A fifth strap to compare is refused; the four picked survive a reload | Pass |
| Strap sets with other offers | Guest adds a set: set saving plus the free gift over ₹4,999 and free delivery. Sign-in moves the cart into the account. Two complete sets with coupon FLAT200 at checkout: ₹10,196 − ₹1,596 (set) − ₹200 (coupon) = ₹8,400, gift line at ₹0, stock down by 2 for each strap, the order page shows "Set: Desk to Weekend" and the coupon, admin Sets counts the order | Pass after fixes 2–4 |
| My Watches | Save a watch from Find My Strap; the product page says "Fits" for it | Pass |
| Back-in-stock | Alert on a sold-out strap, two restocks: exactly one email | Pass |
| Error states | Sets list, a set, the lug width guide, search suggestions, My Watches, back-in-stock alerts and compare with their API failing | Each shows the server message with **Try again**, or carries on without the missing part, after fixes 5–6 |

### M9 bugs found and fixed

| # | Problem | Fix | Test |
|---|---|---|---|
| 1 | The compare page had no `h1` while nothing was picked | "Compare straps" heading on the empty page too | `AlertsAndCompare.test.jsx`, browser sweep |
| 2 | Signing in and loading a page straight away could merge the guest cart twice (quantities doubled): the server merged it, but the browser still had the guest cart stored when the page reloaded | The stored guest cart is cleared before the merge request and put back only if the merge fails | `CartPage.test.jsx`, reproduced and re-checked in the browser |
| 3 | "One lug width for every strap" on a set kept a colour that was sold out in that size, so the set could not be added although other colours were in stock | It keeps the colour when it is in stock in that size, otherwise picks one that is | `Bundles.test.jsx` |
| 4 | In the cart and on orders a set's saving showed only its name, like any offer | Shown as "Set: Desk to Weekend" (customer cart and order pages, admin order page) | `utils.test.js` |
| 5 | With the lug widths unavailable, the lug width guide said "We do not make 19 mm straps yet" for every size | Nothing is said about stock until the sizes we sell have loaded | `LugWidthGuide.test.jsx` |
| 6 | When back-in-stock alerts could not be loaded, the section on the wishlist page silently disappeared | It shows the error with **Try again** | `AlertsAndCompare.test.jsx` |

Still open: the storefront's main JavaScript file is now 600 kB before gzip (174 kB gzipped) with M9's pages (backlog C41), and the dev-only audit warnings (C34). During the QA run the development rate limit (3,000 API requests in 15 minutes) was reached once after several scripted runs in a row; a fresh run was clean.

---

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
