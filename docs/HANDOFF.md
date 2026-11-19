# Handoff (2026-11-19)

Where the work stopped, for the next developer or AI assistant. Read `CLAUDE.md` first: it has the rules (reply in Hinglish, never commit or push yourself, never wipe Asif's local database, check servers on ports 5055/5180 only, no Prettier) and a note on every feature.

## State of the code

- All features are done and on `main` up to PR #70.
- Tests: backend 685 pass, frontend 380 pass and lint clean, e2e 54 pass, Lighthouse passes on a laptop.
- Branches: only `main` and `watch-strap-dev`. Never delete either.

## Open right now: PR #71 (CI red)

PR #71 (`watch-strap-dev` to `main`) makes `e2e/lighthouse.mjs` take the median of three runs per page. CI still fails in the job "Browser journeys, accessibility and Lighthouse", but only at the **Lighthouse** step: GitHub's machines score about 10 to 15 points lower than a laptop, so a few pages land at 69 to 75 against the minimum performance of 70 (`MINIMUM` in `e2e/lighthouse.mjs`). Journeys and axe pass.

Asif chose to do this next (Option 2):

1. In `e2e/lighthouse.mjs`, change `performance: 0.7` to `performance: 0.6` in `MINIMUM`, with a comment saying it is temporary for CI machines.
2. In `docs/BACKLOG.md`, add an open item: "Lighthouse performance minimum is 60 on CI for now. Speed up the first (LCP) image on the shop, product, Watch Reborn and watch pages (fetchpriority high, no lazy loading for the first images, right sizes), then put the minimum back to 70."
3. Run `cd e2e && npm run lighthouse` (it seeds and drops its own `watch_strap_e2e` database).
4. Give Asif the commit commands; he pushes, CI goes green on PR #71, he merges (and does not click "Delete branch").

Later (Option 1, after launch): the speed work from step 2, then the minimum back to 70.

## Asif's own tasks (no code)

Fill in the admin (his local database still has demo values):
- 30 watches: manufacturer or importer address (now "(demo manufacturer address)").
- 8 vintage watches: "Authenticated by" (now "(demo)").
- Store settings: support email (now `support@watchstrap.local`), support phone, GSTIN and seller address.
- Coupons: turn on "Show on the site" for the codes customers should see (none are on, so "Offers available" never shows).
- Have someone qualified read the policy pages (D41); check strap lug widths and watch specs (D40).

## Then: deployment (M10 Part 4)

Accounts: MongoDB Atlas, Cloudinary, a Gmail app password (SMTP) and Render. Steps are in `docs/DEPLOYMENT.md`. Then `npm run setup:live` and launch QA. Razorpay (D42), MSG91 (D46), Shiprocket and WhatsApp (D48) can come later; see `docs/BACKLOG.md`.
