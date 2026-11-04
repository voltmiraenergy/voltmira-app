// lib/quoteCheck.js — an installer's offer, checked against the sun and the tariff.
//
// WHAT IT IS. A consumer types in what an offer says (size, price, the production and the saving it promises, what it states about
// equipment and warranty) and gets back what can be checked from public data, kept apart:
//
//   technical compatibility  not assessed: it needs the panel and inverter datasheets (a later step), and it says so
//   energy suitability       the production claim against PVGIS for this roof, and the size against the year's use
//   financial assumptions    the saving per kWh against the tariff, and the payback against our scenarios for the same price
//   evidence completeness    what the offer does not state
//
// There is deliberately no single score: an offer can be sound on the energy and thin on the evidence, and one number would hide
// which. Every verdict is green (supported by what we have), orange (needs a clarification), red (a potentially important issue) or
// gray (not enough data to say).
//
// WHAT IT IS NOT. It does not judge the price: there is no sourced price list behind it, so the price check says "comparison not
// completed" instead of inventing a market price. It does not certify anything. The sun-range and tariff limits below are the
// engine's own planning assumptions (engine/engine.js), written next to the rule that uses them.
//
// Pure: the caller fetches the sun (lib/estimateCore.js sunFor) and passes it in; this returns CODES and numbers, never prose, so
// every language of the page words one finding the same way and a test can pin each rule.
import { MARKETS, FX, defaultEngineSettings, quote } from "@voltmira/engine";
import { analysisConfidence } from "./confidence.js";

/** The six things an offer should state, in the order the form lists them. */
export const OFFER_ITEMS = ["panel", "inverter", "warranty", "itemised", "assumptions", "scope"];
export const CURRENCIES = ["MDL", "RON", "EUR"];

/**
 * Every code the check can answer with. The page words each one in four languages (landing-v8.html, #jsStrings), and
 * lib/landing.test.js fails when a code here has no sentence there, so a new finding cannot reach the page unworded.
 */
export const CODES = {
  technical: ["tech_not_assessed"],
  production: ["prod_in_range", "prod_above", "prod_far_above", "prod_below", "prod_no_claim"],
  sizing: ["size_ok", "size_small", "size_over", "size_unknown"],
  financial: ["fin_ok", "fin_high", "fin_far_high", "fin_payback_ok", "fin_payback_fast", "fin_no_claim"],
  price: ["price_no_reference"],
  evidence: ["ev_complete", "ev_missing", "ev_unanswered"],
  questions: ["q_prod_basis", "q_prod_missing", "q_size_over", "q_fin_basis", "q_payback_basis", "q_equipment", "q_warranty", "q_itemised", "q_assumptions", "q_scope", "q_compat", "q_alt_sizes", "q_price_basis"],
  notAssessed: ["compatibility", "battery", "price_market", "limitations"],
};

/** The limits each rule uses, in one place. */
export const LIMITS = {
  claimSlack: 0.10,   // a production claim up to 10% over the planning range's top needs a clarification; beyond that it is a potential issue
  lowSlack: 0.15,     // a claim up to 15% under the range's bottom is simply cautious; further under, ask what lowers it
  coverOver: 1.10,    // production above 110% of the year's use leaves a surplus that is worth asking about
  coverSmall: 0.30,   // under 30% the system is small for the use (fine if the roof or budget limits it)
  valueOk: 1.15,      // each kWh valued up to 15% over the retail tariff is rounding against the tariffs we use
  valueHigh: 1.45,    // up to 45% over still fits the highest published tariffs (northern Moldova); beyond is a potential issue
  paybackFast: 0.85,  // a payback over 15% shorter than our optimistic scenario at the same price needs a clarification
};

const r0 = Math.round;
const r1 = (v) => Math.round(v * 10) / 10;
const r2 = (v) => Math.round(v * 100) / 100;
const RANK = { red: 3, orange: 2, green: 1 };
/** The worst of the verdicts that apply (gray means "nothing to say", so it never outranks a real finding). */
const worst = (vs) => {
  const real = vs.filter((v) => v && v !== "gray");
  return real.length ? real.reduce((a, b) => (RANK[b] > RANK[a] ? b : a)) : "gray";
};

/**
 * What the form sent, made safe. Numbers may use a decimal comma. Anything blank is "not given" (null), not zero.
 * @returns {{ ok: true, value: object } | { ok: false, errors: Record<string,string> }} errors map a field to why: "required" | "range"
 */
export function parseQuoteInput(raw) {
  const o = raw && typeof raw === "object" ? raw : {};
  const errors = {};
  const num = (key, min, max, required = false) => {
    const v = o[key];
    if (v == null || String(v).trim() === "") { if (required) errors[key] = "required"; return null; }
    const n = Number(String(v).replace(/\s/g, "").replace(",", "."));
    if (!Number.isFinite(n) || n < min || n > max) { errors[key] = "range"; return null; }
    return n;
  };
  const market = String(o.country || "MD").toUpperCase();
  if (!(market in MARKETS) || market === "UA") errors.country = "range";
  const cur = String(o.currency || (market === "RO" ? "RON" : "MDL")).toUpperCase();
  if (!CURRENCIES.includes(cur)) errors.currency = "range";
  const address = String(o.address || "").trim().slice(0, 200);
  if (!address) errors.address = "required";

  const value = {
    market, currency: cur, address,
    lat: o.lat ?? null, lon: o.lon ?? null,
    angle: o.angle ?? null, aspect: o.aspect ?? null,
    kw: num("kw", 0.5, 1000, true),
    priceLocal: num("price", 1, 1e9),
    claimedKwh: num("claimedKwh", 1, 5e6),
    claimedSavingsLocal: num("claimedSavings", 1, 1e9),
    kwhYear: num("kwhYear", 100, 5e6),
    billMonthLocal: num("bill", 1, 1e7),
    stated: Object.fromEntries(OFFER_ITEMS.map((k) => [k, !!(o.stated && o.stated[k])])),
  };
  return Object.keys(errors).length ? { ok: false, errors } : { ok: true, value };
}

/**
 * @param {object} i  a parseQuoteInput value, plus the sun for that roof
 * @param {object} i.sun  { yieldPerKwp, monthlyShape?, angle, aspect, orientationGiven, place, variability?, losses? }
 */
export function checkQuote(i) {
  const E = defaultEngineSettings();
  const mkt = MARKETS[i.market] || MARKETS.MD;
  const market = i.market in MARKETS ? i.market : "MD";
  const fx = FX[i.currency] || 1;
  const kw = Number(i.kw);
  const yieldPerKwp = Number(i.sun.yieldPerKwp);
  const { pess, opti } = E.bands;

  // ---- energy: what this roof should make in a year, as the engine's planning range around PVGIS
  const expectedKwh = kw * yieldPerKwp;
  const lowKwh = expectedKwh * pess.ym, highKwh = expectedKwh * opti.ym;
  const claimed = i.claimedKwh ?? null;
  let production;
  if (claimed == null) production = { verdict: "gray", code: "prod_no_claim" };
  else if (claimed > highKwh * (1 + LIMITS.claimSlack)) production = { verdict: "red", code: "prod_far_above" };
  else if (claimed > highKwh) production = { verdict: "orange", code: "prod_above" };
  else if (claimed < lowKwh * (1 - LIMITS.lowSlack)) production = { verdict: "orange", code: "prod_below" };
  else production = { verdict: "green", code: "prod_in_range" };
  Object.assign(production, {
    expectedKwh: r0(expectedKwh), lowKwh: r0(lowKwh), highKwh: r0(highKwh), claimedKwh: claimed,
    // how far the claim sits from the expected year, in percent (positive: above)
    vsExpectedPct: claimed == null ? null : r0((claimed / expectedKwh - 1) * 100),
  });

  // ---- tariff references, in the offer's currency: the retail price a kWh saved is worth, and the price of a kWh sent back
  const retailEur = Math.max(mkt.defaultPrice, market === "MD" ? E.mdDayRateMdl / FX.MDL : 0);
  const retailLocal = retailEur * fx, exportLocal = mkt.feed * fx;

  // ---- the year's use, from the figure given or from a month's bill at the retail tariff
  const cons = i.kwhYear ?? (i.billMonthLocal != null ? (i.billMonthLocal * 12) / retailLocal : null);
  let sizing;
  if (cons == null) sizing = { verdict: "gray", code: "size_unknown", consumptionKwh: null, coveragePct: null };
  else {
    const cover = expectedKwh / cons;
    sizing = {
      verdict: cover > LIMITS.coverOver ? "orange" : "green",
      code: cover > LIMITS.coverOver ? "size_over" : cover < LIMITS.coverSmall ? "size_small" : "size_ok",
      consumptionKwh: r0(cons), coveragePct: r0(cover * 100),
    };
  }

  // ---- money: the saving per kWh against the tariff, and the payback against our scenarios at this very price
  const price = i.priceLocal ?? null, savings = i.claimedSavingsLocal ?? null;
  const checks = [];   // each money check on its own: { verdict, code }
  let implied = null;
  if (savings != null) {
    implied = savings / (claimed ?? expectedKwh);
    const ratio = implied / retailLocal;
    checks.push(ratio <= LIMITS.valueOk ? { verdict: "green", code: "fin_ok" } : ratio <= LIMITS.valueHigh ? { verdict: "orange", code: "fin_high" } : { verdict: "red", code: "fin_far_high" });
  }
  let paybackAtPrice = null;
  if (price != null && cons != null) {
    const q = quote({
      kw, price: mkt.defaultPrice, cons, batt: false, market,
      yieldOverride: yieldPerKwp, monthlyYieldShape: i.sun.monthlyShape, costOverride: price / fx,
    }, E);
    const pb = (x) => (x.payback == null ? null : r1(x.payback));
    paybackAtPrice = { pess: pb(q.p), expc: pb(q.e), opti: pb(q.o) };
  }
  const claimedPayback = price != null && savings != null ? r1(price / savings) : null;
  if (claimedPayback != null && paybackAtPrice && paybackAtPrice.opti != null)
    checks.push(claimedPayback < paybackAtPrice.opti * LIMITS.paybackFast ? { verdict: "orange", code: "fin_payback_fast" } : { verdict: "green", code: "fin_payback_ok" });
  const finVerdict = worst(checks.map((c) => c.verdict));
  const lead = checks.find((c) => c.verdict === finVerdict);
  const financial = {
    verdict: finVerdict,
    code: lead ? lead.code : "fin_no_claim",
    checks, claimedSavings: savings,
    impliedPerKwh: implied == null ? null : r2(implied), retailPerKwh: r2(retailLocal), exportPerKwh: r2(exportLocal),
    claimedPaybackYears: claimedPayback, paybackAtPrice,
  };
  // the price is not judged: there is no sourced price list to judge it against, and the check says so
  const priceCheck = {
    verdict: "gray", code: "price_no_reference", priceLocal: price,
    perKwLocal: price != null ? r0(price / kw) : null, perKwEur: price != null ? r0(price / kw / fx) : null,
  };

  // ---- evidence: what the offer states
  const stated = Object.fromEntries(OFFER_ITEMS.map((k) => [k, !!(i.stated && i.stated[k])]));
  const have = OFFER_ITEMS.filter((k) => stated[k]), missing = OFFER_ITEMS.filter((k) => !stated[k]);
  const evidence = {
    verdict: have.length === 0 ? "gray" : missing.length === 0 ? "green" : "orange",
    code: have.length === 0 ? "ev_unanswered" : missing.length === 0 ? "ev_complete" : "ev_missing",
    stated: have, missing: have.length === 0 ? [] : missing,
  };

  // ---- the four answers, kept apart
  const dimensions = {
    technical: { verdict: "gray", code: "tech_not_assessed" },
    energy: { verdict: worst([production.verdict, sizing.verdict]) },
    financial: { verdict: financial.verdict },
    evidence: { verdict: evidence.verdict },
  };

  const confidence = analysisConfidence({
    bills: cons != null ? 1 : 0, orientationKnown: !!i.sun.orientationGiven, place: i.sun.place || null, offerItems: have.length,
  });

  // ---- what to ask the installer: the findings first, then the standing questions every offer should answer
  const qs = [];
  if (production.code === "prod_above" || production.code === "prod_far_above" || production.code === "prod_below")
    qs.push({ code: "q_prod_basis", claimed: claimed, low: production.lowKwh, high: production.highKwh });
  if (production.code === "prod_no_claim") qs.push({ code: "q_prod_missing" });
  if (sizing.code === "size_over") qs.push({ code: "q_size_over", coveragePct: sizing.coveragePct });
  if (checks.some((c) => c.code === "fin_high" || c.code === "fin_far_high")) qs.push({ code: "q_fin_basis", savings, implied: financial.impliedPerKwh, retail: financial.retailPerKwh });
  if (checks.some((c) => c.code === "fin_payback_fast")) qs.push({ code: "q_payback_basis", claimed: claimedPayback, opti: paybackAtPrice.opti });
  if (!stated.panel || !stated.inverter) qs.push({ code: "q_equipment" });
  if (!stated.warranty) qs.push({ code: "q_warranty" });
  if (!stated.itemised) qs.push({ code: "q_itemised" });
  if (!stated.assumptions && claimed != null) qs.push({ code: "q_assumptions" });
  if (!stated.scope) qs.push({ code: "q_scope" });
  qs.push({ code: "q_compat" }, { code: "q_alt_sizes" });
  if (price != null) qs.push({ code: "q_price_basis" });

  return {
    asOf: new Date().toISOString().slice(0, 10),
    market, currency: i.currency, kw,
    sun: {
      source: "PVGIS", api: "5.2", yieldPerKwp: r0(yieldPerKwp), angle: i.sun.angle, aspect: i.sun.aspect, orientationGiven: !!i.sun.orientationGiven,
      systemLossPct: i.sun.losses?.system ?? 14, db: i.sun.variability?.db || null, years: i.sun.variability?.years || null, sdPct: i.sun.variability?.sdPct ?? null,
    },
    planning: { low: pess.ym, high: opti.ym },
    dimensions, production, sizing, financial, price: priceCheck, evidence,
    confidence, questions: qs,
    notAssessed: ["compatibility", "battery", "price_market", "limitations"],
  };
}
