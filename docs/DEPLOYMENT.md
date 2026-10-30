# Going live: free deployment guide

This guide puts Watch Strap Co. on the internet **without spending money**, using free plans only. Follow it from top to bottom.

- Written: 2026-10-31, for M10 Part 4 (B23 in `docs/BACKLOG.md`).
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
2. **Only cash on delivery** until Razorpay is set up (D42). Without Razorpay keys, production hides online payment. Orders above the COD limit (most watches) cannot be placed. Razorpay has no joining fee (about 2% per payment), but needs KYC: PAN and a bank account.
3. **No automatic database backups** on Atlas M0. Take a manual backup every week (section 9).
4. **Email limits.** Brevo sends about 300 a day. Emails sent from a Gmail address through Brevo may land in spam. A domain of your own fixes this later.
5. **No SMS sign-in codes, Shiprocket or WhatsApp** at first (D46, D48). Delivery is manual: courier name and tracking number on the admin order page.

---

## 4. Before you start (code side)

These are still to be built (M10 Part 4, items 1–6). Ask Claude: **"M10 PART 4 START KRO"**.

| # | What | Why |
|---|---|---|
| 1 | `render.yaml` (API + storefront) | One-click setup on Render, with the build, start, health check and rewrites |
| 2 | `npm run setup:live` | Fills an **empty** live database with what the shop needs (your owner account, strap types, lug widths, the Find My Strap watch list, policy pages, FAQ), with **no** demo customers or orders. It stops if the database already has data. `npm run seed` must never be used on the live database. |
| 3 | Production start checks and `trust proxy` | The server refuses to start without `CLOUDINARY_URL`, `CLIENT_URL` and a strong `JWT_SECRET`; rate limits see the real visitor IP behind Render |
| 4 | COD-only watch pages | Watches above the COD limit say "online payment coming soon" on the page, instead of failing at checkout |
| 5 | Free-plan tune-up | Light health check for UptimeRobot; background jobs (cart reminders, newsletters) resume after a wake-up |
| 6 | This guide updated | With the final file names and screens |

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

Photos on your laptop (`backend/uploads/`) do not move to Cloudinary. Upload the real product photos again from the live admin panel (D40).

### Step 4: Email (Brevo or Gmail)

**Brevo:**
1. **Senders & IP** → add and verify the sender email (for example your Gmail).
2. **SMTP & API** → **SMTP** → create an SMTP key. Note the login (looks like `xxxx@smtp-brevo.com`).
3. `SMTP_URL`:
   ```
   smtp://<login>:<smtp-key>@smtp-relay.brevo.com:587
   ```
   Write the login with `@` as `%40`.

**Or Gmail:**
1. Google account → Security → 2-step verification on → **App passwords** → create one.
2. `SMTP_URL`:
   ```
   smtps://yourname%40gmail.com:<16-letter-app-password>@smtp.gmail.com:465
   ```

Then set `EMAIL_FROM`, for example `Watch Strap Co. <yourname@gmail.com>`. It must be the verified sender.

### Step 5: Secrets

Make a strong `JWT_SECRET` on your laptop:

```bash
node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
```

Keep it safe and **never change it later**. Changing it signs everyone out and breaks staff two-step sign-in, because its secrets are encrypted with this key.

### Step 6: API on Render (web service)

Render → **New** → **Web Service** → connect the GitHub repo.

| Field | Value |
|---|---|
| Branch | `main` |
| Root directory | `backend` |
| Runtime | Node |
| Build command | `npm ci` |
| Start command | `npm start` |
| Instance type | Free |
| Health check path | `/api/health` |

**Environment** (Render → service → Environment):

| Variable | Value |
|---|---|
| `NODE_ENV` | `production` |
| `NODE_VERSION` | `24` |
| `MONGODB_URI` | from step 2 |
| `JWT_SECRET` | from step 5 |
| `CLIENT_URL` | the storefront address from step 7, for example `https://watch-strap.onrender.com` (fill in after step 7) |
| `APP_URL` | same as `CLIENT_URL` (used in emailed links) |
| `CLOUDINARY_URL` | from step 3 |
| `SMTP_URL` | from step 4 |
| `EMAIL_FROM` | from step 4 |

Leave out for now (add later): `RAZORPAY_*`, `GOOGLE_CLIENT_ID`, `SMS_PROVIDER` / `MSG91_*`, `SHIPROCKET_*`, `WHATSAPP_*`, `REDIS_URL`. The full list is in the README under "Environment variables".

Deploy. Then open `https://<api-name>.onrender.com/api/health`. It should answer "Watch Strap API is healthy".

### Step 7: Storefront on Render (static site)

Render → **New** → **Static Site** → same repo.

| Field | Value |
|---|---|
| Branch | `main` |
| Root directory | `frontend` |
| Build command | `npm ci && npm run build` |
| Publish directory | `dist` |
| Environment variable | `VITE_API_BASE_URL` = `https://<api-name>.onrender.com/api` |

**Redirects/Rewrites** (static site → Redirects/Rewrites), in this order:

| Source | Destination | Action |
|---|---|---|
| `/sitemap.xml` | `https://<api-name>.onrender.com/sitemap.xml` | Rewrite |
| `/robots.txt` | `https://<api-name>.onrender.com/robots.txt` | Rewrite |
| `/*` | `/index.html` | Rewrite |

The last rule lets pages such as `/products/...` open directly. If Render does not accept a full address as a rewrite, use **Redirect** for the first two; Google follows it.

**Headers** (static site → Headers):

| Path | Name | Value |
|---|---|---|
| `/sw.js` | `Cache-Control` | `no-cache` |

Without it, customers can keep an old version of the installed app.

`VITE_API_BASE_URL` is read **at build time**. After changing it, deploy the static site again.

### Step 8: Connect the two

1. Copy the storefront address (for example `https://watch-strap.onrender.com`).
2. API service → Environment → set `CLIENT_URL` and `APP_URL` to it → save (Render redeploys).
3. Open the storefront. The home page should load products from the API (empty until step 9).

### Step 9: First data and your account

1. On your laptop, in a terminal, point **only this one command** at Atlas and run the live setup (built in M10 Part 4):
   ```bash
   cd backend
   # PowerShell:
   $env:MONGODB_URI="<Atlas string from step 2>"; npm run setup:live
   ```
   It asks for your owner email and password and refuses to run on a database that already has data. Close the terminal afterwards, so the next command goes to your local database again.
2. Sign in at `<storefront>/admin`. Then:
   - **Sign-in security** → turn on two-step sign-in.
   - **Store settings** → store name, contact email and phone, `alertEmail` (where new-order emails go), COD limit, shipping rules, GST details.
   - **Products** → add the real straps and photos (D40). Give every colour (variant) a photo.
   - **Content** → read the policy pages (D41).
3. Run the service check against the live settings (same temporary terminal method), or from Render's **Shell** tab if your plan has it:
   ```bash
   npm run check:services
   ```
   Every line should say OK for MongoDB, SMTP and Cloudinary.

### Step 10: Keep the API awake (UptimeRobot)

UptimeRobot → **Add new monitor** → type HTTP(s) → URL `https://<api-name>.onrender.com/api/health` → every 5 minutes → add your email for alerts.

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

Claude does the full launch QA in M10 Part 4 once the site is live.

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
| API logs: "querySrv" or "Authentication failed" | Wrong Atlas string, password not URL-encoded, or IP not allowed | Recheck step 2 (user, `0.0.0.0/0`, `%40` for `@`) |
| Storefront loads but shows no products, browser console says CORS | `CLIENT_URL` does not match the storefront address exactly | Set it without a trailing `/`, then redeploy the API |
| Storefront calls `localhost:5000` | `VITE_API_BASE_URL` missing at build time | Set it on the static site and deploy again |
| Refreshing `/products/...` gives "Not Found" | The `/*` → `/index.html` rewrite is missing | Add it (step 7) |
| Photos disappear after a deploy | Uploads went to Render's disk | Set `CLOUDINARY_URL` and upload them again |
| No emails arrive | `SMTP_URL` wrong, or the sender not verified | Run `npm run check:services`; verify the sender in Brevo; look in spam |
| Site takes 30–50 seconds to open | The free API was asleep | Check the UptimeRobot monitor is running |
| Atlas says storage is almost full | 512 MB used | Delete old activity log entries, or move to a paid tier |
