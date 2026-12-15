# The proposal check (`/verify`) - Sessions 2A and 2B and Verify Phases 2 to 9: document understanding, the equipment register and the independent check

A consumer adds an installer's proposal, sees exactly what would be sent, lets an AI model read it, and then reviews and corrects every
value before anything counts. The page is `/verify` (Romanian), `/en/verify`, `/ru/verify`. It is **indexable**: in the sitemap (`app/sitemap.js`,
priority 0.9), with a canonical link and no `noindex`, and reached from the header's menu ("Check an offer you received") and the homepage. It stores nothing.

Since Verify Phase 2 (2026-12-11) one check takes **several documents** (the offer, an annex, datasheets, a bill), and **scans and photos** are
read as pictures. Twelve-month bills are not read yet (the bill role is accepted but not sent: Phase 5). What exists is the document side
(turning files into one structured, source-backed, confirmed offer) and the independent check of that offer. The methods behind the check, with every formula, source and limit, are in
`docs/engineering/methods.md`. Everything below describes what the code does today (updated 2026-12-11; the audit of what is missing is
`docs/engineering/verify-audit-2026-12.md`).

## The flow

The step bar shows **four steps**: *The offer*, *The numbers*, *Your home*, *The label* (`app/_verify/main.js`). The preview of what is sent
belongs to the first step; reading, review and confirmation belong to the second.

**Step 1, the offer.** Three ways in: *I have the file* (a file, below), *I will type the numbers* (`#typeBtn`, or `/verify#quick`: price, kWp, inverter kW,
usable battery kWh, kind of system, promised production, saving and payback, installer; it goes **straight to step 3**, every value marked as the
person's own), or one of three invented demonstration proposals. Under the quick form, *Enter every line of the offer* (`#manualBtn`) opens the full
form of step 2 with whatever the quick form already holds.

1. **Add files.** PDFs (with text or scanned), `.xlsx` workbooks, CSVs, and photos (JPEG, PNG, WebP), **up to 6 per check**
   (`MAX_DOCS`, `lib/offerModel.js`); more can be added from the preview (`#pvAddIn`). Each file is read **in the browser**, in a Worker
   (`lib/readerWorker.js`), which has no page, no cookies and no storage and is stopped after 20 seconds (45 while it draws pictures). A PDF's
   rows are rebuilt from the positions of its text (`lib/pdfRows.js`), a workbook's visible sheets become `R<row>: a | b` lines
   (`lib/sheetRows.js`; hidden sheets are skipped and named), a CSV's delimiter is detected (`lib/csvRead.js`). Each document gets an id
   (`D1`, `D2`, ...) and a **SHA-256 of its bytes**, computed in the browser before the bytes go to the Worker (`lib/docSet.js`); the same
   file added twice is refused by its hash, whatever its name, and the message names the file it repeats.
   - **Scans.** A PDF without a text layer is drawn page by page **in the Worker** (PDF.js on an `OffscreenCanvas`, at most 12 pages, white
     background), each page a JPEG of at most 1,568 px on its long side. A browser without `OffscreenCanvas` gets the old "this is a scan" refusal.
   - **Photos.** Their size is read from the file's header without decoding (`imageSize`, `lib/docLimits.js`; over 50 megapixels is refused),
     then the picture is turned the way the camera held it, drawn on white, scaled to at most 1,568 px and saved as a new JPEG, which leaves
     the camera's data (place, time, device) behind. HEIC is not supported (the page says to export it as JPEG).
2. **Preview.** One section per document, with **what it is** (a select: the offer or a part of it, a datasheet, a bill, something else),
   guessed from its words (`guessRole`) and changeable. The text of the pages the reader chose (`lib/docPages.js`; for a datasheet, the pages
   with technical values, `specPages`) is **masked** as far as it can be (`lib/redact.js`), in a box per page the person can edit. What is in
   the box is exactly what is sent. Masked pieces are listed with a button to put each back. A picture is shown as itself, with a
   **black-out** (`app/_verify/blackout.js`): drag over what should not be sent (on a phone, *Draw boxes* first), or black out the top or
   bottom in steps of 12 %, with undo; the boxes are burnt into the JPEG that is sent, so **the black is what leaves the device**. A bill or
   "something else" is listed but not sent, and the page says so. The send button needs the consent box; its wording changes when pictures
   are sent (it says they may show personal details the masking cannot see).
3. **Read.** Each document on its own, offers first: `POST /api/offer-read` with `{ consent, source, lang, fileName, variant, pages }` for
   text, or `images` (base64 JPEGs after page markers) for pictures; a datasheet goes to `?role=datasheet` with the models the offers name.
   An offer's pages with technical values are also sent to the datasheet reader. The server asks the model for the structured offer with the
   proposal as untrusted data and a strict schema (`lib/offerReader.js`, `lib/datasheetReader.js`), then **checks** what came back: each value
   must have a quote that is on its page and contains the value, units are forced, money is never accepted as a capacity, quantities times
   prices are re-computed. A value read from a picture cannot be checked against text, so it is graded **"read from an image"** and the
   review asks the person to check it against their document. The schema sent to the model is a **wire form** (`lib/wireSchema.js`): no
   unions, numbers as strings, yes/no as `"true"`/`"false"`/`""`, because the structured-output service refuses schemas with more than 16
   union parameters (the old offer schema had 80). The answer is turned back and checked against the real schema before anything else.
   Reading stops at the first rate-limit or network refusal, and the review names the documents that could not be read.
4. **Several readings become one offer** (`lib/docMerge.js`). The first offer document is the main one; an annex fills what it does not say.
   **Where two documents say different things about the same value, the value is left empty and both readings are kept** (`conflict`, each
   with its document, page and quote). Nothing is picked silently: the review shows a chooser with every reading and *Not sure: leave it
   out*, the key card says "Documents disagree" and never shows a total of the lines instead, and **a value nobody chose is not used by any
   check** (`disputed()` in `lib/assessCommon.js`; the price is not replaced by the lines' sum, the result says how many values were left out
   and offers to choose them). Numbers count as the same within 0.1 % (or a cent), names once legal forms, accents and punctuation are set
   aside. Datasheet readings are kept per product (model names compare without spaces, dashes or case), and each is compared with the offer:
   a datasheet for another model, another column of the same sheet, or a model the offer does not name is **said** (a flag), never used
   silently.
5. **Review.** The offer as a form (`app/_verify/review.js`): every value beside the words it was read from ("Found in the text", "Words found,
   but not this number", "Not found in the text"), every value editable, lines addable and removable. A value the person changes becomes
   theirs and keeps the original reading beside it. Problems are listed first, with the fix that would make the arithmetic work when there
   is exactly one. With several documents every value says which document and page it came from, and each datasheet has its own section
   (`renderSheets`), its temperature coefficients with their units as printed (%/°C, %/K, mV/°C, ...).
6. **Confirm.** Nothing counts until the person ticks the box (`#rvConfirm`) and continues (`#rvDone`), which goes **straight to step 3** (the
   separate "ready to check" screen of November is gone). The confirmed offer (`voltmira-offer`, version 1) can be downloaded or copied as JSON.
   It exists only in the page. Above the full form, the numbers that matter are shown as cards (`app/_verify/keycards.js`), and above them,
   since Phase 7, one sentence says what VoltMira understood (`app/_verify/understood.js`, from `understoodOf` in `lib/clarify.js`: the
   panels, the inverter, the battery, the price with or without VAT, the seller and the place, each only when the documents give it) and how
   many questions about the home come next. It follows the form: a correction made below shows in it.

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
   their supplier, their use in one of four ways (step 3's `#useMode`, since Phase 5: kWh a year, a month's bill, twelve months typed from their bills, or a smart meter's CSV export read on the device by `lib/meterFile.js`, with the unit asked only when the file does not say it), optionally their own price per kWh, **the kind of property** (home, business, farm, commercial: it sets the illustrative direct-use scenarios), and for a home how it is used by day. **It asks for no technical value** (since Phase 4: the typed datasheet form is gone and the request's `tech` is always `null`); it fills the address from the offer's town and says so (`#ckFilled`). The equipment's values come from the equipment register when the offer names a model exactly, from a near model the person confirmed on the review (Phase 3's register strip), or from a datasheet the person added and confirmed (`docs/engineering/methods.md`, section 1.5). `POST /api/offer-assess`
   (`lib/assessRoute.js`) fetches the sun for the roof (an address to coordinates, then PVGIS; the recorded temperatures from NASA POWER when the panels or the inverter are known, from the register or a datasheet;
   PVGIS's clipping curve when the offer states both sizes; since Phase 5 the offer's mounting goes to PVGIS, every possible roof is read when the tilt or direction is "I do not know", and PVGIS's hourly year when a meter file was given), then `lib/assessOffer.js` returns **evidence records** (`engine/evidence.js`). The result opens with the headline, the findings to read first (critical, then major), the offer label ("Eticheta ofertei") beside the questions, then
   **seven areas** kept apart, never one score, each with one of five labels from a written table (`lib/offerVerdicts.js`, since Phase 6): *Document quality*, *Production*, *Fit to your use*,
   *Financial assumptions*, *Completeness* (with the item-by-item completeness table), *Equipment documentation*, *Technical* (the technical area stays folded when nothing technical could be
   checked). The findings in each area come most severe first. The My VoltMira dashboard shows the label of the last offer checked. Each finding has a status in words (stated, re-calculated,
   estimated, incomplete, contradiction), its inputs with where each came from, its rule, assumptions, limits and what is missing; then what the check does not cover and
   the questions to ask the installer (copy, print, download as JSON). When the sun cannot be had (address not found, PVGIS down) the assessment still comes back with what
   depends on it incomplete and a notice saying why.

**Step 3 asks one question at a time** (Phase 7, `lib/clarify.js`, `CLARIFY_VERSION` 2026-12-14.1; `app/_verify/check.js`). For each of the six things about the
home the checks can use (the place, the use, the supplier, the roof's direction and tilt, the home's day, the kind of property) the plan
knows which areas need it, whether a document gives it (the offer's place; a bill added as a document is not read, so it cannot give the
use), whether a trusted source does (none for the supplier: there is no verified map of the two supply areas, so it is never guessed from
the place), whether an estimate can stand in (the roof: the range of possible roofs; the day: the usual home's; the kind: a home) and how
much it changes the result. It asks what nothing else gives, highest impact first, at most three: every high one (the place, the use, the
supplier in Moldova), then a medium one while there is room (the roof; the home's day for a home without a battery; the kind of property
above 15 kWp). Nothing technical is ever asked. Each question has a one-line "why we ask", what happens without it, Next, Skip (which
empties the field, so nothing half-typed is sent), Back, and "Show all the questions at once" (the whole form, as before). A word in the
use box is refused on Next with the box's name. When nothing needs asking (a demonstration, a saved property, earlier answers) the whole
form is shown as before. The answers stay in the tab (`sessionStorage`, key `vm.verify.home.v1`; a demonstration's invented answers and
the offer's own place are never kept) and the page says so; the set of questions is settled by the first result, so a second offer for
the same property is checked on the same answers or the same estimates and the two stay comparable. **A skipped answer holds back only the
checks that need it**: without the use, the fit and money; without the supplier, the money; without the place, the production and money;
everything else is still checked. The result opens with a note naming what waits and what was estimated, and a button that asks only the
skipped questions. Measuring is for evaluation runs only (`clarifyStats`, `scripts/clarify-eval.mjs`): nothing is counted on the live site.
On the four invented offers every first visit asks three questions (place, use, supplier: none of them names a place); an offer that names
its place asks the use, the supplier and the roof; two questions come only when a saved property or an earlier answer gives one.

## The report (Phase 8)

The report (`lib/offerReport.js`, `REPORT_VERSION` 2026-12-14.1) is a PDF in seven numbered sections, in the person's language:
1. **In short**: the headline, the offer label with its key, the seven areas with their labels, reasons and the section each is reported in, and
   the findings to read first.
2. **The system in the offer**: the installer's own figures (price, size, inverter, battery, each panel, inverter and battery line, the
   installer), each with where it was read, then the document and equipment-papers areas.
3. **The electrical check**: the technical area.
4. **Production**: the offer's yearly figure beside VoltMira's, with its range; VoltMira's twelve months as bars on one scale from zero; the
   production area.
5. **Use and money**: the offer's promised saving and payback beside VoltMira's central payback; a table over the pessimistic, central and
   optimistic scenarios (share used at home, share of the use covered, payback, lifetime net); the fit and money areas. Without the use or the
   supplier there is no table, only a line saying what is missing.
6. **Completeness, risks and questions**: the completeness table, the completeness area, the questions to send first and the others.
7. **Final assessment and limits**: the headline with the weakest area (the summary never reads better than it), what is not covered, every
   assumption, what would complete the picture, the sources with their dates and verification, the disclaimer, and the versions (report,
   check, labels, findings, and the engine's when the run manifest is there).

The installer's figures are always labelled "In the offer (the installer's figures)" and VoltMira's "VoltMira's own figures". Every finding says
what it rests on: the page of the offer (or "not yet confirmed" for a value read but not confirmed), the person's answers, a datasheet, an
assumption, and the public sources by name. Its length follows what was found: no empty section, no blank page (tables break between rows; the
label is never split and shares page 1 with the headline in all three languages on the four demos). The document loads nothing and runs nothing.

It is made from a check just run (`POST /api/offer-report`, from the signed result) or **from a check the person saved** (`GET
/api/my/analyses/[id]/report?lang=`, `lib/my/savedReport.js`): drawn from the saved row as it is, read as its owner (someone else's id, an id
that does not exist and a saved Discover estimate are "not found"), never recomputed, and it says "Made from a check saved on ..." with the
same report code as the original check. The saved-check page shows "Download the report (PDF)" only where the report is switched on. Free.

## Readiness (Phase 9)

- **The report's limits.** Per address 4 a minute and 30 a day; every report made on the site, from a fresh check and from a saved one
  together, 600 a day (`REPORT_LIMITS`, key `offerreport:everyone`); per person 20 saved-check reports an hour. One server draws at most 2
  at once, 4 more wait up to 15 seconds, and the rest are answered 503 `busy` with `Retry-After: 30` (`lib/renderGate.js`, one gate for both
  routes, since both draw in the same Chromium). On 429 and 503 `/verify` says "Many reports are being prepared right now. Try again in a few
  minutes." The saved-check link, followed in the browser, comes back to the saved check with the reason (`?report=rate|busy|failed|missing`)
  rather than a JSON page or a downloaded error.
- **Bodies are read only up to their limit** (`lib/readBody.js`), whether or not the request says its size, and counted in bytes (the old
  check counted characters, so a body of two- or three-byte letters passed at two or three times its limit): `/api/offer-assess`,
  `/api/offer-read`, `/api/offer-report`, `/api/bill-read`, `/api/quote-check` and My VoltMira's JSON and form bodies. Past the limit the
  stream is cancelled and the answer is 413. For scale: Next's own request step holds up to 10 MB of a body before any route sees it, and
  Vercel refuses a body over 4.5 MB before the function runs; these limits are the routes' own, inside those.
- **Regression offers** (`lib/regression/cases.js`): 14 invented cases (the three demos; the home with the roof unknown, twelve months, a
  meter year, a bill, no supplier, no sun; two documents that disagree; a confirmed offer; register equipment with a layout that passes, a
  string too long for the cold, and no layout). Each runs through the assessment's own handler with the outside data recorded, and its digest
  (headline, the seven labels, every finding's status and code, the key figures, the completeness table, the questions, the versions) is
  compared with `lib/regression/expected.json` on every `npm test`. When a change to the results is intended: `npm run regression:update`,
  read the diff, and say why in the commit.
- **The review pack** for an engineer: `npm run review:pack -- --pdf` writes `out/review-pack/` (not committed): for each regression offer the
  request, the full assessment and the report in English and Romanian, with the methods and the reviewer's guide
  (`docs/engineering/review-pack.md`).
- **Bill PDFs** are still parsed on the server when the bill reader is on; the plan to read them in the browser instead is
  `docs/engineering/bill-pdf-sandbox.md` (not built).

## What leaves the device

| Step | Data | Leaves the device? | Goes to | Kept? |
|---|---|---|---|---|
| Choose a file | the file | no, read in the browser | none | no |
| Read | the masked text of the pages shown in the preview, after the person's edits | **yes** | VoltMira's server, then Anthropic with VoltMira's instructions | VoltMira stores and logs nothing. Anthropic's own terms set its retention. |
| Read (scans, photos) | the pictures shown in the preview, with the person's black-out burnt in, as new JPEGs without camera data | **yes** | the same | the same |
| Review | the structured offer | no | none | no, unless the person exports it |
| Check | the confirmed values (datasheet values included), the address text, roof direction and tilt, the use (from a meter file only its 8,760 hourly totals, never the file), and for each document its id, role, kind, page count and SHA-256 (never its text or pictures); not the text or the file | **yes** | VoltMira's server; the address text to OpenStreetMap Nominatim, the coordinates to PVGIS (and NASA POWER when the equipment is known) | nothing is stored or logged; PVGIS answers are kept in memory by rounded coordinates |

Masking finds emails, phone numbers, IBANs (checksum-validated), identifiers after their labels (IDNO, IDNP, CUI, CNP, ...), and names and
addresses **only after a label** or a street word. Anything else is for the person to remove in the preview, and the page says so. Pictures
are **not** masked: there is no text to search, so the person blacks out what they want hidden. **The page never claims a document is anonymous.**

No content in logs: the routes return codes only, a test spies on `console` with sentinel strings, and Sentry events for these paths are
stripped of bodies and query strings (`lib/sentryScrub.js`). The visitor rate limit counts in Upstash or in memory, **never in the live
database** (`lib/consumerLimit.js`); in production the AI routes stay off without Upstash. The new routes import nothing from Supabase
(an import-graph test).

## Limits and refusals (`lib/docLimits.js`)

15 MB per file (CSV 2 MB, `.xlsx` 5 MB compressed and 40 MB declared uncompressed, 400 parts, 25 MB per part), 20 sheets, 5,000 rows and 60
columns per sheet, the first 60 PDF pages read, at most 12 pages and 84,000 characters sent per document, at most 6 documents per check.
Pictures: at most 50 megapixels in, 1,568 px on the long side out, a page under 1,000 px is marked as small; a request with pictures is at
most 3.6 MB, 1.4 million base64 characters per picture and 3.4 million in all (`IMAGE_LIMITS`), and the browser lowers the JPEG quality
(0.82, then 0.7 down to 0.4) until a document fits. The server checks each picture's first bytes, count and size. Checked before parsing: a
decompression bomb and a workbook with macros are refused, an `.xls`, `.xlsm`, `.docx` or protected file is not supported and the message
names the alternative (export to `.xlsx`, CSV or a PDF with text). Rate limits per visitor: offer reads 5 a minute and 15 a day, datasheet
reads 8 a minute and 30 a day (counted apart). Formulas are never evaluated (the
reader returns stored cell values), macros and links are never run or followed.

## Switches

| Variable | Effect |
|---|---|
| `OFFER_READ=on` | with `ANTHROPIC_API_KEY` (and, in production, the Upstash variables) turns automatic reading on. In production it also needs the reader's evaluation gate (`validated` in `lib/readerStatus.js`) or `OFFER_READ_PILOT=on`. Off: `/verify` offers manual entry only. |
| `OFFER_READ_PILOT=on` | production only: lets `OFFER_READ=on` read before the evaluation gate has passed, as a labelled pilot. The review screen keeps the "not tested on real proposals" notice. An explicit decision by the owner (`docs/verify/reader-evaluation.md`). |
| `OFFER_READ=mock` | development only: answers every request with one invented proposal (with one value misread on purpose; a second offer document gets a variant whose total differs, to show a conflict) and every datasheet request with invented datasheets (`lib/datasheetMock.js`), with no model call. Ignored when `NODE_ENV` is production. |
| `OFFER_EXTRACT_MODEL` | the model for offers and datasheets (default `claude-opus-5`) |
| `OFFER_ASSESS=off` | switches the independent check off (it uses no AI and no key, so it is on otherwise) |
| `REPORT_PDF=on` | with `ANALYSIS_SIGNING_SECRET` turns the report on, for a check just run and for a saved one. Off: both routes answer 404 and no link is shown. |

**In production `OFFER_READ=on` reads nothing until `docs/features/offer-reading-eval.md` says `Gate: PASSED`**, unless the owner switches on the labelled pilot (`eval/README.md`, `docs/verify/reader-evaluation.md`). No accuracy may be stated until it also says `Accuracy claim gate: PASSED`.
While it is not validated, the review screen always says "Automatic reading has not been tested on real proposals. Check every value against
your document."

## Files

Page: `lib/toolPage.js`, `app/_landing/verify.html`, `app/_landing/i18n-verify{,-ro,-ru}.mjs`, `app/{,en/,ru/}verify/route.js`,
`app/_verify/{dom,read,preview,blackout,review,keycards,understood,main}.js`, `app/_verify/demoData.json`, `public/verify/verify.css`; the browser bundles are built by `scripts/vendor-verify.mjs`
into `public/verify/vendor/` (git-ignored; `predev` and `prebuild` run it, `npm run vendor:verify` runs it by hand). The page has no inline
script, so its policy (`lib/csp.js`, the tool policy) allows scripts and workers from this site only and `connect-src 'self'`.
Reading: `lib/readerWorker.js`, `lib/docLimits.js`, `lib/pdfRows.js`, `lib/sheetRows.js`, `lib/csvRead.js`, `lib/docPages.js`, `lib/docSet.js` (ids, hashes, roles, order).
Model and route: `lib/offerModel.js`, `lib/wireSchema.js`, `lib/offerReader.js`, `lib/datasheetReader.js`, `lib/docMerge.js`, `lib/offerRoute.js`, `lib/offerMock.js`, `lib/datasheetMock.js`, `lib/readerStatus.js`, `app/api/offer-read/route.js`.
Privacy and safety: `lib/redact.js`, `lib/consumerLimit.js`, `lib/sentryScrub.js`.
The equipment register (Phase 3): `engine/equipment/{index,modules,inverters,batteries,sources}.js` (29 models from makers' datasheets, exact matching, candidates, caveats, battery compatibility lists) and `lib/equipmentLines.js` (an offer's lines against the register; the person's pick on the review). The installer's design check (`lib/designCheck.js`, `lib/stringDesign.js`) uses the same register.
The check: `engine/evidence.js` (statuses, grades, the ceiling rules, the rule for a red outcome), `engine/flows.js` (monthly and hourly flows, value, payback), `engine/economics.js` (the one
financial calculation shared with Discover and the quick check: scenarios by kind of property, ranges, comparison of a claim, sensitivities), `engine/electrical.js`
(string screening: coefficient units, recorded temperatures, per-input currents, the layout search, AC current), `lib/tariffRegister.js`, `lib/economicsPrices.js`, `lib/assess{Common,Arith,Scope,Energy,Financial,Technical,Questions,Codes,Offer}.js`, `lib/assessRoute.js`, `app/api/offer-assess/route.js`,
and the page side `app/_verify/{check,results,facts}.js`. The questions about the home (Phase 7): `lib/clarify.js`, `scripts/clarify-eval.mjs`.
The report (Phase 8): `lib/offerReport.js`, `lib/offerReportRoute.js` (`savedReportHtml`), `lib/my/savedReport.js`, `app/api/offer-report/route.js`,
`app/api/my/analyses/[id]/report/route.js`; both routes are in `lib/pdfRoutes.mjs` (`CHROMIUM_ROUTES`, `WORDED_ROUTES`), so Vercel bundles Chromium and `verify.html` with them.
Readiness (Phase 9): `lib/readBody.js`, `lib/renderGate.js`, `lib/regression/{cases.js,expected.json}`, `scripts/regression-update.mjs`, `scripts/review-pack.mjs`,
`docs/engineering/review-pack.md`, `docs/engineering/bill-pdf-sandbox.md`.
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
mode; it proves the page and the plumbing, **not** the model's reading. The Phase 2 run (four documents: an offer, an annex with another
total, a datasheet and a photo, plus a scanned PDF) checks the hashes and duplicates, the roles, the black-out in the JPEG that is sent, the
scan drawn as a picture, the reading order, the conflict chooser, that a disputed price is never replaced, and step 3's filling, at 320, 390
and 1440 px in three languages. Reading pictures with the real model, Safari's and iOS's `OffscreenCanvas`, and HEIC are **not** tested. The My VoltMira journeys 2 and 3 (`scripts/my-e2e/`) run a demo and a
mock-read offer through the four steps and save the result; they were repointed to the four-step page on 2026-12-11.
`lib/runManifest.test.js` runs a check through the route, signs it, saves it as a row and runs it again from its manifest: the same assessment
comes back. `lib/findingFields.test.js` checks every finding of 300 random offers against the written confidence, severity and review rules.
Phases 3 and 4: `engine/equipment.test.js`, `lib/equipmentLines.test.js`, `engine/electricalTrackers.test.js` (coefficient units, the hot cell, AC current,
per-input assignment, recorded temperatures, the layout search, all on real register values) and `lib/assessTechnicalRegister.test.js` (exact, confirmed
and datasheet sources, the 19-module red, caveats, the layout search, the battery list, protection). The browser runs for Phase 4 (a demo offer naming a Jinko
panel, a Deye inverter and a Huawei battery, at 1440 px in English, 390 px in Romanian and 320 px in Russian, with and without a stated layout) check that step 3
asks for no technical value, the request carries none, the recorded-temperature notice, the AC current, the battery list, the layout search, no red, and no raw key or overflow.
Phase 5: `lib/meterFile.test.js` (separators, units, day-first and month-first dates, the clock changes, end-labelled readings, gaps, refusals, a year longer than 365 days) and
`lib/assessPhase5.test.js` (the mounting in PVGIS's URL and cache, the hourly series, the possible roofs, the production difference, months and seasons, the `directShare` override and
the lifetime identity, the sensitivity tables, the battery on the total's basis, the hourly path, a meter without PVGIS's hours, the route and its manifest). The browser runs for Phase 5
(the home demo at 1440 px in English, 390 px in Romanian and 320 px in Russian; twelve typed months with the tilt and direction unknown, and an invented smart-meter year uploaded, with
the demo's misread battery line left and corrected) check that only the chosen way's boxes are on screen, the request carries twelve months or 8,760 hours, the roof range and the hourly
series are read, the month bars, the money tables, the battery with and without, the meter file named as the source, no range with equal ends, and no raw key or overflow.

Phase 6: `lib/offerVerdicts.test.js` (each row of the label table; in 400 random offers every label agrees with its findings, the findings are ordered by
severity, and the headline is never better than the worst label; a critical finding's question is sent first; the completeness table's six states,
the three ways of missing included, on one and on several documents; the equipment papers on real register models; the comparison per kWp and per kWh,
in the order added) and a render of the comparison in three languages (`lib/verifyResults.test.js`). The browser runs for Phase 6 (the home demo at
1440 px in English, 390 px in Romanian and 320 px in Russian, and the "gaps" demo in English and Russian) check the seven areas and their order, each label
in the page's language with its reason, the rule table, the headline against the labels, the findings to read first and their links, the most severe
finding first in every section, the completeness table, and no raw key, English or overflow. The comparison table itself is shown only when the report
switch is on and was checked in Node, not in the browser.

Phase 7: `lib/clarify.test.js` (an ordinary home offer asks two or three questions and never a technical one, on the demos, the mock and
the fixtures; the order follows the impact in 200 random offers with random known answers; an answer given or skipped is not asked again;
the supplier only in Moldova, the kind only above 15 kWp, the day only for a home; a skipped use leaves the payback and the sizing
incomplete and every other area's label unchanged, a skipped supplier only the money; what was understood; the evaluation counts). The browser
runs for Phase 7 (the development mock read at 1440 px in English, 390 px in Romanian and 320 px in Russian) check the summary, the three
questions one at a time with only their block on screen, a word refused on Next and its error gone once corrected, a skipped supplier sent as
none, the payback waiting and the production checked, the result's note and answering from it, the answers kept in the tab and a reload asking
nothing, the roof asked alone, Back and "show all", the demo path unchanged and its answers not kept, and no raw key or overflow. Journeys 2 and 3
pass with the questions (journey 3 answers them; it now expects seven areas). The upload-to-result times measured there (7 to 9 s) are with the
development mock reader and a script typing; they say nothing about the real model or a person.

Phase 8: `lib/offerReport.test.js` (the fuzz in three languages; the seven sections in order with every area once in its own section; the
installer's figures and VoltMira's apart, and as many "Based on" lines as findings with a basis; twelve month bars on one scale; the money table,
and no table without the use; a saved check says so; the lines-with-VAT sentence, values read but not confirmed, a rating said once) and
`lib/my/flows.test.js` (the saved-check report: off unless switched on, 401 signed out, 404 for someone else's id, a Discover estimate or a bad id,
a PDF named after the report code for its owner, a failed render as a code, the limit per person). The PDFs of the four demos were rendered with
the server's renderer (Edge locally) in three languages and read page by page; the label's place on page 1 was measured in print layout. In a real
browser (development server with the report on, the local look-alike): save a checked offer, open it at 1440 px in English, 390 px in Romanian
and 320 px in Russian, find the link in the page's language, download a PDF with the page's own session; signed out 401, a made-up id 404.
Chromium on Vercel was **not** tried (no deployment).

Phase 9: `lib/readBody.test.js` (a chunked body with no content-length stopped and cancelled at its limit, a declared size refused before
reading, bytes not characters, every consumer route answering 413 to a 4x body and reading no further, no consumer route reading a body whole;
the render gate's places, queue, wait and release; the report's daily total); `lib/my/flows.test.js` (the saved-check report's share of the
daily total, a full gate as 503 with Retry-After, and a followed link coming back to the check with the reason); `lib/regression.test.js` (the
14 cases against their recorded results; the headline never better than the weakest area; every case's report in three languages with its
seven sections and no hole; the register named as the register; a 10 % weaker sun caught). Against the development server: 3 MB and 30 MB
chunked bodies with no content-length to `/api/offer-assess`, `/api/offer-report`, `/api/offer-read` and `/api/bill-read` all answered 413,
with nothing in the server's log but the request lines.

## Not yet

Reading 12 months of use from bills (they are typed); meter exports other than CSV, and a real operator's file (the parser is tested on invented files only); a month-by-month comparison with the offer's own figures (the reader takes none); equipment beyond the register's 29 models
rests on an added datasheet or the offer; cable, breaker and earthing sizing; independent alternative configurations. The Phase 4 electrical choices await an engineer's review (`docs/engineering/methods.md`, section 8). The model's reading, of text and of pictures, has not been measured on real proposals (the gate above),
and the real service has not been called with the new wire schema (no key in development). The bill reader (`lib/billReader.js`) still sends a schema with unions and may hit the same 16-union
limit; it is not fixed yet. Bill PDFs are parsed on the server (plan: `docs/engineering/bill-pdf-sandbox.md`). **The Moldovan crediting mechanism behind every money result is unverified**
and is the owner's or counsel's to confirm (`docs/engineering/methods.md`, section 6). No price is judged: there are no sourced market prices.
