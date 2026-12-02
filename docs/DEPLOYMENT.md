# Going live: free deployment guide

This guide puts Watch Strap Co. on the internet **without spending money**, using free plans only. Follow it from top to bottom.

- Written: 2026-10-31, for M10 Part 4 (B23 in `docs/BACKLOG.md`). Updated 2026-11-05 with what M10 Part 4 added: `render.yaml`, `npm run setup:live`, production start checks and the COD notice on watch pages.
- Free plans change often. Before you sign up, check the current limits on each site.

---

## 1. The big picture

The site has three parts that run in three places:

```
 Customer's browser
        │
        ▼
 ┌──────────────────────┐   /api/...   ┌──────────────────────┐        ┌──────────────────────┐
 │  Storefront + admin  │ ───────────▶ │  API (Node/Express)  │ ─────▶ │  Database (MongoDB)  │
 │  frontend/ (React)   │              │  backend/            │        │  MongoDB Atlas       │
 │  Render static site  │              │  Render web service  │        └──────────────────────┘
 └──────────────────────┘              └──────────┬───────────┘
                                                  │
                         ┌────────────────────────┼─────────────────────────┐
                         ▼                        ▼                         ▼
                 Photos: Cloudinary      Emails: Brevo (SMTP)     Keep-awake ping: UptimeRobot
```

- **Storefront** (`frontend/`): built once into plain files (`npm run build` → `dist/`) and served from a CDN.
- **API** (`backend/`): a Node server that is always running and talks to the database.
- **Database**: MongoDB in the cloud. Your local database (`watch_strap_platform`) stays on your laptop and is never touched.

---

## 2. What to use (all free)

| Part | Service | Free plan (check before signing up) | Why this one |
|---|---|---|---|
| Database | **MongoDB Atlas**, M0 cluster, region **Mumbai (AWS ap-south-1)** | 512 MB storage | It is a replica set, so our `runAtomic` uses real transactions |
| API | **Render**, web service | 750 hours a month (enough for one service all month); sleeps after 15 minutes without visits | Deploys from GitHub on every push to `main` |
| Storefront | **Render**, static site | Free, with a CDN and HTTPS | Same account as the API; can forward `/sitemap.xml` and `/robots.txt` |
| Photos | **Cloudinary** | Monthly credits, enough for a new shop | Render's disk is wiped on every deploy and restart |
| Email | **Brevo** (SMTP), or Gmail with an app password | Brevo about 300 emails a day; Gmail about 500 | Order, delivery, password and verification emails |
| Keep awake | **UptimeRobot** | 50 monitors, every 5 minutes | Stops the free API from sleeping |
| Domain | Render's free address (`watch-strap.onrender.com`) | Free | Buy a `.in` domain later (about ₹500–800 a year) |
| Redis | Not needed | — | Rate limits fall back to memory with one server |

**Why not Vercel for the storefront?** Its free Hobby plan is for personal, non-commercial use, and a shop is commercial. Render's static site (or Netlify / Cloudflare Pages) is fine.

---

## 3. What a free launch cannot do (know this first)

1. **First visit after a quiet spell is slow.** A sleeping Render API needs 30–50 seconds to wake. UptimeRobot (step 10) pings it every 5 minutes so it stays awake.
2. **Only cash on delivery** until Razorpay is set up (D42). Without Razorpay keys, production hides online payment. A watch above the COD limit says on its page that online payment is coming soon, with a link to the contact page, instead of the Add to cart and Buy now buttons. Razorpay has no joining fee (about 2% per payment), but needs KYC: PAN and a bank account.
3. **No automatic database backups** on Atlas M0. Take a manual backup every week (section 9).
4. **Email limits.** Brevo sends about 300 a day. Emails sent from a Gmail address through Brevo may land in spam. A domain of your own fixes this later.
5. **No SMS sign-in codes, Shiprocket or WhatsApp** at first (D46, D48). Delivery is manual: courier name and tracking number on the admin order page.

---

## 4. What the code already does for going live

Built in M10 Part 4 (2026-11-05):

| What | Where | What it does |
|---|---|---|
| Render Blueprint | `render.yaml` (repository root) | Creates the API (`watch-strap-api`, Singapore, free) and the storefront (`watch-strap`, static) in one go, with the build and start commands, the health check, `/sitemap.xml` and `/robots.txt` forwarding, the `/*` → `/index.html` rewrite and the `/sw.js` header. Deploys a push to `main` only after GitHub CI passes. |
| Live setup | `npm run setup:live` (`backend/scripts/setupLive.js`, `backend/seed/liveSetup.js`) | Copies **your laptop's shop** into an **empty** live database: categories, materials, colours, lug widths, the Find My Strap watch list, watch brands, every product with its colours, sizes and stock, promo tiles, strap sets, offers, coupons, pages, blog, FAQ and store settings. Uploads every laptop photo to Cloudinary on the way. **Not** copied: accounts, orders, carts, reviews, subscribers or any other customer or demo record; ratings, sold counts and offer use counts start at 0. Makes your owner account. Stops if the live database has any data. |
| Production start checks | `backend/src/config/env.js` | With `NODE_ENV=production`, the API refuses to start without `CLOUDINARY_URL`, a real `CLIENT_URL` (not localhost) and a `JWT_SECRET` of 32+ characters, and says which one is wrong. |
| Real visitor addresses | `trust proxy` in `backend/src/app.js` | Behind Render's proxy, rate limits count each visitor, not the proxy. One hop by default in production; `TRUST_PROXY` changes it. |
| COD notice on watch pages | `RebornWatchPage.jsx`, `frontend/src/utils/payment.js` | While online payment is off, a watch above the COD limit says "online payment is coming soon" with a contact link, instead of failing at checkout. |
| Light health check | `GET /api/health` | No database query (UptimeRobot calls it every 5 minutes); answers 503 when the database connection is down, so UptimeRobot emails you. |
| Background jobs after a wake-up | `backend/src/server.js` | Cart reminders run at start and every 15 minutes; a newsletter that was sending carries on. |

Also before going live:

- Merge `watch-strap-dev` into `main` with a GitHub PR. **Do not click "Delete branch".** Render deploys from `main`.
- All tests green: `cd backend && npm test`, `cd frontend && npm test && npm run lint`, and CI on GitHub.

---

## 5. Step by step

Keep a private note (not in Git) of every password and key you create. Never commit a `.env` file.

### Step 1: Create the accounts

Create these, logging in with GitHub where offered:

1. MongoDB Atlas: https://www.mongodb.com/cloud/atlas
2. Render: https://render.com
3. Cloudinary: https://cloudinary.com
4. Brevo: https://www.brevo.com (or turn on 2-step verification in Gmail for an app password)
5. UptimeRobot: https://uptimerobot.com

### Step 2: Database (MongoDB Atlas)

1. **Create** → **M0 Free** → provider AWS, region **Mumbai (ap-south-1)** → name `watch-strap`.
2. **Database Access** → **Add new database user** → username `watchstrap_app`, with a long generated password. Role: *Read and write to any database*.
3. **Network Access** → **Add IP address** → `0.0.0.0/0` (allow from anywhere). Render's free plan has no fixed IP, so this is needed; the password protects the database.
4. **Connect** → **Drivers** → copy the connection string and add the database name before `?`:
   ```
   mongodb+srv://watchstrap_app:<password>@watch-strap.xxxxx.mongodb.net/watch_strap_live?retryWrites=true&w=majority
   ```
   This is `MONGODB_URI`. If the password has `@`, `:` or `/`, write it URL-encoded (`@` → `%40`).

### Step 3: Photos (Cloudinary)

1. Dashboard → copy the **API environment variable**. It looks like `cloudinary://<api_key>:<api_secret>@<cloud_name>`.
2. This is `CLOUDINARY_URL`. Uploads then go to the folder `watch-strap` (change it with `CLOUDINARY_FOLDER`).

The photos on your laptop (`backend/uploads/`) go to Cloudinary in step 9 (`npm run setup:live`); you do not upload them again.

### Step 4: Email (Brevo)

Render's free plan blocks the usual email ports (25, 465 and 587), so Gmail times out there ("Connection timeout" in the order's Customer updates). Use Brevo on port **2525**, which Render does not block.

**Brevo:**
1. **Senders & IP** → add and verify the sender email (for example your Gmail).
2. **SMTP & API** → **SMTP** → create an SMTP key. Note the login (looks like `xxxx@smtp-brevo.com`).
3. `SMTP_URL`:
   ```
   smtp://<login>:<smtp-key>@smtp-relay.brevo.com:2525
   ```
   Write the login with `@` as `%40`.

**Or SMTP2GO** (free, 1,000 emails a month), also on port 2525: verify the sender under **Sending → Verified Senders**, add an SMTP user under **Sending → SMTP Users**, then `SMTP_URL=smtp://<user>:<password>@mail.smtp2go.com:2525`.

**Gmail** works only on a paid Render plan (or another host that allows port 465):
1. Google account → Security → 2-step verification on → **App passwords** → create one.
2. `SMTP_URL`:
   ```
   smtps://yourname%40gmail.com:<16-letter-app-password>@smtp.gmail.com:465
   ```

Then set `EMAIL_FROM`, for example `Watch Strap Co. <yourname@gmail.com>`. It must be the verified sender.

### Step 5: Secrets

Nothing to do: Render makes `JWT_SECRET` for you in step 6 (`generateValue` in `render.yaml`). Only if you ever set it by hand, make a strong one on your laptop:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Keep it safe and **never change it later**. Changing it signs everyone out and breaks staff two-step sign-in, because its secrets are encrypted with this key.

### Step 6: Both services on Render (Blueprint)

1. Merge `watch-strap-dev` into `main` first (Render deploys `main`).
2. Render → **New** → **Blueprint** → connect the GitHub repository. Render reads `render.yaml` and shows two services: `watch-strap-api` and `watch-strap`.
3. It asks for the values marked `sync: false`:

| Variable | Value |
|---|---|
| `MONGODB_URI` | from step 2 |
| `CLOUDINARY_URL` | from step 3 |
| `SMTP_URL`, `EMAIL_FROM` | from step 4 |
| `CLIENT_URL` | `https://watch-strap.onrender.com` (the storefront's address; check it in step 7) |
| `APP_URL` | same as `CLIENT_URL` (used in emailed links) |

`JWT_SECRET` is made by Render itself (a long random value). **Never change it later**: that signs everyone out and breaks staff two-step sign-in. `NODE_ENV`, `NODE_VERSION` and `VITE_API_BASE_URL` are already in the file.

4. **Apply**. Both services build (5 to 10 minutes the first time).
5. Open `https://watch-strap-api.onrender.com/api/health`. It should answer "Watch Strap API is healthy" with `"database": "up"`.

If the API log says **"Not ready for production"**, it names what is missing; add it under the service's **Environment** and it redeploys.

Leave out for now (add later): `RAZORPAY_*`, `GOOGLE_CLIENT_ID`, `SMS_PROVIDER` / `MSG91_*`, `SHIPROCKET_*`, `WHATSAPP_*`, `REDIS_URL`. The full list is in the README under "Environment variables".

### Step 7: Check the addresses

Render normally gives the services `https://watch-strap-api.onrender.com` and `https://watch-strap.onrender.com`. If a name was taken, Render adds letters (for example `watch-strap-api-x1y2.onrender.com`). Then:

1. In `render.yaml`, change the API address in `VITE_API_BASE_URL` and in the `/sitemap.xml` and `/robots.txt` rewrites; commit and merge to `main`.
2. Set `CLIENT_URL` and `APP_URL` on the API to the storefront's real address.

`VITE_API_BASE_URL` is read **at build time**: after changing it, the storefront must build again (a push does that).

If Render does not accept a full address as a rewrite, change those two rules to **Redirect** in the dashboard; Google follows it.

### Step 8: Open the storefront

Open the storefront address. The page loads, but shows no products until step 9. If the browser console says CORS, `CLIENT_URL` does not match the address exactly (no `/` at the end).

### Step 9: Copy your shop and make your account

On your laptop, with your local MongoDB running and `backend/uploads/` holding your photos:

1. Take a copy of `backend/uploads/` first (a pen drive or Google Drive).
2. Open a **new** PowerShell terminal and give the live addresses **only to this one command**:
   ```powershell
   cd backend
   $env:LIVE_MONGODB_URI="<Atlas string from step 2>"; $env:LIVE_CLOUDINARY_URL="<Cloudinary from step 3>"; npm run setup:live
   ```
3. It shows *From* (your laptop's database) and *To* (Atlas), then asks for your name, email and a password (10 or more characters) for the owner account, and the live database name to confirm.
4. It uploads every photo to Cloudinary **before** writing anything, then copies the shop. At the end it lists:
   - photos whose file was missing (left out),
   - products that still have only demo pictures (give them photos in the live admin, or set them to draft),
   - settings or pages that still mention `localhost` or a demo email (change them in the live admin).
5. Close the terminal. Your `.env` was never changed: every other command still uses your laptop's database.

It refuses to run on a live database that already has data. If it stopped while copying, delete the database in Atlas (Browse Collections → drop) and run it again. A photo upload problem stops it before anything is written.

Then sign in at `<storefront>/admin` with the owner account and:
- **Sign-in security** → turn on two-step sign-in.
- **Store settings** → check the store name, contact email and phone, `alertEmail` (where new-order emails go), COD limit, shipping rules, GST details.
- **Team** → add staff accounts if you need them (the laptop's demo staff were not copied).
- **Products** → set the demo straps listed by the command to draft, or give them photos.
- **Coupons and Offers** → keep only the ones you really want.
- **Content** → read the policy pages (D41).

Then check the services. Easiest: Render → `watch-strap-api` → **Shell** (if your plan has it) → `npm run check:services`. Or on the laptop, in a new terminal, give the live values to that one command:
```powershell
cd backend
$env:MONGODB_URI="<Atlas>"; $env:SMTP_URL="<SMTP>"; $env:CLOUDINARY_URL="<Cloudinary>"; npm run check:services
```
Every line should say OK for MongoDB, SMTP and Cloudinary. Close that terminal afterwards.

### Step 10: Keep the API awake (UptimeRobot)

UptimeRobot → **Add new monitor** → type HTTP(s) → URL `https://watch-strap-api.onrender.com/api/health` → every 5 minutes → add your email for alerts. The health check does not query the database, and it answers 503 (so UptimeRobot emails you) when the API has lost the database.

This keeps the API awake, so cart reminders (every 15 minutes) and order emails keep going, and you get an email if the site goes down.

### Step 11: Launch checks

Do these on the live site, from a phone and a laptop:

- [ ] Home, shop, a product page and Find My Strap load with photos.
- [ ] Sign up → the verification email arrives (check spam too).
- [ ] Forgot password → the email arrives and the link works.
- [ ] Place a COD order as a guest, and one signed in. The customer email and your new-order alert arrive.
- [ ] Admin: mark it shipped (with a tracking number), then delivered. The customer gets each email.
- [ ] Request a return from the delivered order, approve and complete it. A credit note is issued.
- [ ] A watch above the COD limit shows that online payment is coming soon.
- [ ] Phone width: no sideways scrolling, menu opens, checkout works.
- [ ] `<storefront>/sitemap.xml` and `/robots.txt` open.
- [ ] Install the app from the browser menu (PWA) and open it.
- [ ] Lighthouse on the home page (Chrome DevTools → Lighthouse).

Once the site is live, ask Claude for the launch QA (the last step of M10 Part 4): it goes through this list and more on the live site.

---

## 6. Every update after launch

```
work on watch-strap-dev → push → PR to main → merge (do not delete the branch)
                                                  │
                                                  ▼
                              Render rebuilds the API and the storefront by itself
```

- Watch the deploy in Render → **Events**. A failed build keeps the old version running.
- After a change to the database shape, run the migration once on Atlas (same temporary terminal method as step 9): `npm run db:migrate`, and `npm run db:sync-indexes` when Claude says so.
- **Never run `npm run seed` with the Atlas string.** It deletes everything.

---

## 7. Adding the paid or account-based parts later

| When | What | Backlog | What to set |
|---|---|---|---|
| You want online payment (and watch sales above the COD limit) | Razorpay account and KYC → test keys → one test payment and refund → live keys | D42 | `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`; webhook `<API>/api/payments/razorpay-webhook` (events `payment.captured`, `order.paid`) |
| Sales start | Your own domain (`.in`) | B23 | Add it to the static site in Render (Custom domains) and to your DNS; then update `CLIENT_URL`, `APP_URL`; verify the domain in Brevo for better email delivery |
| Mobile sign-in by OTP | MSG91 account, DLT sender and template | D46 | `SMS_PROVIDER=msg91`, `MSG91_AUTH_KEY`, `MSG91_TEMPLATE_OTP` |
| About 10–15 orders a day | Shiprocket (automatic courier tracking) | D48 | `SHIPROCKET_EMAIL`, `SHIPROCKET_PASSWORD`, `SHIPROCKET_WEBHOOK_TOKEN` |
| Customers ask for WhatsApp | WhatsApp Business account and approved templates | D48 | `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID` |
| "Continue with Google" | Google Cloud OAuth client | — | `GOOGLE_CLIENT_ID` (storefront address as an authorised origin) |
| Site feels slow or busy | Render paid instance (no sleep) | — | Change the instance type; nothing in the code changes |

After adding any of these, run `npm run check:services` again.

---

## 8. Delivery at launch (manual)

Decided on 2026-10-28: launch without Shiprocket.

1. Admin → **Orders** → open the order → print the **Packing slip**.
2. For a watch, enter its **serial number** first (shipping is blocked without it).
3. Send the parcel with any courier. In the **Parcel** panel, enter the courier name, tracking number and tracking link.
4. Set the status to **Shipped**. The customer gets an email (and can see tracking in My orders, or on Track order as a guest).
5. When the courier shows it delivered, set the status to **Delivered**.

---

## 9. Weekly backup (Atlas M0 has none)

Install the MongoDB Database Tools on your laptop once (`mongodump`). Then, each week:

```bash
mongodump --uri "<Atlas string from step 2>" --out "C:\Backups\watch-strap\2026-11-07"
```

Keep the last few weeks. To restore into a **new** empty database: `mongorestore --uri "<string>" <folder>`. Photos are safe in Cloudinary and are not part of this backup.

---

## 10. If something goes wrong

| What you see | Likely cause | Fix |
|---|---|---|
| API deploy fails: "Missing required environment variables" | `MONGODB_URI` or `JWT_SECRET` not set | Add it in Render → Environment |
| API deploy fails: "Not ready for production" | `CLOUDINARY_URL` or `CLIENT_URL` missing, `CLIENT_URL` is localhost, or `JWT_SECRET` too short | The message names it; fix it in Render → Environment |
| `setup:live` says "is not empty" | The live database already has data (or a run stopped while copying) | Drop the database in Atlas and run it again; never on a shop that is already selling |
| API logs: "querySrv" or "Authentication failed" | Wrong Atlas string, password not URL-encoded, or IP not allowed | Recheck step 2 (user, `0.0.0.0/0`, `%40` for `@`) |
| Storefront loads but shows no products, browser console says CORS | `CLIENT_URL` does not match the storefront address exactly | Set it without a trailing `/`, then redeploy the API |
| Storefront calls `localhost:5000` or the wrong API | `VITE_API_BASE_URL` wrong at build time | Fix it in `render.yaml` (step 7) and push, then let the storefront build again |
| Refreshing `/products/...` gives "Not Found" | The `/*` → `/index.html` rewrite is missing | Add it (step 7) |
| Photos disappear after a deploy | Uploads went to Render's disk | Set `CLOUDINARY_URL` and upload them again |
| No emails arrive | `SMTP_URL` wrong, or the sender not verified | Run `npm run check:services`; verify the sender in Brevo; look in spam |
| Site takes 30–50 seconds to open | The free API was asleep | Check the UptimeRobot monitor is running |
| Atlas says storage is almost full | 512 MB used | Delete old activity log entries, or move to a paid tier |
