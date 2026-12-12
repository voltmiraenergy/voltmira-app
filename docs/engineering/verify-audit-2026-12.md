# Verify audit, December 2026

Written 2026-12-11, at the start of the "Verify engine" work (branch `verify-engine`). It records what `/verify` does today, what is wrong or
missing, and what each later phase changes. It describes the code at commit `aa56eb8` plus the Phase 0 fixes listed at the end. The page itself
is described in `docs/features/verify.md`; the formulas and sources are in `docs/engineering/methods.md`.

**Conclusion.** Extend what exists; do not build a second engine. The core holds:
- one money model (`engine/economics.js`) shared with Discover and the quick check;
- an evidence record behind every conclusion (`engine/evidence.js`);
- no red verdict that rests on an assumption;
- reading in the browser, with a preview and consent before anything is sent.

The large gaps:
1. Electrical values come from the customer's typing, not from datasheets.
2. There is no equipment register.
3. A check takes one document.
4. There are no targeted clarifying questions, only a long form.
5. A check cannot be reproduced later, because there is no run manifest.
6. The report does not follow the outline of the brief.

## Area by area

| Area | What exists | Problems | Phase |
|---|---|---|---|
| Ingestion | Text PDF, `.xlsx` and CSV, read in a browser Worker (`lib/readerWorker.js`). Limits and zip-bomb checks are in `lib/docLimits.js`. Pages and quotes are kept. Masking is in `lib/redact.js`, followed by a preview and consent. | **One file per check** (`app/_verify/main.js:121`, `:124`). Scans and photos are refused. No file hash, so no duplicate detection. | 2 |
| Extraction | `POST /api/offer-read`. Claude with a strict JSON schema (`lib/offerReader.js:31-60`). Every value has a page and a quote. Code checks the quote is on its page, the value is in the quote, the units, money read as capacity, and the line arithmetic. | Scope bug (fixed in Phase 0, below). The schema has no installer, no location and no electrical specifications. Accuracy is unmeasured: the evaluation gate has never run (`lib/readerStatus.js:6`, `validated: false`), and there are no real proposals to run it on. | 0, 2 |
| Equipment | Nothing on `/verify`. The installer catalogue (`lib/supplierCatalog.js`) holds 12 panels, 14 inverters and 9 batteries, mostly "representative" values. Only 2 inverters carry a source and a date. | The installer side falls back to a representative panel or inverter when nothing matches (`lib/designCheck.js`, around lines 109-169 and 275). The one temperature coefficient it holds reads like the power coefficient, not the voltage one. | 3 |
| Electrical | `engine/electrical.js:66` `screenStrings()`: cold Voc, hot and cold Vmp against the MPPT window, current, DC kW, DC/AC. A missing value gives "incomplete", never a guess. | Every input is typed by the customer (the fields folded under "technical" on step 3). Coefficients are accepted only in %/K. One uniform string layout; no per-MPPT detail; the MPPT count is not checked. Without a design temperature the result is always "attention". No AC-side or protection checks. A second, different implementation sits on the installer side (`lib/stringDesign.js`). | 4 |
| Production | PVGIS PVcalc (`engine/pvgis.js`), cached in memory by rounded coordinates. The claim is compared with kWp × yield ± 8 %, at most "attention". Clipping comes from the PVGIS hourly curve. | No mounting type is sent. An unknown orientation silently becomes 35° facing south (`engine/pvgis.js:21`, `:53`, `:123`). No month-by-month comparison and no orientation range. The % difference is not the brief's formula. | 5 |
| Consumption | `engine/flows.js`, monthly, with illustrative direct-use shares by kind of property. Battery: usable capacity, √η each way, one cycle a day. | The hourly path exists but `/verify` cannot reach it. No 12-month bill grid. Battery power is ignored on the monthly path. | 5 |
| Money | `engine/economics.js` (`ECON_VERSION` `2026-11-05.1`, line 26). Avoided purchases are kept apart from surplus income. Payback is a range, with sensitivities. `moneyOutcome` lowers a red to attention while the tariff rules are unverified. | No tariff rule is verified (`lib/tariffRegister.js:39`: `VERIFICATION` is all null). No electricity-price or self-use sensitivity table. No "with and without the battery" comparison. | 5 |
| Completeness | 12 scope items, warranties, payment terms and the installer register (`lib/assessScope.js`, `lib/assessTerms.js`). | No three-way split between "not in this quote", "not in any document" and "confirmed missing". | 6 |
| Comparison | `lib/offerCompare.js`: up to 3 offers side by side, unranked, held in the browser tab only. | Not normalised per kWp or per kWh produced. Risks and missing items are not compared. | 6 |
| Findings | `engine/evidence.js` records carry the rule, formula, inputs with grade, page, quote, sources, assumptions, questions and missing items. A record's status is capped by its weakest input; a red resting on an assumption is refused. Six result parts (`app/_verify/results.js:11`); no single score. | No first-class observed and expected values, no confidence and no "engineer review" flag. The five labels of the brief do not exist. An unused five-part summary is left over in My VoltMira (`VerifyStates` in `app/my/_components/AnalysisBits.jsx`, `groupStates` in `lib/my/views.js:49`), while the result page has **six** parts; the dashboard now shows the offer label instead. | 1, 6 |
| Report | `lib/offerReport.js` builds HTML, turned into a PDF by Chromium with the network blocked, from a signed result valid for 24 hours. | Not built on the brief's outline. No production chart. It cannot be made from a saved check. Not versioned. | 8 |
| Traceability | A saved check (`supabase/consumer/001_my_voltmira.sql`, `analyses`) keeps its inputs, findings and a one-line method version. | No run manifest: no engine, equipment or tariff versions, no PVGIS answer, no reader model or prompt version. The customer's corrections (`_orig`) are dropped on saving. | 1 |
| Security | Nothing uploaded is stored. Tool page policy (`lib/csp.js`), rate limits, and Sentry scrubbing of content (`lib/sentryScrub.js`). Per-user isolation is tested on the PGlite look-alike. | The consumer schema has never run on a hosted Supabase project. Bill PDFs are parsed on the server. The report route caps the body at 900 kB (`lib/offerReportRoute.js:11`, `:28-31`) but reads it in full before measuring when no content-length header is sent, and has no overall cap on concurrent renders. | 9 |
| Tests | About 280 test files. Around 200 engine and assess tests, including a fuzz of the no-red rule. Browser journeys run on the look-alike. | Every proposal used in tests is invented. Journeys 2 and 3 waited for a step that no longer exists (fixed in Phase 0). | 0, 9 |

## Phase 0 fixes (2026-12-11)

1. **Scope always "not stated" with the real model.** `OFFER_SCHEMA` gives each scope item as `{ value, page, quote }`, but `checkOffer` read
   `s.status`, a key the schema does not have.
   - Effect: with the real model, every scope item came back as not stated. The completeness findings and the "What the offer leaves out" part were therefore wrong for every real reading.
   - Why it was hidden: the development mock (`lib/offerMock.js`) and the three demos (`lib/offerDemos.js`) used the same wrong `status` key.
   - Fix: `checkOffer` reads `value`, and the mock and demos follow the schema.
   - New tests in `lib/offerReader.test.js`:
     - check the mock and every demo against `OFFER_SCHEMA` itself, with a small validator for the schema subset it uses;
     - show that the old shape is now refused;
     - show that "included" and "excluded" are read with their quotes.
   - The demo data the page imports is unchanged (`lib/offerDemos.test.js` passes).
2. **Journeys 2 and 3** (`scripts/my-e2e/`) waited for `#dnCheck`, a step removed in November, and clicked `#manualBtn` while it was hidden in the closed quick form. They also had other stale checks:
   - they ran Discover on the homepage, which is now v17 (Discover lives on `/discover`);
   - they expected five result groups (there are six);
   - they read verdicts from `.pill` (now `.verdict`). The two empty lists made "the same verdicts, word for word" pass without comparing anything. A new check now makes sure every part has its verdict;
   - they checked the account link text, which the December account menu replaced (they now check where "My VoltMira" leads, signed out and signed in);
   - they expected report prices (everything is free since 2026-12-05);
   - they read dashboard counters and a "latest analysis" block that the December dashboard replaced with the offer label and a recent list.
3. **`docs/features/verify.md`**: the four steps, the quick form, indexing (the page is indexable and in the sitemap; the doc said `noindex`), the six result parts, and the scope fix.

## What only the owner can supply

- At least 8 real, anonymised proposals: 4 PDFs, 2 workbooks, in Romanian and Russian, with and without a battery, and one hybrid. They are needed to run the reader's evaluation gate (`eval/README.md`).
- `ANTHROPIC_API_KEY` in the local environment, for that evaluation.
- A staging consumer Supabase project, so My VoltMira runs on something other than the look-alike.
- An engineer's review of the methods and of representative outputs.
- Written confirmation of the Moldovan crediting rules (`docs/engineering/methods.md`, section 6).

Until these are done, Verify stays a preliminary check, not a certification, and the reader stays "not validated".
