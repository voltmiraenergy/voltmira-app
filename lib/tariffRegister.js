// lib/tariffRegister.js — the prices the assessment may value energy with, each with where it came from and whether anyone has verified it.
//
// A view over the versioned tariff rules that already exist (lib/tariffSeed.js in code, the same shape as the tariff_rules table), read
// WITHOUT touching a database: the consumer routes never read the live project. Nothing here is a constant of its own.
//
// What an entry says and does not say:
//   retail   the per-kWh prices a customer avoids by producing (day and night where the operator differentiates). Their VAT treatment is
//            not recorded in the rule, so it is reported as unrecorded; a person's own price per kWh from a bill replaces them.
//   export   the operator's published monthly average price for energy delivered by prosumers, MDL/kWh, month by month.
//   mechanism  HOW a prosumer's surplus is credited. The product currently assumes net billing with surplus bought at that monthly
//            price (as engine/engine.js does). Published sources conflict on whether Moldova moved from net metering to net billing or
//            the reverse on 2024-01-01 and no primary text for the surplus valuation has been confirmed, so the mechanism is UNVERIFIED:
//            every financial result built on it says "under the rule VoltMira currently assumes (unverified)" and shows how the result
//            moves if the surplus were valued differently. The owner or counsel confirms it against Law no. 10/2016 as amended, ANRE's
//            regulation and decisions, the Official Gazette and the operators' published tables; then `verified_by` and `source_url`
//            are filled in on the rule and this file reports "verified" with no code change.
//
// Only Moldova is covered. A market or operator that is not in the register returns null, and the financial checks answer "incomplete".
// Each source also says who publishes it, for whom, when VoltMira last read it and what is uncertain (SOURCE_FACTS below); Romania has that
// structure and no data.
import { FX } from "@voltmira/engine";
import { TARIFF_SEED } from "./tariffSeed.js";
import { BUYBACK_CHECKED } from "./prosumerPrice.js";
import { pickRule, fromMinorPerMwh } from "./tariffRules.js";

export const SUPPORTED_MARKETS = ["MD"];
export const OPERATORS = ["premier", "rednord"];

/** When the retail day and night rates were last read from the operators' pages (they are recorded in code comments, not on the rule). */
const RETAIL_RETRIEVED = { 1: "2026-09", 2: "2026-12-28" };
const retrievedFor = (row) => RETAIL_RETRIEVED[/-1$/.test(String(row.id)) ? 1 : 2];

const state = (row) => (row.source_url && row.verified_by ? "verified" : "unverified");

/**
 * Each source in the page's language: a string key the screen and the report translate (app/_verify/facts.js sourceName). `name` stays as the
 * recorded title, for saved checks, the run manifest and any row without a key. Keys exist for the seed rows and the retail rates of each operator.
 */
const EXPORT_KEY = { "seed-md-premier-1": "src_export_premier", "seed-md-rednord-1": "src_export_rednord", "seed-md-premier-2": "src_export_premier", "seed-md-rednord-2": "src_export_rednord" };
const RETAIL_KEY = { premier: "src_retail_premier", rednord: "src_retail_rednord" };
const RETAIL_NAME = { premier: "Premier Energy: published day and night rates", rednord: "FEE-Nord: published day and night rates" };

/**
 * What a person has verified about the parts of the rule that a tariff row cannot carry, against the primary text, and when. Everything is null until someone
 * has read the law, ANRE's decision or the operator's published rates and recorded it here (a reviewed data edit, not a change of logic):
 *   mechanism  how a surplus is credited and that it is never paid above the retail price per kWh: { by, date, source }
 *   retail     per operator, the retail rates and whether they INCLUDE VAT: { by, date, source, vat: "included" | "excluded" }
 * The export table's own verification is on its row (source_url and verified_by). A finding about money may be red only when all three are verified
 * (lib/economicsPrices.js rulesVerified).
 */
export const VERIFICATION = { mechanism: null, retail: { premier: null, rednord: null } };

/**
 * What the register knows about each source beyond its price, shown beside the money findings and in the report: who publishes it, which
 * customers it applies to, when VoltMira last read it, and what about it is uncertain. Facts VoltMira holds, nothing more: a field nobody has
 * recorded is null and reads "not recorded". Values are string keys (app/_landing/verify.html `ts_*`), so they read in the page's language.
 *   issuer     who publishes the figure, as the recorded source names it (the export table: lib/prosumerPrice.js BUYBACK_SOURCE)
 *   category   the customers it applies to, as the source names them; the retail rates' category was never recorded
 *   checked    when the figures were last read into VoltMira (the buy-back table: 2026-09-13 with January to July 2026, 2026-12-28 with August to
 *              November); for the retail rates it depends on the version in force (RETAIL_RETRIEVED)
 *   uncertain  what about it is not known, in one sentence
 * Romania has the structure and no data: no Romanian price is valued until its sources are recorded here, with the same fields.
 */
export const SOURCE_FACTS = {
  MD: {
    export: {
      "seed-md-premier-1": { issuer: "ts_iss_ped", category: "ts_cat_prosumers", checked: "2026-09-13", uncertain: "ts_unc_export_premier" },
      "seed-md-rednord-1": { issuer: "ts_iss_ped", category: "ts_cat_prosumers", checked: "2026-09-13", uncertain: "ts_unc_export_rednord" },
      "seed-md-premier-2": { issuer: "ts_iss_ped", category: "ts_cat_prosumers", checked: BUYBACK_CHECKED, uncertain: "ts_unc_export_premier" },
      "seed-md-rednord-2": { issuer: "ts_iss_ped", category: "ts_cat_prosumers", checked: BUYBACK_CHECKED, uncertain: "ts_unc_export_rednord" },
    },
    retail: {
      premier: { issuer: "ts_iss_premier", category: null, checked: null, uncertain: "ts_unc_retail" },
      rednord: { issuer: "ts_iss_feenord", category: null, checked: null, uncertain: "ts_unc_retail" },
    },
    mechanism: { issuer: "ts_iss_mechanism", category: "ts_cat_surplus", checked: null, uncertain: "ts_unc_mechanism" },
  },
  RO: { export: {}, retail: {}, mechanism: null },
};

/** VoltMira's own rule, not a tariff: a source last read more than this many months before the check is shown as possibly out of date. */
export const STALE_MONTHS = 6;

/** Whole months from a "YYYY-MM" or "YYYY-MM-DD" date to another, or null when either is missing. */
function monthsBetween(from, to) {
  const a = /^(\d{4})-(\d{2})/.exec(String(from || "")), b = /^(\d{4})-(\d{2})/.exec(String(to || ""));
  if (!a || !b) return null;
  return (Number(b[1]) - Number(a[1])) * 12 + (Number(b[2]) - Number(a[2]));
}

/** The facts fields of one source: the recorded ones, and whether it was last read so long before the check that it may have changed. */
function factsOf(f, { from, to = null, onDate }) {
  const fx = f || {};
  const age = monthsBetween(fx.checked, onDate);
  return {
    issuer: fx.issuer || null, category: fx.category || null, checked: fx.checked || null, validity: { from: from || null, to: to || null },
    stale: age != null && age > STALE_MONTHS, staleAfter: STALE_MONTHS, uncertain: fx.uncertain || null,
  };
}

/**
 * The register entry in force for a market and operator on a date, or null.
 * @param {{ market?: string, operator?: string, date?: string, rules?: object[], checked?: typeof VERIFICATION }} q
 */
export function registerFor({ market = "MD", operator, date, rules = TARIFF_SEED, checked = VERIFICATION } = {}) {
  if (!SUPPORTED_MARKETS.includes(market) || !OPERATORS.includes(operator)) return null;
  const row = pickRule(rules, { market, operator, date });
  if (!row) return null;
  const onDate = String(date || new Date().toISOString()).slice(0, 10);
  const facts = SOURCE_FACTS[market] || {};
  const monthly = Array.isArray(row.export_monthly) ? row.export_monthly.map(fromMinorPerMwh) : [];
  const verification = state(row);
  const exportSource = {
    kind: "export", name: row.source_title || "", ...(EXPORT_KEY[row.id] ? { key: EXPORT_KEY[row.id] } : {}), url: row.source_url || "", date: row.effective_from || "", verification,
    ...factsOf(facts.export && facts.export[row.id], { from: row.effective_from, to: row.effective_to, onDate }),
  };
  const rv = checked && checked.retail && checked.retail[operator];
  const retailState = rv ? "verified" : "unverified";
  const retailFacts = { ...((facts.retail && facts.retail[operator]) || {}), checked: retrievedFor(row), ...(rv && rv.date ? { checked: rv.date } : {}) };
  const retailSource = {
    kind: "retail", name: RETAIL_NAME[operator], key: RETAIL_KEY[operator], url: (rv && rv.source) || "", date: (rv && rv.date) || retrievedFor(row), verification: retailState,
    ...factsOf(retailFacts, { from: row.effective_from, to: row.effective_to, onDate }),
  };
  const mechanismState = checked && checked.mechanism ? "verified" : "unverified";
  const mv = checked && checked.mechanism;
  const mechanismSource = {
    kind: "mechanism", name: "How a prosumer's surplus is credited: the rule VoltMira assumes", key: "src_mechanism", url: (mv && mv.source) || "", date: (mv && mv.date) || "", verification: mechanismState,
    ...factsOf({ ...(facts.mechanism || {}), ...(mv && mv.date ? { checked: mv.date } : {}) }, { from: null, onDate }),
  };
  return {
    market, operator, ruleId: row.id, version: row.version, effectiveFrom: row.effective_from, currency: row.currency || "MDL",
    retail: {
      dayPerKwh: fromMinorPerMwh(row.retail_day_minor_per_mwh), nightPerKwh: fromMinorPerMwh(row.retail_night_minor_per_mwh),
      flatPerKwh: fromMinorPerMwh(row.retail_flat_minor_per_mwh), vat: rv && (rv.vat === "included" || rv.vat === "excluded") ? rv.vat : "unrecorded", verification: retailState,
    },
    export: { monthlyPerKwh: monthly.map((v) => (v == null ? null : v)), verification },
    mechanism: { code: "net_billing_assumed", verification: mechanismState },
    sources: [exportSource, retailSource, mechanismSource],
    verified: verification === "verified",
  };
}

/** An amount in the register's currency (MDL) in another one, at the engine's static rates (callers say so as an assumption). */
export function convertFromMdl(amountMdl, currency) {
  const to = FX[currency];
  return to ? (amountMdl / FX.MDL) * to : null;
}
/** An amount in the offer's currency in MDL. */
export function convertToMdl(amount, currency) {
  const from = FX[currency];
  return from ? (amount / from) * FX.MDL : null;
}
