# VoltMira 2.0, Phase 0 audit (2 November 2026)

The brief repositions VoltMira from solar quoting software for installers to an independent energy advisor for consumers. This is the
map the brief asks for before anything is rebuilt: what can be reused, what must change, what should be archived, what exists in the
calculation engine, what is missing, and the smallest safe way forward.

Work is on branch `consumer-v2`, cut from `security-hardening` (17b2a69) with the landing work still uncommitted. Nothing is deployed
and no migration has been run. The installer product is untouched and still reachable at `/login`.

## Update, 3 November 2026 (session 1 of the refinement plan)

Decided since this audit was first written: consumer only (no installer dashboards, subscriptions, commissions or marketplace), on-grid
first, `/` in Romanian, Romanian, Russian and English offered (Ukrainian kept only for old links), a separate Supabase project for
anything that is stored, and payments through a provider abstraction with Victoriabank later (no API is assumed until its documents exist).

| Item | State |
|---|---|
| `/` Romanian, `/en`, `/ru`, `/ro` redirects to `/`, `/uk` stays reachable with `noindex` | done, tested in production mode |
| "Notify me" form | removed; a mailto card replaces it (`docs/features/landing-v8.md`) |
| Free-tier copy and the price note | "Every important safety warning" is now "Warnings when an offer's numbers do not add up". A price with no source reads "Insufficient verified market data to assess this price." |
| Environment guard | `lib/consumerDb.js`, `docs/ENVIRONMENTS.md`: local development is the live project, so consumer data may not go there |
| Reading electricity bills | built and tested, off unless `BILL_READ=on` and a key are set (`BILL_READ=mock` previews it in development with invented bills); the real model call has not been run against a real bill |
| Confidence says what it rests on | done: bills (none, one, some months, a year) and the consumption profile (estimated or measured) |
| Privacy page | bill reading, request logs and the homepage estimate described; still written for the installer product and in English only: it needs a consumer rewrite with counsel |

Not done, by design, until the staging project exists: sign-in for consumers, saved documents, the Energy Passport, payments, the
equipment catalog, reading offers (the quote check still takes typed numbers), the report PDF. The sections below are the original audit;
where a later decision overrides one, the item says so.

## 1. Already built on this branch

| What | Where | Status |
|---|---|---|
| New homepage in four languages: two doors (discover, verify), pledge, live tools, honest status | `app/_landing/landing-v8.html`, `public/landing/v8/`, `app/_landing/i18n-v8*.mjs` | working, tested |
| Roof direction and tilt, three system sizes against doing nothing, an evidence block and a confidence level on the estimate | `lib/estimateCore.js` (`sunFor`, `cleanOrientation`, `options`, `baseline`, `evidence`), `app/api/estimate/route.js` | working |
| Quote check: production against PVGIS, size against use, saving against tariff, payback against our scenarios at the offer's own price, what the offer does not state, questions to ask | `lib/quoteCheck.js`, `app/api/quote-check/route.js` | working, 19 tests |
| Confidence in words (insufficient, low, moderate, high), never a percentage, with what it rests on | `lib/confidence.js` | working, tested |
| Electricity-bill reading with checks and a review step (off by default) | `lib/billReader.js`, `lib/billRoute.js`, `lib/billPeriods.js`, `lib/uploadCheck.js`, `app/api/bill-read/route.js` | built, tested with a fake model client |
| Central report prices (299 MDL, 499 MDL, one time), checkout closed | `lib/reportPricing.js` | config only |

The quote check is deliberately narrower than the brief's verify workflow: it takes typed numbers, not documents. It never rates the
price (there is no sourced price list), never claims technical compatibility (there are no datasheets in the system), and says so in
the result.

## 2. Reusable as it is

| Module | What it gives the consumer product |
|---|---|
| `engine/engine.js` | The three-scenario simulation (pessimistic 0.92, expected 1.00, optimistic 1.08 of the PVGIS yield, with panel degradation and tariff growth), net billing, 1:1 net metering, Ukraine's green tariff, financing, subsidies. One source for every payback number. |
| `engine/pvgis.js` | PVGIS 5.2 yield for a place, tilt and direction with 14% system losses, the monthly shape, the year-to-year variability and the radiation database and years, the loss breakdown, hourly series and yearly irradiation; cached 30 days. Rounds coordinates to 2 decimals in cache keys. |
| `lib/estimateCore.js`, `lib/leadSizing.js` | Address to sized system, shared by the website and the lead assistant. |
| `lib/prosumerPrice.js`, `lib/tariffRules.js`, `lib/tariffStore.js` | The operator's published monthly buy-back table, and versioned tariff rules with an admin screen. The consumer checks still read the engine's constants; the versioned tables are the right source for the next step. |
| `lib/ratelimit.js`, `lib/csp.js`, `lib/landing.js` | Shared rate limiting (Upstash, Postgres, memory), a hash-based CSP for static pages, per-language server rendering. |
| `lib/renderProposalPdf.js`, `lib/pdfRoutes.mjs`, `lib/docx.js` | Chromium PDF rendering on Vercel (with the tracing rule that bit once already) and Word output, for the report and the negotiation kit. |
| `lib/claudeClient.js`, `lib/agentLoop.js`, `lib/aiLimits.js` | A server-only Claude client with refusal fallback, a tool loop, and AI call caps. |
| Supabase auth, signed-URL storage pattern (`pay-proofs`, `job-photos`, `deal`) | The pattern for private consumer documents. |
| i18n plumbing (`data-i18n`, per-language routes, hreflang, FAQ markup) | Romanian, Russian, English and Ukrainian pages. |

## 3. Reusable with changes

| Module | Change |
|---|---|
| `lib/aiLimits.js` | Caps are per workspace (installer). Consumers need per user and per IP caps, with a daily ceiling per document. |
| `app/layout.jsx` metadata, the login form, `lib/i18n.js` strings, `/demo` | Still speak installer ("the quoting tool you can fact-check", "installer" on the login form). Login becomes the consumer sign-in for the Energy Passport. |
| `lib/estimateCore.js` | Takes the home's use pattern for self-consumption. Property categories (house, business, farm, commercial) need load profiles before the estimate can claim to adapt. |
| Self-consumption in `engine/engine.js` | A propensity of about 55% of consumption, capped by production. Honest for a home, coarse for a farm with seasonal irrigation or a shop with daytime load. Needs hourly or monthly profiles. |
| Battery model in `engine/engine.js` | A shift of up to half of daily use at 90% efficiency. Fine for a first estimate, not for hybrid or off-grid sizing. |
| Storage policies | New bucket and RLS per user and property, not per company. |

## 4. Installer modules to archive (do not delete)

`app/(app)`: leads, projects (quote editor), jobs, service, studio, traction, fees, team, catalog (as an installer catalog), settings
(company), portfolios and the bankability layer (developer and lender workflow), grid-connection filings, the deal room, proposals and
signing (`app/p/[code]`), pay links. `lib/`: the installer-side `*Actions.js`, `feeActions`/`jobFees`/`feeAdmin` family, `billing*`,
`plans`, `paddle` for installer billing, lead channels and agent, referral, invoicing. SQL: the fee, plan, credit and CRM migrations.

They keep working for existing accounts. They are not marketed any more (the homepage no longer mentions them).

## 5. Conflicts with the brief that need a decision

1. **Job fees are a commission on installers.** The brief says no installer subscriptions or commissions. `lib/jobFees.js` charges
   99 lei per kW per won job (cap 2,990, two free per company). It is switched off (`JOB_FEES` unset, billing marked no-go), and it should
   stay off: archive it and drop it from the product plan.
2. **Installer billing (Paddle, plans, credits)** has no role in a consumer product. The report checkout needs its own entitlement table
   and a server-side payment confirmation.
3. **Ukrainian.** Decided: not required. The homepage keeps `/uk` for old links only (`noindex`, out of the menu and hreflang).
4. **Romanian primary.** Decided and done: `/` is Romanian and `/en` English; nothing redirects by `Accept-Language` or country.
5. **The local development database is the real Supabase project.** Confirmed (`docs/ENVIRONMENTS.md`). `lib/consumerDb.js` refuses it; any
   consumer table work waits for a separate staging project that you create.

## 6. What the engine can and cannot claim today

Real and checked: PVGIS yield by place, tilt and direction; a planning range of 92% to 108% of that yield; three payback scenarios;
net billing and 1:1 net metering; the cost of doing nothing; a price per kW from an offer; payback at an offer's own price.

Not real yet, so the homepage does not claim it: load profiles by property category, hourly self-consumption, string and inverter
compatibility (cold open-circuit voltage, MPPT window, current), voltage drop and cable sizing, protection checks, battery or
off-grid sizing from autonomy, a price reference with named suppliers, an equipment library, document reading.

The cost per kW in the engine (1,050 EUR) is a planning assumption, not a market price. The estimate labels it so ("assumed cost, a
planning figure, not a quote"), and the quote check refuses to judge a price against it.

## 7. Brief against reality

| Brief section | State |
|---|---|
| 2 Two homepage actions | Done on the homepage; both lead to working tools. |
| 3 Discover | Partial: address, bill (typed, or up to three read from files behind `BILL_READ`), roof direction and tilt, three options, no-investment baseline, assumptions and confidence. Missing: category, a full year of bills, appliances, future changes, budget, preferred system type, hybrid and off-grid. |
| 4 Verify | Partial: manual entry only. Missing: PDF, Excel and photo upload, AI extraction with a review step, original and confirmed data stored separately, battery and equipment checks. |
| 5 Price reality check | Principle in place (no verdict without a source). Missing: supplier price data with date, validity and availability. |
| Negotiation kit | Partial: a copyable list of questions. Missing: the PDF. |
| 6 Engine | On-grid yes, hybrid and off-grid no, engineering validation no. |
| 7 Equipment library | Not started. |
| 8 Evidence and sources | Partial: a receipt per number on the page. Missing: a stored evidence record and a bibliography in a report. |
| 9 Confidence | Done in words (`lib/confidence.js`). |
| 10 Energy Passport, 11 Dashboard | Not started (needs consumer accounts). |
| 12 Monetization | Prices configured, checkout closed, no entitlement logic. |
| 13 Design | Done on the homepage. |
| 14 Languages | Done on the homepage. |
| 15 Security and privacy | See below. |

## 8. Security and privacy

What exists and carries over: row level security by company, signed URLs for private files, hash-based CSP, rate limiting that works on
serverless, a honeypot, Turnstile on sign-up, the Claude key kept on the server, input length caps.

What the consumer product needs and does not have:

- Row level security by user and property, a private bucket for bills and offers with a size and type allow-list, deletion and a
  retention rule, an audit trail that never logs document contents.
- Extraction from documents: send only the fields needed, treat the file as untrusted, put a review step before anything counts as a
  fact, and defend against instructions hidden in a document. No training on user documents without an explicit opt-in.
- Legal review of the applicable Moldovan personal-data rules and of the privacy policy. This audit does not cite statutes: have counsel
  confirm them.

Findings from reading the code:

- The public estimate and quote check store nothing about a visitor. They do send the address to OpenStreetMap's Nominatim and the
  coordinates to PVGIS. Both are named on the homepage, in the FAQ and on `/credits`.
- Nominatim allows about one request a second for an application. Two visitors searching in the same second can get "address not
  found". The page reuses the estimate's coordinates for the quote check so one visitor does not look up twice, but real traffic needs a
  commercial or self-hosted geocoder.
- `unpdf` is now used by `lib/billRoute.js` to take text out of a PDF bill; the quote check will use it for offers.
- `docs/SECURITY.md` still lists its pre-launch checklist unticked. Confirm each in the Supabase dashboard, and run
  `supabase/check-security.sql` before any consumer data is stored.

## 9. Smallest safe path

Phase 1 is a working end to end flow, not mockups. Already done: homepage, estimate, quote check. Next, in this order, each behind a
flag until tested:

1. Consumer sign-in on the existing Supabase Auth, with a `consumer` role kept apart from installer workspaces.
2. A property record (category, address, roof, existing equipment) and an Energy Passport page that lists analyses.
3. Bill upload to a private bucket, entered by hand first (twelve monthly figures), so the estimate can use real consumption.
4. Offer upload with the same review-before-trust screen, then AI extraction behind it.
5. A stored analysis run (inputs, method, sources, assumptions, timestamp, confidence), which is what the PDF and the bibliography read.

Proposed tables (not created, no SQL run): `consumer_properties`, `consumer_documents` (original file), `consumer_extractions`
(confirmed values, with source and verification status per value), `analysis_runs` (the evidence record), `report_entitlements`
(granted only after a verified server-side payment). Every one with row level security by `auth.uid()`.

Phases 2 to 5 follow the brief: equipment library and compatibility (needs datasheets with source and version), reports and payments,
the passport with monitoring interfaces, then hybrid and off-grid.

## 10. Decisions for you

- Archive the job-fee module and drop installer billing from the plan?
- Keep Ukrainian?
- Make `/` Romanian?
- Which payment provider for the reports (the installer product used Paddle)?
- A separate Supabase project for consumer data before any upload feature is built?
