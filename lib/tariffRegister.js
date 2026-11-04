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
import { FX } from "@voltmira/engine";
import { TARIFF_SEED } from "./tariffSeed.js";
import { pickRule, fromMinorPerMwh } from "./tariffRules.js";

export const SUPPORTED_MARKETS = ["MD"];
export const OPERATORS = ["premier", "rednord"];

/** When the retail day and night rates were last read from the operators' pages (they are recorded in code comments, not on the rule). */
const RETAIL_RETRIEVED = "2026-09";

const state = (row) => (row.source_url && row.verified_by ? "verified" : "unverified");

/**
 * The register entry in force for a market and operator on a date, or null.
 * @param {{ market?: string, operator?: string, date?: string, rules?: object[] }} q
 */
export function registerFor({ market = "MD", operator, date, rules = TARIFF_SEED } = {}) {
  if (!SUPPORTED_MARKETS.includes(market) || !OPERATORS.includes(operator)) return null;
  const row = pickRule(rules, { market, operator, date });
  if (!row) return null;
  const monthly = Array.isArray(row.export_monthly) ? row.export_monthly.map(fromMinorPerMwh) : [];
  const verification = state(row);
  const exportSource = { name: row.source_title || "", url: row.source_url || "", date: row.effective_from || "", verification };
  const retailSource = { name: `${operator} published day and night rates`, url: "", date: RETAIL_RETRIEVED, verification: "unverified" };
  return {
    market, operator, ruleId: row.id, version: row.version, effectiveFrom: row.effective_from, currency: row.currency || "MDL",
    retail: {
      dayPerKwh: fromMinorPerMwh(row.retail_day_minor_per_mwh), nightPerKwh: fromMinorPerMwh(row.retail_night_minor_per_mwh),
      flatPerKwh: fromMinorPerMwh(row.retail_flat_minor_per_mwh), vat: "unrecorded", verification: "unverified",
    },
    export: { monthlyPerKwh: monthly.map((v) => (v == null ? null : v)), verification },
    mechanism: { code: "net_billing_assumed", verification: "unverified" },
    sources: [exportSource, retailSource],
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
