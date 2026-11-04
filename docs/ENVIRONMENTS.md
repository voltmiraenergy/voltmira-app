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

Nothing consumer-specific is stored yet, and nothing should be until the staging project exists.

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
4. Consumer migrations live in `supabase/consumer/` (none yet) and run on staging only. They reach production, if ever, by hand,
   after review, and never as part of a deploy.
5. Row level security is on every consumer table by `auth.uid()`, and the private bucket has owner-only policies. Both are tested
   on staging before any real person uses it.

## Creating the staging project (yours to do: it needs your Supabase account)

1. Supabase, New project. Same region as the live one (EU, Stockholm). Name it `voltmira-consumer-staging`.
2. Authentication settings, as `docs/SECURITY.md` already lists: leaked-password protection on, minimum password length 8.
3. Copy the project URL, the anon key and the service role key into `.env.local` as `CONSUMER_SUPABASE_URL`,
   `CONSUMER_SUPABASE_ANON_KEY`, `CONSUMER_SUPABASE_SERVICE_ROLE_KEY`. Add the live reference as `PRODUCTION_SUPABASE_REF`.
   Never paste a key into a chat or commit it.
4. Check the lock: `node --test lib/consumerDb.test.js`, then start the app and call `consumerDbStatus()`; it must answer `ok`
   with the staging reference. Pointing `CONSUMER_SUPABASE_URL` at the live project must answer `is_production`.
5. Session 2 adds `supabase/consumer/*.sql`. Run them in the staging SQL editor only.

## Vercel

When the consumer platform deploys, give it its own variable set (`CONSUMER_SUPABASE_*`, a separate staging project for Preview and,
after review, a separate production project). Never reuse the installer project for consumer data, even in production.
