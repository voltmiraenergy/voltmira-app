# Verify against the "10/10" brief: change audit, 2026-12-14

This audit maps every requirement of the master product brief of 2026-12-14 to what the repository holds after Verify Phases 0 to 9. It
extends `docs/engineering/verify-audit-2026-12.md`, which audited Verify before Phase 0. It does not replace it, and it is not a plan for a
second engine.

Three rules from the brief govern everything below:

1. Do not rebuild: the evidence model, confidence and the deterministic assessment are kept and improved.
2. Real offers are the quality benchmark. Nothing tested only on invented documents counts as validated.
3. No payments before trust.

**Status words** (the brief's six):

- **Complete**: built and covered by automated tests, and it does not depend on real-world data to be right (for example arithmetic, limits, caps).
- **Implemented, not validated**: built and tested on invented data, but its real quality depends on something not yet done (real offers, an engineer, a hosted database, real users).
- **Partial**: part of the requirement exists.
- **Missing**.
- **Unsafe to release**: must stay switched off in production until the change named is made.
- **Not needed now**: left out on purpose, with the reason.

## 1. Architecture as it is

| Step | Where | Notes |
|---|---|---|
| Upload, in the browser | `app/_landing/verify.html`, `app/_verify/main.js`, `lib/readerWorker.js`, `lib/docLimits.js`, `lib/docSet.js` | Up to 6 documents, each with a SHA-256. PDF text via pdf.js, xlsx and CSV, scans and photos drawn as pictures. Nothing is uploaded yet. |
| Masking and consent | `lib/redact.js`, `app/_verify/blackout.js` | Personal details masked; you black out parts of pictures; text and pictures are sent only after a preview and consent. |
| Reading | `/api/offer-read`, `lib/offerRoute.js`, `lib/offerReader.js`, `lib/datasheetReader.js`, `lib/wireSchema.js` | A Claude model with a strict schema. Every value carries its page and a verbatim quote, and the quote is checked against its page. |
| Normalising and merging | `lib/offerModel.js` (`normalizeOffer`), `lib/docMerge.js` | A value two documents disagree on is left empty, with both readings kept. |
| Review | `app/_verify/review.js`, `lib/fieldState.js`, `lib/equipmentLines.js` | Field states; corrections keep `_orig`; register matching with one-tap confirmation. |
| Questions | `lib/clarify.js`, `app/_verify/check.js`, `app/_verify/understood.js` | At most 3, plain, one at a time, with Skip. |
| Assessment | `/api/offer-assess`, `lib/assessRoute.js`, `lib/assessOffer.js`, `lib/assessEnergy.js`, `lib/assessFinancial.js`, `lib/assessTechnical.js`, `lib/assessScope.js`, `lib/assessTerms.js` | Deterministic. |
| Engine | `engine/evidence.js`, `engine/pvgis.js`, `engine/flows.js`, `engine/economics.js`, `engine/electrical.js`, `engine/equipment/` | One money model. No red from an assumption. |
| Verdicts | `lib/offerVerdicts.js`, `lib/offerHeadline.js`, `lib/findingFields.js` | 7 areas, 5 labels from a written rule table; the headline is never better than the weakest area. |
| Result | `app/_verify/results.js`, `app/_verify/compare.js`, `lib/offerCompare.js` | |
| Report | `lib/offerReport.js`, `lib/offerReportRoute.js`, `lib/renderProposalPdf.js`, `lib/renderGate.js` | PDF via Chromium; off unless `REPORT_PDF=on`. |
| Saved checks | `lib/my/*`, `app/my/analyses/[id]`, `lib/my/savedReport.js` | Signed results; saved results never recalculated. |
| Traceability | `lib/runManifest.js`, `lib/regression/`, `scripts/review-pack.mjs` | Versions, the inputs' fingerprint and the external answers, with their dates. |
| Limits | `lib/consumerLimit.js`, `lib/readBody.js`, the report caps | Upstash in production, memory locally, never the database. |

## 2. Capabilities that must be preserved

- **The evidence record** (`engine/evidence.js`): the rule, formula, inputs with grade, page, quote, sources, assumptions, questions, observed and expected, confidence and review. A status is capped by its weakest input.
- **The no-red rules:** a red only from an objectively shown contradiction. A money red needs verified tariff rules (`moneyOutcome`). An electrical red needs makers' values and a breach.
- **One money model** (`engine/economics.js`), shared by Discover, the quick check and Verify.
- **The seven areas and five labels**, from the written rule table, with the headline tied to the weakest area.
- **Documents stay in the browser.** Only masked text or blacked-out pictures are sent, after consent, and nothing uploaded is stored.
- **Exact-match equipment only:** close names are confirmed by the person, and nothing is ever swapped in.
- **The run manifest and immutable saved results.**
- **The reader's honesty label** (`lib/readerStatus.js`) and the test that keeps pages from claiming more (`lib/verifyPage.test.js`).
- **The 14 regression offers and the review pack.**

## 3. Requirement by requirement

### Brief section 4: the customer journey

| Requirement | Status | Where | What changes, and how it is tested |
|---|---|---|---|
| PDF, spreadsheets, images, several documents | Implemented, not validated | `lib/readerWorker.js`, `lib/docSet.js` | Real files through the evaluation. Since A3 the script reads photos, scans and document sets the way the page does (`lib/evalSamples.js`). |
| DOCX | Missing | | Added only if real samples arrive as DOCX. |
| OCR of scans and photos | Implemented, not validated | Pictures read by the model (Phase 2) | Scans and photos are a separate group in the evaluation, with their own minimum in both gates (A3). HEIC untested. |
| File type, size and content validation | Complete | `lib/docLimits.js`, `lib/readBody.js` | Tests in `lib/readBody.test.js` and the docLimits tests. |
| Progress and errors | Implemented, not validated | `vf_js_reading_file`, `vf_js_pv_reading`, `vf_js_er_timeout` | Not measured on slow connections. |
| Fields to extract | Implemented, not validated | `lib/offerReader.js` | Customer details are masked, not extracted, on purpose. |
| Field states and corrections beside the original | Complete (logic), browser-tested | `lib/fieldState.js`, `normalizeOffer` `_orig` | |
| Only essential questions, one at a time, skippable | Partial | `lib/clarify.js` (place, use, supplier, orientation, profile, kind) | Single or three phase, and wanting backup power, are not asked. Add them only where a test shows they change an area label. |
| Result understood in 30 seconds | Implemented, not validated | headline, the four blocks (`lib/offerSummary.js`, A4), seven areas | Measured by the 30-second test in `docs/validation/pilot-session-script.md` (A7); not run yet. |
| Action plan, questions easy to copy | Complete | `app/_verify/results.js` (copy button) | |
| No sign-up before a preliminary check | Complete | | |
| Mobile, no overflow at 320 px | Implemented, browser-tested | the sweeps at 1440, 390 and 320 px | |
| Keyboard navigation | Partial | native controls | A keyboard-only pass added to the browser sweep. |
| Progress kept | Partial | answers and comparison in `sessionStorage` | Documents and the review are lost on reload, by design: nothing is stored. |
| Romanian first, English and Russian complete | Implemented, not validated | `app/_landing/i18n-verify-*.mjs`, `lib/my/copy.js` | Tests catch missing strings and placeholders; nobody has reviewed how natural the text reads. |

### Brief section 5: reading documents

| Requirement | Status | Where | What changes, and how it is tested |
|---|---|---|---|
| The ten pipeline steps | Implemented, not validated | See the architecture table | Each step exists. |
| Documents treated as untrusted; instructions ignored | Complete (code) | `lib/offerReader.js` (prompt rule at line 84; `looksLikeInstruction` flags), `lib/injection.test.js` | A3: the request never depends on the document, values are checked by code, and free text never changes a status or a label. What the model itself does with such a document is part of the real-offer evaluation. |
| Several documents, conflicts kept and asked | Complete (logic) | `lib/docMerge.js`, `disputed()` | |
| Real-offer evaluation | Implemented harness, NOT RUN | `lib/evalOffers.js` (GATE: 8 samples, 4 PDF, 2 xlsx, 2 photos or scans; CLAIM_GATE: 50 samples; both 95 % overall, 90 % per field, 0 silent errors), `scripts/eval-offers.mjs`, `eval/README.md`, `docs/verify/reader-evaluation.md`, `docs/features/offer-reading-eval.md` | A3 added maker and model, line totals, the installer, the document of each value, photos, scans and sets, how sure against true, and the accuracy claim gate. Tested on invented truth files only. |
| Reader off in production until the gate passes | Complete (logic) | `offerReadGate`, `offerReadPilot`, `offerReadEnabled` in `lib/offerRoute.js` | A3: in production the reader needs `validated` (G1) or the owner's `OFFER_READ_PILOT=on`, which keeps the "not tested" notice. Tested in `lib/offerRoute.test.js`. |

### Brief section 6: the engine

| Requirement | Status | Where | What changes, and how it is tested |
|---|---|---|---|
| 6.1 Arithmetic, VAT, totals, contradictions, missing commercial details | Complete | `lib/assessOffer.js`, `lib/assessScope.js`, `lib/assessTerms.js` | Each inconsistency shows its figures. Regression cases. |
| 6.2 Production against PVGIS | Implemented, not validated | `engine/pvgis.js`, `lib/assessEnergy.js` | The band is 0.92 to 1.08; every possible roof when the roof is unknown; months and seasons. Not checked against measured production. Limitations in `docs/engineering/methods.md`. |
| 6.3 Sizing against use | Partial | `engine/flows.js`, `lib/meterFile.js` | Year, bill, 12 months and a meter year all work, and estimated profiles are labelled. Future demand and backup needs are missing. |
| 6.4 Money | Implemented, not validated | `engine/economics.js`, `lib/assessFinancial.js` | Scenarios, ageing, upkeep at 0.5 %, battery replacement as a sensitivity, and price and self-use tables are in place. The tariff rules are unverified, so money cannot go red. No market price benchmark exists, which is correct. |
| 6.5 Electrical, DC and AC | Implemented, not validated | `engine/electrical.js`, `lib/assessTechnical.js` | The method needs an engineer's review: the 10 K margin, the NOCT model, current over the operating limit treated as attention, and the power coefficient standing in for the Vmp one. |
| 6.5 Battery: compatibility, power, backup | Partial | `engine/equipment/` maker lists, `engine/flows.js` power limits | Backup operation is a question to the installer. |
| 6.5 Protection, cables, voltage drop, earthing | Partial | protection in three states | Cable sizing and voltage drop are not built. Keep it that way until an offer states cross-section and length, and a reviewed method exists. |
| No standards cited without checking | Complete | | None are cited. |

### Brief section 7: equipment

| Requirement | Status | Where | What changes, and how it is tested |
|---|---|---|---|
| The register with sources, dates and caveats | Implemented, not validated | `engine/equipment/` (29 models, EQUIPMENT_VERSION) | Seeded from common models, not yet from models found in real offers. |
| Exact match, no look-alikes | Complete | the matching tests | |
| Datasheets you add | Complete | `lib/datasheetReader.js` | |
| A process to re-check outdated datasheets | Missing | | A written procedure: re-check dates, a version bump, regression offers to see what moved. |
| Protection equipment | Not needed now | | |

### Brief section 8: local rules

| Requirement | Status | Where | What changes, and how it is tested |
|---|---|---|---|
| A versioned source register | Implemented, not validated | `lib/tariffRegister.js` (`SOURCE_FACTS`, `STALE_MONTHS`), `lib/tariffSeed.js`, `app/_verify/facts.js` (`sourceFacts`) | Each Moldovan source (the buy-back table, the retail rates, the crediting rule) says who publishes it, which customers it applies to, when VoltMira last read it, its status (in force from, verified or not, and "may have changed" when read more than six months before the check) and what is uncertain. Only recorded facts: the retail rates' customer category was never recorded and reads "not recorded"; nothing reads verified until `VERIFICATION` or the row records it. Shown in each money finding's sources and in report section 4 ("The prices behind these figures"). Romania has the structure and no data. Tests: `lib/tariffRegister.test.js`, `lib/offerReport.test.js`. Not validated: the facts themselves until someone checks them against the primary texts. |
| Unverified rules disclosed | Complete | `VERIFICATION` and `moneyOutcome` | |
| Country rule sets | Partial | `SUPPORTED_MARKETS = ["MD"]` | Romania is parked: structure only. |
| Historical results never changed | Complete | saved results and the manifest | |

### Brief sections 9 and 10: the report and the result

| Requirement | Status | Where | What changes, and how it is tested |
|---|---|---|---|
| A professional report, length set by content | Implemented, not validated | `lib/offerReport.js` (REPORT_VERSION 2026-12-15.1) | Reordered in A4: 1 summary, 2 the offer, 3 energy, 4 use and money, 5 equipment and technical, 6 what is missing and what to ask, 7 method, sources and limits. `lib/offerReport.test.js`; review pack read page by page. Needs the engineer's review. |
| A method and sources page | Implemented, not validated | section 7 of the report: the method in short, what was not covered, assumptions, sources, versions | The full method is the methodology page (A6). |
| Every number reproducible from the saved check | Complete | `savedReportHtml` and the manifest | |
| A PDF readable on a phone | Not validated | | |
| The top of the result: found, attention, unknown, next | Implemented, not validated | `lib/offerSummary.js`, `app/_verify/results.js`, page 1 of the report | `lib/offerSummary.test.js` (every finding in exactly one block, severity order, steps); p6 and p7 sweeps at 3 widths in 3 languages. |
| Each finding answers stated, calculated, difference, evidence, confidence and the question | Implemented | `lib/findingFields.js`, "How we got this" | "Why it matters" is uneven. |

### Brief section 11: trust

| Requirement | Status | Where | What changes, and how it is tested |
|---|---|---|---|
| Where each value came from | Complete | field states and basis (register, confirmed, datasheet, typed) | |
| A source beside every conclusion | Implemented | the "Based on" lines | |
| A methodology page | Implemented | `app/_landing/page-methodology.html` (A6, 2026-12-15): the seven areas and five labels in /verify's own words, the seven kinds of source from the strongest, what a check can and cannot tell, the reader's untested state, the corrections, the sources (NASA POWER and the equipment register added), independence and privacy kept | `lib/methodologyPage.test.js`: area and label names equal /verify's in en, ro and ru; counts; the mailbox equals `MISTAKE_TO`; every key translated; no "four questions" left. Browser sweep at 1440, 390 and 320. Legal wording still needs counsel. |
| Report a mistake | Implemented, not validated | `mistakeHref` in `lib/offerSummary.js`; the result's "What this check does not cover" panel; section 7 of the report | An e-mail from the person's own mail with the input fingerprint (and, in the report, the report code) only; nothing stored, no database change. Tested for no offer or address content. |
| A correction and review process | Implemented, not validated | the methodology page, `#corrections`: report by e-mail, find the cause (reading, rule or data), correct it for everyone with an invented regression offer that reproduces it, run the check again; no answer time promised | These are commitments the owner keeps by hand; nothing in the code enforces them. Not yet exercised on a real report. |
| Escalation to an engineer | Not needed now | | No engineer partner exists. Not built or advertised. |
| No claim of engineer review or certification | Complete | wording rules, `lib/independence.test.js` | |

### Brief section 12: commercial

| Requirement | Status | Where | What changes, and how it is tested |
|---|---|---|---|
| Prices, checkout, entitlements, refunds | Not needed now | | Everything has been free since 2026-12-05, and rule 3 says no payments before trust. A design is written only after the owner decides to charge. |

### Brief section 13: security and privacy

| Requirement | Status | Where | What changes, and how it is tested |
|---|---|---|---|
| Private document storage, signed downloads | Not needed | | No documents are stored, by design; the privacy page promises it. |
| File validation, body limits, upload abuse | Complete | `lib/docLimits.js`, `lib/readBody.js` | |
| Row-level security, per-person isolation | Implemented, not validated | `supabase/consumer/001_my_voltmira.sql`, `lib/my/*` | Tested on the local look-alike only. |
| Deleting an account and its data | Implemented, not validated | `app/api/my/account/delete`, `app/api/my/account/delete-data` | Hosted database untested. |
| Retention of saved checks | Missing | | A decision for the owner, with legal advice. |
| Data export | Partial | the assessment JSON per check on /verify | No account-wide export. Whether one is required is a legal question. |
| Rate limits, caps | Complete | `lib/consumerLimit.js`, the report caps, `REPORT_GATE` | |
| Secrets on the server; nothing sensitive in logs | Complete | `lib/sentryScrub.js` | |
| Least content to the AI provider | Implemented | `lib/redact.js`, consent preview | |
| Bill PDFs parsed on the server beside the keys | Unsafe to release | `lib/billRoute.js` | Keep `BILL_READ` off in production until option A of `docs/engineering/bill-pdf-sandbox.md` is built. |
| Separate development, staging and production | Partial | the local look-alike; the guard against the old production project (`lib/my`) | No staging consumer project yet. The staging checklist is in `docs/verify/pilot-readiness.md` (A7). |
| Privacy text reviewed by counsel | Missing | `app/(legal)/privacy` | |
| Anonymous usage counts | Implemented, not validated (locked) | `lib/funnelCount.js`, the four consumer routes, `lib/funnelCount.test.js`, `scripts/funnel-counts.mjs`, `docs/verify/funnel-counts.md`: daily totals per step and language, server side, in Upstash, nothing per person | Counts nothing until three locks open: the privacy page carries the paragraph (`PRIVACY_COVERS_COUNTS`, tied to the page by a test), `FUNNEL_COUNT=on`, and Upstash. Still needs the owner's approval of the design, counsel's review of the paragraph, and staging part B step 12. |

### Brief sections 14 to 16: look, testing, market

| Requirement | Status | Where | What changes, and how it is tested |
|---|---|---|---|
| Brand, flat, amber and green, Inter | Complete | the brandRules guard test | JetBrains Mono is not in the live font system; no third font without a reason. |
| Unit, integration and regression tests | Complete | 2,243 tests, 14 regression offers | |
| Journeys end to end | Implemented, not validated | journeys 2 and 3 and the sweeps, on the look-alike | Staging journeys are missing: part B of the staging checklist, by hand unless the preview's automation bypass is set. |
| Engineer comparison on real offers | Missing | | |
| Pilot and market validation | Implemented (documents), not run | `docs/verify/pilot-readiness.md` (a free pilot in two rounds, the gates, the staging checklist), `docs/validation/pilot-session-script.md`, `free-pilot-log.csv` | `lib/validationKit.test.js`. Needs real people; nothing is measured yet. |

## 4. Bugs and risks, most serious first

1. **Reader accuracy is unknown** (gate NOT RUN). A misread value can drive a finding. Mitigations: the quotes are checked, the review step, the "not tested on real offers" label.
2. **The Moldovan tariff and crediting rules are unverified.** Money findings stay at "needs clarification" until `VERIFICATION` is filled in.
3. **Electrical method choices are unreviewed.** The cold-voltage red rests on a 10 K margin over NASA POWER minimums. The finding reads "Potential issue" while its area reads "Significant inconsistencies"; the engineer should settle this.
4. **Bill PDFs are parsed on the server** whenever `BILL_READ=on`.
5. **Saved checks, isolation and deletion have never run on a hosted Supabase.**
6. **Chromium on Vercel** is untested since the report was rebuilt (Phase 8).
7. **Wording defects:**
   - the battery documentation line contradicts itself in the register cases;
   - "In development" (`rp_dev`) contradicts the free wording;
   - tariff source names show in English on ro/ru pages.
8. **The bill reader's schema still has a union.**
9. **Phases 5 to 9 are not committed yet.** The backup `voltmira-backup-20261214-1601.zip` holds them.

## 5. Release gates

| Gate | Passes when | Until then |
|---|---|---|
| G1 reader pilot | The gate in `lib/evalOffers.js` passes on at least 8 real anonymised offers | `OFFER_READ` stays off in production, except a labelled pilot switch (A3). |
| G2 reader claim | The same measures pass on at least 50 real offers, scans and photos included | No page, report or message states an accuracy. |
| G3 money red | `VERIFICATION.mechanism` and `retail` for each operator are filled from primary sources | Money findings cannot be red (in code). |
| G4 electrical | An engineer signs off the review pack | Electrical findings say "screening". |
| G5 report | Chromium works on Vercel, with Upstash caps | `REPORT_PDF` stays off in production. |
| G6 accounts | Staging consumer Supabase, with isolation and deletion run there | My VoltMira stays off in production. |
| G7 pilot | G1, G5 and G6 pass; G3 passes or is disclosed; the privacy text is reviewed | No pilot customers. |
| Payments | G7 passes, and the owner decides to charge | Free. |

## 6. Roadmap and acceptance

| Phase | What | Accepted when |
|---|---|---|
| A0 | Commit Phases 5 to 9 locally | One commit, `run-pending-2026-10-25.sql` left out, nothing pushed. |
| A1 | This audit | Every section of the brief has a row. |
| A2 | Trust fixes (section 4, items 7 and 8) and a test that missing information never earns a good label | The tests pass; regression shows only the intended moves. |
| A3 | Reader evaluation doc; the measures added; production switch tied to G1; injection test | Tests pass on invented truth files; the switch is tested. |
| A4 | Result top blocks, report order, sources page, "Report a mistake" | Browser sweeps at 3 widths in 3 languages; the report read page by page. |
| A5 | Source register fields (Moldova) | Shown in the result and the report; no value invented. |
| A6 | Methodology: what can and cannot be verified, corrections | Built 2026-12-15, tests and sweeps pass; awaiting the owner's OK. |
| A7 | Pilot readiness without payments | Built 2026-12-15 (documents and a test); awaiting the owner's OK. |

## 7. Not to build

- Payments, checkout and entitlements (see Payments in section 5).
- An expert review service.
- Escalation to an engineer.
- Market price judgements.
- Cable or protection design.
- Standards citations.
- A second engine or money model.
- Romanian data before Moldova is done.
- Discover, installer, marketplace or social features.
- DOCX until real samples need it.
- Stored documents.

## 8. Without outside help, and what needs it

**Doable now:** A0 to A7 as written. That includes the evaluation harness itself, tested on invented truth files.

**Needs outside help:**
- real anonymised offers (8, then 50);
- `ANTHROPIC_API_KEY`;
- a staging consumer Supabase;
- the engineer's review;
- ANRE confirmation of the crediting rules;
- legal review of the privacy text and retention;
- the decision on charging.
