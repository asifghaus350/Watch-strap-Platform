# Backlog

Everything still to build, fix or decide, collected on 7 October 2026 after M7 Part 3. Tick an item (`[x]`) when it is done.

## A. Gaps against the specification (Tier 1/2)

- [x] **A1. Profile page.** Done 2026-10-09: /account/profile with photo upload, name, email (needs the current password), password change, and "Set a password" for mobile-only accounts. Change name, email and avatar, and change the password. The API exists (`PUT /auth/profile`, `PUT /auth/change-password`); only the account screen is missing.
- [x] **A2. Watch pages.** Done 2026-10-09: /watches, /watches/:brand, /:series and /:model with the straps that fit; the menus link here. Brand → series → model pages (for example `/watches/seiko/presage`), each listing the straps that fit. Also good for search engines.
- [x] **A3. Homepage sections.** Done 2026-10-09: "What customers say" and "Newsletter" sections (admin can reorder or hide them). The newsletter admin list and unsubscribe stay in B7. "Reviews summary" (what customers say) and "Newsletter signup", from the specification's homepage order.
- [x] **A4. "Brand guides" in the mega menu** Done 2026-10-09: pages with placement "Brand guides" show in the Watch brands menu; two sample guides in the seed., linking to CMS pages.
- [x] **A5. Images on Cloudinary** Done 2026-10-09: set CLOUDINARY_URL; disk stays the default. Needs one real upload test with a real key. instead of the server's disk (`CLOUDINARY_URL` in the specification).

## B. New features (roadmap)

### M7 Part 4: Community
- [x] **B6. Customer gallery.** Done 2026-10-09: /gallery, share from the gallery page, admin approval. Customers send photos of their strap, an admin approves them, and they appear on a gallery page.
- [x] **B7. Newsletter.** Done 2026-10-09: homepage and footer forms, unsubscribe page with token, admin list. Sending emails is part of D43. Subscribe from the footer and homepage, an unsubscribe link, and a subscriber list for admins.
- [x] **B8. Support requests.** Done 2026-10-09: /contact, My requests with replies, admin inbox. Guests get replies by email or phone (no emails yet). A contact form, "My requests" for customers, and an admin inbox with status and replies.

### M7 Part 5: Wrap-up
- [x] **B9. CSV exports:** Done 2026-10-09 (each download is in the activity log). customers, inventory, newsletter and promotion usage.
- [x] **B10. M7 QA and docs** Done 2026-10-09: see docs/QA_REPORT.md., with new screenshots.

### M8: Account
- [x] B11. Forgot password (reset by email). Done 2026-10-09 (M8 Part 1). Needs SMTP_URL before launch.
- [x] B12. Email verification. Done 2026-10-09 (M8 Part 1): link on sign-up and email change, reminder in My account.
- [x] B13. Log out everywhere (sign-out also revokes the token on the server). Done 2026-10-09 (M8 Part 2).
- [x] B14. Google sign-in. Done 2026-10-09 (M8 Part 2). Needs GOOGLE_CLIENT_ID from Google Cloud Console.
- [x] B15. Mobile OTP sign-in. Done 2026-10-08 (account menu, sign-in box, mobile tab on /login). Still needed before launch: an SMS provider and DLT registration (see D items).

### M9: Shopping
- [x] B16. My Watches: customers save their watches; Find My Strap in one click. Done 2026-10-12 (M9 Part 1), with "does it fit my watches?" on product pages.
- [x] B17. Interactive lug width guide. Done 2026-10-12 (M9 Part 3): /lug-width-guide with a diagram, advice for any measurement, and a ruler set with a bank card; linked from the menu, product pages, sets and Find My Strap.
- [x] B18. Recently viewed. Done 2026-10-12 (M9 Part 1): product page and My account, kept in the browser.
- [x] B19. Back-in-stock alerts. Done 2026-10-12 (M9 Part 2): email once on restock, guests too; waiting counts in admin inventory.
- [x] B20. Compare straps. Done 2026-10-12 (M9 Part 2): up to 4 straps from cards or the product page, /compare table.
- [x] B21. Search suggestions while typing. Done 2026-10-12 (M9 Part 1): watches, lug widths, strap types and straps, with keyboard support.
- [x] B22. Bundles. Done 2026-10-12 (M9 Part 3): strap sets (2 to 4 straps for one price) at /sets, "Save with a set" on product pages, the whole set to the cart in one click, admin Sets screen; priced by the promotion engine (type set).

### M10: Launch
- [ ] B23. Live deployment (domain, HTTPS, MongoDB Atlas). Free plan and steps: `docs/DEPLOYMENT.md` (2026-10-31). Code done 2026-11-05 (M10 Part 4): `render.yaml`, `npm run setup:live` (copies the laptop shop and photos), production start checks, trust proxy, COD notice on watch pages. Left: the accounts, then steps 6 to 11 of the guide.
- [x] B24. PWA (install on a phone). Done 2026-10-13 (M10 Part 1): manifest, icons, service worker (built files cached, API never), offline screen and strip, "Install the app" in the footer.
- [x] B25. Dark mode. Done 2026-10-13 (M10 Part 2): header toggle and footer Theme menu (device, light, dark), no flash on load, admin included.
- [x] B26. Order updates on WhatsApp. Done 2026-10-13 (M10 Part 3): opt-in at checkout and in the profile, placed/shipped/delivered/cancelled/returned templates through the WhatsApp Cloud API, once each, admin log and resend. Needs a WhatsApp Business account and approved templates before launch.
- [x] B27. Strap-on-watch preview. Done 2026-10-13 (M10 Part 2): "On a watch" in the product gallery: colour, material texture and real lug width on a round or Apple Watch case, with case and dial choices. Taken off the product page on 2026-11-04 (real photos show instead); its files were deleted on 2026-11-06.

## C. Fixes and improvements (technical)

- [x] **C28. "Out of stock only" filter** Done 2026-10-09 (also in the inventory CSV). in Admin → Inventory.
- [x] **C29. Promotions:** Done 2026-10-15: total and per-customer limits (with `usedCount`), "Offer" badge on cards for targeted offers, a sold-out gift is dropped instead of failing the order.
  - usage limits (total and per customer);
  - an offer badge on shop product cards;
  - when the gift sells out during checkout, drop the gift instead of failing the order.
- [x] **C30. Admin order page:** Done 2026-10-15: "Items (2 units + free gift)", gift listed last. "Items (3 units)" counts the free gift; show the gift separately.
- [x] **C31. Database uniqueness.** Done 2026-10-14: case-insensitive unique name indexes (also materials and colours), a partial unique index for the default address, optimistic locking for carts, conditional wishlist updates, and `db:sync-indexes` repairs old data first. These rules were checked only in code, so two simultaneous requests could create duplicates:
  - product, category and collection names;
  - one default address;
  - one cart line per variant;
  - no duplicate wishlist entries.
- [x] **C32. Indexes:** Done 2026-10-14: 4 unused indexes removed; stock, customers and coupons lists indexed; order-number search uses the unique index.
  - remove the 4 unused indexes (see the end of `docs/DATABASE.md`);
  - add indexes for low stock, the user and coupon lists, and order search.
- [x] **C33. Small data fixes:** Done 2026-10-15: order number taken before the transaction, `LugWidth.unit` enum, counters and activity log expire (30 days, 1 year); decided that a returned order keeps its coupon use.
  - On a replica set, a failed order can reuse its order number.
  - `LugWidth.unit` has no enum in the schema.
  - Counter documents grow every day, and the activity log has no retention.
  - **Decision:** should a returned order give its coupon use back?
- [x] **C34. Dev dependency audit:** Done 2026-10-15: nodemon replaced by `node --watch`; jest's js-yaml overridden to 4 (no sprintf-js). `npm audit`: 0 in both apps. `braces` and `sprintf-js` inside jest and nodemon (dev only; the fix needs major upgrades).
- [x] **C35. Rate limits in Redis** Done 2026-10-16: with `REDIS_URL`, every limiter counts in Redis (one Lua call per hit); while Redis is down each server counts in memory again. Guest checkout and Track order got their own limiter. Tested with a stand-in Redis only. once the app runs on more than one server.
- [x] **C36. Image processing:** Done 2026-10-14: every upload is turned upright, stripped of metadata, scaled to 1600 px (avatars 512) and saved as WebP with a 480 px thumbnail, used by cards, carts and tables. resize, thumbnails and compression on upload.
- [x] **C37. CMS:** Done 2026-10-15: meta description, link-preview tags and JSON-LD (products, posts, FAQ), sitemap.xml and robots.txt, scheduled posts, images in page and post text.
  - SEO meta (description, share image);
  - `sitemap.xml` and `robots.txt`;
  - scheduled blog posts;
  - images inside the text.
- [x] **C41. Smaller storefront bundle:** Done 2026-10-13 (M10 Part 1): main file 130 kB + libraries 319 kB in their own cached file (was 600 kB in one). The main JavaScript file was 600 kB (174 kB gzipped) after M9; load rarely used pages (account, content, community) lazily like the admin panel.
- [x] **C38. Testing:** Done 2026-10-16: `e2e/` (Playwright journeys, phone widths, axe audit with every serious finding fixed, Lighthouse on the build) and GitHub Actions CI for the API, the storefront and the browser tests.
  - move the browser (Playwright) journeys into the repo and run them in GitHub CI;
  - run an accessibility audit (axe) and a performance check (Lighthouse).
- [x] **C39. Search:** Done 2026-10-16: every word in any order at word starts, plurals, typo correction ("Did you mean") in the shop and the search box, ranking by where words matched then by sales. Atlas Search stays an option past ~50,000 products. regex today; Atlas Search or proper ranking for a large catalogue.
- [x] **C40. Header shortcuts with labels** Done 2026-10-15: Track order, Wishlist, Account (first name when signed in) and Cart with a label under each icon from tablet width; phones keep the icons, with Track order and Wishlist in the menu. (Account, Wishlist, Cart, Track order under the icons.)

- [x] **Return requests and closing an account (customer items 6 and 7).** Done 2026-10-26: customers ask to return items of a delivered order inside the return windows (reason, details, photos), withdraw while undecided; staff approve, reject or complete (stock back, refund: whole order or a share, through Razorpay or by hand), dashboard rows and the Returns screen; reports count refunds. Customers close their own account from the profile (password or a recent sign-in): personal details deleted, orders and invoices kept. The GST credit note followed in E51.

## D. Before going live (mostly not code)

- [ ] D40. Real product photos and verified lug widths and data (today: placeholders). (2026-11-11: photos are in; the demo line "Demo product created by the seed script" is replaced by real descriptions with `npm run db:migrate`. Left: check each strap's and watch's specs, and replace the watches' "(demo manufacturer address)" with the real manufacturer or importer address and the vintage "authenticated by" with the real watchmaker, in the admin.)
- [ ] D41. Real shipping, returns, privacy and terms text, reviewed by someone qualified. (2026-10-20: the demo texts now cover watches, the COD limit and a Warranty page, with numbers filled from Settings; `npm run db:migrate` adds them to a database without wiping it. The review is still to do.)
- [ ] D42. A real payment gateway (Razorpay). (2026-10-20: code done and tested against a mocked API: checkout, signature and payment check, capture, webhook, refunds on cancel or return. Left: Razorpay account and KYC, test keys in `.env`, one real test payment and refund, then live keys.)
- [x] D43. Courier integration and order emails and SMS. Done 2026-10-15: every order update emailed (accounts and guests), SMS through MSG91 when set up, courier and tracking number on orders (typed in or booked with Shiprocket), "Track your parcel" for customers, courier webhook moves orders to shipped and delivered. Needs real Shiprocket and MSG91 accounts to go live.
- [x] D44. Guest checkout. Done 2026-10-15: checkout without an account (email + address), order link kept in the browser for 30 days (pay online, cancel), public Track order page by order number and email or mobile, guests apart in the admin, per-customer limits by email.
- [x] D45. Staff roles. Done 2026-10-15: `operations` (orders and shipping, catalogue, watches, sets, stock) and `support` (orders and cancelling, customers, reviews, inbox, gallery) next to `admin`; the panel shows each role its screens, the API checks every route (`constants/permissions.js`), demo staff in the seed.
- [ ] D46. SMS provider for mobile OTP sign-in. (2026-10-20: code done: MSG91 flow template `MSG91_TEMPLATE_OTP`. Left: MSG91 account, DLT sender ID and template registration, then one real sign-in.)
- [ ] D47. Email service (SMTP). Set `SMTP_URL` so order updates, password and verification links, team alerts (new orders, low stock, return requests), return updates and the account-closed note really go out. Without it, development only prints them and production sends nothing.
- [ ] D48. Shiprocket and WhatsApp Business accounts (optional). Code done (D43, B26). Left: the accounts, the Shiprocket webhook token and approved WhatsApp templates, then one real parcel and one real message.
- [ ] D49. Partial return refund when an offer no longer applies (2026-11-19). Today `return.service` `suggestedRefund` shares the order's discounts by value, so on a "Buy 2 straps, 20% off the second" order (Rs 1,399 + Rs 1,199, Rs 239 off, paid Rs 2,359) returning one strap suggests Rs 1,089. The kept strap no longer earns the offer, so the fair refund is paid minus the kept items priced again without it: Rs 2,359 - Rs 1,399 = Rs 960. Fix: re-price the kept lines through the promotion engine (and coupon minimum) and suggest `paid - keptPrice`, never below 0; keep the admin's editable refund box. Until then, staff correct the amount by hand.
- [ ] D50. Lighthouse performance minimum is 60 on CI for now (2026-11-19). Speed up the first (LCP) image on the shop, product, Watch Reborn and watch pages (fetchpriority high, no lazy loading for the first images, right sizes), then put the minimum in `e2e/lighthouse.mjs` back to 70.

## E. Later (noted 2026-10-26, to do after the current work)

Code (Claude can build these):
- [x] E49. **Buy again.** Done 2026-10-26: on the order page (delivered, cancelled or returned orders) rather than the list, whose rows are links. A button on an order (My orders and the order page) that puts its items back in the cart in one click; items out of stock or switched off are skipped and named, and vintage pieces are left out.
- [x] E50. **Cart reminder email.** Done 2026-10-26: also a switch in the profile. A signed-in customer who leaves items in the cart gets one reminder after some hours; on/off and the number of hours in Store settings, an unsubscribe link.
- [x] E51. **GST credit note for partial returns.** Done 2026-10-26: for every completed return with a refund (whole or partial), customer and staff download. A return that takes back only some items refunds the money but makes no credit note against the invoice yet.

- [x] E52. **Credit note for an order marked returned on its own page.** Done 2026-10-27: the return is recorded as a completed request and gets its credit note.
- [x] E53. **The owner closes a customer's account on request.** Done 2026-10-27: "Close account" on the admin customer page (privacy requests by phone or email).

Asif's (accounts, data and paperwork): B23 live deployment (then M10 Part 4 launch QA), D40 photos and data, D41 policy texts review, D42 Razorpay, D46 MSG91, D47 SMTP, D48 Shiprocket and WhatsApp.

Suggested order: A1 and C28 first (small and quick), then M7 Part 4.
