# M11: Watch Reborn (selling watches)

Status: **done** (19 October 2026), built on the `watch-reborn` branch. Written 2026-10-17. Work through it part by part ("M11 PART N START KRO"), and tick the checklist at the end as parts are done.

## 1. Goal

Sell wrist watches inside the existing store, in a section of their own called **Watch Reborn**:

- **New**: brand-new watches from five brands the store is an **authorised dealer** for, with the brand's official warranty.
- **Vintage**: pre-owned watches, one piece each, with an honest condition report.

The strap shop stays as it is: `/shop`, Find My Strap, strap search and strap offers show **straps only**. One cart, one account, one checkout and one admin panel serve both.

The link between the two is the store's strength: every watch knows its lug width and watch model, so its page shows **straps that fit it**, and a strap's page can show the watches it fits.

## 2. Decisions taken

| Question | Decision |
|---|---|
| Separate website? | No. A section of this site, same backend and admin |
| Section name | **Watch Reborn**, at `/reborn`, with **New** and **Vintage** inside it ("Vintage" keeps that name) |
| Brands (new watches) | Titan, Fastrack, Sonata, Casio, Timex. Admins can add more |
| Authorised dealer | Yes. New watches show "Authorised dealer · Official brand warranty" |
| Price range | New ₹1,000 to ₹50,000; vintage ₹3,000 to ₹1,00,000 (from the reference sites) |
| Cash on delivery | Up to ₹15,000 per order; above that, online payment only |
| Branding | Our own design. The reference sites give ideas for layout and content only: no logos, photos, text or colours are copied |

## 3. Rules confirmed by Asif (2026-10-20; GST still to confirm with a CA)

| Question | Default in this plan |
|---|---|
| Return window, new watches | 7 days, unused, with tags, box and warranty card |
| Return window, vintage | 48 hours, only if not as described |
| Do strap promotions and coupons apply to watches? | No. Offers and coupons get "applies to: straps / watches / both", existing ones stay "straps" |
| GST rate and HSN codes | Set in Store settings (watches HSN 9102, straps 9113); confirm the rates with a CA before launch |
| Vintage hold time at checkout | 15 minutes |
| Social-proof line ("12 people bought this week") | Shown only from real orders, and only when the count is 5 or more |

## 4. What we take from the reference sites

Ideas only (layout and the information shown), built in our own design.

**Listing page**
- Filters on the left, each value with its count (Titan 120). Filters: Brand, Price, Gender, Occasion, Strap material, Strap colour, Discount, Function, Collection, Dial colour, Dial shape, Dial size, Movement, Display type. On phones they open in the existing filter drawer.
- Card: rating and review count, "Brand | Men's Watch", name, price, MRP struck through, "% off", and at most one badge (Best Seller, Trending, New, Only 1 left).
- Promotional tiles inside the grid (two columns wide), managed by admins.
- Compare (already built for straps).
- Sort: Featured, Newest, Price, Best selling, Top rated, Discount.

**Product page**
- Thumbnails on the left, large image with zoom; wishlist, compare and share buttons.
- "Trending | Titan", name, reference number (e.g. NU2656WM01), gender.
- Price, MRP, "% off", "Inclusive of all taxes".
- Dial colour swatches (each colour is a variant with its own stock).
- **Add to cart** and **Buy now**.
- **Check delivery** by PIN code: "Dispatch by Mon 19 Oct · delivered in 3 to 5 days".
- Specifications table, warranty, "Authorised dealer".
- **Straps that fit this watch** (from its lug width and watch model).
- "Recommended for you" and "Customers also bought" carousels.

**Not taken**: voice search, coins and cashback, the "talk to an expert" video bubble, and "3D try on" (our SVG strap preview stays for straps). Invented social proof is never shown.

## 5. Information architecture

| Address | Page |
|---|---|
| `/reborn` | Watch Reborn home: hero, New and Vintage entry tiles, brand tiles, new arrivals, vintage picks, promotional tiles |
| `/reborn/watches` | All watches (new and vintage together), brand tiles with counts on top, every filter including Type; the main menu has one "All watches" dropdown (all, new, vintage, Watch Reborn home, brands) (added 2026-10-19) |
| `/reborn/new` | New watches listing with filters (`?brand=titan&gender=women&movement=automatic...`) |
| `/reborn/vintage` | Vintage listing with its own filters (decade, condition, box and papers) |
| `/reborn/brand/:brand` | One brand's watches (a filtered listing with the brand's banner and text) |
| `/reborn/watch/:slug` | Watch page (new or vintage) |

- The header has two tabs, **Straps** and **Watches** (one site). Each section has its own menu, search and main button: straps get Strap type, Smartwatch, Straps by watch, Lug width, Material, Colour, Sale and Find my strap; watches get All watches, New, Vintage, Brands, Men, Women, Automatic, Under ₹5,000 and Compare. Shared pages (cart, checkout, account) keep the last section. The mobile menu has the same switch (decided 2026-10-19).
- The existing `/watches/...` pages (straps that fit a watch model) are unchanged; they are a strap-finding tool, not the watch shop.
- Cart, checkout, orders, account, wishlist, compare and Track order are shared.

## 6. Data model

Watches reuse `Product` and `ProductVariant`, so the cart, checkout, stock ledger, orders, reviews, wishlist, back-in-stock alerts and reports work for them without new plumbing.

### Product (additions)

| Field | Notes |
|---|---|
| `kind` | `strap` (default, every existing product) or `watch` |
| `condition` | `new` or `vintage` (watches only) |
| `watch` | Subdocument, watches only (below) |

### `product.watch` (new and vintage)

| Field | Values |
|---|---|
| `brandId` | Ref to a new `WatchMaker` list (Titan, Fastrack, Sonata, Casio, Timex), separate from the strap finder's `WatchBrand` so that vintage makers can be added freely; may point to the finder's brand |
| `watchModelId` | Optional ref to the finder's `WatchModel`, for exact "straps that fit" |
| `referenceNumber` | Brand reference, e.g. `NU2656WM01` |
| `gender` | men, women, unisex |
| `occasion` | casual, formal, party, sports, wedding (several) |
| `collection` | Brand collection name, e.g. Karishma, Raga, Edifice |
| `movement` | quartz, automatic, hand-wound, solar, kinetic, smart |
| `displayType` | analog, digital, analog-digital |
| `functions` | date, day-date, chronograph, multifunction, moon phase, GMT, alarm, smart features (several) |
| `caseSizeMm`, `caseThicknessMm` | Numbers; "Dial size" filter uses ranges (under 32, 32 to 38, 38 to 42, over 42) |
| `dialShape` | round, square, rectangle, tonneau, oval |
| `caseMaterial`, `glass` | stainless steel, brass, titanium, resin…; mineral, sapphire, acrylic |
| `strapMaterial`, `strapColour` | leather, metal, silicone, nylon, ceramic… |
| `lugWidthId` | Ref to `LugWidth`: drives "straps that fit" |
| `waterResistanceM` | 30, 50, 100, 200… |
| `warrantyMonths` | New watches: brand warranty; vintage: our own (e.g. 6 months on movement) |
| `countryOfOrigin` | Required by the e-commerce rules |
| `manufacturer` | Name and address (Legal Metrology), new watches |

### `product.watch.vintage` (vintage only)

| Field | Notes |
|---|---|
| `year` or `decade` | e.g. 1978, or "1970s" when unsure |
| `grade` | Mint, Excellent, Very good, Good, Fair, each with a fixed definition shown on the page |
| `conditionReport` | Free text in the light format: case, dial, hands, crystal, crown, bracelet |
| `flawPhotos` | Close-ups of every mark, with captions |
| `boxAndPapers` | none, box only, papers only, box and papers |
| `serviceHistory` | Last service date and who did it |
| `accuracy` | e.g. "+8 s/day, measured 12 Oct 2026" |
| `originalParts` | Which parts are original, which replaced |
| `authenticatedBy`, `certificateNumber` | Who checked it, and the store's certificate number |

### Variants

- New watches: one variant per dial colour (`colorId` as today, the swatch), each with SKU, price, MRP (`compareAtPrice`), stock.
- Vintage: exactly one variant, stock 1. Once sold it shows "Sold" for 30 days (good for trust and SEO), then disappears from listings.
- Variant validation: watch variants do not need a strap `lugWidthId` (the product carries it).

### New collections

| Model | Purpose |
|---|---|
| `WatchMaker` | Brand list for the watch shop: name, slug, logo (with permission), banner, description, `authorised` flag, sort order |
| `PromoTile` | Promotional tiles in listings: image, title, text, link, placement (`reborn-home`, `reborn-new`, `reborn-vintage`), position, dates, on/off |
| `Reservation` | Vintage hold during checkout: variant, user or guest key, expires at (TTL index), unique per variant |
| `Invoice` | GST invoice per order: number (per financial year), lines with HSN and tax, PDF stored or rendered on demand |

### Order (additions)

- `items[].kind` (strap or watch) and `items[].serialNumber` (entered by staff before shipping a watch).
- `invoiceNumber`.

## 7. Business rules

1. **Separation.** Every strap query (shop, search, suggestions, Find My Strap, sitemap strap pages, strap offers) filters `kind: "strap"`; every Watch Reborn query filters `kind: "watch"`. A test covers each existing listing so no watch leaks into the strap shop.
2. **COD limit.** Orders above ₹15,000 (a store setting) cannot use COD; checkout explains why and offers online payment. Needs Razorpay live (D42) for real money; until then the mock gateway.
3. **Vintage hold.** Starting checkout with a vintage watch reserves it for 15 minutes; others see "Reserved, someone is checking out" and "Notify me" if it comes back. The hold ends at order, expiry or removal.
4. **Serial numbers.** Marking an order with watches as shipped requires each watch's serial number; it is printed on the invoice and kept for warranty claims.
5. **Invoice.** Every order gets a GST invoice PDF (seller name, address and GSTIN, invoice number, HSN, taxable value and tax per line); customers download it from the order page, staff from the admin. Settings hold GSTIN, address and rates.
6. **Warranty.** New watches show "Official brand warranty, N months" and "Authorised dealer"; the invoice is the proof. Vintage shows the store's own warranty terms.
7. **Returns.** Per kind (section 3 defaults); the order page shows the deadline and a "Request a return" that opens a support request.
8. **Offers.** Promotions and coupons get `appliesTo` (straps, watches, both); existing ones become `straps`.
9. **Honest claims.** "N bought this week" from real orders (5 or more), "Only N left" from real stock, "Best seller" from sales, MRP from the brand's price list. No invented numbers.
10. **Legal page content** for watches (e-commerce rules): seller details, country of origin, MRP inclusive of taxes, manufacturer details, return policy and grievance officer on every watch page or linked from it.

## 8. Admin

- **Watch Reborn → Watches**: list with kind and condition filters; editor with all fields of section 6, dial-colour variants, photos (WebP processing as today), vintage report and flaw photos, "straps that fit" preview.
- **Watch Reborn → Makers**: brands, logos, banners, authorised flag.
- **Watch Reborn → Promo tiles**.
- **Orders**: serial number entry on shipping, invoice download, vintage hold shown on the item.
- **Store settings**: COD limit, hold minutes, GSTIN, invoice address, HSN and tax per kind, return windows.
- Staff roles: watches belong to the **catalog** area (operations), orders as today.

## 9. API (new or changed)

| Route | Notes |
|---|---|
| `GET /api/reborn/watches` | Listing: filters of section 4, sort, pagination, `meta.facets` with counts per filter value |
| `GET /api/reborn/watches/:slug` | Watch page: variants, specs, vintage report, straps that fit, recommendations |
| `GET /api/reborn/home` | Landing data: makers, new arrivals, vintage picks, tiles |
| `GET /api/delivery/estimate?pin=` | Dispatch date and delivery days; from rules (metro PIN prefixes faster) until Shiprocket's serviceability API is set up |
| `POST /api/checkout/hold` · `DELETE` | Vintage reservation |
| `GET /api/orders/:id/invoice` | Invoice PDF (owner, guest link or staff) |
| Admin CRUD | `/api/watch-makers`, `/api/promo-tiles`, watch fields on `/api/products` |
| Changed | Product search, shop listing, suggestions, finder, sitemap, promotions and coupons respect `kind` |

## 10. Demo data (seed)

- 5 makers; about 30 new watches (6 per brand, men, women and unisex, several dial colours), 8 vintage pieces (mixed makers and decades, every grade), 4 promo tiles.
- Images: our own generated renders (no brand photos) until real ones are supplied (D40 for watches).
- Prices inside the decided ranges, with some MRP discounts, so every filter and badge has data.

## 11. Parts

### Part 1: Data and admin
Models and validation of section 6, `kind` separation in every strap query (with tests), `WatchMaker`, watch editor and makers screen in the admin, seed data. (The settings fields of section 8 moved to Part 4, where they are used.)
**Done when** an admin can add a new and a vintage watch with all fields, and no watch appears anywhere in the strap shop.

### Part 2: Watch Reborn listings
`/reborn`, `/reborn/new`, `/reborn/vintage`, brand pages; filters with counts, sort, cards, badges, promo tiles, compare; header and mobile menu; phone layout.
**Done when** every filter narrows the list with correct counts at desktop and 390px, and the axe audit passes.

### Part 3: Watch page
Gallery and zoom, swatches, price block, Buy now, PIN delivery check, specifications, warranty, vintage condition report, straps that fit, the two carousels, reviews, SEO (Product JSON-LD with brand and offers).
**Done when** a customer can go from a watch to a fitting strap and buy both in one order.

### Part 4: Selling rules
COD limit, vintage hold, serial numbers, GST invoice PDF, per-kind returns, `appliesTo` for offers and coupons, order emails mention warranty and invoice.
**Done when** an order above the limit cannot use COD, two buyers cannot buy one vintage piece, and the invoice PDF is correct.

### Part 5: QA and docs
Full sweep of Watch Reborn and the strap shop (nothing broke), e2e journeys (find, filter, buy new; buy vintage; ship with serial; download invoice), axe and Lighthouse on the new pages, README, API.md, DATABASE.md, Postman, QA report.

## 12. Before launch (not code)

- Dealer certificates for the five brands, and written permission to use their logos and product images.
- Real photos and data for every watch; for vintage, real photos of the actual piece and its flaws.
- GSTIN, HSN and tax rates confirmed by a CA; invoice details.
- Shipping insurance for expensive parcels (Shiprocket offers it).
- Razorpay live (D42), since most watches will be prepaid above the COD limit.
- Return and warranty policy pages for watches, reviewed.

## 13. Risks

| Risk | Answer |
|---|---|
| Watches leak into strap listings, offers or search | `kind` filter in one shared helper, and a test per listing |
| Two people buy the same vintage piece | Reservation with a unique index, and stock 1 taken atomically at checkout (as today) |
| Brand objects to images or logo use | Use only what the dealer agreement allows |
| Expensive COD orders refused at the door | COD limit, prepaid above it |
| Social proof seen as misleading | Real numbers only, with thresholds |

## 14. Checklist

- [x] Part 1: Data and admin (2026-10-19). Notes for later parts: `PromoTile`, `Reservation` and `Invoice` come with Parts 2 and 4; a sold vintage piece (stock 0, threshold 0) still shows in the low-stock lists, to exclude in Part 4.
- [x] Part 2: Watch Reborn listings (2026-10-19). Filters and counts are worked out in memory (see DATABASE.md); the watch page links (`/reborn/watch/:slug`) open in Part 3. Brand pages show new and vintage together with a Type filter.
- [x] Part 3: Watch page (2026-10-19). Delivery dates come from rules (`delivery.service.js`) until a courier serviceability API is connected. Strap promotions still apply to watches until Part 4.
- [x] Part 4: Selling rules (2026-10-19). Invoices are issued on first download once confirmed; vintage uses the watch HSN and rate (ask the CA whether the margin scheme for second-hand goods applies). Razorpay live (D42) is still needed for real online payment above the COD limit.
- [x] Part 5: QA and docs (2026-10-19). 13 bugs fixed (see the M11 QA in docs/QA_REPORT.md). M11 is complete; merge `watch-reborn` into `main` with a PR.
