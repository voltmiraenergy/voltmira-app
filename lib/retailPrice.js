// lib/retailPrice.js — the electricity price a new Moldovan (or Romanian) quote starts from, and how a price the app itself filled in earlier is
// recognised once the regulated tariff has changed.
//
// The tariff is set in lei by ANRE for each supplier and kept, with its source, on the versioned tariff rules (lib/tariffSeed.js,
// /admin/tariffs). A quote stores its price in euro (projects.price), so the lei figure is converted at the day's rate; the lei a client
// reads therefore move with the euro by the same percent until the quote is opened again.
//
// Pure, no I/O.
import { MARKETS, FX, RO_RETAIL_RON, defaultEngineSettings } from "@voltmira/engine";
import { TARIFF_SEED } from "./tariffSeed.js";
import { pickRule, fromMinorPerMwh } from "./tariffRules.js";
import { operatorFor } from "./workflow.js";

const mdlRate = (fx) => (Number(fx?.MDL) > 0 ? Number(fx.MDL) : FX.MDL);
const today = (d) => (d instanceof Date ? d : d ? new Date(d) : new Date()).toISOString().slice(0, 10);

/** The day/night pairs Settings or the engine filled in before the tariff of 2026-11-27 (lei/kWh): Premier Energy's and FEE-Nord's. */
export const OLD_DAY_NIGHT = [{ operator: "premier", day: 3.75, night: 2.94 }, { operator: "rednord", day: 4.89, night: 3.91 }];
/** The flat price (EUR/kWh) every new Moldovan quote started with until 2026-12-28. */
export const OLD_FLAT_EUR = [0.18];
/** The one every new Romanian quote started with until the rules of January 2027, about 1.10 lei: below every contract sold now. */
export const OLD_FLAT_EUR_RO = [0.21];
const ronRate = (fx) => (Number(fx?.RON) > 0 ? Number(fx.RON) : FX.RON);
const roStart = (fx) => Math.round((RO_RETAIL_RON / ronRate(fx)) * 1e5) / 1e5;

/** The regulated prices in force for an operator: { flat, day, night } in lei/kWh, with where they come from. */
export function retailRates(operator = "premier", { rules, date } = {}) {
  const r = pickRule(Array.isArray(rules) && rules.length ? rules : TARIFF_SEED, { market: "MD", operator, date: today(date) });
  if (!r) return null;
  return {
    operator, version: r.version, from: String(r.effective_from).slice(0, 10), source: r.source_title || "", url: r.source_url || "",
    flat: fromMinorPerMwh(r.retail_flat_minor_per_mwh), day: fromMinorPerMwh(r.retail_day_minor_per_mwh), night: fromMinorPerMwh(r.retail_night_minor_per_mwh),
  };
}

/** The operator that serves an address (Premier Energy when nothing says otherwise). */
export const operatorOf = (r) => operatorFor({ market: "MD", install_progress: r?.install_progress, address: r?.address, title: r?.title })?.id || "premier";

/**
 * The price (EUR/kWh) a new quote starts with: the operator's flat regulated tariff at the day's rate in Moldova,
 * the engine's household price in lei at the day's rate in Romania, the market's default elsewhere.
 * @param {string} market @param {{ address?, title?, install_progress?, rules?, fx?, date? }} [o]
 */
export function startingPrice(market, { address, title, install_progress, rules, fx, date } = {}) {
  const mkt = MARKETS[market] || MARKETS.MD;
  if (mkt === MARKETS.RO) return roStart(fx);
  if (mkt !== MARKETS.MD) return mkt.defaultPrice;
  const t = retailRates(operatorOf({ address, title, install_progress }), { rules, date });
  return t?.flat > 0 ? Math.round((t.flat / mdlRate(fx)) * 1e5) / 1e5 : mkt.defaultPrice;
}

/** True for a price the app filled in under an earlier tariff (nobody typed 0.18, or 0.21 in Romania, by hand to the cent: it was the default). */
export function isOldDefaultPrice(market, price) {
  const v = Number(price);
  const old = market === "MD" ? OLD_FLAT_EUR : market === "RO" ? OLD_FLAT_EUR_RO : [];
  return old.some((x) => Math.abs(v - x) < 0.0005);
}

/**
 * The flat price of an open quote against the tariff in force: null when there is nothing to say (another market, a day/night plan, a price
 * the installer chose), else what the quote uses, what is in force (both in lei, Moldovan or Romanian), and the price to use instead.
 */
export function priceUpdate(p, { rules, fx, date } = {}) {
  if (!p || !isOldDefaultPrice(p.market, p.price)) return null;
  if (p.market === "RO") return { oldMdl: Number(p.price) * ronRate(fx), newMdl: RO_RETAIL_RON, price: roStart(fx), from: "2027-01-01", operator: null };
  const t = retailRates(operatorOf(p), { rules, date });
  if (!(t?.flat > 0)) return null;
  const rate = mdlRate(fx);
  return { oldMdl: Number(p.price) * rate, newMdl: t.flat, price: Math.round((t.flat / rate) * 1e5) / 1e5, from: t.from, operator: t.operator };
}

/** Engine settings with a day/night pair the app itself filled in under the old tariff replaced by the one in force (a rate typed by hand stays). */
export function withCurrentDayNight(engine, { rules, date } = {}) {
  const d = Number(engine?.mdDayRateMdl), n = Number(engine?.mdNightRateMdl);
  const hit = OLD_DAY_NIGHT.find((x) => Math.abs(x.day - d) < 1e-9 && Math.abs(x.night - n) < 1e-9);
  if (!hit) return engine;
  const t = retailRates(hit.operator, { rules, date });
  const def = defaultEngineSettings();
  return { ...engine, mdDayRateMdl: t?.day ?? def.mdDayRateMdl, mdNightRateMdl: t?.night ?? def.mdNightRateMdl };
}
