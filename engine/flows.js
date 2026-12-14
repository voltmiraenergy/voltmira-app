/**
 * engine/flows.js — where a solar system's energy goes, and what it is worth.
 *
 * Energy first, money second, time third, each kept apart:
 *
 *   P   production              PVGIS monthly yield x kWp
 *   C   consumption             measured months or hours, or an annual figure spread by days
 *   S   direct self-consumption monthly path: min(P, C x directShare), where directShare is a SCENARIO ASSUMPTION (see economics.js: it
 *                               is illustrative, differs by kind of property, and is never a measurement nor a physical limit);
 *                               hourly path: min(P, C) hour by hour, MEASURED. The physical ceiling min(P, C) is kept separately
 *   B   battery                 charges from the surplus, discharges to the load that is left; usable capacity, round-trip
 *                               efficiency (datasheet value, else a labelled assumption); the LOSS is reported
 *   I   import                  C - S - delivered
 *   X   export                  P - S - charged
 *
 * Two identities hold in every month, on either path, and are tested with random inputs:  P = S + X + charged   and   C = S + I + delivered.
 *
 * Value is a separate step (valueOf): it takes prices from a tariff register (lib/tariffRegister.js), never constants of its own, and keeps
 * the avoided purchases (direct, battery) apart from the money for the surplus. Payback is a separate step again (projectPayback), run
 * per scenario by economics.js, null when it is not reached within the horizon.
 *
 * Pure; no I/O. All money in one currency, the caller's.
 */
import { SOLAR_SEASON } from "./engine.js";

export const DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
export const HOURS = 8760;

/** Round-trip efficiency assumed when no datasheet value is given, and usable capacity as a share of a nominal one. */
export const ROUND_TRIP = 0.90;
export const USABLE_OF_NOMINAL = 0.9;
export const HORIZON = 25;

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

/** The year from its twelve months: totals, and the shares that follow from them. */
function summarize(months, measured) {
  const t = (k) => sum(months.map((x) => x[k]));
  const totals = { p: t("p"), c: t("c"), s: t("s"), x: t("x"), i: t("i"), charged: t("charged"), delivered: t("delivered"), loss: t("loss"), bound: t("bound") };
  const onSite = totals.s + totals.delivered;
  return {
    months, totals, measured,
    onSite,                                                         // used at home: directly or through the battery
    selfShare: totals.p > 0 ? onSite / totals.p : 0,                // share of production used at home
    physicalShare: totals.p > 0 ? totals.bound / totals.p : 0,      // the ceiling for that share: min(P, C) month by month
    coverage: totals.c > 0 ? onSite / totals.c : 0,                 // share of the year's use that solar covers
  };
}

/**
 * The year as twelve months, direct use set by a scenario share.
 * @param {{ pv:number[], use:number[], directShare:number, battery?:{usableKwh:number, roundTrip?:number}|null }} a
 */
export function flows({ pv, use, directShare, battery = null }) {
  return summarize(DAYS.map((days, m) => monthFlows({ p: pv[m], c: use[m], days, directShare, battery })), false);
}

/**
 * The year hour by hour, for a property whose use is known hour by hour (a smart meter's export): direct use is then MEASURED, not a
 * scenario. Same result shape as flows(), so value, payback and the identities work on either. The battery charges from the surplus
 * hour by hour and discharges to the load; `powerKw` (optional) caps what it moves in an hour. Its conversion losses are reported.
 * @param {{ pv:number[], use:number[], battery?:{usableKwh:number, roundTrip?:number, powerKw?:number}|null }} a  8,760 values each (kWh in the hour)
 */
export function hourlyFlows({ pv, use, battery = null }) {
  if (!Array.isArray(pv) || !Array.isArray(use) || pv.length !== HOURS || use.length !== HOURS) throw new Error("hourlyFlows needs 8,760 hourly values for the production and for the use");
  const usable = battery ? Math.max(0, num(battery.usableKwh)) : 0;
  const eta = Math.sqrt(Math.min(1, Math.max(0.01, num(battery && battery.roundTrip, ROUND_TRIP))));
  const cap = battery && num(battery.powerKw) > 0 ? num(battery.powerKw) : Infinity;
  const months = [];
  let soc = 0, h = 0;
  for (let m = 0; m < 12; m++) {
    const mo = { p: 0, c: 0, s: 0, x: 0, i: 0, charged: 0, delivered: 0, loss: 0, bound: 0 };
    for (let k = 0; k < DAYS[m] * 24; k++, h++) {
      const P = Math.max(0, num(pv[h])), C = Math.max(0, num(use[h]));
      const s = Math.min(P, C);
      let surplus = P - s, load = C - s, charged = 0, delivered = 0, lost = 0;
      if (usable > 0) {
        // in one hour either the sun is more than the load (a surplus) or the load is more than the sun, never both
        if (surplus > 0) { charged = Math.min(surplus, (usable - soc) / eta, cap); soc += charged * eta; surplus -= charged; lost = charged * (1 - eta); }
        else if (load > 0) { delivered = Math.min(load, soc * eta, cap); soc -= delivered / eta; load -= delivered; lost = delivered / eta - delivered; }
      }
      mo.p += P; mo.c += C; mo.s += s; mo.x += surplus; mo.i += load; mo.charged += charged; mo.delivered += delivered; mo.loss += lost;
    }
    mo.bound = Math.min(mo.p, mo.c);
    months.push(mo);
  }
  return summarize(months, true);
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
 * What the year's flows are worth, component by component: the purchases avoided by direct use, the purchases avoided by what the
 * battery delivered, and the money for the surplus.
 * @param {number|number[]} exportPerKwh  one price, or twelve (the operator's monthly buy-back)
 */
export function valueOf(f, { retailDirect, retailBattery = retailDirect, exportPerKwh }) {
  const e = (m) => (Array.isArray(exportPerKwh) ? num(exportPerKwh[m]) : num(exportPerKwh));
  let direct = 0, battery = 0, exported = 0;
  f.months.forEach((mo, m) => { direct += mo.s * num(retailDirect); battery += mo.delivered * num(retailBattery); exported += mo.x * e(m); });
  return { direct, battery, export: exported, total: direct + battery + exported };
}

/**
 * Years until the system has paid for itself, for one scenario: each year's production ages, the retail price grows with the scenario's
 * inflation, the price for the surplus stays where the register puts it, upkeep is a share of the price and grows too.
 * @param {object} a
 * @param {number} a.capex        what the client pays
 * @param {number[]} [a.pv]       year-1 production by month (already scaled by the scenario's production factor)
 * @param {number[]} [a.use]      consumption by month
 * @param {object} a.scenario     { degr (%/yr), infl (%/yr), directShare }
 * @param {object} a.prices       { retailDirect, retailBattery?, exportPerKwh }
 * @param {object|null} [a.battery]
 * @param {number} [a.opexPct]    upkeep, % of the price per year (0 leaves it out)
 * @param {(k:number, year:number) => object} [a.run]  the year's flows given the production factor k: replaces pv/use/directShare/battery
 *   (economics.js passes the hourly path through it)
 * @param {{ year:number, cost:number }|null} [a.replacement]  a battery replaced at the end of that year, at that cost (today's money)
 * @returns {{ paybackYears:number|null, year1Net:number, year1:{flows:object, value:object, upkeep:number}, lifetimeNet:number, horizon:number,
 *   lifetimeGross:number, lifetimeUpkeep:number, lifetimeReplacement:number }}  lifetimeNet = lifetimeGross - lifetimeUpkeep - lifetimeReplacement
 */
export function projectPayback({ capex, pv = null, use = null, scenario, prices, battery = null, opexPct = 0.5, horizon = HORIZON, run = null, replacement = null }) {
  const cost = Math.max(0, num(capex));
  const opex0 = cost * (num(opexPct) / 100);
  const step = run || ((k) => flows({ pv: pv.map((v) => v * k), use, directShare: scenario.directShare, battery }));
  const swapYear = replacement ? Math.round(num(replacement.year)) : null, swapCost = replacement ? Math.max(0, num(replacement.cost)) : 0;
  let cum = -cost, payback = null, year1 = null, year1Net = 0, gross = 0, kept = 0;
  for (let y = 1; y <= horizon; y++) {
    const k = Math.pow(1 - num(scenario.degr) / 100, y - 1);
    const g = Math.pow(1 + num(scenario.infl) / 100, y - 1);
    const f = step(k, y);
    const v = valueOf(f, { retailDirect: num(prices.retailDirect) * g, retailBattery: num(prices.retailBattery ?? prices.retailDirect) * g, exportPerKwh: prices.exportPerKwh });
    const upkeep = opex0 * g;
    const net = v.total - upkeep;
    gross += v.total; kept += upkeep;
    if (y === 1) { year1 = { flows: f, value: v, upkeep }; year1Net = net; }
    const prev = cum, reached = cum + net;
    if (payback === null && reached >= 0) payback = prev === reached ? 0 : (y - 1) + (0 - prev) / (reached - prev);
    cum = reached - (y === swapYear ? swapCost : 0);
  }
  if (cost <= 0) payback = 0;
  return { paybackYears: payback, year1Net, year1, lifetimeNet: cum + cost, horizon, lifetimeGross: gross, lifetimeUpkeep: kept, lifetimeReplacement: swapYear != null && swapYear <= horizon ? swapCost : 0 };
}
