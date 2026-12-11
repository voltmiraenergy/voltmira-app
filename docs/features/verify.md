# The proposal check (`/verify`) - Sessions 2A and 2B: document understanding and the independent check

A consumer adds an installer's proposal, sees exactly what would be sent, lets an AI model read it, and then reviews and corrects every
value before anything counts. The page is `/verify` (Romanian), `/en/verify`, `/ru/verify`. It is **indexable**: in the sitemap (`app/sitemap.js`,
priority 0.9), with a canonical link and no `noindex`, and reached from the header's menu ("Check an offer you received") and the homepage. It stores nothing.

Scanned documents and 12-month bills (Session 2C) are not built. What exists is the document side (turning a file into a structured, source-backed,
confirmed offer) and the independent check of that offer. The methods behind the check, with every formula, source and limit, are in
`docs/engineering/methods.md`. Everything below describes what the code does today (updated 2026-12-11; the audit of what is missing is
`docs/engineering/verify-audit-2026-12.md`).

## The flow

The step bar shows **four steps**: *The offer*, *The numbers*, *Your home*, *The label* (`app/_verify/main.js`). The preview of what is sent
belongs to the first step; reading, review and confirmation belong to the second.

**Step 1, the offer.** Three ways in: *I have the file* (a file, below), *I will type the numbers* (`#typeBtn`, or `/verify#quick`: price, kWp, inverter kW,
usable battery kWh, kind of system, promised production, saving and payback, installer; it goes **straight to step 3**, every value marked as the
person's own), or one of three invented demonstration proposals. Under the quick form, *Enter every line of the offer* (`#manualBtn`) opens the full
form of step 2 with whatever the quick form already holds.

1. **Add a file.** A PDF with text, an `.xlsx` workbook or a CSV. **One file per check.** The file is read **in the browser**, in a Worker
   (`lib/readerWorker.js`), which has no page, no cookies and no storage and is stopped after 20 seconds. A PDF's rows are rebuilt from the
   positions of its text (`lib/pdfRows.js`), a workbook's visible sheets become `R<row>: a | b` lines (`lib/sheetRows.js`; hidden sheets are
   skipped and named), a CSV's delimiter is detected (`lib/csvRead.js`).
2. **Preview.** The text of the pages the reader chose (`lib/docPages.js`), **masked** as far as it can be (`lib/redact.js`), in a box per page
   the person can edit. What is in the box is exactly what is sent. Masked pieces are listed with a button to put each back. The send button
   needs the consent box.
3. **Read.** `POST /api/offer-read` with `{ consent, source, lang, fileName, pages }`. The server asks the model for the structured offer with
   the proposal as untrusted data and a strict schema (`lib/offerReader.js`), then **checks** what came back: each value must have a quote that
   is on its page and contains the value, units are forced, money is never accepted as a capacity, quantities times prices are re-computed.
4. **Review.** The offer as a form (`app/_verify/review.js`): every value beside the words it was read from ("Found in the text", "Words found,
   but not this number", "Not found in the text"), every value editable, lines addable and removable. A value the person changes becomes
   theirs and keeps the original reading beside it. Problems are listed first, with the fix that would make the arithmetic work when there
   is exactly one.
5. **Confirm.** Nothing counts until the person ticks the box (`#rvConfirm`) and continues (`#rvDone`), which goes **straight to step 3** (the
   separate "ready to check" screen of November is gone). The confirmed offer (`voltmira-offer`, version 1) can be downloaded or copied as JSON.
   It exists only in the page. Above the full form, the numbers that matter are shown as cards (`app/_verify/keycards.js`).

Manual entry gives the same structure; every typed value is marked as the person's own (`kind: "user"`), never as read from a document, and
needs no confirmation box.

**The scope of the offer** (what the price includes: mounting, cabling, DC and AC protection, earthing, monitoring, meter, grid application,
permits, commissioning, documents, maintenance). The model answers each item as `{ value, page, quote }` like every other field of
`OFFER_SCHEMA`, and `checkOffer` keeps "included" or "excluded" only when its quote is on its page. Until 2026-12-11 the code read a
`status` key that the schema does not have, so a real reading reported every item as not stated; the development mock and the demos used
the same wrong key, which hid it. Both now follow the schema, and `lib/offerReader.test.js` checks the mock and every demo against
`OFFER_SCHEMA` itself.

**The demonstration proposals** (`lib/offerDemos.js`, written to `app/_verify/demoData.json` by `scripts/build-demos.mjs`, which the page imports; `lib/offerDemos.test.js` fails while the two
disagree) are for seeing how a check looks without a file: *a home with a battery* (Romanian; one value is misread on purpose, so the review has a flag to show), *a workshop that works in
daylight* (Romanian; a complete, consistent proposal: nothing red) and *a proposal with gaps* (Russian; the line totals do not add up and the payment plan is 110 %, the production is far
above the sun data, and the equipment, warranty and scope are not stated). They are invented, from made-up companies, and say so on the first step, on the review, on the result and in the
exported JSON (`origin: "demo"`). Each is passed through the same checks as a real reading, so its values, quotes and flags are real; each suggests the answers of the last step (a public
street, the supplier, the kind of property, the year's use), which the person can change. Nothing is read from a file and no model is called, so they work in production with reading off.

**Step 3, your home, and step 4, the label** (`app/_verify/check.js`, `pickers.js`, `results.js`, `label.js`, `facts.js`). The person gives the roof's address, its direction and tilt (tiles, with "I do not know"),
   their supplier, their yearly use (or a month's bill), optionally their own price per kWh, **the kind of property** (home, business, farm, commercial: it sets the illustrative direct-use scenarios), for a home how it is used by day, and, folded under "technical" (`#ckMore`), datasheet values typed by hand. `POST /api/offer-assess`
   (`lib/assessRoute.js`) fetches the sun for the roof (an address to coordinates, then PVGIS; the recorded temperatures from NASA POWER only if technical values were typed;
   PVGIS's clipping curve when the offer states both sizes), then `lib/assessOffer.js` returns **evidence records** (`engine/evidence.js`). The result opens with the offer label ("Eticheta ofertei"), then **six parts** kept apart,
   never one score: *The offer's numbers*, *Production on your roof*, *The money*, *Power cut: what keeps working*, *What the offer leaves out*, *The technical side* (`GROUPS` in `results.js`; the
   technical part stays folded when nothing technical could be checked). The My VoltMira dashboard shows the label of the last offer checked. Each finding has a status in words (stated, re-calculated,
   estimated, incomplete, contradiction), its inputs with where each came from, its rule, assumptions, limits and what is missing; then what the check does not cover and
   the questions to ask the installer (copy, print, download as JSON). When the sun cannot be had (address not found, PVGIS down) the assessment still comes back with what
   depends on it incomplete and a notice saying why.

## What leaves the device

| Step | Data | Leaves the device? | Goes to | Kept? |
|---|---|---|---|---|
| Choose a file | the file | no, read in the browser | none | no |
| Read | the masked text of the pages shown in the preview, after the person's edits | **yes** | VoltMira's server, then Anthropic with VoltMira's instructions | VoltMira stores and logs nothing. Anthropic's own terms set its retention. |
| Review | the structured offer | no | none | no, unless the person exports it |
| Check | the confirmed values, the address text, roof direction and tilt, the use and any datasheet values; not the text or the file | **yes** | VoltMira's server; the address text to OpenStreetMap Nominatim, the coordinates to PVGIS (and NASA POWER if technical values were typed) | nothing is stored or logged; PVGIS answers are kept in memory by rounded coordinates |

Masking finds emails, phone numbers, IBANs (checksum-validated), identifiers after their labels (IDNO, IDNP, CUI, CNP, ...), and names and
addresses **only after a label** or a street word. Anything else is for the person to remove in the preview, and the page says so. **The page
never claims a document is anonymous.**

No content in logs: the routes return codes only, a test spies on `console` with sentinel strings, and Sentry events for these paths are
stripped of bodies and query strings (`lib/sentryScrub.js`). The visitor rate limit counts in Upstash or in memory, **never in the live
database** (`lib/consumerLimit.js`); in production the AI routes stay off without Upstash. The new routes import nothing from Supabase
(an import-graph test).

## Limits and refusals (`lib/docLimits.js`)

15 MB per file (CSV 2 MB, `.xlsx` 5 MB compressed and 40 MB declared uncompressed, 400 parts, 25 MB per part), 20 sheets, 5,000 rows and 60
columns per sheet, the first 60 PDF pages read, at most 12 pages and 84,000 characters sent. Checked before parsing: a decompression bomb
and a workbook with macros are refused, an `.xls`, `.xlsm`, `.docx` or protected file is not supported and the message names the alternative
(export to `.xlsx`, CSV or a PDF with text), a scanned PDF is said to be a scan (scans are Session 2C). Formulas are never evaluated (the
reader returns stored cell values), macros and links are never run or followed.

## Switches

| Variable | Effect |
|---|---|
| `OFFER_READ=on` | with `ANTHROPIC_API_KEY` (and, in production, the Upstash variables) turns automatic reading on. Off: `/verify` offers manual entry only. |
| `OFFER_READ=mock` | development only: answers every request with one invented proposal (with one value misread on purpose) and no model call. Ignored when `NODE_ENV` is production. |
| `OFFER_EXTRACT_MODEL` | the model (default `claude-opus-5`) |
| `OFFER_ASSESS=off` | switches the independent check off (it uses no AI and no key, so it is on otherwise) |

**Keep `OFFER_READ=on` out of production until `docs/features/offer-reading-eval.md` says `Gate: PASSED`** (`eval/README.md`).
While it is not validated, the review screen always says "Automatic reading has not been tested on real proposals. Check every value against
your document."

## Files

Page: `lib/toolPage.js`, `app/_landing/verify.html`, `app/_landing/i18n-verify{,-ro,-ru}.mjs`, `app/{,en/,ru/}verify/route.js`,
`app/_verify/{dom,read,preview,review,main}.js`, `app/_verify/demoData.json`, `public/verify/verify.css`; the browser bundles are built by `scripts/vendor-verify.mjs`
into `public/verify/vendor/` (git-ignored; `predev` and `prebuild` run it, `npm run vendor:verify` runs it by hand). The page has no inline
script, so its policy (`lib/csp.js`, the tool policy) allows scripts and workers from this site only and `connect-src 'self'`.
Reading: `lib/readerWorker.js`, `lib/docLimits.js`, `lib/pdfRows.js`, `lib/sheetRows.js`, `lib/csvRead.js`, `lib/docPages.js`.
Model and route: `lib/offerModel.js`, `lib/offerReader.js`, `lib/offerRoute.js`, `lib/offerMock.js`, `lib/readerStatus.js`, `app/api/offer-read/route.js`.
Privacy and safety: `lib/redact.js`, `lib/consumerLimit.js`, `lib/sentryScrub.js`.
The check: `engine/evidence.js` (statuses, grades, the ceiling rules, the rule for a red outcome), `engine/flows.js` (monthly and hourly flows, value, payback), `engine/economics.js` (the one
financial calculation shared with Discover and the quick check: scenarios by kind of property, ranges, comparison of a claim, sensitivities), `engine/electrical.js`
(string screening), `lib/tariffRegister.js`, `lib/economicsPrices.js`, `lib/assess{Common,Arith,Scope,Energy,Financial,Technical,Questions,Codes,Offer}.js`, `lib/assessRoute.js`, `app/api/offer-assess/route.js`,
and the page side `app/_verify/{check,results,facts}.js`.
Traceability (Phase 1, 2026-12-11): `lib/findingFields.js` (what each check observed and expected, and how), `lib/fieldState.js` (one plain state per value, and the
corrections the person made), `lib/runManifest.js` (what a check ran on, and a rerun from it). See `docs/engineering/methods.md`, sections 1.1 to 1.3.
Evaluation: `scripts/eval-offers.mjs`, `lib/evalOffers.js`, `eval/`.
Libraries: `unpdf` 2.1.0 (PDF.js 6.4.299, which closes the advisory GHSA-hq66-cqwq-w95j that affected 6.1.200), `read-excel-file` (maintained,
MIT, no formula engine) and `fflate` (an explicit dependency, used only to check declared archive sizes before parsing).

## Tests

`npm test` covers every module above, the check included (hand-computed examples for each check, conservation identities over random years, a 400-case fuzz of random offers and
answers that must give valid, finite, serialisable records, and a render of 70 fuzzed assessments in each of three languages that must not throw, leave a hole or show a key), with invented fixtures (`lib/fixtures/`, hostile workbooks built from raw OOXML in
`lib/xlsxFixtures.testutil.js`). `lib/verifyPage.test.js` covers the page's copy in three languages (every string worded, none left in English,
every string the scripts ask for present, the design rules, no claim of certification or anonymity, the privacy statements, the policy).
The browser flow (PDF, workbook, refusals, manual entry, Russian, 320 to 1440 px) is exercised against a running server in `OFFER_READ=mock`
mode; it proves the page and the plumbing, **not** the model's reading. The My VoltMira journeys 2 and 3 (`scripts/my-e2e/`) run a demo and a
mock-read offer through the four steps and save the result; they were repointed to the four-step page on 2026-12-11.
`lib/runManifest.test.js` runs a check through the route, signs it, saves it as a row and runs it again from its manifest: the same assessment
comes back. `lib/findingFields.test.js` checks every finding of 300 random offers against the written confidence, severity and review rules.

## Not yet

Scanned PDFs and photos and electricity bills of 12 or more months, and a way to give hourly consumption (Session 2C: the model already measures direct use from hourly data); the datasheet reader and a verified equipment library (Session 3); independent alternative
configurations. The model's reading has not been measured on real proposals (the gate above). **The Moldovan crediting mechanism behind every money result is unverified**
and is the owner's or counsel's to confirm (`docs/engineering/methods.md`, section 6). No price is judged: there are no sourced market prices.
