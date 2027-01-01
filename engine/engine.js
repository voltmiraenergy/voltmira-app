/**
 * VoltMira calculation engine (pure functions, no globals).
 * The single source of truth for every payback number in the product.
 * Used by: web app (client preview), API (proposal pages, PDFs), tests.
 *
 * All money in EUR. Display conversion happens in the UI layer only.
 */
import { DAYS, ROUND_TRIP, USABLE_OF_NOMINAL, monthFlows } from "./flows.js";

// Per-market grid rules. `defaultPrice` (EUR/kWh) pre-fills a new quote for that
// market; `feed` is the export tariff for surplus after self-consumption/credits.
// `subsidyKey` names the engine-settings field that holds the local grant amount
// (in that market's currency) so the AFM/Moldova subsidy toggle is market-aware.
// Values are sensible regional defaults — every one is editable in Settings, and
// each proposal freezes the numbers it was built with.
// Moldova is the primary market (net billing since 2024-01-01: surplus paid at the
// low producer price, consumption billed at retail — which is why a battery pays
// off here). MD retail: 4.58 lei/kWh, Premier Energy's regulated low-voltage
// tariff without VAT, in force since 2026-11-27 (ANRE decision 738 of
// 2026-11-25, https://premierenergy.md; https://www.legis.md/cautare/getResults?doc_id=157480)
// = €0.2313 at the static rate below. Server code turns the lei tariff into euro
// at the live rate instead (lib/retailPrice.js); this constant is the fallback.
// Household electricity is zero-rated for VAT in 2026.
//
// MD `feed` was €0.07, taken from the solar AUCTION ceiling (€0.064–0.073). That
// is the wrong series for a prosumer: an auction PPA prices utility-scale
// generation, while a rooftop's surplus is bought at the operator's published
// "preț mediu lunar de procurare a energiei livrate de prosumatori". Premier
// Energy Distribution's own table (see lib/prosumerPrice.js) gives 2.13–3.06
// lei/kWh over the trailing twelve months. Weighted by when a PV system actually
// exports — the price bottoms out in spring, exactly when surplus peaks — that
// is 2.51 lei/kWh ≈ €0.127, which is what ships here. Pass `feedOverride` to
// price a specific contract instead.
// All values are editable per company in Settings.
//
// RO: Romanian prosumers (read 2027-01-01; Law 160/2026, Monitorul Oficial 603 of 2026-07-23, amending art. 73^1 of Law
// 123/2012; ANRE Order 67/2026, Monitorul Oficial 946 of 2026-11-13, whose methodology suppliers had to run from 2026-12-31).
//   - Up to 200 kW: each month's exported energy is settled in money at the price of ACTIVE ENERGY in the client's supply
//     contract, without the supply component, imbalance costs, VAT, network tariffs, green certificates, cogeneration or
//     excise (art. 73^1 (3) c; methodology art. 13-14). The part that matches the month's imports and the surplus above
//     it get the same price, so the year's exports x that price is the whole credit. Nothing carries over in kWh.
//   - What the home buys keeps its full price, network, taxes and VAT included. So a kWh used at home is worth far more
//     than one sent out, and a battery now earns something.
//   - Granted until 31 December 2030 (art. 73^1 (9)); after that the energy is sold at the month's weighted average price
//     of the day-ahead market (`roAfterRon`, an assumption). Above 200 kW that price applies from the first year.
//   - Until 2027-01-01 this engine credited exports 1:1 at the full retail price for 25 years. An offer sent then keeps
//     that (roRule absent or 1): see RO_RULE.
// UA: Ukrainian households on the "green tariff" (checked 2026-09-29).
//   - Consumption and export are netted over each calendar month. A month's net
//     surplus is bought at the green tariff: 613.31 kop/kWh excl. VAT for
//     household solar up to 30 kW built in 2026–2029 (NEURC, from 2026-07-01).
//     A net deficit is billed at retail: 4.32 UAH/kWh, fixed for households
//     through the 2026–27 winter.
//   - The tariff is paid for exports between 4:00–23:00 (Apr–Oct) and
//     6:00–21:00 (Nov–Mar). Every hour a panel produces in Ukraine falls
//     inside those windows, so the limit only stops a battery selling at night.
//   - The green tariff ends on 1 January 2030 (`fitEnds`). After that the
//     surplus is valued at `feedAfter`, an active consumer's market price
//     (~2.5 UAH/kWh, an assumption the installer can change), and
//     self-consumption at retail, as in MD.
//   - The household green tariff stops at 30 kW (`maxKw`). Above that, the
//     surplus is valued at `feedAfter` from year 1, as after 2030.
//   - Under monthly netting a battery earns nothing: when inside the month a
//     kWh is used doesn't change the bill. Its value in Ukraine is power through
//     a blackout, which the proposal shows as hours, not as a saving.
//   - EUR values here are at the static rate; the UAH figures sit in engine
//     settings (uaFitUah, uaFeedAfterUah) and convert at the live NBU rate.
export const MARKETS = {
  MD: { name: "Moldova", scheme: "Net billing",      feed: 0.127, defaultPrice: 0.2313, subsidyKey: "subsidyAmountMdl", subsidyFx: "MDL", prosumer: true },
  RO: { name: "Romania", scheme: "Monthly credit at the energy price", feed: 0.0795, defaultPrice: 0.2535, subsidyKey: "subsidyAmountRon", subsidyFx: "RON", prosumer: true },
  UA: { name: "Ukraine", scheme: "Green tariff",     feed: 0.1203, defaultPrice: 0.0847, subsidyKey: null, subsidyFx: "UAH", prosumer: false,
        monthlyNet: true, fitEnds: 2030, feedAfter: 0.049, maxKw: 30 },
};

export const SOLAR_SEASON = [0.30,0.40,0.60,0.80,1.00,1.10,1.10,1.00,0.80,0.60,0.40,0.25];

// Per 1 EUR. UAH: NBU 50.97 on 2026-09-29.
export const FX = { EUR: 1, RON: 4.97, MDL: 19.8, UAH: 51.0 };

/**
 * How the engine splits a year's production, by version of the method. Frozen in every offer (snapshot.engine.selfModel)
 * so an offer already sent keeps the figures it was sent with:
 *   1 (or absent)  the first method: one yearly share, a battery capped only by the year's consumption
 *   2 (2026-12-28) month by month (engine/flows.js, the method of the independent check on /verify): in each month a
 *                  battery can store only that month's surplus and deliver only what the house still needs, with its losses
 */
export const SELF_MODEL = 2;

/**
 * How a Romanian home's exports are valued. Frozen in every offer (snapshot.engine.roRule):
 *   1 (or absent)  1:1 at the retail price up to the year's imports, for the whole horizon (every offer sent before 2027-01-01)
 *   2              Law 160/2026 and ANRE Order 67/2026, as described above MARKETS
 */
export const RO_RULE = 2;
/** Monthly compensation is granted until 31 December 2030, to installations of at most 200 kW per consumption place. */
export const RO_CREDIT_ENDS = 2031, RO_CREDIT_MAX_KW = 200;
/** What the old 1:1 rule paid for a surplus above the year's imports (EUR/kWh). Only offers frozen with that rule read it. */
const RO_OLD_SURPLUS = 0.036;
/**
 * The price (lei/kWh, VAT included) a new Romanian quote starts with: Hidroelectrica's Hidrofix price for a prosumer, 0.515 of
 * active energy, plus the regulated part below, plus 21 % VAT. The cheapest widely sold household contract, so the saving is not
 * flattered: the universal service prices of January 2027 run from about 1.4 to 2.25. The installer types the client's own.
 */
export const RO_RETAIL_RON = 1.26;

/** Whether exports are credited 1:1 at the retail price: only a Romanian offer frozen before the 2027 rules. */
export const creditsAtRetail = (market, E) => market === "RO" && !(Number(E?.roRule) >= 2);

/**
 * What a Romanian home's exported kWh is worth, EUR/kWh at the first year's prices: `credit` while the monthly compensation lasts,
 * `after` once it ends. The credit is the price typed in Settings when there is one (the contract's price for injected energy);
 * otherwise it is read out of the client's own bill price: take off VAT, the regulated part and the supply component.
 * @param {number} price  the client's final price per kWh, EUR, VAT included
 */
export function romanianExport(price, E) {
  const D = defaultEngineSettings();
  const of = (k) => { const v = E?.[k]; return v == null || v === "" || !Number.isFinite(Number(v)) ? D[k] : Math.max(0, Number(v)); };
  const live = Number(E?.fx?.RON), fx = live > 0 ? live : FX.RON;
  const retail = Math.max(0, Number(price) || 0) * fx;
  const typed = of("roExportRon");
  const energy = typed > 0 ? typed : retail / (1 + of("roVatPct") / 100) - of("roRegulatedRon") - of("roSupplyRon");
  return { credit: Math.min(Math.max(0, energy), retail) / fx, after: of("roAfterRon") / fx, typed: typed > 0 };
}

/**
 * The share of each month's use that falls while the panels produce, per scenario band (method 2). VoltMira's planning
 * assumptions, not measurements: the same figures the independent check on /verify uses (engine/economics.js USE_SCENARIOS,
 * a test keeps them equal), so a client who checks the offer there meets the same method. Frozen with every offer.
 */
export const USE_SHARES = {
  household: { pess: 0.25, expc: 0.35, opti: 0.50 },
  business:  { pess: 0.45, expc: 0.60, opti: 0.75 },
};

export function defaultEngineSettings() {
  return {
    selfModel: SELF_MODEL,
    useShares: { household: { ...USE_SHARES.household }, business: { ...USE_SHARES.business } },
    costPerKw: 1050,
    batteryCost: 4200,          // legacy flat fallback (used only if battKwh is 0/absent)
    batteryCostPerKwh: 500,     // installed €/kWh — battery cost = capacity × this
    baseYield: 1100,        // kWh/kWp/yr — overridden by PVGIS when available
    opexPct: 0.5,           // % of capex per year
    horizon: 25,
    subsidyAmountRon: 20000,   // RO — Casa Verde / AFM grant (RON)
    subsidyAmountMdl: 0,       // MD — local prosumer grant (MDL); 0 until the installer sets their programme
    quoteValidityDays: 30,     // a sent quote is "valid until" sentAt + this; older = stale
    financeRatePct: 9,      // annual interest rate assumed for the monthly-payment estimate — a starting default like costPerKw, editable per company; never presented to a client as a real loan offer
    financeTermYears: 10,   // loan term assumed for the same estimate
    // Moldova's differentiated day/night electricity tariff, ANRE-approved, MDL/kWh without VAT: a company-wide default,
    // editable in Settings, for a project with tariffMode "differentiated" (see simulate() for why only the day rate feeds
    // the payback). Premier Energy's, in force since 2026-11-27: day (07:00-23:00) 4.77, night 3.96 (ANRE decision 738 of
    // 2026-11-25, https://premierenergy.md). FEE-Nord's (the north) are 5.15 and 4.47 (ANRE decision 737,
    // https://www.legis.md/cautare/getResults?doc_id=157479); Settings offers both with one click (lib/retailPrice.js).
    mdDayRateMdl: 4.77,
    mdNightRateMdl: 3.96,
    // Ukraine (market UA), UAH/kWh excl. VAT. The green tariff for household
    // solar up to 30 kW built 2026–2029 (NEURC, from 2026-07-01), and the price
    // assumed for surplus once the green tariff ends in 2030.
    uaFitUah: 6.1331,
    uaFeedAfterUah: 2.5,
    // Romania (market RO), lei/kWh without VAT, read 2027-01-01. What a bill adds to the energy itself, used to read the
    // energy price out of the client's final price (romanianExport):
    //   roRegulatedRon  the Electrica (DEER) network area in January 2027: low-voltage distribution 0.3813, transport 0.0402 + 0.0042,
    //                   system service 0.0110, green certificates 0.0740, cogeneration 0.0122 (ANRE Order 72/2026), excise 0.0077.
    //                   The other areas: Retele Electrice Romania 0.507, Oltenia 0.514, Delgaz Grid 0.569.
    //   roSupplyRon     the supplier's own component, which the law keeps out of the credit: 0.12 at Hidroelectrica (0.515 - 0.395)
    //   roExportRon     the contract's price for injected energy, when the installer knows it; 0 = read it from the bill price
    //   roAfterRon      from 2031, the day-ahead market's monthly average: an ASSUMPTION, nobody knows it. Set near the cheapest credit paid
    //                   today and below every monthly average of November 2025 to November 2026 (0.51 to 1.37).
    roRule: RO_RULE,
    roVatPct: 21,
    roRegulatedRon: 0.53,
    roSupplyRon: 0.12,
    roExportRon: 0,
    roAfterRon: 0.4,
    bands: {
      pess: { ym: 0.92, degr: 0.8, infl: 0 },
      expc: { ym: 1.00, degr: 0.5, infl: 3 },
      opti: { ym: 1.08, degr: 0.3, infl: 5 },
    },
  };
}

/**
 * The defaults an offer sent before 2026-12-28 was computed with. Such an offer froze only the settings its workspace had
 * changed, so the rest must come from here and never from today's defaults: a new tariff or a new method must not change
 * what the client was shown. Never edit these values.
 */
export function legacyEngineSettings() {
  const { selfModel: _m, useShares: _u, roRule: _r, roVatPct: _v, roRegulatedRon: _g, roSupplyRon: _s, roExportRon: _x, roAfterRon: _a, ...rest } = defaultEngineSettings();
  return {
    ...rest,
    costPerKw: 1050, batteryCost: 4200, batteryCostPerKwh: 500, baseYield: 1100, opexPct: 0.5, horizon: 25,
    subsidyAmountRon: 20000, subsidyAmountMdl: 0, quoteValidityDays: 30, financeRatePct: 9, financeTermYears: 10,
    mdDayRateMdl: 3.75, mdNightRateMdl: 2.94, uaFitUah: 6.1331, uaFeedAfterUah: 2.5,
    bands: {
      pess: { ym: 0.92, degr: 0.8, infl: 0 },
      expc: { ym: 1.00, degr: 0.5, infl: 3 },
      opti: { ym: 1.08, degr: 0.3, infl: 5 },
    },
  };
}

/** Effective annual consumption, honouring the monthly profile when active. */
export function effectiveConsumption(p) {
  if (p.useMonthly && Array.isArray(p.consMonthly) && p.consMonthly.length === 12) {
    return p.consMonthly.reduce((a, b) => a + (Number(b) || 0), 0);
  }
  return p.cons;
}

/**
 * Simulate one scenario band.
 * @param {object} p project inputs:
 *   kw, price, cons, batt, battKwh (usable capacity when batt), market ('RO'|'MD'),
 *   useMonthly, consMonthly[12], afmSubsidy,
 *   yieldOverride?  — kWh/kWp/yr from PVGIS for this exact location (replaces baseYield)
 *   monthlyYieldShape? — optional 12 monthly fractions from PVGIS (replaces SOLAR_SEASON)
 *   feedOverride?   — EUR/kWh paid for exported surplus, replacing the market default.
 *                     Use it to price a specific supply contract, or the operator's
 *                     published monthly buy-back weighted by this site's export shape.
 *   feedMonthly?    — the same price month by month (12 values, EUR/kWh); method 2 values
 *                     each month's surplus at that month's own price.
 *   clientKind?     — 'household' (default) | 'sme' | 'company': how much of the use falls
 *                     in daylight (E.useShares, method 2 only).
 *   startYear?      — when the system starts producing, as a fractional year
 *                     (2026.75 = October 2026). UA and RO use it: the green tariff
 *                     stops on 1 January 2030 and Romania's monthly credit on
 *                     1 January 2031, so it decides how many years of the
 *                     horizon still earn them. Freeze it with the proposal.
 * @param {object} E engine settings (defaultEngineSettings shape)
 * @param {'pess'|'expc'|'opti'} bandKey
 */
export function simulate(p, E, bandKey) {
  const b = E.bands[bandKey] || E.bands.expc;
  const mkt = MARKETS[p.market] || MARKETS.MD;
  let feed = Number(p.feedOverride) > 0 ? Number(p.feedOverride) : mkt.feed;
  let feedAfter = mkt.feedAfter || feed;
  if (mkt.monthlyNet) {
    // The Ukrainian tariffs are published in UAH; price them at the frozen or
    // live NBU rate when one is given.
    const liveUah = Number(E.fx && E.fx.UAH);
    const fxUah = liveUah > 0 ? liveUah : FX.UAH;
    if (!(Number(p.feedOverride) > 0) && Number(E.uaFitUah) > 0) feed = Number(E.uaFitUah) / fxUah;
    if (Number(E.uaFeedAfterUah) > 0) feedAfter = Number(E.uaFeedAfterUah) / fxUah;
  }
  // Sanitize numeric inputs: a blank editor field, a stale DB value or a missing
  // param must never leak NaN into a proposal or PDF. Clamp to non-negative — a
  // negative system size or price is meaningless, not a discount.
  const kw = Math.max(0, Number(p.kw) || 0);
  const price = Math.max(0, Number(p.price) || 0);
  const cons = Math.max(0, Number(effectiveConsumption(p)) || 0);

  // Battery cost scales with usable capacity (kWh). A legacy project that just has
  // batt=true with no size falls back to ~10 kWh so old quotes still compute.
  // Only a truly UNSET size (legacy batt=true with no battKwh) falls back to ~10;
  // an explicit 0 must stay 0 (was coerced to 10 by `|| 10`, so 0 and 10 kWh
  // wrongly cost the same and a bigger battery seemed not to change the price).
  const battKwh = p.batt ? (p.battKwh == null ? 10 : Math.max(0, Number(p.battKwh) || 0)) : 0;
  const batteryCost = battKwh > 0 ? battKwh * (Number(E.batteryCostPerKwh) || 500) : 0;

  // A bill of materials from the catalog drives the real cost when present;
  // otherwise fall back to the kW x EUR/kW estimate (+ battery).
  //
  // The BOM total replaces the kW x rate estimate, but it only replaces the
  // BATTERY cost when the BOM actually CONTAINS a battery line. Otherwise ticking
  // "include battery" while building a BOM of panels + inverter handed the client
  // the battery's self-consumption boost for free — €0 of cost against real extra
  // savings, which shortened the quoted payback by years on a document that gets
  // emailed to a homeowner. bomHasBattery is derived from the BOM's own line
  // kinds by lib/quoteInput.js, so an explicit battery line is never charged twice.
  const override = Math.max(0, Number(p.costOverride) || 0);
  const batteryUnpriced = override > 0 && battKwh > 0 && !p.bomHasBattery;
  const grossCost = override > 0
    ? override + (batteryUnpriced ? batteryCost : 0)
    : (kw * E.costPerKw + batteryCost);
  let cost = grossCost;
  // Local grant, market-aware: RO subtracts the AFM/Casa Verde amount (RON),
  // MD subtracts the Moldovan prosumer grant (MDL). The `afmSubsidy` flag is the
  // generic "apply the local subsidy" switch; the amount comes from the market's
  // subsidyKey in engine settings, converted from its local currency to EUR.
  if (p.afmSubsidy && mkt.subsidyKey) {
    const amount = Number(E[mkt.subsidyKey]) || 0;
    // A caller-supplied live rate wins over the static table. The constants
    // drift: checked 2026-08-21, RON was 4.97 here against an actual 5.2563,
    // which valued a 20,000 RON grant at €4,024 instead of €3,805 — every
    // subsidised Romanian quote understated the client's own cost by ~€219,
    // and payback inherited the error. Frozen proposal snapshots carry the
    // rate they were sent with, so an old proposal still recomputes identically.
    const live = Number(E.fx && E.fx[mkt.subsidyFx]);
    const fx = live > 0 ? live : (FX[mkt.subsidyFx] || 1);
    cost = Math.max(0, cost - amount / fx);
  }

  const yieldPerKwp = p.yieldOverride || E.baseYield;
  const solar0 = kw * yieldPerKwp * b.ym;
  const prod0 = solar0;
  const season = (Array.isArray(p.monthlyYieldShape) && p.monthlyYieldShape.length === 12)
    ? p.monthlyYieldShape : SOLAR_SEASON;

  // Self-consumption a battery unlocks: it time-shifts evening/overnight usage
  // (~half of daily consumption) off the grid, but only up to its usable capacity
  // (~90% round-trip). Past the point where capacity covers that shiftable share,
  // a bigger battery adds cost with NO extra savings — which is the honest reason
  // an oversized battery lengthens payback.
  const dailyCons = cons / 365;
  const shiftableDaily = Math.min(battKwh * 0.9, dailyCons * 0.5);   // kWh/day
  const batteryBoost = solar0 > 0 ? (shiftableDaily * 365) / solar0 : 0;   // fraction of production
  let selfRatio;
  if (p.useMonthly && Array.isArray(p.consMonthly) && p.consMonthly.length === 12) {
    const seasonSum = season.reduce((a, x) => a + x, 0);
    let selfSum = 0, prodSum = 0;
    for (let m = 0; m < 12; m++) {
      const prodM = solar0 * (season[m] / seasonSum);
      const consM = Number(p.consMonthly[m]) || 0;
      const baseSelf = Math.min(0.85, Math.max(0.2, (consM / Math.max(prodM, 1)) * 0.55));
      const selfM = Math.min(0.95, baseSelf + batteryBoost);
      selfSum += Math.min(prodM, prodM * selfM, consM);
      prodSum += prodM;
    }
    selfRatio = prodSum > 0 ? selfSum / prodSum : 0;
  } else {
    const baseSelf = Math.min(0.85, Math.max(0.2, (cons / Math.max(prod0, 1)) * 0.55));
    selfRatio = Math.min(0.95, baseSelf + batteryBoost);
  }

  // Self-consumed energy can never exceed what the client actually uses; the
  // surplus is exported at the feed-in tariff, not valued at retail. The annual
  // path's selfRatio is a propensity, so this effective ratio caps it at usage —
  // making it agree with the monthly path, which already caps per month.
  const selfRatioEff = solar0 > 0 ? Math.min(solar0 * selfRatio, cons) / solar0 : 0;

  // O&M is maintenance on the PHYSICAL system, so it's computed on gross capex (a
  // grant lowers what you paid, not upkeep). It also inflates year over year at
  // the same rate as energy prices — holding it flat while revenue inflates would
  // understate lifetime cost and flatter the payback.
  const opexEur0 = grossCost * (E.opexPct / 100);
  const horizon = E.horizon || 25;

  // Moldova's differentiated day/night tariff: the "day" band (07:00-23:00)
  // comfortably covers every daylight hour at this latitude, so real solar
  // self-consumption is ~entirely a daytime event — the energy it displaces
  // would otherwise have been bought at the DAY rate, not the flat `price`.
  // Valuing it at a blended/flat rate understates what self-consumption is
  // actually worth for a client on this plan. The night rate isn't part of
  // this formula: solar never displaces night-time grid draw (there's no
  // production then), so a household pays the night rate for that regardless
  // of having solar — it's shown to the client for transparency, not modeled
  // as a saving. Exported surplus is unaffected either way: it's valued at
  // the operator's real buy-back price (feed/feedOverride), never at retail.
  // Differentiated pricing only applies to MD's net-billing scheme.
  let selfPriceBase = price;
  if (p.market === "MD" && p.tariffMode === "differentiated") {
    const liveMdl = Number(E.fx && E.fx.MDL);
    const fxMdl = liveMdl > 0 ? liveMdl : FX.MDL;
    const dayRateMdl = Number(E.mdDayRateMdl) || 0;
    if (dayRateMdl > 0) selfPriceBase = dayRateMdl / fxMdl;
  }

  // UA monthly netting: each month's production and consumption, as shares.
  const seasonTotal = season.reduce((a, x) => a + x, 0) || 1;
  const monthShare = season.map((x) => x / seasonTotal);
  const consByMonth = (p.useMonthly && Array.isArray(p.consMonthly) && p.consMonthly.length === 12)
    ? p.consMonthly.map((v) => Math.max(0, Number(v) || 0))
    : Array(12).fill(cons / 12);
  // A missing start date only happens for a UA quote built before this field
  // existed; October 2026 is when the first of those were made.
  const startYear = Number(p.startYear) > 0 ? Number(p.startYear) : 2026.75;

  // Romania: the old 1:1 credit for an offer frozen with it, else the monthly credit at the energy price.
  const oneToOne = creditsAtRetail(p.market, E);
  const ro = p.market === "RO" && !oneToOne ? romanianExport(price, E) : null;
  if (oneToOne && !(Number(p.feedOverride) > 0)) feed = RO_OLD_SURPLUS;
  if (ro && Number(p.feedOverride) > 0) ro.credit = Number(p.feedOverride);   // a specific contract

  // Method 2: each month on its own (engine/flows.js). `k` is the year's production against the first year's.
  const v2 = Number(E.selfModel) >= 2;
  const kind = p.clientKind === "sme" || p.clientKind === "company" ? "business" : "household";
  const shares = (E.useShares && E.useShares[kind]) || USE_SHARES[kind];
  const directShare = Math.min(1, Math.max(0, Number(shares[bandKey] ?? shares.expc) || 0));
  const measured = p.useMonthly && Array.isArray(p.consMonthly) && p.consMonthly.length === 12;
  const useByMonth = measured ? consByMonth : DAYS.map((d) => (cons * d) / 365);   // a yearly figure, spread by days
  const battery = battKwh > 0 ? { usableKwh: battKwh * USABLE_OF_NOMINAL, roundTrip: ROUND_TRIP } : null;
  const feedByMonth = Array.isArray(p.feedMonthly) && p.feedMonthly.length === 12 && p.feedMonthly.every((x) => Number(x) > 0)
    ? p.feedMonthly.map(Number) : null;
  const yearFlows = (prod) => {
    const t = { self: 0, direct: 0, delivered: 0, charged: 0, exported: 0, imported: 0, feedValue: 0, months: [] };
    for (let m = 0; m < 12; m++) {
      const f = monthFlows({ p: prod * monthShare[m], c: useByMonth[m], days: DAYS[m], directShare, battery });
      t.self += f.s + f.delivered; t.direct += f.s; t.delivered += f.delivered; t.charged += f.charged;
      t.exported += f.x; t.imported += f.i; t.feedValue += f.x * (feedByMonth ? feedByMonth[m] : feed);
      t.months.push({ prod: f.p, cons: f.c, self: f.s + f.delivered, exported: f.x, imported: f.i });
    }
    return t;
  };
  const first = v2 ? yearFlows(solar0) : null;

  let cum = -cost, payback = null, total = 0, year1 = 0;
  const rows = [];
  // Where each year's value comes from, for the proposal's breakdown (read-only: `val`, and so every figure
  // above, is computed exactly as before). bill = electricity the client no longer buys (or, in 1:1 net
  // metering, is credited against their bill at retail); the rest of `val` is what exports are paid.
  const parts = { year1: { bill: 0, export: 0, opex: 0 }, total: { bill: 0, export: 0, opex: 0 } };
  for (let y = 1; y <= horizon; y++) {
    const prod = solar0 * Math.pow(1 - b.degr / 100, y - 1);
    const priceY = price * Math.pow(1 + b.infl / 100, y - 1);
    const selfPriceY = selfPriceBase * Math.pow(1 + b.infl / 100, y - 1);
    const fy = v2 ? (y === 1 ? first : yearFlows(prod)) : null;
    const selfK = fy ? fy.self : Math.min(prod * selfRatio, cons);
    const expK = fy ? fy.exported : prod - selfK;
    // the surplus, at one price or (method 2, when the operator publishes them) at each month's own
    const feedV = fy && feedByMonth ? fy.feedValue : expK * feed;
    let val, billY;
    if (ro) {
      // the credit is a part of the same contract's price, so it moves with it; the market price after 2030 stays flat, as elsewhere.
      // A year that straddles the end of 2030 is split by the share of it that is still inside.
      const creditShare = kw <= RO_CREDIT_MAX_KW ? Math.max(0, Math.min(1, RO_CREDIT_ENDS - (startYear + y - 1))) : 0;
      const creditY = ro.credit * Math.pow(1 + b.infl / 100, y - 1);
      billY = selfK * priceY;
      val = billY + expK * (creditShare * creditY + (1 - creditShare) * ro.after);
    } else if (oneToOne) {
      const imports = Math.max(0, cons - selfK);
      const credited = Math.min(expK, imports);
      val = selfK * priceY + credited * priceY + (expK - credited) * feed;
      billY = selfK * priceY + credited * priceY;
    } else if (mkt.monthlyNet) {
      // Green tariff: per month, production first cancels consumption (worth
      // retail), and what is left over is sold at the tariff. After the tariff
      // ends, the year is valued like net billing. A year that straddles the
      // end date is split by the share of it still inside the tariff.
      // The household green tariff covers systems up to maxKw (30 kW). A larger
      // plant sells its surplus at the market price from day one, so it gets no
      // share of the tariff at all, however early it starts.
      const fitEligible = !(mkt.maxKw > 0) || kw <= mkt.maxKw;
      const fitShare = fitEligible ? Math.max(0, Math.min(1, (mkt.fitEnds || 0) - (startYear + y - 1))) : 0;
      let offset = 0, surplus = 0;
      for (let m = 0; m < 12; m++) {
        const prodM = prod * monthShare[m];
        offset += Math.min(prodM, consByMonth[m]);
        surplus += Math.max(0, prodM - consByMonth[m]);
      }
      const valFit = offset * priceY + surplus * feed;
      const valAfter = selfK * selfPriceY + expK * feedAfter;
      val = fitShare * valFit + (1 - fitShare) * valAfter;
      billY = fitShare * offset * priceY + (1 - fitShare) * selfK * selfPriceY;
    } else {
      val = selfK * selfPriceY + feedV;
      billY = selfK * selfPriceY;
    }
    const opexY = opexEur0 * Math.pow(1 + b.infl / 100, y - 1);
    const net = val - opexY;
    if (y === 1) year1 = net;
    for (const k of y === 1 ? ["year1", "total"] : ["total"]) {
      parts[k].bill += billY; parts[k].export += val - billY; parts[k].opex += opexY;
    }
    total += net;
    const prev = cum; cum += net;
    if (payback === null && cum >= 0) {
      payback = prev === cum ? 0 : (y - 1) + (0 - prev) / (cum - prev);
    }
    rows.push(cum);
  }

  const immediate = cost <= 0;
  if (immediate) payback = 0;

  return {
    // `cost` is what the CLIENT pays (after any local grant) — the number the
    // proposal shows. `grossCost` is the full system price before the grant, i.e.
    // the contract value the installer actually invoices; the dashboard's pipeline
    // KPI needs that one, not the client's out-of-pocket figure.
    cost, grossCost, prod0, solar0, wind0: 0, year1, payback,
    // null, not a sentinel: when a grant covers the whole system the return on
    // the client's own outlay is undefined, and the old 999 rendered as a literal
    // "25-yr ROI 999%" on the proposal PDF. Callers must show "∞" / "—".
    roi: cost > 0 ? ((total - cost) / cost) * 100 : null,
    // `self`: the share of production used at home (directly or through the battery), first year
    self: v2 ? (solar0 > 0 ? first.self / solar0 : 0) : selfRatioEff,
    // the first year's energy, in kWh. Read these, not (1 - self): with a battery part of the production is lost in it.
    energy: v2
      ? { model: 2, self: first.self, exported: first.exported, imported: first.imported, loss: first.charged - first.delivered, charged: first.charged, delivered: first.delivered, months: first.months }
      : { model: 1, self: selfRatioEff * solar0, exported: solar0 * (1 - selfRatioEff), imported: Math.max(0, cons - selfRatioEff * solar0), loss: 0, charged: 0, delivered: 0, months: null },
    rows, horizon, immediate, parts,
  };
}

/** All three bands at once. */
export function quote(p, E) {
  return {
    p: simulate(p, E, "pess"),
    e: simulate(p, E, "expc"),
    o: simulate(p, E, "opti"),
  };
}

/**
 * Standard amortized monthly loan payment: M = P·r(1+r)^n / ((1+r)^n − 1),
 * degrading to P/n at 0% (the textbook formula divides by zero there).
 * Not a loan offer — an estimate from the installer's own configured
 * rate/term (financeRatePct/financeTermYears in engine settings), the same
 * way costPerKw is an editable starting assumption, not a verified market
 * rate. Callers must label it as an estimate, never a bank quote.
 * @param {number} principal EUR, the amount financed
 * @param {number} annualRatePct e.g. 9 for 9%/yr — 0 is a valid, interest-free case
 * @param {number} termYears loan length
 * @returns {number} monthly payment in EUR, or 0 for a non-positive principal/term
 */
export function amortizedMonthlyPayment(principal, annualRatePct, termYears) {
  const p = Math.max(0, Number(principal) || 0);
  const n = Math.max(0, Number(termYears) || 0) * 12;
  if (p <= 0 || n <= 0) return 0;
  const r = Math.max(0, Number(annualRatePct) || 0) / 100 / 12;
  if (r === 0) return p / n;
  const factor = Math.pow(1 + r, n);
  return (p * r * factor) / (factor - 1);
}

/** Display-currency formatting (UI layer). Engine stays in EUR. */
export function formatMoney(amountEur, currency = "EUR") {
  if (currency === "RON") return "lei " + Math.round(amountEur * FX.RON).toLocaleString("ro-RO");
  if (currency === "MDL") return "lei " + Math.round(amountEur * FX.MDL).toLocaleString("ro-MD");
  if (currency === "UAH") return Math.round(amountEur * FX.UAH).toLocaleString("uk-UA") + " грн";
  return "\u20AC" + Math.round(amountEur).toLocaleString("en-IE");
}
