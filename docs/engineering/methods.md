# Methods of the independent check

What `/verify` computes after a person has confirmed an offer, how, from what, and what it cannot say. Written for an electrical engineer, the
owner and counsel to review. Code: `engine/evidence.js`, `engine/flows.js`, `engine/electrical.js`, `lib/assess*.js`, `lib/tariffRegister.js`.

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

## 2. Sources

| Source | Used for | Notes |
|---|---|---|
| PVGIS 5.2 (European Commission JRC) | yield per kWp and its monthly shape for the roof; the hourly clipping curve | one typical year, 14 % default system losses; shading, dirt and mismatch are not modelled beyond that |
| NASA POWER (MERRA-2, 2001 to 2020) | the recorded temperature extremes at the site, shown as context only | reanalysis, smoothed; **never used as a design temperature** |
| Tariff register (`lib/tariffRegister.js`, over `lib/tariffSeed.js`) | retail day and night rates, the operator's monthly prosumer buy-back price | in code, never the live database; each entry carries its source and `verified`/`unverified` |
| The person | the roof, the use, the supplier, optional datasheet values | graded `user_entered` |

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
  band by up to 10 % needs a clarification, further above is a potential issue; below the band by up to 15 % is cautious, further is asked about.
- **Sizing:** coverage = expected production / the year's use; above 110 % leaves a surplus worth asking about, under 30 % is small for the use.
- **DC/AC:** the ratio of the panels' to the inverter's rating as a stated fact, usual range 1.0 to 1.6; the energy lost above the inverter's rating is read on
  PVGIS's hourly curve (`engine/pvgis.js` `getClippingCurve`, `lib/clipping.js`), one weather year, first-year level.

## 6. Money (`engine/flows.js`, `lib/assessFinancial.js`)

**Flows, monthly.** Production P_m = kWp x yield x shape_m / 12 (PVGIS's monthly shape; scenario factor 0.92, 1.00, 1.08). Consumption C_m = the twelve measured
months, or the year spread by days. Without hourly data the home's use of its own solar energy is not knowable, so it is a **labelled scenario assumption**:

- direct self-consumption S_m = min(P_m, C_m x share), where *share* is 25 % (pessimistic), 35 % (central) or 50 % (optimistic) of the month's use, or the central value
  the person's own description sets ("nobody home on weekdays" 25 %, "sometimes" 35 %, "someone home most of the day" 50 %). **These shares are VoltMira planning
  assumptions, not measurements and not Moldovan data**; they are shown with their numbers on every result, and replaced by measured data when hourly consumption exists.
  The physical ceiling min(P_m, C_m) is kept separately.
- battery: per day, stored = min(usable kWh, surplus x sqrt(eta), load left / sqrt(eta)); charged = stored / sqrt(eta); delivered = stored x sqrt(eta); the loss is
  charged - delivered and is reported. Round-trip efficiency eta = 90 % unless a datasheet value is given; usable capacity is the stated one, else 90 % of the nominal.
- import I = C - S - delivered; export X = P - S - charged. The identities P = S + X + charged and C = S + I + delivered are tested over random years.

**Value** = S x retail + delivered x retail + sum over months of X x the operator's buy-back price for that month. Retail is the person's own price per kWh if they
gave one, else the register's day rate for direct use and its night rate for battery energy (a two-rate meter), with the single-rate case shown beside it.

**Payback** is a **range** across three scenarios (pessimistic: production 0.92, ageing 0.8 %/yr, no price growth, direct share 25 %; central: 1.00, 0.5 %, 3 %,
the central share; optimistic: 1.08, 0.3 %, 5 %, 50 %), over 25 years, upkeep 0.5 % of the price a year growing with prices, no grant or subsidy subtracted, the
retail price growing with the scenario and the surplus price staying at the register's. It is `null` ("more than 25 years") when not reached. The effect of valuing
the surplus at half the buy-back price, or at the retail price, is shown. A claimed payback is placed against the whole range (inside, faster than the best case,
slower than the worst).

**Claim decomposition.** A claimed yearly saving = P x (s x retail + (1 - s) x buy-back price) is solved for s, the share of production used at home, and compared
with the physical ceiling (min(P_m, C_m) / P) and the scenario range, using the claimed production if the proposal states one: *within* the range, *below* it
(cautious), *above* it (needs a clarification), *impossible* (more than the home uses) or *exceeds retail* (s above 1: each produced kWh valued above the retail price).
The proposal's own stated tariff (flagged when more than 10 % above the register's retail price) and self-consumption are checked the same way.

**The homepage quick check uses the same rule** (`lib/quoteCheck.js`, Moldova only; other markets answer "covers Moldova only so far"). It has no supplier field, so it values a kWh used at
home at the engine's day rate (3.75 lei) and a kWh sent back at the engine's flat buy-back price (about 2.51 lei, 0.127 EUR), where `/verify` uses the supplier's register entry and its
monthly table; and it takes the year's use as one figure spread by days. The flows, the decomposition, the scenario shares and the payback range are the same code (`engine/flows.js`), and
a test feeds one offer to both and requires the same class, shares and payback range when they are given the same prices. A claim worth more than the retail tariff per kWh produced is
reported without needing the use. Cut-offs for a payback shorter than the best case are the same as above (below the best case: needs a clarification; more than 30 % below: potential issue).
This replaces the earlier per-kWh comparison, which passed any claim up to 15 % over the retail tariff although the kWh sent back earn the lower buy-back price.

**Discover's estimate is not on this model yet.** `engine/engine.js` `simulate` sets the share of solar energy used at home from a propensity (0.55 x use / production, between 20 and 85 %,
capped at what the home uses) and its three scenarios vary production, ageing and price growth but not that share. The estimate's evidence block now states the figure it used ("Use at
home") and that the scenarios do not vary it; moving its payback to a range from `engine/flows.js` is still to do.

**Battery.** Added value per year = value with the battery less value without it, same sun, use and prices; simple payback = the battery's price / the added value in
the first year, against its stated warranty (the only reference for its life: how long it lasts is not verified).

**The Moldovan crediting mechanism is unverified.** The product assumes net billing with the surplus bought at the operator's published monthly price (as
`engine/engine.js` does). Published sources conflict on whether Moldova moved from net metering to net billing or the reverse on 2024-01-01, and no primary
text for the surplus valuation has been confirmed. Every money result says "under the rule VoltMira currently assumes (unverified)". The register also does not record
the VAT treatment of the retail rates, and RED Nord's own buy-back table is not sourced (Premier Energy Distribution's table is applied to it). **The owner or counsel
confirms the mechanism against Law no. 10/2016 as amended, ANRE's regulation and decisions, the Official Gazette and the operators' published tables**; then
`verified_by` and `source_url` are filled in on the rule (`lib/tariffSeed.js`, the `tariff_rules` table) and the register reports "verified" with no code change.
Only Moldova is covered: for another market the money checks answer `incomplete`.

## 7. Technical screening (`engine/electrical.js`, `lib/assessTechnical.js`)

From values the person types (module Voc, Vmp, Isc, Imp, Pmax, the temperature coefficients of Voc and Vmp, NOCT, maximum system voltage; the inverter's maximum DC
voltage, MPPT range, input and short-circuit current per input, maximum DC power; the layout) and, if the installer gave them, design temperatures. Voltage at cell
temperature T: V(T) = N x V_stc x (1 + tc/100 x (T - 25)). The result is a **margin**, the temperature at which the string reaches each limit:
T = 25 + (limit / (N x V_stc) - 1) / (tc/100). Checks: the highest open-circuit voltage against the lower of the inverter's maximum DC voltage and the module's
maximum system voltage; the operating voltage when hot against the bottom of the MPPT range; when cold against its top (a production limit, not a damage limit);
strings on one input x Isc against the short-circuit limit and x Imp against the operating limit (plain ratios: the installer is asked which factor was applied for extra
sunlight and cold); array power against the maximum DC power. Layout modules against the panels the offer lists.

- **Temperatures are never silently chosen.** With a design temperature given, a result is ok, attention (within 3 % of a voltage limit, 5 % of a current limit) or problem.
  Without one, the margin and a ladder of temperatures are shown and the outcome stays attention, with the question "which design temperature was used?". The recorded
  site extremes are shown beside the margin as context ("not a design temperature: the designer's value governs").
- **Nothing is defaulted.** A parameter a check needs and lacks makes that check `incomplete` and names it and who can supply it (the datasheet, the installer). A positive
  temperature coefficient is treated as a missing minus sign and refused, not used. When only the Vmp coefficient is missing, the module's other coefficients give an
  indicative range, never a verdict.
- **Not covered:** irradiance enhancement and low-temperature current margins, cable sizing, protection devices, shading, mismatch, the site's design temperatures and any
  standard. **No standard or clause is cited anywhere**, because none has been verified. Detailed verification is the manufacturer's string-sizing output and the
  designer's.
- **Compatibility:** a battery in the offer is never called compatible: the makers' statement and the datasheet limits are what is missing.

## 8. For the reviewers

| Who | What to confirm | Where |
|---|---|---|
| Electrical engineer | the formulas in section 7 and the thresholds (3 %, 5 %); that the screening wording is right; the direct-share scenario values and the 90 % round-trip and usable-capacity assumptions | `engine/electrical.js`, `engine/flows.js` |
| Owner or counsel | the crediting mechanism and the buy-back price source for Moldova; RED Nord's table; the VAT treatment of retail rates; capacity limits | `lib/tariffSeed.js`, section 6 |
| Counsel | the "preliminary assessment, not a design, certificate or opinion" wording in Romanian, Russian and English; the privacy text | `app/_landing/verify.html` |

## 9. Limitations that remain

Self-consumption without hourly data is scenario-based and payback is a range. The homepage quick estimate (Discover) still uses the engine's older propensity model: it states the share it assumed but its payback is not yet a range from the flow model. No price is judged. Compatibility stays `estimated` or `incomplete` until the datasheet reader and a
verified equipment library exist. Scans, photos and 12-month bill grids are not read yet. Off-grid and autonomy sizing and independent alternative configurations are not built. The reader
that produces the offer is unproven until a real-proposal evaluation passes (`eval/README.md`); manual entry is unaffected.
