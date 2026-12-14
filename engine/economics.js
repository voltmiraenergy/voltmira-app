/**
 * engine/economics.js — the ONE financial calculation behind Discover, the quick check on the homepage and the independent check on /verify.
 *
 * Three questions, answered in this order and kept apart (engine/flows.js has the arithmetic):
 *   1. energy   how much of the sun's energy is used at home, stored, sent to the grid, and how much is still bought
 *   2. money    what each of those flows is worth: purchases avoided by direct use, purchases avoided by the battery, and the money for
 *               the surplus, at the prices of a tariff register (lib/tariffRegister.js) and never at constants of its own
 *   3. time     the payback, as a range across scenarios, with upkeep, ageing, price growth and (as a sensitivity) a battery replacement
 *
 * What this module does NOT do, on purpose:
 *   - it never infers how much energy is used at home from a promised saving. A saving is compared with the VALUE the model gives for the
 *     production the proposal promises (compareSaving), which says whether the figure is inside what illustrative scenarios give, not what
 *     the installer assumed;
 *   - it does not treat its highest scenario as a limit of physics. Direct-use shares are ILLUSTRATIVE scenarios, they differ by kind of
 *     property, and a property with measured hourly use replaces them with that measurement (hourlyFlows);
 *   - it does not decide how a surplus is credited. That is a rule of the tariff register, UNVERIFIED for Moldova, so every result is
 *     "under the rule assumed", and a finding may only be a red verdict (moneyOutcome) when the rules it rests on are verified.
 *
 * The same inputs, assumptions, prices and ECON_VERSION give the same numbers wherever this is called.
 *
 * Pure; no I/O. All money in one currency, the caller's.
 */
import { defaultEngineSettings } from "./engine.js";
import { HORIZON, flows, hourlyFlows, monthlyProduction, monthlyConsumption, valueOf, projectPayback, checkIdentities } from "./flows.js";

export const ECON_VERSION = "2026-11-05.1";

const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const sum = (a) => a.reduce((x, y) => x + y, 0);

// ---- the direct-use scenarios: illustrative, by kind of property

/** The kinds of property the check serves. A home is the default. */
export const SITE_KINDS = ["residential", "business", "farm", "commercial"];

/**
 * The share of each month's use that falls while the panels produce, as a cautious, a central and a generous scenario. These are VoltMira
 * planning assumptions: not measured, not sourced, not limits, and not the same for every kind of property (a shop open in daylight is not
 * a household away at work). They are replaced by measured hourly use whenever that exists, and an engineer should review them
 * (docs/engineering/methods.md).
 */
export const USE_SCENARIOS = {
  residential: { low: 0.25, mid: 0.35, high: 0.50 },
  business:    { low: 0.45, mid: 0.60, high: 0.75 },
  farm:        { low: 0.30, mid: 0.45, high: 0.60 },
  commercial:  { low: 0.40, mid: 0.55, high: 0.70 },
};
/** For a home, the household's own description of its day sets the central scenario. */
export const PROFILES = { away: 0.25, mixed: 0.35, home: 0.50 };

/**
 * The three scenarios: the engine's planning bands for production, ageing and price growth, each with a direct-use share for the kind of
 * property. With measured hourly use the share is null (the hourly path measures it).
 */
export function scenarioSet({ kind = "residential", profile = null, measured = false } = {}) {
  const b = defaultEngineSettings().bands;
  const u = USE_SCENARIOS[SITE_KINDS.includes(kind) ? kind : "residential"];
  const central = kind === "residential" || !SITE_KINDS.includes(kind) ? (PROFILES[profile] ?? u.mid) : u.mid;
  const share = (v) => (measured ? null : v);
  return {
    worst: { key: "worst", ym: b.pess.ym, degr: b.pess.degr, infl: b.pess.infl, directShare: share(u.low) },
    central: { key: "central", ym: b.expc.ym, degr: b.expc.degr, infl: b.expc.infl, directShare: share(central) },
    best: { key: "best", ym: b.opti.ym, degr: b.opti.degr, infl: b.opti.infl, directShare: share(u.high) },
  };
}

// ---- the calculation

/**
 * Energy, value and payback for each scenario.
 * @param {object} a
 * @param {number} a.kwp
 * @param {number} a.yieldPerKwp                 kWh per kWp per year (PVGIS)
 * @param {number[]|null} [a.shape]              PVGIS's monthly shape (12 weights)
 * @param {number|null} [a.annualKwh]            scale the year's production to this figure (a proposal's own): the planning band and the
 *                                               clipping loss are then not applied, so the scenarios differ only in how the energy is used
 * @param {{ kwhYear?:number, monthly?:number[], hourly?:number[], pvHourlyPerKwp?:number[] }} a.use  the year's use: one figure, twelve
 *   measured months, or 8,760 measured hours with the sun's output per kWp for the same hours
 * @param {string} [a.kind]                      one of SITE_KINDS
 * @param {string|null} [a.profile]              a home's description of its day (PROFILES), which sets its central scenario
 * @param {{ usableKwh:number, roundTrip?:number, powerKw?:number }|null} [a.battery]
 * @param {{ retailDirect:number, retailBattery?:number, exportMonthly:number[] }} a.prices
 * @param {number|null} [a.capex]                what the client pays; without it there is no payback
 * @param {number} [a.opexPct]                   upkeep, % of the price a year
 * @param {boolean} [a.upkeep]                   false leaves the upkeep out (a sensitivity)
 * @param {number} [a.clipLossPct]               energy lost above the inverter's rating, % of production (0 when it is not known)
 * @param {{ year:number, cost:number }|null} [a.replacement]  a battery replaced at the end of that year at that cost
 * @param {string[]|null} [a.only]               compute only these scenarios (worst, central, best)
 * @param {number|null} [a.directShare]          one direct-use share for every scenario instead of the illustrative ones (a sensitivity);
 *                                               ignored on the hourly path, which measures it
 */
export function economics(a) {
  const { kwp, yieldPerKwp, shape = null, annualKwh = null, use, kind = "residential", profile = null, battery = null, prices, capex = null,
    opexPct = defaultEngineSettings().opexPct, upkeep = true, clipLossPct = 0, replacement = null, horizon = HORIZON, only = null, directShare = null } = a;
  const hourly = !!(use && Array.isArray(use.hourly) && Array.isArray(use.pvHourlyPerKwp));
  const monthlyBase = monthlyProduction({ kwp, yieldPerKwp, shape });
  const baseYear = sum(monthlyBase);
  const useMonthly = hourly ? null : monthlyConsumption({ kwhYear: use && use.kwhYear, monthly: use && use.monthly });
  if (!hourly && !(sum(useMonthly) > 0)) throw new Error("economics needs the year's use");
  if (hourly && !(sum(use.hourly) > 0)) throw new Error("economics needs the year's use");
  // the sun's hourly output, scaled so that its year equals the typical year's yield (one weather year differs a little from it)
  const hourlyBase = hourly ? (() => { const t = sum(use.pvHourlyPerKwp) || 1; return use.pvHourlyPerKwp.map((v) => (v * num(kwp) * num(yieldPerKwp)) / t); })() : null;

  const sc = scenarioSet({ kind, profile, measured: hourly });
  const keep = 1 - Math.min(100, Math.max(0, num(clipLossPct))) / 100;
  const priceSet = { retailDirect: num(prices.retailDirect), retailBattery: num(prices.retailBattery ?? prices.retailDirect), exportPerKwh: prices.exportMonthly };
  const out = {};
  for (const key of only || ["worst", "central", "best"]) {
    const s = directShare != null && !hourly ? { ...sc[key], directShare: Math.min(1, Math.max(0, num(directShare))) } : sc[key];
    const factor = annualKwh != null ? num(annualKwh) / (baseYear || 1) : s.ym * keep;
    const runYear = hourly
      ? (k) => hourlyFlows({ pv: hourlyBase.map((v) => v * factor * k), use: use.hourly, battery })
      : (k) => flows({ pv: monthlyBase.map((v) => v * factor * k), use: useMonthly, directShare: s.directShare, battery });
    const year = runYear(1);
    const bad = checkIdentities(year);
    if (bad.length) throw new Error("energy identities broken: " + bad[0]);
    const value = valueOf(year, priceSet);
    const pb = num(capex) > 0 ? projectPayback({ capex, scenario: s, prices: priceSet, opexPct: upkeep ? opexPct : 0, horizon, run: runYear, replacement }) : null;
    out[key] = {
      key, ym: s.ym, degr: s.degr, infl: s.infl, directShare: s.directShare,
      flows: year, value, productionKwh: year.totals.p,
      payback: pb ? pb.paybackYears : null, upkeep: pb ? pb.year1.upkeep : null, year1Net: pb ? pb.year1Net : null, lifetimeNet: pb ? pb.lifetimeNet : null,
      // the horizon's sums, apart: what the flows are worth, what the upkeep takes, what a battery replacement costs (not discounted)
      lifetimeGross: pb ? pb.lifetimeGross : null, lifetimeUpkeep: pb ? pb.lifetimeUpkeep : null, lifetimeReplacement: pb ? pb.lifetimeReplacement : null,
    };
  }
  return { version: ECON_VERSION, kind: SITE_KINDS.includes(kind) ? kind : "residential", measured: hourly, horizon, scenarios: out };
}

/**
 * How the central payback moves when one thing the model assumes is changed. None of these is a prediction; each shows how much a
 * single assumption matters. `replacement` is only used for its own line, never in the others.
 * @returns {{ register:number|null, exportHalf:number|null, exportAtRetail:number|null, noUpkeep:number|null, withReplacement?:number|null }}
 */
export function sensitivities(a) {
  const { replacement = null, ...rest } = a;
  const run = (over) => economics({ ...rest, only: ["central"], replacement: null, ...over }).scenarios.central.payback;
  const x = a.prices.exportMonthly;
  return {
    register: run({}),
    exportHalf: run({ prices: { ...a.prices, exportMonthly: x.map((v) => v * 0.5) } }),
    exportAtRetail: run({ prices: { ...a.prices, exportMonthly: x.map(() => a.prices.retailDirect) } }),
    noUpkeep: run({ upkeep: false }),
    ...(replacement ? { withReplacement: run({ replacement }) } : {}),
  };
}

// ---- comparing what an offer claims with what the model gives

/**
 * A promised yearly saving against the VALUE the model gives for the production that was promised. It never infers how much energy is
 * used at home from the saving. Classes:
 *   below     under the cautious scenario's value: nothing to ask
 *   within    between the cautious and the generous scenario
 *   above     over the generous scenario, but not over the ceiling: it can be right with a higher tariff or VAT, more daytime use than the
 *             illustrative scenarios, or a surplus credited near the retail price, so the installer is asked which
 *   ceiling   over what the WHOLE production would be worth at the highest retail price in play. No rule that pays at most the retail
 *             price for a kWh can give that, so this is the one comparison that can be a demonstrated contradiction, and only when the
 *             prices it rests on are verified (moneyOutcome)
 * @param {{ claimed:number, cautious:number, generous:number, productionKwh:number, ceilingPerKwh?:number|null, round?:((v:number) => number)|null }} a
 *   `round` brings every figure to the precision it is shown at (roundMoney), so a figure that is shown as inside is never compared as outside
 */
export function compareSaving({ claimed, cautious, generous, productionKwh, ceilingPerKwh = null, round = null }) {
  const R = round || ((v) => v);
  // the range between the two scenarios, whichever is dearer (with a person's own price below the surplus price, more direct use is worth less)
  const c = R(claimed), a = R(cautious), z = R(generous), lo = Math.min(a, z), hi = Math.max(a, z);
  // a ceiling price below the prices the scenarios themselves use is inconsistent, and bounds nothing
  const raw = R(num(productionKwh) * num(ceilingPerKwh));
  const ceiling = num(ceilingPerKwh) > 0 && raw >= hi ? raw : null;
  const cls = ceiling != null && c > ceiling ? "ceiling" : c > hi ? "above" : c < lo ? "below" : "within";
  return { class: cls, perKwh: productionKwh > 0 ? claimed / productionKwh : null, low: lo, high: hi, ceiling };
}

/** A promised payback against the range of the scenarios: faster than the best case, inside the range, or slower than the worst. */
export function comparePayback({ claimed, best, worst }) {
  if (claimed == null || best == null) return null;
  if (claimed < best) return "faster";
  if (worst != null && claimed > worst) return "slower";
  return "inside";
}

/**
 * The outcome a finding about money may carry. A red ("problem") says something is demonstrably wrong, so it is allowed only when every
 * rule and price it rests on is verified; otherwise it is lowered to "attention" (needs clarification).
 */
export const moneyOutcome = (wanted, rulesVerified) => (wanted === "problem" && !rulesVerified ? "attention" : wanted);

// ---- presentation helpers shared by every caller, so the same figure is rounded the same way everywhere

/** Money is shown to the nearest step, not to the unit: the model does not know a year's value to the lei. Small sums keep a finer step. */
export const MONEY_STEP = { MDL: 100, RON: 50, UAH: 200, EUR: 10 };
export const roundMoney = (v, currency) => {
  if (v == null || !Number.isFinite(Number(v))) return null;
  const s = MONEY_STEP[currency] || 100, x = Number(v);
  const step = Math.abs(x) < s * 10 ? s / 10 : s;
  return Math.round(x / step) * step;
};
/** A year's value with its parts rounded, and the total as the sum of the rounded parts, so a table always adds up. */
export function roundValue(value, currency) {
  const direct = roundMoney(value.direct, currency), battery = roundMoney(value.battery, currency), exported = roundMoney(value.export, currency);
  return { direct, battery, export: exported, total: direct + battery + exported };
}
/** Years are shown to the nearest half year; null stays null (not reached within the horizon). */
export const roundYears = (v) => (v == null || !Number.isFinite(Number(v)) ? null : Math.round(Number(v) * 2) / 2);
/** The surplus price weighted by when the surplus occurs, from twelve monthly prices and twelve monthly amounts. */
export const weightedPrice = (monthlyPrices, monthlyKwh) => { const t = sum(monthlyKwh); return t > 0 ? sum(monthlyKwh.map((k, i) => k * num(monthlyPrices[i]))) / t : null; };
