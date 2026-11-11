# My VoltMira (built 2026-11-06)

**Status, stated plainly.** The whole workspace is built and passes its tests locally: unit and security tests, a real-Postgres
authorization suite, and six browser journeys (five for the workspace, one for the homepage). It has **never run against a hosted Supabase project**: no staging project exists
yet, so real e-mail delivery, the Supabase Auth templates and settings, and PostgREST are unproven. The migration has not been run
anywhere real. Nothing is committed, pushed or deployed by this work. Persistent consumer features stay off until a staging project is
configured (the application refuses to start them without one, and the homepage then hides its My VoltMira section).

## What it is

The consumer side of VoltMira, kept apart from the installer app: a passwordless account, saved analyses, property profiles, a personal
dashboard, and an honest place for reports that do not exist yet. The public tools stay public. **Discover** and **Verify** work for
anyone with no account; saving is optional and happens only when the person presses Save.

| A person can | How |
|---|---|
| Sign in with an e-mailed code or link (no password, no phone number) | `/my/login` |
| Save a Discover or Verify result exactly as calculated | the Save box under the result, on the public pages |
| See what they saved, rename it, link it to a property, delete it | `/my/analyses` |
| Keep property profiles (home, business, farm, commercial) with only the figures they know | `/my/properties` |
| Start a new analysis with a property's figures filled in | "Analyze this property" / "Verify an offer for it" |
| Check again with today's data (a new analysis beside the old one, which never changes) | the saved analysis page |
| See where reports will appear, and what they will cost | `/my/reports` (nothing is for sale yet) |
| Change language, sign out, delete saved data, delete the account | `/my/settings` |

## Routes

Pages (all private pages ask who the visitor is first; a visitor who is not signed in is sent to sign in and back):

| Route | What |
|---|---|
| `/my` | dashboard: counts, latest analysis, recent activity, next step from facts only |
| `/my/login`, `/my/auth/confirm` | sign-in; the e-mailed link lands on the second, which asks for one click |
| `/my/properties`, `/new`, `/[id]`, `/[id]/edit` | list, add, view with its analyses, edit or delete |
| `/my/analyses`, `/my/analyses/[id]` | list; one saved analysis as saved |
| `/my/reports` | "opening soon", the planned prices (299 and 499 MDL), nothing for sale |
| `/my/settings` | e-mail, language, sign-out, what is kept, the two deletions |
| `/my/<anything else>` | the workspace's own not-found page |
| `/properties`, `/analyses`, `/reports` | 307 redirects to the `/my/...` pages |

`/login`, `/dashboard` and `/settings` already belong to the installer app and are untouched: the consumer workspace lives under `/my`
so the two can never collide.

API (`/api/my/...`, all dynamic, Node runtime, no CORS): `session` GET; `auth/start`, `auth/verify`, `auth/confirm`, `auth/logout` POST;
`properties` GET and POST; `properties/[id]` GET, PATCH, DELETE; `analyses` POST; `analyses/[id]` PATCH, DELETE; `settings` PATCH;
`account/delete-data` and `account/delete` POST.

## How it works

**Sign-in.** The server asks Supabase Auth for a code and link with the anon key (`signInWithOtp`, from the server, after a same-origin
check and rate limits). The person types the code (`auth/verify`) or opens the link (`/my/auth/confirm?next=...&token_hash=...`). The link
opens an interstitial with one button (a POST), so an e-mail scanner that fetches links does not use the code up. The session is set as
the cookie `vm-my-auth` (HttpOnly, SameSite=Lax, Secure in production, 30 days, kept separate from the installer app's cookie). `next`
accepts only a short allow-list of this site's own paths, never an address elsewhere. A login page left waiting notices when the link is
opened in the same browser and continues by itself.

**Authorization.** The application talks to the consumer database **as the signed-in person**, with that person's own token. It never
holds a service-role key (`lib/my` imports none, a test enforces it). Every row carries `owner_id = auth.uid()`; row level security lets
a person read and change only their own rows, the `anon` role has no privileges, the `authenticated` role has column-level grants (it
cannot change `owner_id`, nor an analysis's results), and an analysis's property and older version must belong to the same person by
composite foreign key. The browser never talks to the database: it uses this app's own routes, and no user id it sends is trusted.

**Saving.** Discover (`/api/estimate`) and Verify (`/api/offer-assess`) answer as before plus an `attest`: a server signature over the
exact result (HMAC-SHA256, 24 hours). `POST /api/my/analyses` accepts only a result that carries a valid signature, builds the stored row
on the server, and inserts it as the person. A browser therefore cannot save an invented result, and saving the same result twice is a
no-op (the signature's hash is unique per person). Saved: the values the person confirmed, the engine's results, findings, confidence,
assumptions and sources, the short excerpts of the offer that sit beside each value it was read from, a short summary and the method
version. **Not saved: the original file, the extracted text, the preview.** The Save box says all of this before the button, in three languages. A
signed-out person who presses Save signs in from the same box; the result waits in the page's memory only (nothing in browser storage or
the address bar) and is saved once they are in.

**Saved analyses never change.** A Discover result is drawn from its stored row; a Verify result is drawn by the same code that drew it
the first time (`app/_verify/results.js`, loaded as `viewer.js`), from an inert JSON block, with its evidence chains, assumptions,
limitations, missing information and questions for the installer. Nothing is recalculated when tariffs or methods change; "check again"
creates a new analysis. The database refuses any update of a snapshot.

**Properties.** A name and a type are required; everything else stays empty if unknown (the product never invents a yearly use). A
property prefills the public tools through `?property=<id>`: the link holds only an id, useless without that person's session. A property
profile is the person's own record, not an energy certificate, and the pages say so.

**Deleting.** One analysis or property from its page; all saved data, or the whole account (typed e-mail address), from Settings. Deleting
the account removes the sign-in and every row with it. Deletion is immediate in the database; the database provider's backups age out on
its own schedule and one person's data cannot be restored. Records the law may require to be kept (none exist yet: there are no
payments) would not be deleted; Settings and the privacy page say so.

**Reports.** There is no report product yet. The page says that, lists the planned prices (299 MDL professional verification, 499 MDL
comparison of up to three offers, one payment per report, no subscriptions, no commissions) and offers nothing to buy. The `reports` table
exists with no policy that lets a browser create or change a row, so nothing can be "unlocked" by a flag.

## The homepage

`/` (Romanian), `/en`, `/ru` use design **v11, "the sun"** (2026-11-09; see `docs/features/landing-v11.md`). v10, v9 and v8 stay on disk,
unserved, and render with `renderLanding(lang, "v10")` and so on; which design is served is the one constant `DEFAULT_DESIGN` in `lib/landing.js`.
v11 keeps v10's tools, element ids and sections (so `public/vm/save.js` and the journeys are untouched) and replaces the first screen, the proof and
the example of the offer check: a real photograph of a Dniester dawn under the **real sun** (its position computed for the Moldovan clock, draggable),
an instrument with PVGIS's hourly output for a day and a year, the same panel compared with Berlin and Rome, the CNED market figures, and an X-ray of
an invented offer. Everything below describes the v10 structure that v11 inherits.

v10 keeps the argument of v8 and v9 and changes how it is shown, for one reason: a visitor must understand what VoltMira does in
about five seconds and be able to start without scrolling.

- **The first screen is the job.** Headline, one sentence, the address field, the monthly bill, one amber button, and beside them a real aerial
  photograph of a roof with its outline and panels, plus a small card with the three figures of the example. The estimate form is the hero; the
  optional roof details sit behind one disclosure. At 320 to 1920 px the headline, form and button are on the first screen (a test checks six sizes).
- **An example before anything is typed**, plainly labelled "Example roof", so the report below is already worth reading. Typing an address
  replaces it with the person's own roof and the page moves to the answer. The card over the photo shows the same figures as the report.
- **Shorter, in order of use:** the estimate and its report, then the offer check (four separate answers, never one score), how it is checked
  and what exists today, My VoltMira (only where it really is available), the price, privacy and the questions. About 30 % shorter than v9.
- **One system, light only.** Cream paper, white working surfaces, forest ink, amber for the one action per screen, green for what is saved.
  Verdict colours appear only on verdicts. No dots, check marks or em dashes: a leaning stroke marks status instead.
- **Real material:** the photography is the v8 aerial photos; the My VoltMira section shows real screenshots of the workspace (with example data,
  labelled so) in `public/landing/v10/my-{ro,en,ru}.webp`, regenerated by the script that logs into the look-alike.
- When My VoltMira is available the homepage adds, as before, a discreet "My account" entry in the navigation, the section "Your energy, all in
  one place" and the Save box under a result. When it is not, none of these exist, and the status list says it is in development. A test
  checks both states.

Files: `app/_landing/landing-v10.html`, `app/_landing/i18n-v10.mjs` (Romanian, Russian, Ukrainian lines for the new keys; English is in the
markup), `public/landing/v10/landing-v10.css`, `public/landing/v10/landing.js`, `lib/landing.js` (registry, `__SHOT__` placeholder). The v11 files
are `app/_landing/landing-v11.html`, `i18n-v11.mjs`, `sun-data-v11.json`, `public/landing/v11/` (css, `landing.js`, `sun.js`, `sunmath.js`, `photo/`).
The page script and its element ids are the contract with the rest of the app (`public/vm/save.js` reads the result, the journeys drive the
form): changing an id means changing them.

**Build time matters here.** The homepage routes are static (`force-static`, as they were before), so each deployment builds them once and
the My VoltMira parts follow the environment the deployment was **built** with. On Vercel a deployment has the same variables at build and
at run time, so this is invisible; change the consumer variables and redeploy. Anywhere else (building without the variables and then
starting with them, as a careless test can) the homepage and the API can disagree: the API is always right at run time, the homepage is
only right for its build. A person who follows a stale link still lands on an honest "not available" page.

## Signing in on a development machine

The sign-in look-alike (`scripts/my-fake-supabase.mjs`) is not Supabase and delivers **no e-mail**: asking for a code works, the message goes
nowhere. That is why "the e-mail never arrives" on a laptop. Two ways to sign in anyway:

1. Open `http://127.0.0.1:54399/inbox` while the look-alike runs: the codes and sign-in links it "sent" appear there, newest first, with
   "Copy code" and "Open the sign-in link" buttons. The page is served by the look-alike only, on the loopback address.
2. Start the app with `MY_TEST_INBOX_URL=http://127.0.0.1:54399/inbox`: the sign-in page then shows a short "Local test mode" notice with a
   link to that inbox. The notice appears only when the consumer database is the local look-alike (project reference `local`) and the address
   is plain http(s) on a loopback host without credentials. Against any real Supabase project the variable is ignored, so a production
   deployment can never show it or send a visitor anywhere.

Real delivery needs a staging Supabase project with custom SMTP (a verified sending domain, the e-mail templates from
`supabase/consumer/README.md`, and the redirect allow-list). Until then, nothing here proves that e-mail reaches a real inbox.

## Security checklist

- Passwordless; codes and links validated by Supabase Auth on the server; no password, no phone.
- Redirects: `next` is checked against an allow-list of own paths (`safeMyNext`), tested against external, protocol-relative, encoded and
  backslash forms.
- Cookies: HttpOnly session, SameSite=Lax, Secure in production; a second non-credential marker cookie only changes a link label.
- CSRF: every state-changing route requires a same-origin request (Fetch Metadata first, `Origin` second, `Origin: null` handled).
- Rate limits: sign-in start, verify, confirm, session, per address and per e-mail hash, in memory or Upstash, never the live database.
- No service-role key anywhere in My VoltMira. No user id from the client is trusted.
- No sensitive data in public URLs; nothing written to localStorage, sessionStorage or IndexedDB (a browser journey checks).
- Private pages and routes: `Cache-Control: private, no-store` and `X-Robots-Tag: noindex, nofollow` as HTTP headers; the pages also carry
  `<meta name="referrer" content="no-referrer">` (the HTTP `Referrer-Policy` header stays the site-wide default).
- Logs: no `console` call in My VoltMira code (a test enforces it); Sentry scrubbing now covers `/my` and `/api/my`.
- Content Security Policy unchanged and respected by every page (browser journeys record violations: none).
- Uploaded documents are untrusted input and are never stored; the readers are unchanged.

## What is sent where

Unchanged for the public tools (privacy page, sections 2 and 4). New: the e-mail address goes to Supabase Auth (which sends the code
through the mail service configured for it); saved properties and analyses go to the consumer Supabase project. Nothing else.

## Tests

| Suite | Count | What it proves |
|---|---|---|
| `lib/my/rls.test.js` | 22 | real Postgres (PGlite) with the real migration and policies, two people: isolation of every table, column grants, immutability, composite keys, row caps, both deletion functions, anon has nothing |
| `lib/my/flows.test.js` | 27 | the route handlers over HTTP with the real `@supabase/ssr` and `supabase-js` against a simulation of Supabase Auth and PostgREST backed by the same real Postgres: sign-in, wrong and expired codes, scanner-safe link, open-redirect attempts, rate limits, CSRF, property and analysis APIs, forged or expired signatures, duplicates, deletion, errors without leaks |
| `lib/my/core.test.js` | 19 | paths, languages, environment guard, cookies, validation, signatures |
| `lib/my/pages.test.js` | 13 | shape rules: no installer client or service key in My VoltMira, browser never talks to the database, test-only code never imported by the app, no `console`, every private page asks who the visitor is, every route built the same way, no stray raw HTML, no caching or indexing, installer gate untouched, design rules |
| `lib/my/gate.test.js`, `attestRoutes.test.js`, `landing.test.js`, `copy.test.js`, `views.test.js` | 7, 5, 10, 8, 11 | the gate in the proxy; signing only when saving is possible; the homepage in both states; three languages with no raw key; display helpers |
| `lib/consumerDb.test.js`, `sentryScrub.test.js`, `assessRoute.test.js`, `landing.test.js` | 11, 5, 9, 16 | the environment lock, error scrubbing, the Verify route, the homepage (existing, extended) |
| `scripts/my-e2e/` | 5 journeys | the product in a real Chrome (see its README): sign-in, properties, Discover and Verify saved and re-opened, signed-out save, responsive and language sweep, settings and deletion |

**Not proven by any of this:** Supabase itself. The authorization suite is a real Postgres with the same policies, but Supabase adds its
own roles, PostgREST, JWT handling and Auth; "Verify on staging" in `supabase/consumer/README.md` lists what to repeat there. Likewise
real e-mail delivery, the e-mail templates, redirect allow-listing and Auth rate limits.

## What is needed before real use (blockers)

1. A **consumer staging Supabase project** (`docs/ENVIRONMENTS.md`), then `supabase/consumer/001_my_voltmira.sql` run in it and the Auth
   settings of `supabase/consumer/README.md` applied. Until then the persistent features stay off and the database-dependent acceptance
   criteria are **not passed**.
2. **Custom SMTP** for the sign-in e-mails, and that provider named in the privacy page.
3. **Both e-mail templates** (Magic Link and Confirm signup) carrying the code and the link of the README.
4. `ANALYSIS_SIGNING_SECRET` and, before launch, **Upstash** for a shared limiter.
5. The staging checks and the walkthrough below, done with real addresses.
6. Counsel's read of the Romanian and Russian privacy text (the policy page is English, as before).

## Deliberately not built

Installer dashboards or CRM, subscriptions, commissions, marketplace, social features, fake monitoring, payments, PDF reports, AI
assistants, notifications, original-document storage, password or phone sign-in, Ukrainian polish. No energy-engine formula was changed.

## Remaining work

CAPTCHA token support (so Supabase's CAPTCHA can be turned on); a data export for people who ask; document storage with a private
bucket if people ask for it; the report product and its payment (no payment exists); stored comparisons (`compare` kind exists in the
schema, no page creates one); a staging run of `scripts/my-e2e` with a real mailbox.

## Manual verification walkthrough

On staging, with two real addresses A and B, in Romanian first, then English and Russian:

1. Open the homepage: the "My account" link and the "Your energy, all in one place" section are there. With the staging variables
   removed they are gone.
2. Sign in as A: type the address, receive the e-mail, type the code. You land on the dashboard, empty and honest.
3. Sign out, sign in again with the **link** from the e-mail on a phone. A link opened twice is refused; an old code is refused.
4. Add a property with some fields empty. It shows "not provided", never a made-up figure.
5. Run Discover from the property ("Analyze this property"): the form is filled in. At the result, press Save. Open it from
   `/my/analyses`: identical to what you saw.
6. Run Verify on a real offer (reader off or on), save, reopen: same verdicts, evidence and questions.
7. Without signing in, run Discover and press Save: sign in from the box, the result is saved by the same page.
8. As B: A's properties and analyses are invisible; A's ids found in the address bar show the not-found page.
9. Settings: change the language; delete saved data (Cancel first); delete the account (type the address). Sign in again: empty.
10. At 320 px and on a phone: nothing overflows; the reports page shows no way to buy anything.
11. View the privacy page: it names Supabase Auth, the mail provider you configured, the retention and deletion you actually have.
12. In the database: A's and B's rows are separate; deleting A's account removed A's rows.

## Verification record

Filled in when each step is actually run, with the date, the environment (never a key) and the result. Today: unit and security tests,
the production build and the browser journeys against the local look-alike, as listed in the delivery report; staging: not yet.

| Date | Environment | What ran | Result |
|---|---|---|---|
| 2026-11-06 | local look-alike, production build | unit and security tests, build, five browser journeys | 1,889 tests pass; 101 journey checks pass |
| 2026-11-08 | local look-alike, production build (`next start`, `E2E_READER=manual`) | after the v10 homepage and the test inbox: ESLint (0 errors), unit tests, `npm run build`, all six journeys | 1,891 tests pass; journeys 1 to 5: 101 checks pass; journey 6 (homepage): 39 checks pass, among them the first screen at six sizes, no layout shift and no text cut off at six widths in three languages |
| staging | a hosted Supabase project with custom SMTP | the walkthrough above | **not run** |
