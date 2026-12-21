# Methods of the independent check

What `/verify` computes after a person has confirmed an offer, how, from what, and what it cannot say. Written for an electrical engineer, the
owner and counsel to review. Code: `engine/evidence.js`, `engine/flows.js`, `engine/economics.js`, `engine/electrical.js`, `lib/assess*.js`, `lib/tariffRegister.js`, `lib/economicsPrices.js`.

**It is a preliminary screening.** It is not an engineering design, a design verification, a certificate, an approval or a legal opinion, and no
sentence it can produce says it is (a test fails on those words in English, Romanian and Russian). It is deterministic: the same inputs give the
same assessment, with no AI, no database and no network in the calculation (the sun and the climate are fetched by the route and passed in).

## 1. How a conclusion is graded (`engine/evidence.js`)

Every finding is an **evidence record**: a status, an outcome, its inputs with their grades, the rule, the result, sources, assumptions,
limitations, what is missing and the question it raises.

| Status | Means | Never means |
|---|---|---|
| `stated` | the proposal (or the register) says it | that it is true |
| `validated` | a calculation re-done on the proposal's own numbers agrees | that the equipment fits or the price is fair |
| `estimated` | a model or an assumption gives it; a range, not a measurement | a promise |
| `incomplete` | cannot conclude; the missing inputs are listed | a pass |
| `incompatible` | numbers in the proposal or a datasheet contradict each other; both are shown | a regulatory finding |

The colour of a finding (`outcome`: ok, attention, problem) is separate from its status. Inputs are graded `datasheet` (arrives with the datasheet
reader), `proposal` (read from the document, its quote found, confirmed), `public_data` (PVGIS, NASA POWER, a register entry), `user_entered`,
`assumption` and `derived` (the weakest of what it was derived from).

**The ceiling, enforced in code and re-checked on every record:** a conclusion is never stronger than its weakest input. A value the person typed,
one they confirmed although the document did not back it, or one never confirmed caps the finding at `estimated`; `validated` needs every input to
be the document's or a datasheet's; `incompatible` needs the same, and a violation shown only by typed values is reported as an `estimate` with
outcome `problem` and the plain limitation "based on values you typed: check them against the datasheet". A typed value is never treated as
manufacturer data.

**A red outcome needs firm ground too.** "Problem" says something is demonstrably wrong, so a record that rests on an assumption (the planning band, the direct-use scenarios, a value
nobody confirmed) or on data marked unverified cannot carry it: `validateRecord` refuses it, and such a finding can at most ask for clarification ("attention"). A contradiction shown only by
values nobody confirmed is a request to confirm them. Section 6.5 lists what can be red and why.

### 1.1 Finding fields (`engine/evidence.js`, `lib/findingFields.js`, since 2026-12-11)

Every record also carries six fields. The first three describe the check. The other three come from written rules and are recomputed by
`validateRecord`, so a check cannot set them itself and an edited record is refused. Records saved before these fields existed still validate.

| Field | Holds | Set by |
|---|---|---|
| `observed` | the offer's figure, or VoltMira's computed figure for this offer: `{ value or range, unit, from }`; `from` is `offer`, `you`, `voltmira`, `public_data`, `datasheet` or `rule` | the check's entry in `lib/findingFields.js` |
| `expected` | VoltMira's own figure or the reference limit, with `max`/`min` for a limit | the same entry |
| `method` | `read`, `recalculated`, `compared_public_data`, `compared_limit`, `modelled`, `public_register`, or `not_checked` for an empty check | the same entry |
| `confidence` | `none` if nothing was concluded; `low` if it rests on unverified data (a tariff rule not yet confirmed) or on an assumption about this offer; `high` if it is stated, validated or incompatible and rests only on document or datasheet figures; else `medium` | `confidenceOf` |
| `severity` | `info` when fine or empty; `critical` for a red technical finding (an electrical limit exceeded); `major` for any other red, or a clarification on the list `MAJOR_WHEN_ATTENTION` (arithmetic that does not add up, production far above PVGIS, a payback faster than ours, a saving above every scenario or above the ceiling, a layout that does not match the panel count); `minor` for any other clarification | `severityOf` |
| `review` | an engineer should look: anything critical, and any technical finding that is not fine and not empty | `reviewOf` |

A check that compares no single figure (the register entry, the money flows) has `null` for both `observed` and `expected` and says so; nothing
is invented to fill the pair. The method's own named assumptions (the planning band, the direct-use scenarios: `basis: "method"`) do not lower
the confidence, because every estimate has them; they stay listed on the record. A test runs 300 random offers and checks every record against
these rules (`lib/findingFields.test.js`). The result page shows the confidence and the review line inside "How we got this".

### 1.2 Field states (`lib/fieldState.js`)

Each value of the offer gets one plain state, built from what it already carries (its source, whether its words were found on the page,
whether the person confirmed it). This is not a second model:

`extracted` (read, found on the page, confirmed), `needs_confirmation` (read but not confirmed, not found on the page, or read from an image),
`unreadable`, `provided_by_you`, `official` (a datasheet: Phase 3), `external`, `calculated`, `estimated`, `not_provided`, and `conflicting`
(two documents disagree and the person has not chosen: section 1.4). The assessment carries a small summary (`assessment.fields`): counts by state, and the paths that need
confirmation, that the person corrected, or that conflict.

**Corrections are kept.** When the person changes a value that was read from the document, the reading stays beside it as `_orig`
(`lib/offerModel.js`). It is kept only when the new value is the person's and the original was read from a document, so a typed value can never
pose as a reading. It is signed with the check.

### 1.3 What a check ran on (`lib/runManifest.js`)

Every assessment from the route carries `manifest`, inside the signed result, so a saved check keeps it in `analyses.results` with no database
change:

- `inputHash`: sha-256 of the canonical inputs (the confirmed offer with its corrections, the answers about the home, the technical values, the assumptions). The address as typed is not in the manifest; the geocoder's place name is, inside the PVGIS data, as the result itself already shows it. (A saved check also keeps its inputs, the address included, as before.)
- `versions`: the assessment, the finding rules, the evidence rules, the money model (`ECON_VERSION`), the electrical formulas (`ELEC_VERSION`), the offer model, the tariff rules in play (the supplier's, or every supplier's when none was given) with what of each is verified, the equipment register (none yet), and the model and prompt version that read the offer. A test pins a fingerprint of the reader's prompt to `OFFER_PROMPT_VERSION`.
- `external`: the PVGIS yield and monthly shape, the NASA POWER temperatures and the PVGIS clipping curve exactly as used, with the time of use.

`rerunFromManifest` runs the same engine on the saved inputs and saved outside data, with no network. With unchanged versions it gives the same
assessment (`lib/runManifest.test.js`, including from a saved row). `compareToNow` names every part of the method that has changed since, so a
rerun under a newer method is reported as a new check, not a reproduction.

### 1.4 Several documents, conflicts and pictures (`lib/docSet.js`, `lib/docMerge.js`, since Phase 2)

A check may rest on up to six documents: the offer, an annex or the same offer as a spreadsheet, datasheets, a bill (accepted, not read yet).
Each has an id (`D1`...), a role, a kind and the **SHA-256 of its bytes**, computed in the browser; the assessment keeps that list (never the
text or the pictures), and every value read from a document names it in `source.doc`.

- **Readings are merged, never chosen.** The first offer document is the main one; another fills only what it leaves empty. Where two
  readings of the same value differ (numbers by more than 0.1 % or a cent; names after legal forms, accents and punctuation are set aside)
  the value is **emptied** and both readings are kept with their document, page and quote (`conflict`). The person chooses one, or says
  "not sure". **A value nobody chose is used by no check**: `disputed()` (`lib/assessCommon.js`) keeps it out, a check that needed it is
  `incomplete`, and nothing is put in its place (the total price is not replaced by the sum of the lines). The assessment lists the disputed
  paths (`fields.conflicting`) and the result says how many were left out.
- **Datasheets are kept per product** and compared with the offer: a datasheet for another model, another column of a multi-model sheet, or a
  model the offer does not name is a flag the person sees, and its values are not used to fill anything. A power or capacity that differs
  between the datasheet and the offer is said, never corrected.
- **Temperature coefficients keep their printed unit** (%/°C, %/K, mV/°C, mV/K, V/K). Since Phase 4 the check converts them (section 7);
  a power coefficient is never put in place of a voltage one without being marked an approximation.
- **Pictures.** A scan or photo is read by the model from the image, so no quote can be checked against text: its values carry
  `source.kind = "scan"` and `check = "scan"`, their state stays `needs_confirmation` even after the person confirms, and the review labels
  them "read from an image". The person's confirmation of the whole offer against their original is what makes them count as the
  document's (`gradeOf` gives `proposal` to a confirmed scan value, as Session 2B planned). **For the engineer's review:** this lets a
  confirmed picture reading support `validated` or `incompatible`; the alternative, grading them as typed, would still allow a red outcome
  (section 1) but word it as "values you typed".
- **The wire schema.** The model is asked for a form without unions (`lib/wireSchema.js`): numbers as strings, yes and no as text, so the
  schema stays under the structured-output service's limit of 16 union parameters. The answer is converted back and checked against the
  real schema; a value that does not convert ("12 000", "12,5") is left empty, never guessed, and the review shows how many were left out (`number_format`).

### 1.5 The equipment register and where a technical value comes from (`engine/equipment/`, `lib/equipmentLines.js`, Phases 3 and 4)

The register holds 46 models read from their makers' own documents (21 panels: Jinko Tiger Neo 425 to 445 W, Trina Vertex S+ 450 to 475 W,
Phono Solar Draco N 96-16BB 440 to 460 W in its 1000 V and 1500 V versions; 22 inverters: Deye SG04LP3, SG03LP1 and SG04LP1, Huawei SUN2000 KTL-M1,
Fronius Symo GEN24 10.0 Plus, Sungrow SH5.0 to SH10RT-20; 3 Huawei LUNA2000 batteries), each value with its
unit, its source document, the date it was read and any caveat the document itself raises. `EQUIPMENT_VERSION` (2026-12-20.2) is in every run
manifest. A value the datasheet does not print is not in the register.

- **Matching never guesses.** An offer line matches an entry only when it contains the exact model identifier (case, spaces and separators
  ignored). A close name gives at most three candidates the person confirms on the review ("Is this the panel in your offer?"); nothing is
  picked for them, and a model not in the register is never replaced by one that is. The installer's design check uses the same register and
  the same rule, so its old quiet substitution of a reference panel or inverter is gone.
- **Where each technical value comes from, best first**; the first that has the value wins:

  | Source | Grade | When |
  |---|---|---|
  | the register, exact match | `datasheet` | the offer names the model exactly |
  | the register, a candidate the person confirmed | `user_entered` | the name was close; the person said it is this model |
  | a datasheet the person added | `datasheet` | exactly one datasheet of that kind, not flagged as another model, its values read and confirmed |
  | the offer itself | as the offer's value (`proposal`, or `user_entered` once corrected) | the offer prints it |

  The person is **never asked for a technical value**: the typed datasheet form left step 3 in Phase 4.
- **Caveats.** Where a datasheet is ambiguous (a module made in 1000 V and 1500 V versions, an inverter maximum read from a range, a model
  name shared by two hardware versions) the register says so, and a finding that rests on that value is at most a question (section 7).

### 1.6 The seven areas and their labels (`lib/offerVerdicts.js`, Phase 6, `VERDICTS_VERSION` 2026-12-13.1)

Every finding belongs to one area, by check (and, for a check added later, by its dimension): **document quality** (the offer's own arithmetic, and two
documents disagreeing), **production**, **fit to your use** (sizing against use, the energy flows, the power cut), **financial assumptions** (tariff rule,
value, payback, the offer's money promises, the battery's money, the price facts), **completeness** (scope, warranties, payment, validity, the installer),
**equipment documentation** (make and model named; the maker's datasheet in the register or added) and **technical** (strings, inputs, AC current, DC/AC,
protection, battery and inverter). Each area gets one of five labels from this table, first row that matches:

| Row | Label | When |
|---|---|---|
| 1 | Insufficient information | nothing in the area could be concluded (no finding, or every one incomplete) |
| 2 | Significant inconsistencies | a finding is red: a contradiction shown with figures that rest on no assumption (1, "What may be red") |
| 3 | Requires clarification | a finding asks for clarification; for document quality also two documents disagreeing on a value nobody chose |
| 4 | Insufficient information | the area's main check could not be made (document: the lines or the total; production: the roof's production; fit: the sizing; financial: the payback; completeness: the scope; equipment: the datasheets; technical: the string checks) |
| 5 | Generally consistent | nothing wrong, but a finding could not be concluded or rests on low confidence (an unverified rule, an unconfirmed value) |
| 6 | Verified with available data | every finding concluded, every one fine, none on low confidence |

A label is never better than the worst finding in its area (rows 2 and 3 come before any good label), and the headline is never better than the worst
label: "the numbers hold together" only when document quality is verified or generally consistent (otherwise `hl_clarify_doc_off` or
`hl_clarify_doc_unknown`), and "nothing to clear up" only when no area asks for clarification or shows an inconsistency. Within an area the findings
are ordered by severity (critical, major, minor, info); the critical and major ones are listed first on the sheet ("Read these first"), and the
questions to send are ranked by severity before anything else. Since the money's tariff rules are unverified, the financial area is never "verified".

**Equipment papers** (`evidence.documentation`, in `lib/assessTechnical.js`): for each panel, inverter and battery line, the maker's datasheet in the register
(exact model, or the close model the person confirmed, which makes the finding an estimate) or a datasheet added for that model. It says whether the papers
exist, never that the equipment is good; a part without them is a question (`q_datasheets`).

**Completeness table** (`completenessOf`): one row per item a complete offer states (the 12 scope items, the warranties of the parts the offer has,
the payment schedule, the validity, the installer). Something not shown is said in one of three ways, never guessed between: **not in this quote** (only
the quote was added: a contract or annex nobody has seen may have it), **not shown in any document** (several documents were added and none shows it),
**confirmed missing** (a document says it is not included). Beside them: in this offer, in another document added, and the documents disagree.

**Comparison** (`lib/offerCompare.js`): the price per kWp and per kWh the roof should make in a year (VoltMira's central figure), plain divisions of each
offer's own total, never a market price; the seven labels, the findings to read first and what each offer does not show, side by side. Columns stay in
the order the offers were added; nothing is ranked, and a figure that cannot be worked out reads "not enough data", never 0.

### 1.7 Questions about the home (`lib/clarify.js`, Phase 7, `CLARIFY_VERSION` 2026-12-14.1)

The person is asked only about their home and their use, never about the equipment (its values come from the register, a datasheet or the offer,
section 1.5). For each of six fields the plan records the areas that need it, where else it could come from and what stands in without it:

| Field | Areas | A document | A trusted source | Without it | Impact |
|---|---|---|---|---|---|
| Place | production, fit, money, technical | the offer's place | the address is geocoded | the checks wait | high |
| Use | fit, money | a bill (not read yet) | none | the checks wait | high |
| Supplier | money (Moldova) | none | none: no verified map of the two supply areas | the money waits | high in Moldova |
| Roof direction and tilt | production | none | none | the range of possible roofs (section 5) | medium |
| The home's day | fit, money (homes) | none | none | the usual home's day, the other two shown | medium, low with a battery |
| Kind of property | fit, money | none | none | a home | medium above 15 kWp, else low |

Rule: ask every high field that is not known, then medium fields while fewer than three are asked; at most three (there are only three high fields).
A field is known when a document, a saved property, an earlier answer in the tab or a demonstration gives it. A field answered or skipped is never asked
again in the tab, and the first result settles the set, so a second offer for the same property is checked on the same answers or estimates. A skipped
field changes only the findings that need it: they come back incomplete with their question, and no label elsewhere moves (`lib/clarify.test.js`).

### 1.8 The report (`lib/offerReport.js`, Phase 8, `REPORT_VERSION` 2026-12-14.1)

The report computes nothing: every number in it is a field of the assessment, signed when the check ran or saved with it. Its rules:

- **Two voices, never mixed.** A figure from the offer is shown under "In the offer (the installer's figures)" with the page it was read on; a
  figure of VoltMira's under "VoltMira's own figures" with its range. Production and money each show the two side by side.
- **Every conclusion names its basis.** Each finding lists what it rests on, from its inputs and sources: "page N of the offer" (a confirmed value
  read from the offer), "page N of the offer, not yet confirmed" (read, not confirmed), "your answers", "a datasheet you added", "an assumption
  (section 7)" (an assumption with no page: a planning band, a method value), then each public source by name. Each area in the summary names
  the section it is reported in, and each finding to read first its section.
- **The month chart** is VoltMira's PVGIS months for this roof, as bars on one scale from zero with round steps; it is not compared month by month
  with the offer unless the offer gives months.
- **The money table** shows the three scenarios of section 6 (they differ in production, wear, price rises and the share used at home as it is
  made); no table when the use or the supplier is missing.
- **The final assessment** is the headline plus the weakest of the seven areas; the summary never reads better than it (section 1.6).
- **Versions** at the foot: the report, the check, the labels and the findings, and the engine's when the run manifest is there. A report made from
  a saved check says so and when; it is the saved check as it was, not a new run.

## 2. Sources

| Source | Used for | Notes |
|---|---|---|
| PVGIS 5.2 (European Commission JRC) | yield per kWp and its monthly shape for the roof; the hourly clipping curve; since Phase 5 the same for every roof that is possible when the tilt or direction is not known (section 5), and an hourly year for 1 kWp (`getHourlyPerKwp`: seriescalc, 2019, UTC, 29 February left out) when the person gives a meter file | one typical year, 14 % default system losses; shading, dirt and mismatch are not modelled beyond that; mounting `free` (free-standing) unless the offer says the panels are built into the roof (`building`) |
| NASA POWER (MERRA-2, 2001 to 2020) | the recorded temperature extremes at the site; since Phase 4 they stand in for design temperatures the installer did not give | reanalysis, smoothed, so real extremes can go further: a cold check needs a 10 K margin before it is ok, and nothing resting on them alone is red (section 7) |
| The equipment register (`engine/equipment/`) | the electrical values of the panels, inverters and batteries an offer names exactly | makers' datasheets, each value with its source and date (section 1.5) |
| Tariff register (`lib/tariffRegister.js`, over `lib/tariffSeed.js`) | retail day and night rates, the operator's monthly prosumer buy-back price | in code, never the live database; each entry carries its source and `verified`/`unverified` |
| The person | the roof, the use (a year, a bill, twelve months, or a meter file), the supplier, a near model name confirmed | graded `user_entered`; never asked for a technical value |
| The person's smart-meter file (`lib/meterFile.js`, Phase 5) | 8,760 hours of use | read in the browser; only the hourly totals are sent, never the file, and nothing is kept; graded `user_entered` and shown as "from your meter file" (section 6.1) |
| The person's documents | the offer, read by the model and checked (section 1.4); datasheets | a datasheet's values count as `datasheet` once matched to the offer's model and confirmed (section 1.5) |

## 3. The proposal against itself (`lib/assessArith.js`)

Quantity x unit price = line total (tolerance 1 %); the line totals against the stated total (tolerance 0.5 %, also times (1 + VAT rate) when the
lines are before VAT, the closer reading is shown); panels x power against the stated DC capacity, inverters x power against the AC capacity (1.5 %);
batteries x capacity against the stated nominal capacity, and a stated usable capacity may not exceed the nominal. All are `validated` when every number
is the document's; a failure shows both numbers. A line the client already owns is not part of the offer's size.

## 4. What the proposal states (`lib/assessScope.js`)

Twelve scope items against what the proposal states (essential: DC and AC protection, earthing, the grid-connection application, commissioning, handover
documents); whether panels, inverters and batteries are named by make and model; warranties (panel product and performance, inverter, battery,
workmanship), validity, and a payment schedule that adds up to 100 % (tolerance 0.5 points). Status `stated` at best; each gap is a question. **The price
is never judged**: there is no sourced market price list, so the record is `incomplete` ("insufficient verified market data to assess this price") and shows
only price per kWp and the split by kind of line.

## 5. Energy (`lib/assessEnergy.js`)

- **Production:** expected = DC kWp x PVGIS yield; planning band = expected x 0.92 to 1.08 (the engine's pessimistic and optimistic bands). A claim above the
  band needs a clarification, and one more than 10 % above it a stronger one; **neither is red**, because the band is a planning assumption around one typical year and not a limit of
  physics (system losses, tilt, bifacial modules and trackers all move a legitimate figure). Below the band by up to 15 % is cautious, further is asked about. Since Phase 5 the
  result also shows the **production difference (%) = (the offer's figure - the independent figure) / the independent figure x 100**, the brief's formula, beside the band.
- **Mounting (Phase 5).** The offer's mounting (on a roof, built into the roof, on the ground, or not stated) is read with its page and quote, merged across documents
  (`mounting_differs` when two say different things) and can be corrected on the review. PVGIS has two cases: free-standing and building-integrated. Built into the roof asks for
  `mountingplace=building`; everything else uses free-standing and says why (on a roof: the closest case, panels close to a roof run a little warmer; not stated: free-standing, and
  built-in would make a few per cent less). A live read at 47.02 N, 28.83 E on 2026-12-13 gave 1,222 kWh/kWp free-standing and 1,176 building-integrated.
- **Tilt or direction not known (Phase 5).** No longer a silent 35 degrees facing south. The roofs that are possible are read from PVGIS (`orientationCases` in
  `lib/assessRoute.js`): facing south at 35 degrees, east and west halves at 35 degrees (the average of the -90 and +90 degree halves, a roof with panels on both sides), and
  nearly flat at 10 degrees; a tilt or a direction that is given keeps its own value in every case. The band then runs from the lowest case's expected x 0.92 to the highest's x 1.08,
  and a table shows each roof's yield, expected kWh and production difference. The money still runs on one roof (the one the sun was read for) and says how much less the others
  would make (`as_orientation_money`). When the extra PVGIS reads fail, the check falls back to that one roof and says so (`as_notice_range`).
- **Months and seasons (Phase 5).** The expected production is shown month by month and by season from PVGIS's monthly shape. The offer's claim is compared with the year only:
  the reader does not extract monthly claims, so the result says the months are PVGIS's, for reference (`yearly_claim_only`). **A month-by-month comparison with the offer is not
  built**; it needs the reader to take monthly figures first.
- **Sizing:** coverage = expected production / the year's use; above 110 % leaves a surplus worth asking about, under 30 % is small for the use. With measured hours the
  "no hourly data" limit is dropped.
- **DC/AC:** the ratio of the panels' to the inverter's rating as a stated fact, usual range 1.0 to 1.6; the energy lost above the inverter's rating is read on
  PVGIS's hourly curve (`engine/pvgis.js` `getClippingCurve`, `lib/clipping.js`), one weather year, first-year level.

## 6. Money (`engine/economics.js`, `engine/flows.js`, `lib/assessFinancial.js`)

**One calculation, three callers.** `economics()` is the only place energy is turned into money. Discover (the free estimate, for Moldova), the homepage quick check
(`lib/quoteCheck.js`) and the independent check on `/verify` (`lib/assessFinancial.js`) all call it. Given the same inputs, prices, assumptions and `ECON_VERSION`
(shown on every result) they return the same figures, and `lib/economicsConsistency.test.js` and `lib/quoteCheck.test.js` feed one house to all three and require
it. The other markets are not covered: `/verify` and the quick check answer "covers Moldova only so far", and Discover keeps the engine's older estimate
(`engine/engine.js`, a propensity of 0.55 x use / production for direct use) and says so in its evidence block.

It answers three questions in this order and keeps them apart: **energy** (where the sun's energy goes), **money** (what each flow is worth), **time** (the payback).

### 6.1 Energy

Production P_m = kWp x yield x shape_m / 12 (PVGIS's monthly shape; scenario factor 0.92, 1.00, 1.08; less the energy lost above the inverter's rating where PVGIS's
hourly curve is available). Consumption C_m = twelve months the person types from their bills (step 3, "Month by month"), the months of a meter file, or one yearly figure spread by days.

**Direct use S is not known without hourly data, so it is an illustrative scenario, and never a limit.** S_m = min(P_m, C_m x share), where *share* is the part of the
month's use that falls while the panels produce, as a cautious, a central and a generous scenario **for the kind of property** (`USE_SCENARIOS`):

| Kind | Cautious | Central | Generous |
|---|---|---|---|
| Home | 25 % | 35 % (set by the household's own description of its day: 25, 35 or 50 %) | 50 % |
| Business that works in daylight | 45 % | 60 % | 75 % |
| Farm | 30 % | 45 % | 60 % |
| Commercial property | 40 % | 55 % | 70 % |

These are VoltMira planning assumptions. They have **no external source**, they are not measurements, they differ because the hours a property is in use differ, and an
engineer should review them. They are shown with their numbers on every result, and the result says that they are illustrative. The generous one is not a physical
maximum: a property can use more of its own energy, and a claim above it is a question, not a contradiction. The physical ceiling min(P, C) is kept separately.

**With measured hourly use there is no scenario for direct use.** `hourlyFlows()` takes 8,760 hours of use against the sun's output for the same hours and measures S_h =
min(P_h, C_h); the battery dispatches hour by hour, held to its stated power. Since Phase 5 a person can get there: step 3's "Meter file" reads a smart meter's export in the
browser (`lib/meterFile.js`) and sends only the 8,760 hourly totals; the route reads PVGIS's hourly year for 1 kWp on the same roof (`getHourlyPerKwp`). How the file is read:

- separator `;`, tab or `,`; a header row before the first date; one date-and-time column or a date and a time column; day-first unless a field is above 12;
- the value column is the one whose header names energy or power, never an export column; its unit from the header (kWh, Wh, kW, W), else the person chooses kWh per
  interval or average kW;
- readings every 15, 30 or 60 minutes, labelled at the start of their interval unless the header says "end" or a 24:00 time appears;
- local times in Europe/Chisinau (Europe/Bucharest for Romania) with the clock changes at 01:00 UTC: the skipped spring hour has no reading and the repeated autumn hour takes
  the later one; written offsets are used as written; the summary shows the first and last day in that time zone;
- the last 365 days (366 when they hold a 29 February, which is left out); an hour with some of its readings is scaled up, an empty one is filled from the same hour on the nearest
  days (up to 7 either side) and counted on screen; more than 1 % of the year empty, negative readings, less than a year, more than 8 MB or more than 120,000 rows are refused,
  each with its reason.

The hourly result is marked measured and kept apart from the scenario estimates: the flows record says `flows_measured`, the self-use sensitivity table is not shown, and a
claimed saving is set against one figure "with your meter's hours" (6.4). When PVGIS's hours cannot be had, the meter's hours become twelve measured months and direct use is a
scenario again, said on the result (`as_hourly_no_sun`, `as_notice_hourly`). Without any of this the result says "no hourly data".

Battery (monthly path): per day, stored = min(usable kWh, surplus x sqrt(eta), load left / sqrt(eta)); charged = stored / sqrt(eta); delivered = stored x sqrt(eta); the loss is
reported. Round-trip efficiency eta = 90 % unless a datasheet value is given; usable capacity is the stated one, else 90 % of the nominal. Import I = C - S - delivered; export
X = P - S - charged. The identities P = S + X + charged and C = S + I + delivered are tested over random years and random hours. **Battery power (Phase 5):** on the hourly path
each hour's charge and discharge is held to the stated power; the monthly path cannot do that and says so (`battery_power_monthly`); with no power stated the model does not limit it,
and says that too (`battery_power_not_stated`). The result shows the power and the hours it takes to fill the battery.

### 6.2 Money

**Value** = S x retail (purchases avoided by direct use) + delivered x retail (purchases avoided by the battery, at the night rate where the supplier has one) + sum over months of
X x the operator's buy-back price (money for the surplus). The three parts are kept apart. Prices come from the tariff register (`lib/tariffRegister.js`, `lib/economicsPrices.js`),
never from constants of the calculation; a person's own price per kWh replaces the retail rates.

**What is not assumed away.** How a surplus is credited (money, kWh, carried over, expiring), whether the retail rates include VAT, fixed charges, capacity limits and the contract
term are **not verified** (section 6.5), and every money result carries them as `conditions_unverified`. When most of the central value (more than half) is money for the surplus and
the rules are unverified, the value and the payback say so (`export_dependent`), are marked as needing clarification, and ask how the surplus is credited (`q_fin_surplus`).

### 6.3 Time

**Payback** is a **range** across three scenarios (pessimistic: production 0.92, ageing 0.8 %/yr, no price growth, cautious direct use; central: 1.00, 0.5 %, 3 %; optimistic: 1.08,
0.3 %, 5 %, generous direct use), over 25 years, with the parts apart: the investment (the offer's price), the first year's purchases avoided and money for the surplus, upkeep (0.5 % of
the price a year, growing with prices) and ageing. No grant or subsidy is subtracted. It is `null` ("more than 25 years") when not reached. It is shown to the half year, and values to the
nearest 100 lei (50 RON, 200 UAH, 10 EUR; finer for small sums) so that no figure claims more precision than the model has.

Sensitivities (central case; none is a prediction): the surplus at half its price; the surplus at the retail price; no upkeep; and, where the offer states a battery warranty and a
battery price, **a battery replaced at the end of its warranty at that price** (both numbers are the document's; how long a battery lasts is not verified, so this is never in the base payback).

**Sensitivity tables (Phase 5),** one assumption at a time on the central case, each row giving the central payback: the retail price at 0.8, 1, 1.2 and 1.5 times today's (the surplus
price stays the register's); and the share of the use that falls while the panels produce at 20, 30, 40, 50 and 60 % plus the central scenario's own (scenario path only: measured
hours replace it). `economics()` takes an additive `directShare` override for this; it is ignored with hourly use, and `ECON_VERSION` is unchanged because no formula changed.

**Gross saving and net benefit are kept apart (Phase 5):** year 1 gross (purchases avoided plus the surplus), upkeep, net; and over 25 years, per scenario, the gross saving, the
upkeep, the net benefit, and the net benefit after the price (`lifetimeGross`, `lifetimeUpkeep`, `lifetimeReplacement` from `projectPayback`). The sums are in today's money and
**not discounted**, and the result says so (`as_not_discounted`): a leu in year 20 counts as a leu today.

**The offer with and without its battery (Phase 5):** the same model again without the battery, for the offer's price less the battery's price (upkeep shrinks with it), each payback a
range. **The battery's price is put on the offer total's basis** (`linesFactor` in `lib/assessFinancial.js`, the same reading and 0.5 % tolerance as section 3): when the lines add up to
the total as printed it is the battery's lines as printed; when they add up only once VAT is added (lines before VAT, total after) it is the lines x (1 + VAT rate). When the lines do not
add up to the total at all, the battery's share of the price cannot be read: its own payback uses its lines as printed and the offer is not priced without it (`battery_price_basis`).
**A battery line that contradicts itself** (quantity x unit price is not its total, the same test as section 3) has no price to use: no battery payback, replacement row or
"without the battery" figure rests on it, the finding is never "supported", and its sentence names no price (`battery_added_unpriced`, `battery_line_off`). Before 2026-12-13 a
misread battery total (2,150 for 21,500 in the demo offer) gave a 7.5-year payback marked as supported.
Since 2026-12-13 the battery's simple payback and its replacement sensitivity use the same basis; before, a line before VAT was set against a total after VAT, which made a battery look
about a sixth cheaper (21,500 instead of 25,800 lei in the demo offer).

### 6.4 Comparing what an offer claims

- **The promised saving** is placed against the **value** the model gives for the promised production (the claimed kWh, else PVGIS's expected year) under the cautious and the generous
  scenario of the property's kind: *below* (cautious), *within*, or *above* (needs a clarification: it can be right with a higher tariff or VAT, more daytime use than the scenarios,
  or a surplus credited near the retail price). With measured hours every scenario has the same use, so the value is one figure and the sentence says "with your meter's hours"
  (the "more daytime use" explanation is dropped, the use being measured). Every figure is compared at the precision it is shown at. **It is never turned into "the share of energy the installer assumes is used at
  home"**: a saving mixes the tariff, VAT, price growth, the crediting rule and the installer's own load, so solving it for self-consumption turned unverified rules into a verdict.
- **The ceiling.** The most a kWh can be worth is the retail price, so the whole production at the highest retail price in play (the supplier's day rate; with no supplier given, the dearest
  operator's; plus 20 % VAT for a home, because the register does not record whether its rates include it; the person's own price when they gave one) is a bound that no crediting rule
  paying at most retail can beat. A saving above it is the strongest request. It is the one comparison that can be red, and only when the register is verified (6.5).
- **The promised payback** is held against the range at the half year: faster than the best case needs a clarification, slower is cautious. There is no percentage of margin.
- **The proposal's own tariff** is flagged only above that highest retail price; **its self-consumption** is placed in the scenario range and against min(P, C)/P; above what the use allows
  is a question about how the proposal defines self-consumption (a surplus credited against the bill may be counted as used), not a contradiction.

### 6.5 What may be red

A red outcome says something is demonstrably wrong, so `engine/evidence.js` refuses it on a record that rests on an assumption or on data nobody has verified, and
`moneyOutcome()` lowers it to "needs clarification" unless the rules it rests on are verified. What can be red today:

| Red finding | Why it is justified |
|---|---|
| Line totals, quantity x price, panel and inverter sums, or the stated total contradict each other | the proposal's own numbers disagree; no assumption is involved |
| A string voltage or current beyond a limit, with a design temperature given | arithmetic on the values from the datasheet or the proposal (screening, never a verdict on the installation) |
| A saving above the ceiling, **only with a verified register** | no rule that pays at most retail for a kWh can give more; today the register is unverified, so it is a request |

No finding about production, savings, payback, self-consumption or tariff is red on its own, whatever its size.

**The Moldovan crediting mechanism is unverified.** The product assumes net billing with the surplus bought at the operator's published monthly price (as `engine/engine.js` does).
What was checked, and what was not (2026-11-05): the Ministry of Energy and a press item of 23 April 2025 say net billing replaced net metering on 1 January 2024 for small
producers who consume their own energy, and that a rise of the residential limit to 7 kW was proposed; they do not say on what price basis a surplus is valued, whether the credit is
money or kWh, whether it carries over or expires, nor anything about VAT or fixed charges. An older legal commentary (not readable when checked again) describes the surplus as converted into
money at the wholesale price and redeemable at the regulated retail price. No primary text for the surplus valuation has been read. **The owner or counsel confirms the mechanism
against the law and ANRE's regulation and decisions** (the Ministry's page names Government Decision 599/2025 on capacity limits and Law 160/2007; Law 10/2016 and ANRE's net-billing
regulation are the other texts to check), the Official Gazette and the operators' published tables; then `verified_by` and `source_url` are filled in on the rule (`lib/tariffSeed.js`,
the `tariff_rules` table) and the register reports "verified" with no code change. RED Nord's own buy-back table is not sourced (Premier Energy Distribution's table is applied to it).

### 6.6 Discover

The free estimate sizes a home as before (`lib/leadSizing.js`), takes the cost from the engine's EUR per kW assumption, and for Moldova values the system with `economics()` at
Premier Energy's register prices (the supplier is not asked): its first year, payback range, the three sizes it compares, the share covered and the surplus all come from the same flows as
the independent check. Its evidence block states the supplier's rates, the illustrative direct-use shares and the share of the sun put to use at home they give. A monthly bill is turned into
kWh at the market's default price (3.56 lei for Moldova), the convention the installer app's lead conversion also uses; the quick check and `/verify` use the register's day rate (3.75). Give the
yearly kWh to avoid the conversion. Estimates are for homes (up to 15 kW); the engine supports the other kinds of property and the quick check and `/verify` ask for it.

## 7. Technical screening (`engine/electrical.js`, `lib/assessTechnical.js`, `ELEC_VERSION` 2026-12-12.1)

Values come from the register, an added datasheet or the offer (section 1.5); the layout from the offer. Voltage at cell temperature T:
V(T) = N x V_stc x (1 + tc/100 x (T - 25)). The result is also given as a **margin**, the temperature at which the string reaches each limit:
T = 25 + (limit / (N x V_stc) - 1) / (tc/100). Checks: the highest open-circuit voltage against the lower of the inverter's maximum DC voltage
and the module's maximum system voltage; the operating voltage when hot against the bottom of the MPPT range; when cold against its top (a
production limit, not a damage limit); per input, strings x Isc against the input's short-circuit limit and strings x Imp against its operating
limit; array power against the maximum DC power; the inputs the layout uses against the inputs the inverter has; the AC current.

- **Temperature coefficients** in %/K and %/°C are used as printed; mV/K, mV/°C and V/K are divided by the module's own Voc (`tcToPct`). A
  positive coefficient is refused as a missing minus sign. When the datasheet prints no Vmp coefficient, the power coefficient stands in,
  **marked an approximation** (an `assumption` input), so a result resting on it is at most a question.
- **Temperatures.** The installer's design temperatures govern when given: ok, attention (within 3 % of a voltage limit, 5 % of a current
  limit) or problem. When the installer gave none, the site's recorded extremes stand in (NASA POWER, public data):
  - cold: over the limit at the recorded minimum is a problem (status estimated, since the temperature is public data); within 10 K of it
    (`CLIMATE_MARGIN_K`) it is attention, because real extremes can be colder than a smoothed reanalysis;
  - hot cell: the recorded maximum air temperature plus the panel's heating in full sun, T_cell = T_air + (NOCT - 20) x 1000 / 800. This
    is a model: it can raise a question, never a red finding.
- **Per-input currents.** The strings are put on the inverter's inputs the way that leaves the most headroom on the busiest input (then the
  one using the most inputs, then input 1 first) and never more strings on an input than its connectors (`assignStrings`). Each input's
  current is compared with **that input's own limit**, never a sum across inputs. A short-circuit current over the limit is a problem;
  an operating current over the input's maximum is **attention**, because the inverter limits the current it draws and the cost is lost power,
  not damage.
- **No layout in the offer.** `feasibleLayouts` lists every way of wiring the offer's panels that passes the voltage, window and
  short-circuit tests (a wiring moved onto an identical input counts once) and reports the range of string lengths and the simplest examples:
  "a valid layout exists, for example 1 string of 12 on input 1", or "no layout can work with these parts" (attention, with the question to
  the installer). It does not guess the installer's design.
- **AC side.** I = P / 230 V on one phase, P / (sqrt(3) x 400 V) on three, beside the maker's maximum output current. Cable and breaker
  sizing is not checked: the offer does not give cross-sections or lengths.
- **Protection.** Only gaps are reported: a protection item the offer excludes or does not mention, with the question to ask. Nothing is
  called "confirmed missing" unless a document says so.
- **A red needs documented values and a crossed limit**: the equipment values from the register, a confirmed datasheet or the offer. A red is lowered to a question when it rests on a confirmed near-model, a
  method approximation (the Vmp coefficient, the NOCT model) or a register caveat that bears on the limit that decided it, and is capped
  by the evidence rules (section 1) when it rests on typed values or assumptions.
- **Battery link.** When both the battery and the inverter are in the register, the maker's list of compatible inverters is read: listed is
  ok; not listed is attention with the question for a written compatibility statement. Otherwise compatibility stays unknown.
- **Not covered:** irradiance enhancement and low-temperature current factors, cable sizing, breaker ratings, earthing design, shading,
  mismatch and any standard. **No standard or clause is cited anywhere**, because none has been verified. Detailed verification is the
  manufacturer's string-sizing output and the designer's.

## 8. For the reviewers

| Who | What to confirm | Where |
|---|---|---|
| Electrical engineer | the severity and review rules (1.1) and which findings are on `MAJOR_WHEN_ATTENTION`; the label table and each area's main check (1.6); the formulas in section 7 and the thresholds (3 %, 5 %); **the Phase 4 choices**: the 10 K margin on a recorded cold temperature, the NOCT hot-cell model, an operating current over the input limit as attention rather than a problem, the per-input string assignment, the layout search, the power coefficient standing in for a missing Vmp one, and the register's caveats; that the screening wording is right; the direct-use scenario shares for each kind of property (6.1) and the 90 % round-trip and usable-capacity assumptions; **the Phase 5 choices**: free-standing PVGIS for panels on a roof, the three possible roofs and their tilts, the meter file's gap filling and 1 % refusal, the sensitivity steps | `engine/electrical.js`, `engine/economics.js`, `engine/flows.js`, `lib/meterFile.js`, `lib/assessRoute.js` |
| Owner or counsel | the crediting mechanism and the buy-back price source for Moldova; RED Nord's table; whether the retail rates include VAT; capacity limits, billing period, carry-over, contract term and fixed charges (6.5) | `lib/tariffSeed.js`, section 6 |
| Counsel | the "preliminary assessment, not a design, certificate or opinion" wording in Romanian, Russian and English; the privacy text | `app/_landing/verify.html` |

The **review pack** puts these in front of a reviewer with outputs to judge them on: `npm run review:pack -- --pdf` writes, for each of the 14
regression offers (`lib/regression/cases.js`, every one invented), the request, the full assessment and the report in English and Romanian, with
this document and a guide to what to judge first (`docs/engineering/review-pack.md`). The same offers run on every `npm test` against their
recorded results, so a change a reviewer asks for shows, case by case, what it moved.

## 9. Limitations that remain

Self-consumption without hourly data is scenario-based, with illustrative shares that differ by kind of property and are not limits; payback is a range. Hourly consumption can be given as a smart meter's CSV export (Phase 5); other export formats (xlsx, the operators' own portals) are not read, and no real operator's file has been tried yet. The offer's production is compared with the year only (the reader takes no monthly claims). Discover covers Moldova on the shared model and homes only; the other markets keep the engine's older estimate. Nothing about money is red until the tariff register is verified. No price is judged. The equipment register covers 29 models; anything else rests on an
added datasheet or the offer, and battery compatibility is read only from the maker's own list. Twelve months of use are typed, not read from bills; reading scans and
photos is built but unmeasured. Off-grid and autonomy sizing and independent alternative configurations are not built. The reader
that produces the offer (from text or from pictures) and the datasheet reader are unproven until a real-proposal evaluation passes (`eval/README.md`); manual entry is unaffected.
