# Environments and the database (checked 2 November 2026)

## What is true today

| Where | Supabase project | How it was checked |
|---|---|---|
| Production (voltmira.com) | `grtx…` (reference `grtxhoyelfvwnghvlibe`) | The public JavaScript the production login page serves names that host. It is a public identifier, not a secret. |
| Local development (`.env.local`) | the same project | The file's `NEXT_PUBLIC_SUPABASE_URL` holds the same reference. No key was read or printed. |
| Staging for the consumer platform | none yet | To be created (below). |

**Local development and production share one database.** Everything a developer does against it is real: the demo workspaces
(`/demo` provisions real ones), the waitlist, the pvgis cache, every installer account and invoice. Nothing about "local" or "dev"
isolates anything.

## What the consumer code writes there today

| Code path | Writes to the live project |
|---|---|
| `GET /api/estimate`, `POST /api/quote-check` | `pvgis_cache` only: the sun yield for a place (coordinates rounded to two decimals) and its tilt. No address, no bill, no person. |
| `POST /api/bill-read` | nothing. The file is read in memory and discarded. Off unless `BILL_READ=on` and `ANTHROPIC_API_KEY` are set (the flag is independent of `NEXT_PUBLIC_VOLTMIRA_AI`, which governs the installer assistants). |
| `POST /api/offer-assess` | nothing: no AI and no database. The confirmed offer and the answers are used in memory and dropped; the address text goes to Nominatim, the coordinates to PVGIS and NASA POWER; PVGIS answers are kept in this process's memory by rounded coordinates. On unless `OFFER_ASSESS=off`. |
| `POST /api/offer-read` | nothing. The text a person approved in the preview is read in memory and discarded; no row, no log line, no cache. Off unless `OFFER_READ=on`, `ANTHROPIC_API_KEY` and (in production) Upstash are set. |
| `POST /api/waitlist` | `waitlist` (email, IP) and Formspree. **The homepage no longer calls it**; the endpoint is untouched for the record. |
| My VoltMira: `/my`, `/api/my/*` | nothing to the live project. It talks only to the consumer project, as the signed-in person (their own token, never a service key), through `lib/consumerDb.js`. With no staging project configured it is switched off: sign-in and saving answer "unavailable", `/my` shows that, and the homepage hides its My VoltMira section. See `docs/features/my-voltmira.md`. |

My VoltMira stores a person's e-mail address (in Supabase Auth), language, properties and the analyses they press Save on, in the consumer
project only. Nothing is stored there until the staging project exists and `supabase/consumer/001_my_voltmira.sql` has been run in it.

Two things are outside the database and worth knowing. The estimate is a `GET`, so the address and the typed or confirmed figures are in the
hosting provider's request logs for as long as it keeps them; the privacy page says so. A bill upload is a `POST` body, which those logs do not
hold, and the model call sends the file to Anthropic under its commercial terms (the privacy page names it, and the page asks for consent first).
Uploads are capped at 4 MB each, below Vercel's 4.5 MB request body limit. Proposal reading is also a `POST` body, but what it sends is
text, not a file: the proposal is opened in the visitor's browser, personal details are masked there, and only the text the person
approved (at most 84,000 characters) goes to the server and on to Anthropic. The visitor limits on both AI routes
(`lib/consumerLimit.js`) count requests in Upstash, or in memory on a development machine, never in the live project's `rate_limits`
table; in production they stay off without Upstash. Error reports (`lib/sentryScrub.js`) drop request bodies and query strings for
these routes before anything leaves the server, so a configured Sentry could not carry a proposal either.

## The rules

1. Consumer personal data (bills, offers, addresses, accounts, purchases) is never written to `grtx…`.
2. Consumer code gets a database client only from `lib/consumerDb.js`. It reads `CONSUMER_SUPABASE_*`, not the live variables, and
   it refuses a project that is, or may be, the live one: a known production reference (built into the code), the one in
   `PRODUCTION_SUPABASE_REF`, the one `NEXT_PUBLIC_SUPABASE_URL` points at, and any project it cannot recognise. When it refuses it
   throws `consumer_db_unavailable`. It never falls back to the live project. `lib/consumerDb.test.js` pins every case.
3. Test data is synthetic. No real bill, offer or address is ever a fixture (`lib/fixtures/` holds invented ones).
4. Consumer migrations live in `supabase/consumer/` (`001_my_voltmira.sql`, with `README.md`) and run on staging only. They reach
   production, if ever, by hand, after review, and never as part of a deploy. None has been run anywhere yet.
5. Row level security is on every consumer table by `auth.uid()`. `lib/my/rls.test.js` proves it on a real Postgres (PGlite) with two
   people, but that is not Supabase: the same checks must be repeated on the staging project (`supabase/consumer/README.md`, "Verify
   on staging") before any real person uses it. There is no storage bucket yet because My VoltMira saves no files.
6. My VoltMira never holds the service role key. It acts as the signed-in person, so the policies are the authorization.

## Creating the staging project (yours to do: it needs your Supabase account)

1. Supabase, New project. Same region as the live one (EU, Stockholm). Name it `voltmira-consumer-staging`.
2. Authentication settings for My VoltMira (passwordless: e-mail code or link, no password, no phone): see
   `supabase/consumer/README.md` (providers, the two e-mail templates, the redirect-URL allow-list, rate limits, optional CAPTCHA).
3. Copy the project URL and the anon key into `.env.local` as `CONSUMER_SUPABASE_URL` and `CONSUMER_SUPABASE_ANON_KEY`, add
   `ANALYSIS_SIGNING_SECRET` (a random 32-byte hex string) and the live reference as `PRODUCTION_SUPABASE_REF`. My VoltMira does not
   need the service role key: leave it out of the app's environment. Never paste a key into a chat or commit it.
4. Check the lock: `node --test lib/consumerDb.test.js`, then start the app and call `consumerDbStatus()`; it must answer `ok`
   with the staging reference. Pointing `CONSUMER_SUPABASE_URL` at the live project must answer `is_production`.
5. Run `supabase/consumer/001_my_voltmira.sql` in the staging SQL editor only, then follow "Verify on staging" in
   `supabase/consumer/README.md`.

## Vercel

When the consumer platform deploys, give it its own variable set (`CONSUMER_SUPABASE_*`, a separate staging project for Preview and,
after review, a separate production project). Never reuse the installer project for consumer data, even in production.
