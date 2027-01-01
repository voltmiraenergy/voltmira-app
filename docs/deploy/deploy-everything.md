# Deploy everything: from your laptop to voltmira.com

Written 2026-12-19, for Bogdan. Updated at the end of every phase of the December plan.

This takes the work on your laptop live. Do the steps in order. Nothing here touches the database of the installer app.

---

## 0. The backup (done)

- **Folder:** `Desktop/voltmira-backup-20261220/voltmira-app`, unpacked, so nothing needs unzipping: both commits of 2026-12-20 (`c94e9bd` and the one after it, the My VoltMira button on computers). Only `run-pending-2026-10-25.sql` is left uncommitted, on purpose.
- **File (just before the commit):** `Desktop/voltmira-backup-20261220-1315.zip` (made 2026-12-20, after the hero, the preparing tabs and the My VoltMira top-bar button). The older `Desktop/voltmira-backup-20261219-1315.zip` stays as it was.
- **What is in it:** the whole `voltmira-app` folder, with its history and all the work not yet committed.
- **What is left out:** installed packages, build output and your secrets file (`.env.local`).
- **Tested:** unzipped into a test folder, it gave the same branch (`verify-engine`), the same last commit (`5ff454e`) and the same 206 uncommitted changes, byte for byte.
- **To restore:**
  1. Unzip it.
  2. Copy your own `.env.local` into `voltmira-app/`.
  3. Run `npm install`.

---

## Where things stand

| | What it holds |
|---|---|
| **Live (`main` on GitHub)** | Everything up to Verify Phase 2, merged through PR #18. |
| **Your laptop (`verify-engine`)** | Five more commits: Verify Phases 3 to 9, A1 to A5, and the first My VoltMira sign-in redesign. |
| **Your laptop, committed 2026-12-20, not pushed** | The methodology page and the pilot documents (A6, A7); the locked usage counts; both sign-in pages redrawn (My VoltMira on the solar canopy photo, Studio on the carport); the new photos; the credits. December plan: Phase 1 (the logo loader on every wait, motion in My VoltMira), Phase 2 (Paddle removed), Phase 3 ("Continue with Google" on My VoltMira, hidden until you switch it on) and Phase 4 (the roof designer: roof shapes from the outline, typed edge lengths, moving the roof onto the photo, the year's shade, strings and cables, and the roof plan PDF). Roof round 2, R1: the sharpest satellite imagery per house, one set of strings everywhere (designer, design check, diagram, offer, plan), strings changed by hand, the shade taken off the production, the pitch's source on the plan. R2: find the house from OpenStreetMap in one click, a four-step quick start, common-pitch buttons and the pitch from two heights, panel direction per side, switching a roof's shape, and the site check before "Verified on site"; the roof and the offer counting the same panels (closing the designer asks when they differ, and the design check opens the roof design). 2026-12-20: the 3D view removed again; the offer PDF on white paper; the offer's AC power taken from the catalogue when the datasheet register does not know the inverter, mounting counted per kWp, and an electricity price above 5 EUR per kWh refused before an offer is made. December plan Phase 5 (My VoltMira): bills with your own price per kWh, production readings against the checked offer's promise with each month's sun, the home energy file with warranty and service reminders, and the installer's questions marked asked, answered or settled, with the next check of the same offer compared with the last (needs `supabase/consumer/002_my_home.sql`). Later on 2026-12-20: while My VoltMira accounts are off, the homepage, FAQ and methodology no longer mention accounts; the launch sheet (`docs/deploy/launch-sheet.md`); the homepage headline without its third line and without the note under the address; the preview, offer PDF, invoice PDF and roof plan tabs show the logo writing itself and a page being put together while they load; My VoltMira sign-in straight in the top bar on phones and tablets (from 1020px it stays in "My account"), shown only while accounts are on. |
| **Your laptop, second commit of 2026-12-20, not pushed** | The My VoltMira button in the top bar on computers too, where it takes the place of the "My account" menu (installers sign in from "For installers"); on narrow laptops the amber button uses its short words. |

---

## 1. Commit the work (done 2026-12-20)

Claude committed everything on `verify-engine` on 2026-12-20, with your OK, after the tests, the build and the phone sweep passed. Nothing was pushed. `public/landing/v12/pages.css` went in: its changes are the methodology page's own styles.

**Never commit:**
- `.env.local` (your secrets);
- `run-pending-2026-10-25.sql`;
- `public/landing/v7/`.

For later work, if you do it yourself, in a terminal inside `voltmira-app`:

```
git add -A
git reset run-pending-2026-10-25.sql
git commit -m "What changed"
```

## 2. Send it to GitHub and merge

```
git push -u origin verify-engine
```

Then, on github.com/voltmiraenergy/voltmira-app:
1. Click **Compare & pull request**.
2. Choose base `main`, compare `verify-engine`.
3. Click **Create pull request**.
4. Read the list of files.
5. Click **Merge pull request**.

## 3. Vercel builds it

Vercel builds `main` by itself when the project is connected to the GitHub repository.

1. Open vercel.com, then the voltmira project, then **Deployments**. The newest deployment should name the merge commit and say **Ready**.
2. If nothing appears, the project lost its link to GitHub (this happened in December). Fix it:
   - **Settings, Git, Connect Git Repository:** choose `voltmiraenergy/voltmira-app`, production branch `main`.
   - Then **Deployments, the newest one, the three dots, Redeploy**.
3. **To undo a bad release:** Deployments, the last good one, the three dots, **Promote to Production**. This takes seconds and changes no data.

## 4. Settings (Vercel, Settings, Environment Variables)

Values are never written here. Only names.

**Must exist (they already do if the site works today):**
- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`
- `NEXT_PUBLIC_APP_URL`
- `NEXT_PUBLIC_TURNSTILE_SITE_KEY`
- `TURNSTILE_SECRET_KEY`
- `RESEND_API_KEY`
- `RESEND_FROM`

**Switches: leave them off in production for now.**
- `OFFER_READ`: the offer reader is not proven on real offers yet.
- `CNED_DATA`: needs CNED's written OK.
- `GRID_QUEUE`: Moldelectrica's site states no terms for reusing its lists; decide first (launch-sheet.md).
- `OFFER_FINANCING` and `OFFER_SUPPORT`.
- `PACK_PAYWALL` and `JOB_FEES`: everything is free.

**Report PDF:** `REPORT_PDF=on` works only together with `ANALYSIS_SIGNING_SECRET`.

**Never set in production:**
- `MY_TEST_INBOX_URL`;
- `BILL_READ=mock`;
- `OFFER_READ=mock`.

**My VoltMira (the sign-in for clients):**
- It stays hidden on the live site until a separate consumer Supabase project exists and these are set:
  - `CONSUMER_SUPABASE_URL`: the NEW project's address, never the installer one. The code refuses the installer project anyway.
  - `CONSUMER_SUPABASE_ANON_KEY`: that project's anon (public) key.
  - `ANALYSIS_SIGNING_SECRET`: a random 64-character hex string (for example from `node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"`). It lets people save their checks.
  - Recommended: `PRODUCTION_SUPABASE_REF` (the installer project's reference, so the guard refuses it by name) and the two Upstash variables (a shared sign-in limit).
- No service-role key for the consumer project: My VoltMira never uses one. Do not add it.
- Once they are set and the site is redeployed, "My VoltMira" appears in the top bar of every public page (on a phone as the person button, on a computer under "My account"), and `/my/login` shows the sign-in form instead of "Accounts are not open yet".
- Before real clients sign in: in the consumer project, Authentication, set custom SMTP (Resend works, it is already named on the privacy page) and the e-mail templates and redirect addresses from `supabase/consumer/README.md`, steps 1 to 5. Supabase's own sender is limited to a few e-mails an hour.
- `MY_GOOGLE=on` shows "Continue with Google". Leave it unset until step 7 is done.

After changing a setting, redeploy (step 3) so it takes effect.

## 5. Database

- **Installer project:** nothing to run. Your read-only check on 2026-12-06 showed every file in `supabase/` already applied. The roof designer's new parts (shapes, measured edges, panels taken out, cables, strings set by hand, each side's shade) are saved inside the project's existing roof field (`site_design`): no new table, no new column. The light data for the shade and the building outlines found round a pin are cached in the existing `pvgis_cache` table.
- **Consumer project (My VoltMira):** create it only when you are ready to open My VoltMira. Then run `supabase/consumer/001_my_voltmira.sql` in that project's SQL editor, then `supabase/consumer/002_my_home.sql` (the bills, production readings, home energy file and installer questions). Never run either in the installer project.

## 6. Stop the Paddle test e-mails

The "[TEST] Payment confirmed, VoltMira Starter Monthly $10" e-mail comes from Paddle's test system (sandbox). It is most likely an old test subscription renewing every month. VoltMira's code has no Starter plan any more, so only cancelling it stops the e-mails:

1. Sign in at **sandbox-vendors.paddle.com** (the test dashboard, not the live one).
2. Open **Subscriptions** (or **Customers**, then the customer with your e-mail, then **Subscriptions**).
3. Open the active **VoltMira Starter** subscription, then **Cancel subscription**, then **Cancel immediately**.
4. If more than one test subscription is active, cancel each one.

The Paddle code is removed from VoltMira: the card checkout, the webhook (`/api/paddle/webhook`), the local test payment and the Paddle hosts in the security policy are gone. A bank pack, if the gate is ever switched on, is paid by invoice only. Once this release is live:

5. In Vercel, Settings, Environment Variables, delete every variable whose name starts with `NEXT_PUBLIC_PADDLE_`, and `PADDLE_WEBHOOK_SECRET`.
6. In the Paddle sandbox, Developer tools, Notifications, delete the destination that points to `voltmira.com/api/paddle/webhook` (it would only get 404s now).

The database keeps its old `paddle_txn_id` and `paddle_subscription_id` columns. They are harmless and nothing needs to run.

## 7. Google sign-in for My VoltMira (only when My VoltMira opens)

The "Continue with Google" button is built and stays hidden until you switch it on. It needs the consumer project from step 5. Do it on a staging project first, then repeat on the live one.

**A. Google Cloud (console.cloud.google.com), about 10 minutes**
1. Choose or create a project, for example "VoltMira".
2. **Google Auth Platform, Branding:**
   - app name `VoltMira` and a support e-mail;
   - authorised domain `voltmira.com`;
   - privacy policy `https://voltmira.com/privacy`, terms `https://voltmira.com/terms`;
   - leave the logo empty for now: a logo makes Google review the app, which takes days.
3. **Audience:** External, then **Publish app**. The basic scopes (e-mail, profile, openid) need no review.
4. **Clients, Create client:**
   - type **Web application**, name `My VoltMira`;
   - authorised redirect URI: `https://<consumer-ref>.supabase.co/auth/v1/callback`, where `<consumer-ref>` is the consumer project's reference (Supabase, Project Settings);
   - copy the **Client ID** and the **Client secret**. Paste the secret only into Supabase (step 5), never into a chat or a file.

**B. Supabase, the consumer project (never the installer one)**

5. Authentication, Sign In / Providers, **Google**: turn it on, paste the client ID and secret, Save.
6. Authentication, URL Configuration, Redirect URLs, add:
   - `https://voltmira.com/api/my/auth/callback**`
   - for a staging or local test only: `http://localhost:3000/api/my/auth/callback**`

   The two stars matter: they let the address carry the page to return to.

**C. Vercel**

7. Add `MY_GOOGLE` with the value `on`, then redeploy (step 3).

**Check it once, yourself:**
- `/my/login` shows "Continuă cu Google" under the e-mail field.
- Choose your Google account: you land in My VoltMira.
- Sign out, then sign in with an e-mail code to the same address: you should see the same saved checks.
- Start again and click Cancel in Google's window: you are back on the sign-in page with "Intrarea cu Google nu s-a încheiat".

**If something goes wrong:**
- **You land on the homepage instead of My VoltMira:** the address in step 6 is missing or mistyped.
- **Google says "redirect_uri_mismatch":** the address in step 4 is not exactly the consumer project's `/auth/v1/callback`.
- **Google's window says "to continue to xxxx.supabase.co":** that is normal. Supabase's paid custom-domain add-on replaces it with an address of yours (step 4 then changes with it).
- **To switch it off:** delete `MY_GOOGLE` and redeploy. The button disappears.

## 8. Check the live site (5 minutes, on your phone and laptop)

Open each of these and check that it loads, the language menu works and nothing is cut off:
- `voltmira.com`
- `/en`
- `/ru`
- `/verify`
- `/discover`
- `/methodology`
- `/credits`
- `/login`: look only.
- `/my/login`: says My VoltMira is not available until the consumer project exists.
- `/discover`: run an estimate; while it works, the button shows the VoltMira mark writing itself.

Then, in Studio, on a test project of your own (never a client's):
- open the roof design; under "Find the house", press "Find the house on the map": the buildings OpenStreetMap has near the pin appear, the one under the pin bolder (the outlines come from Overpass through `/api/building-outline`; if it says the building map could not be reached, press it once more, then tell Claude);
- click the house: a plain rectangle becomes a gable roof with two sides; a building of another shape stays as a dashed guide to draw the sides over;
- on a side's card: tap a common pitch (25°), or "From two heights" with the ridge's height above the eaves; pick "Landscape" for that side only; switch the roof to hip and back;
- pick a shape (gable, hip...) and draw the building's outline by hand: it splits into sides;
- type a measured edge length and press Enter; move the roof with the arrow keys;
- tab 3: "Verified on site" stays greyed until the site check under it reads one edge measured per roof, every pitch measured or typed, and every obstacle's height typed;
- tab 3 shows the year's shade per side, and under it "So the production is N% lower over the year" (the light data comes from PVGIS through `/api/pvgis/sky`; if it says the light data did not load, press "Try again" once, then tell Claude);
- tab 4 shows the strings for the quote's inverter; "Change the strings by hand", tap a panel, then "New string": the strings change and stay after you close and reopen the designer;
- draw a cable;
- set the panels to "Every panel that fits" when the quote has fewer, then close the designer: it asks once, with "Place the offer's N"; in the quote's design check, a roof that disagrees with the quote shows "Open the roof design";
- send yourself the test offer: its PDF is a cover and four pages, on white paper;
- "Open the roof plan (PDF)" opens a two-page plan, with "Energy lost to shade" beside the panels and power once the roof has been opened in the designer. If it says `pdf_failed`, the PDF engine was not packed with the new route: tell Claude.

Use one test offer of your own. Never open a real client's `/p/` link to test.
