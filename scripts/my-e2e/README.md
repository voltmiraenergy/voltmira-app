# My VoltMira browser journeys

Seven end-to-end checks of the consumer workspace and the homepage in a real Chrome (puppeteer-core, already a dependency). They drive the running app
the way a person does: sign in, add a property, run Discover and Verify, save, look at the saved result, change language, delete, move the sun.

| # | What it proves |
|---|---|
| 1 | Sign-in by code (wrong code refused, right code accepted) and by e-mailed link (destination kept, a waiting tab continues by itself); property create, edit, delete; sign-out |
| 2 | Discover with a property prefilled from `?property=<id>`; the Save box appears under the live result and saves exactly that result |
| 3 | A Verify result is saved, then shown on its own page by the same code that drew it the first time (same verdicts, word for word); the signed-out path: sign in from the Save box and have the result saved by the same page |
| 4 | Every page at 320, 390, 768, 1024, 1440 and 1920 px, in English, Romanian and Russian: no horizontal overflow, no CSP violation, no console error |
| 5 | Settings: language switch (remembered), delete saved data (cancel deletes nothing), delete account (typed address), ids of deleted items find nothing |
| 6 | The homepage: at six screen sizes the first screen holds the headline, the form and the button that starts the estimate; the estimate runs from it on the real engine and the report becomes the person's own; the offer check answers on its four questions; navigation, language menu and phone menu work and land where they say; every reveal opens and every image loads; no layout shift while the page loads; no overflow at six widths in three languages |
| 7 | The sun on the homepage (design v11), with the clock set by a `Date` override so the same checks run at midsummer noon, at night and in winter: the sun is where it really is for the Moldovan clock; dragging it and the arrow keys, Home and End move it; the date chips, the slider and the month bars show the real PVGIS table (June 141, December 40 kWh a year per kWp, a June day about 3.7 times a December day); the Europe bars; the X-ray walks through its notes and lights the line a note is about; an estimate for a Bălți address switches the sun's path and sunset to Bălți; at night the page says so in Romanian with the true sunrise; with reduced motion nothing animates; with JavaScript off the headline and form still appear; on a phone the button is on the first screen; no layout shift; no console error |

## What these do and do not prove

They prove the product works end to end **against whatever consumer database the app is pointed at**. With the look-alike below, that is
a real Postgres (PGlite) with the real policies behind a simulation of Supabase Auth and PostgREST. That is strong evidence for the
application and for the policies, but it is **not Supabase**: real e-mail delivery, the e-mail templates, redirect allow-lists, project
settings and PostgREST itself are only proven by running these same journeys against a staging project (see "Against staging").

## Running them

1. **Sign-in look-alike** (development only; never point the app at it in production). Save its output, the journeys read the codes from it:

   ```bash
   mkdir -p /tmp/voltmira-my-e2e
   node scripts/my-fake-supabase.mjs > /tmp/voltmira-my-e2e/fake_supabase.log 2>&1 &
   ```

   It delivers no real e-mail. To sign in by hand while it runs, open `http://127.0.0.1:54399/inbox`: the codes and sign-in links it "sent"
   appear there. To make the sign-in page point at that inbox (a short notice, shown only on a local look-alike), start the app with
   `MY_TEST_INBOX_URL=http://127.0.0.1:54399/inbox`. The setting is ignored for any real Supabase project.

2. **The app**, development or production mode, with the consumer settings. `BILL_READ=mock OFFER_READ=mock` make the AI readers invent a
   result instead of calling a model (journey 3 needs it). Empty Upstash variables keep the limiter in memory.

   ```bash
   export CONSUMER_SUPABASE_URL=http://127.0.0.1:54399
   export CONSUMER_SUPABASE_ANON_KEY=anon-test-key
   export ANALYSIS_SIGNING_SECRET=$(node -p "require('crypto').randomBytes(32).toString('hex')")
   export BILL_READ=mock OFFER_READ=mock UPSTASH_REDIS_REST_URL= UPSTASH_REDIS_REST_TOKEN=
   npm run build && npx next start -p 3000        # production mode (Secure cookies; localhost counts as secure)
   # or: npm run dev
   ```

   **Build with the same variables you start with.** The homepage is static, so it is built in the state (My VoltMira shown or not) of
   the environment at build time; built without them, journey 1's homepage checks fail correctly. In production mode also set
   `E2E_READER=manual` for the run: the simulated reader (`OFFER_READ=mock`) is refused in production by design, so journey 3 then enters
   its offer by hand instead of through a file.

3. **Run:**

   ```bash
   export E2E_FAKE_LOG=/tmp/voltmira-my-e2e/fake_supabase.log      # where step 1 wrote
   node scripts/my-e2e/run-all.mjs            # all seven; or: node scripts/my-e2e/run-all.mjs 1 3
   ```

Settings: `BASE` (default `http://localhost:3000`), `CHROME_PATH` (a Chrome or Chromium executable, found automatically in the usual places),
`E2E_OUT` (where screenshots go, default the system temp folder), `E2E_FAKE_LOG`.

Each page gets its own made-up `x-forwarded-for`, so the sign-in limiter (8 code requests per 10 minutes per address) does not stop a run
of several journeys. The limiter itself is covered by `lib/my/flows.test.js`.

## Against staging

Not done yet. With a staging project configured, set `CONSUMER_SUPABASE_URL` and `CONSUMER_SUPABASE_ANON_KEY` to it and run the same journeys,
except that the sign-in code must be read from the test mailbox by hand (the journeys read it from `E2E_FAKE_LOG`; give them a small
adapter that reads your test inbox, or run the first sign-in by hand and reuse the session). Use disposable addresses and delete their
accounts afterwards (journey 5 does it for its own).
