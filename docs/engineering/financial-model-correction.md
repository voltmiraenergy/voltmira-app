# The correction of the financial method (2026-11-05)

Why: two examples, 30,000 lei a year on 8,300 kWh and 28,000 lei a year on 7,500 kWh, were red. The owner asked whether that was justified under the rules that apply, and asked that VoltMira
never call a legitimate proposal a problem because of a simplified self-consumption assumption. This note is the answer, with what changed. The method itself is in `docs/engineering/methods.md`
(section 6); the code is `engine/economics.js`, `engine/flows.js`, `lib/assessFinancial.js`, `lib/quoteCheck.js`, `lib/estimateCore.js`.

## 1. The original logic, in three places

1. **The first quick check** compared the saving per produced kWh with the retail tariff: up to 1.15 times it was green, up to 1.45 orange, beyond red. A claim that values every kWh at retail passed,
   although a kWh sent back earns the lower buy-back price.
2. **The version reviewed (Session 2B), in `/verify` and the quick check** solved the claim for the share of the production the saving "implies" is used at home:
   saving = P x (s x retail + (1 - s) x buy-back), then classed s: above 1 red ("exceeds retail"), above min(P, C)/P red ("impossible"), above the 25/35/50 % scenarios plus 3 points orange. The same
   25/35/50 % were used for every kind of property. A payback below 70 % of the best case was red, a production claim more than 10 % over the planning band was red, and a stated self-consumption above the physical ceiling was red.
3. **Discover** set direct use from a hidden propensity (0.55 x use / production, between 20 and 85 %), varied production, ageing and price growth but never direct use, and gave a payback to a tenth of a year.

## 2. Were the two reds justified?

No. Each rested on assumptions, not on a contradiction. Valued under each reading of the rules for a 6 kWp home with 7,000 kWh of use (Premier Energy's rates, 25 % to 50 % of the use under the sun):

| Reading | 30,000 on 8,300 kWh | 28,000 on 7,500 kWh |
|---|---|---|
| The register as it stands (surplus at the operator's monthly table, about 2.57 lei) | 23,400 to 25,400: above | 21,400 to 23,400: above |
| The rates plus 20 % VAT (the register does not say whether they include it) | 24,700 to 28,000: above | 22,700 to 26,000: above |
| RED Nord's rates (4.89) | 25,400 to 29,400: above | 23,400 to 27,400: above |
| The surplus credited at the retail price (as under net metering) | about 31,100: **below** | about 28,100: **below** |
| The whole production at the highest retail price in play (4.50 with VAT; 5.87 with no supplier given) | 37,350 to 48,700: **below** | 33,750 to 44,000: **below** |

Both figures are 96 to 99 % of "the whole production at the retail tariff", which is exactly what an installer who assumes the surplus is credited near retail would write. Whether that is allowed in
Moldova is the unverified question. A claim that is possible under one plausible reading of the rules is a question for the installer, not a contradiction. The old red also leaned on the household's use
being flat through the year (a farm's summer irrigation breaks that), on the typed use being right, and on treating the 50 % scenario as a physical ceiling. The two examples were not changed to get a different
result; the method was.

## 3. The corrected method

- **One calculation.** `economics()` serves Discover (Moldova), the quick check and `/verify`. The same inputs, prices, assumptions and `ECON_VERSION` give the same figures; the tests feed one house to all three.
- **Energy, money, time, kept apart.** Flows first (production, direct use, battery, import, export, losses), then value (purchases avoided by direct use, by the battery, and the money for the surplus, separately), then the payback.
- **No inference of self-consumption from a saving.** A promised saving is placed against the **value** the model gives for the promised production under a cautious and a generous scenario. Above it is a request for
  clarification that names what can explain it (a higher tariff or VAT, more daytime use, a surplus credited near retail). Above what the whole production could be worth at the highest retail price in play is the strongest request.
- **Scenarios by kind of property** (home, business, farm, commercial) with illustrative direct-use shares, labelled as such on every result, never a physical limit. A home's own description of its day still sets its central case.
  **Measured hourly consumption replaces them** (the model does this today; getting the hours in is Session 2C).
- **Nothing about money is red unless the rules are verified.** `engine/evidence.js` refuses a red record that rests on an assumption or on data nobody verified, and `moneyOutcome()` lowers a red to "needs clarification"
  unless the register entry, its retail rates with their VAT, and the crediting mechanism are all recorded as verified (`lib/tariffRegister.js` `VERIFICATION`; nothing is today). The production band is no longer red either.
- **Payback** keeps the investment, the first year's purchases avoided and money for the surplus, upkeep, ageing and price growth apart; it is a range to the half year; a battery replaced at the end of its stated warranty is a sensitivity from the
  offer's own numbers; it is compared with a claim without a percentage margin. Results that are mostly money for the surplus (more than half) say so and ask how the surplus is credited.
- **Unverified conditions are named on every money result:** billing period and carry-over, capacity limits, contract term, fixed charges and VAT.
- **Presentation is not more precise than the model:** values to the nearest 100 lei (50 RON, 200 UAH, 10 EUR, finer for small sums), paybacks to the half year, every figure compared at the precision it is shown at.

### Every red that remains, and why it is justified

| Where | When | Why |
|---|---|---|
| Document: line totals, quantity x price, panel and inverter sums, stated total, battery capacities | the proposal's own numbers contradict each other | no assumption is involved |
| Technical: string voltage and current limits | a limit is exceeded with a design temperature given, on values from the datasheet or the proposal | arithmetic on given values; screening, not a verdict on an installation |
| Money: a saving above the ceiling | **only with a verified register** | no rule that pays at most the retail price for a kWh can give more |

## 4. What changed, by file

New: `engine/economics.js` (+ test), `lib/economicsPrices.js` (+ test), `lib/economicsConsistency.test.js`, `lib/offerDemos.js` (+ test), `scripts/build-demos.mjs`, `app/_verify/demoData.json`, `docs/engineering/financial-model-correction.md`,
`docs/features/session-2c-plan.md`.
Rewritten: `lib/assessFinancial.js` (+ test), the money block of `lib/quoteCheck.js` (+ test), the money of `lib/estimateCore.js` for Moldova, `engine/flows.js` (hourly path, battery replacement, no claim inference; + test).
Changed: `engine/evidence.js` (the red rule, the unconfirmed cap), `lib/tariffRegister.js` (`VERIFICATION`, VAT of the rates), `lib/assessOffer.js` (kind of property, hourly, measured totals), `lib/assessEnergy.js` (the production band is never red; a range on the sizing),
`lib/assessCodes.js`, `lib/offerModel.js` (a demo origin), the Verify page (`app/_landing/verify.html`, `i18n-verify-{ro,ru}.mjs`, `app/_verify/{main,check,review,results,facts}.js`, `public/verify/verify.css`: the kind of property, the demonstrations, the money
figures) and the homepage (`landing-v8.html`, `i18n-v8-{ro,ru,uk}.mjs`, `public/landing/v8/landing.js`: the money wording, the kind of property, the evidence row, the regenerated example), `docs/engineering/methods.md`, `docs/features/{verify,landing-v8}.md`.
Not touched: the installer engine (`engine/engine.js`), the homepage layout and design, payments, the database, deployment.

## 5. Assumptions in force

| Assumption | Value | Source | State |
|---|---|---|---|
| Direct-use shares by kind (cautious, central, generous) | home 25/35/50, business 45/60/75, farm 30/45/60, commercial 40/55/70 % of each month's use | VoltMira planning assumption | no external source; for an engineer to review; replaced by measured hours |
| Production band, ageing, price growth | 0.92/1.00/1.08; 0.8/0.5/0.3 %/yr; 0/3/5 %/yr | `engine/engine.js` planning bands | no external source |
| Upkeep | 0.5 % of the price a year, growing with prices | `engine/engine.js` | planning assumption |
| Battery | round trip 90 %, usable 90 % of nominal | planning assumptions | replaced by datasheet values (Session 3) |
| Retail rates | Premier 3.75 day, 2.94 night; RED Nord 4.89, 3.91 MDL/kWh | read from the operators' pages 2026-09 (`engine/engine.js`), source link not recorded | unverified; VAT not recorded |
| Surplus price | the operator's monthly table, 2.13 to 3.06 MDL/kWh | Premier Energy Distribution's published table (`lib/prosumerPrice.js`), link not recorded; RED Nord's own table not sourced | unverified |
| Crediting mechanism | net billing, surplus bought at that price | see 6 | unverified |
| VAT | 20 % standard rate, used only as a reading for the bound | Moldova's standard rate, not checked against the Tax Code here | unverified |
| The sun | PVGIS 5.2 typical year, 14 % system loss | European Commission JRC | verified source |

## 6. Sources, and what was and was not read

- **Read and relied on as data:** PVGIS (JRC), the operators' published rates and the Premier Energy Distribution table as transcribed in the repository.
- **Read on 2026-11-05 about the mechanism:** the Ministry of Energy's page (energie.gov.md, renewable energy) and a press item of 23 April 2025: net billing replaced net metering on 1 January 2024 for small producers who
  consume their own energy; a rise of the residential limit to 7 kW is proposed. They do **not** say how a surplus is valued, whether the credit is money or kWh, whether it carries over or expires, or anything about VAT or fixed charges.
  A search snippet of an older legal commentary describes the surplus as converted to money at the wholesale price and redeemable at the regulated retail price (the page itself refused to load); an OECD paper dates the end of net metering to 2027,
  which conflicts with the Ministry's date.
- **Named, not read:** Government Decision 599/2025 (capacity limits and quotas), Law 160/2007 (cited by the Ministry), Law 10/2016 and ANRE's net-billing regulation. No primary text for the surplus valuation has been read, so **the net-billing implementation
  is not verified** and is not described as verified anywhere.

## 7. Tests

Added or rewritten: `engine/flows.test.js` (15), `engine/economics.test.js` (13), `engine/evidence.test.js` (11), `lib/assessFinancial.test.js` (23), `lib/quoteCheck.test.js` (24), `lib/economicsConsistency.test.js` (6),
`lib/economicsPrices.test.js` (7), `lib/offerDemos.test.js` (7), `lib/estimateCore.test.js` (8). The owner's eight cases, where:

1. a home with low daytime use: `assessFinancial.test.js` "1. a home that is empty by day" (and the engine's away/home/business comparison);
2. a commercial property with high daytime use: "2. a business that works in daylight" (a saving a home could not reach is inside a business's range; farm and commercial have their own shares);
3. significant exports: "3. a property that exports most of what it makes" (the surplus rule is flagged, the payback moves by years with it);
4. hourly data: "4. a property whose use is measured hour by hour", `engine/flows.test.js` and `engine/economics.test.js` (hand-worked hours, a battery, a power cap, identities over random hours, scenarios replaced by the measurement);
5. annual consumption only: "5. a property known by its yearly figure only";
6. missing export compensation information: "6. an offer whose money cannot be placed" (no supplier, no surplus prices, another market: incomplete, no verdict);
7. unrealistic claimed savings: "7. unrealistic claimed savings" (a clarification; a contradiction only with verified prices);
8. Discover and Verify agree: `economicsConsistency.test.js` (a home, a business, twelve measured months, the other markets, rounding) and the cross-check in `quoteCheck.test.js` (24 combinations).

Boundaries: the claim at each end of the range and at the ceiling (`economics.test.js`, `assessFinancial.test.js`, `quoteCheck.test.js`), the payback at the best and worst case and at the half year, the stated tariff at the VAT-inclusive price,
the stated self-consumption at each scenario and at what the use allows. **Why every red is justified:** a fuzz over 250 invented offers, each assessed with the unverified and with a verified register, requires that no money finding is red on
unverified rules and that with verified rules only the ceiling can be, and only when the claim is over it; `evidence.test.js` shows the validator refusing a red on an assumption or unverified data.

Results: 1,764 tests pass, 0 fail (`npm test`); lint 0 errors, 82 warnings (as before); `next build` succeeds. Browser runs: the homepage in ro, en, ru, uk (the example is orange and says what it stands on; three live runs), and the Verify
page's three demonstrations in ro, en and ru through the real `/api/offer-assess`, in development and in a production build, from 320 to 1920 px, with no CSP violation, no page error and no failed request.

## 8. Still unverified, and open

- **The Moldovan crediting mechanism and its conditions** (valuation basis, carry-over, expiry, capacity limits, contract term, fixed charges) and **whether the retail rates include VAT**: counsel or the owner, against the primary texts.
- **RED Nord's surplus table** (Premier's is applied to it) and **source links** for both operators' tables and rates.
- **The direct-use shares by kind of property** and the battery assumptions: an engineer.
- **Bill to kWh:** a monthly bill is converted at 3.56 lei per kWh in Discover (the market default the installer app's lead conversion also uses) and at 3.75 in the quick check and `/verify`; give kWh to avoid it. Changing it touches the installer app.
- **Discover covers Moldova and homes** (up to 15 kW); the other markets keep the engine's older estimate and say so.
- **Hourly consumption cannot be given from the page yet** (Session 2C); the model is ready for it.
- **The model's reading of real documents is still unproven** (the gate needs real proposals and a key).

## 9. Readiness for Session 2C

Ready to plan and, after the owner's approval, to build: the money model is stable and already accepts measured months and hours, so 2C's bill grid and smart-meter file make the money rest on data without touching it again. The plan is
`docs/features/session-2c-plan.md`, in the owner's order (scanned proposals, photos, extended bills), with a spike showing PDF.js can render a page to an image inside the Worker already shipped (54 ms, 82 KB for a page in headless Chrome; Safari and
iOS not yet tried). What waits on the owner: real scans and photos and a model key to run the gate, smart-meter exports from both operators, and the privacy wording for images.
