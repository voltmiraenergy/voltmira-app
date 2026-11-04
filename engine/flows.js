/**
 * engine/flows.js — where a solar system's energy goes, month by month, and what it is worth.
 *
 * Without hourly data nobody can say how much of a home's solar energy is used at home. This model does not pretend to: it keeps the
 * flows apart, bounds each one by physics, and turns the unknown into LABELLED SCENARIOS instead of one hidden number.
 *
 *   P   production              PVGIS monthly yield x kWp (planning band 0.92 / 1.00 / 1.08 around it)
 *   C   consumption             measured months, or an annual figure spread by days
 *   S   direct self-consumption min(P, C x directShare): the share of the month's use that coincides with solar production.
 *                               directShare is a scenario ASSUMPTION (a VoltMira assumption, never measured here); the physical
 *                               ceiling min(P, C) is kept separately
 *   B   battery                 charges from the surplus, discharges to the load that is left; usable capacity per day, round-trip
 *                               efficiency (datasheet value, else a labelled assumption); the LOSS is reported (charged - delivered)
 *   I   import                  C - S - delivered
 *   X   export                  P - S - charged
 *
 * Two identities hold in every month and are tested with random inputs:  P = S + X + charged   and   C = S + I + delivered.
 *
 * Value is a separate step: it takes prices from a tariff register (lib/tariffRegister.js), never constants of its own. Payback is a
 * range across scenarios (pessimistic, central, optimistic), never one figure, and is null when it is not reached within the horizon.
 *
 * Pure; no I/O. All money in one currency, the caller's.
 */
import { SOLAR_SEASON, defaultEngineSettings } from "./engine.js";

export const DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/** Share of a month's consumption that coincides with solar production: scenario assumptions, not measurements. */
export const PROFILES = { away: 0.25, mixed: 0.35, home: 0.50 };
export const DIRECT_SHARE = { low: PROFILES.away, mid: PROFILES.mixed, high: PROFILES.home };
/** Round-trip efficiency assumed when no datasheet value is given, and usable capacity as a share of a nominal one. */
export const ROUND_TRIP = 0.90;
export const USABLE_OF_NOMINAL = 0.9;
export const HORIZON = 25;
/** How far an implied self-consumed share may sit outside the scenario range before it is called above or below it. */
export const CLAIM_TOL = 0.03;

const num = (v, d = 0) => (Number.isFinite(Number(v)) ? Number(v) : d);
const sum = (a) => a.reduce((x, y) => x + y, 0);

/** Monthly production in kWh: yield per kWp x kWp, spread by PVGIS's monthly shape (12 weights summing to 12; the engine's season if absent). */
export function monthlyProduction({ kwp, yieldPerKwp, shape = null, factor = 1 }) {
  const w = Array.isArray(shape) && shape.length === 12 && shape.every((x) => Number.isFinite(x)) ? shape : SOLAR_SEASON;
  const total = sum(w) || 12;
  const annual = Math.max(0, num(kwp)) * Math.max(0, num(yieldPerKwp)) * Math.max(0, num(factor, 1));
  return w.map((x) => (annual * x) / total);
}

/** Monthly consumption in kWh: the twelve measured months, else the annual figure spread by days (a flat daily use, said so). */
export function monthlyConsumption({ kwhYear = null, monthly = null }) {
  if (Array.isArray(monthly) && monthly.length === 12 && monthly.every((x) => Number.isFinite(Number(x)) && Number(x) >= 0)) return monthly.map(Number);
  const y = Math.max(0, num(kwhYear));
  return DAYS.map((d) => (y * d) / 365);
}

/** One month. `battery`: { usableKwh, roundTrip } or null. */
export function monthFlows({ p, c, days, directShare, battery = null }) {
  const P = Math.max(0, num(p)), C = Math.max(0, num(c));
  const share = Math.min(1, Math.max(0, num(directShare)));
  const s = Math.min(P, C * share);
  const surplus = P - s, loadLeft = C - s;
  let charged = 0, delivered = 0;
  if (battery && num(battery.usableKwh) > 0 && days > 0) {
    const rt = Math.min(1, Math.max(0.01, num(battery.roundTrip, ROUND_TRIP)));
    const eta = Math.sqrt(rt);                       // charge and discharge each lose the same share
    const stored = Math.min(num(battery.usableKwh), (surplus / days) * eta, (loadLeft / days) / eta);   // energy that goes through the battery in a day
    charged = (stored / eta) * days;
    delivered = stored * eta * days;
  }
  return { p: P, c: C, s, x: surplus - charged, i: loadLeft - delivered, charged, delivered, loss: charged - delivered, bound: Math.min(P, C) };
}

/**
 * The year as twelve months.
 * @param {{ pv:number[], use:number[], directShare:number, battery?:{usableKwh:number, roundTrip?:number}|null }} a
 */
export function flows({ pv, use, directShare, battery = null }) {
  const months = DAYS.map((days, m) => monthFlows({ p: pv[m], c: use[m], days, directShare, battery }));
  const t = (k) => sum(months.map((x) => x[k]));
  const totals = { p: t("p"), c: t("c"), s: t("s"), x: t("x"), i: t("i"), charged: t("charged"), delivered: t("delivered"), loss: t("loss"), bound: t("bound") };
  const onSite = totals.s + totals.delivered;
  return {
    months, totals,
    onSite,                                                         // used at home: directly or through the battery
    selfShare: totals.p > 0 ? onSite / totals.p : 0,                // share of production used at home
    physicalShare: totals.p > 0 ? totals.bound / totals.p : 0,      // the ceiling for that share: min(P, C) month by month
    coverage: totals.c > 0 ? onSite / totals.c : 0,                 // share of the year's use that solar covers
  };
}

/** The identities and bounds that must hold, as problems (empty when they do). */
export function checkIdentities(f, tol = 1e-6) {
  const out = [];
  f.months.forEach((m, i) => {
    const near = (a, b) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b));
    if (!near(m.p, m.s + m.x + m.charged)) out.push(`month ${i + 1}: P is not S + X + charged`);
    if (!near(m.c, m.s + m.i + m.delivered)) out.push(`month ${i + 1}: C is not S + I + delivered`);
    if (m.s > Math.min(m.p, m.c) + tol) out.push(`month ${i + 1}: S exceeds min(P, C)`);
    for (const k of ["s", "x", "i", "charged", "delivered", "loss"]) if (m[k] < -tol) out.push(`month ${i + 1}: ${k} is negative`);
  });
  return out;
}

/**
 * What the year's flows are worth: purchases avoided (direct, and what the battery delivered) plus export revenue.
 * @param {number|number[]} exportPerKwh  one price, or twelve (the operator's monthly buy-back)
 */
export function valueOf(f, { retailDirect, retailBattery = retailDirect, exportPerKwh }) {
  const e = (m) => (Array.isArray(exportPerKwh) ? num(exportPerKwh[m]) : num(exportPerKwh));
  let direct = 0, battery = 0, exported = 0;
  f.months.forEach((mo, m) => { direct += mo.s * num(retailDirect); battery += mo.delivered * num(retailBattery); exported += mo.x * e(m); });
  return { direct, battery, export: exported, total: direct + battery + exported };
}

/** The scenarios a range is made of: the engine's planning bands, each with a matching direct-share assumption. */
export function scenarioSet(profile = null) {
  const b = defaultEngineSettings().bands;
  const central = PROFILES[profile] ?? DIRECT_SHARE.mid;
  return {
    worst: { key: "worst", ym: b.pess.ym, degr: b.pess.degr, infl: b.pess.infl, directShare: DIRECT_SHARE.low },
    central: { key: "central", ym: b.expc.ym, degr: b.expc.degr, infl: b.expc.infl, directShare: central },
    best: { key: "best", ym: b.opti.ym, degr: b.opti.degr, infl: b.opti.infl, directShare: DIRECT_SHARE.high },
  };
}

/**
 * Years until the system has paid for itself, for one scenario: each year's production degrades, the retail price grows with the
 * scenario's inflation, the export price stays where the register puts it, upkeep is a share of the price and grows too.
 * @param {object} a
 * @param {number} a.capex        what the client pays
 * @param {number[]} a.pv         year-1 production by month (already scaled by the scenario's production factor)
 * @param {number[]} a.use        consumption by month
 * @param {object} a.scenario     { degr (%/yr), infl (%/yr), directShare }
 * @param {object} a.prices       { retailDirect, retailBattery?, exportPerKwh }
 * @param {object|null} [a.battery]
 * @param {number} [a.opexPct]    upkeep, % of the price per year
 * @returns {{ paybackYears:number|null, year1Net:number, year1:object, lifetimeNet:number, horizon:number }}
 */
export function projectPayback({ capex, pv, use, scenario, prices, battery = null, opexPct = 0.5, horizon = HORIZON }) {
  const cost = Math.max(0, num(capex));
  const opex0 = cost * (num(opexPct) / 100);
  let cum = -cost, payback = null, year1 = null, year1Net = 0;
  for (let y = 1; y <= horizon; y++) {
    const k = Math.pow(1 - num(scenario.degr) / 100, y - 1);
    const g = Math.pow(1 + num(scenario.infl) / 100, y - 1);
    const f = flows({ pv: pv.map((v) => v * k), use, directShare: scenario.directShare, battery });
    const v = valueOf(f, { retailDirect: num(prices.retailDirect) * g, retailBattery: num(prices.retailBattery ?? prices.retailDirect) * g, exportPerKwh: prices.exportPerKwh });
    const net = v.total - opex0 * g;
    if (y === 1) { year1 = { flows: f, value: v }; year1Net = net; }
    const prev = cum; cum += net;
    if (payback === null && cum >= 0) payback = prev === cum ? 0 : (y - 1) + (0 - prev) / (cum - prev);
  }
  if (cost <= 0) payback = 0;
  return { paybackYears: payback, year1Net, year1, lifetimeNet: cum + cost, horizon };
}

/**
 * The self-consumed share of production that a claimed yearly saving implies, at these prices: the saving is
 * P x (s x retail + (1 - s) x export), solved for s. Null when the prices make it undefined.
 */
export function impliedSelfShare({ savingPerYear, productionKwh, retail, exportPerKwh }) {
  const P = num(productionKwh), r = num(retail), x = num(exportPerKwh);
  if (!(P > 0) || !(r > x) || !Number.isFinite(Number(savingPerYear))) return null;
  return (Number(savingPerYear) / P - x) / (r - x);
}

/**
 * Where an implied share sits against what is possible and what the scenarios give:
 *   exceeds_retail   above 1: each produced kWh would be worth more than the retail price
 *   impossible       above the physical ceiling: it would need more use than the home has
 *   above_scenarios  possible, but above every scenario
 *   within           inside the scenario range
 *   below_scenarios  below it (cautious)
 *   below_value      below even selling everything at the buy-back price
 */
export function classifyClaim(implied, { physical, low, high, tol = CLAIM_TOL }) {
  if (implied == null) return null;
  if (implied > 1 + 1e-9) return "exceeds_retail";
  if (implied > physical + 1e-9) return "impossible";
  if (implied > high + tol) return "above_scenarios";
  if (implied < -1e-9) return "below_value";
  if (implied < low - tol) return "below_scenarios";
  return "within";
}
