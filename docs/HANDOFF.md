# Handoff (2026-11-19, updated 2026-11-20)

> **Update 2026-11-20: DO THE JOB NOW.** The median of three runs (PR #71) was not enough: the Lighthouse step failed again on PR #72. Asif has decided: **do Option 2 below now, exactly as written, and nothing else.**


Where the work stopped, for the next AI assistant.

## STRICT SCOPE: read this first

Asif wants **one job only**: the Lighthouse fix below (Option 2). Do nothing else.

- Change **only these two files**: `e2e/lighthouse.mjs` (one line and its comment) and `docs/BACKLOG.md` (one new item).
- **Do not touch any other file or code**: no refactoring, no "improvements", no dependency updates, no formatting, no new features, no other fixes, even if you notice something.
- Do not do Option 1 (the page speed work) unless Asif asks for it by name.
- Do not commit or push. Give Asif the exact `git add` / `git commit` / `git push` commands instead.
- Never run `npm run seed` on Asif's database, never run `npx prettier`.
- Reply to Asif in Hinglish, short and clear.

If something else looks wrong, **tell Asif and wait**; do not fix it.

## The job: Option 2 (make CI green on PR #71)

**Why CI is red.** (`.github/workflows/ci.yml` and `CLAUDE.md` already hold Asif's approved change: CI runs only on pull requests and `main`, and skips docs-only changes. Do not edit them; just include them in the commit.) In the CI job "Browser journeys, accessibility and Lighthouse", the journeys and axe pass; only the **Lighthouse** step fails. GitHub's machines score pages about 10 to 15 points lower than a laptop, so a few pages land at 69 to 75 against the minimum performance score of 70 (`MINIMUM` in `e2e/lighthouse.mjs`). The code is fine; the machine is slower.

**Steps (only these):**

1. In `e2e/lighthouse.mjs`, in the `MINIMUM` object, change `performance: 0.7` to `performance: 0.6`. Above it, add a short comment: the minimum is 60 for now because CI machines score lower; it goes back to 70 after the page speed work (see `docs/BACKLOG.md`). Leave everything else in the file as it is.
2. In `docs/BACKLOG.md`, add one open item right after D49, numbered D50: "- [ ] D50. Lighthouse performance minimum is 60 on CI for now (2026-11-19). Speed up the first (LCP) image on the shop, product, Watch Reborn and watch pages (fetchpriority high, no lazy loading for the first images, right sizes), then put the minimum in `e2e/lighthouse.mjs` back to 70."
3. Check it: `cd e2e && npm run lighthouse` (it seeds and drops its own `watch_strap_e2e` database and uses ports 5055/5180; stop anything else on those ports first). All pages must pass.
4. Give Asif these commands:
   ```
   git add e2e/lighthouse.mjs docs/BACKLOG.md .github/workflows/ci.yml CLAUDE.md
   git commit -m "fix(ci): Lighthouse performance minimum 60 on CI for now; page speed work noted in the backlog"
   git push origin watch-strap-dev
   ```
5. Tell Asif: open a pull request from `watch-strap-dev` to `main`, wait for its CI checks to turn green (about 20 minutes), then merge, and **do not click "Delete branch"**.

That is the whole job. Stop there.

## For later (not for the AI now)

- **Option 1** (only when Asif asks): the page speed work written in the backlog item above, then the minimum back to 70.
- **Asif's own tasks** (admin, no code): manufacturer or importer address on 30 watches, "Authenticated by" on 8 vintage watches, support email and phone, GSTIN and seller address, "Show on the site" on the coupons customers should see, policy pages read by someone qualified (D41), lug widths and watch specs checked (D40).
- **Deployment** (M10 Part 4): MongoDB Atlas, Cloudinary, Gmail app password and Render accounts, then `docs/DEPLOYMENT.md` and `npm run setup:live`.

## State of the code (for reference)

All features are done and on `main` up to PR #70. Backend 685 tests, frontend 380 tests and lint, e2e 54 tests all pass. `CLAUDE.md` has a note on every part of the code. Branches: only `main` and `watch-strap-dev`; never delete either.
