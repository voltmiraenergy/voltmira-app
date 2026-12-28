// lib/quoteInput.js — build the engine quote() input from a raw `projects` row.
//
// Kept in ONE place so every live recompute (dashboard KPIs, projects list,
// anywhere else) stays identical to the editor — which drives cost from the
// bill of materials and uses the project's ACTUAL battery capacity. Before this,
// the dashboard/list omitted battKwh + the BOM total, so a project with a
// non-default battery or a BOM showed a different payback/value than the editor
// and the proposal the client actually received.
//
// Degrades gracefully if add-battery-kwh.sql / add-quote-bom.sql haven't run:
// r.batt_kwh / r.bom are simply undefined and fall back to the legacy defaults.
import { SOLAR_SEASON, FX } from "@voltmira/engine";
import { weightedExportPriceEur } from "./prosumerPrice.js";
import { TARIFF_SEED } from "./tariffSeed.js";
import { pickRule, ruleQuoteInputs } from "./tariffRules.js";
import { operatorFor } from "./workflow.js";

/**
 * The tariff rule a Moldovan quote is priced with on a date, as the engine
 * takes it (lib/tariffRules.js ruleQuoteInputs): the operator its grid file
 * goes to (chosen, else suggested by the address), the rule in force that day.
 * `rules` are the tariff_rules rows (companyEngine puts them on E as
 * E.tariffRules); without them, the code's version 1 (lib/tariffSeed.js).
 */
export function mdTariffFor(r, rules, date = new Date(), mdlPerEur = FX.MDL) {
  const op = operatorFor({ market: "MD", install_progress: r?.install_progress, address: r?.address, title: r?.title })?.id || "premier";
  const on = date instanceof Date ? date.toISOString() : String(date || "");
  return ruleQuoteInputs(pickRule(Array.isArray(rules) && rules.length ? rules : TARIFF_SEED, { market: "MD", operator: op, date: on }), { mdlPerEur: Number(mdlPerEur) > 0 ? Number(mdlPerEur) : FX.MDL });
}

/** The buy-back price (EUR/kWh) of a Moldovan quote today: the rule's, else the published table as before. */
export function mdFeedFor(r, rules, date) {
  return mdTariffFor(r, rules, date)?.feedOverride ?? weightedExportPriceEur(SOLAR_SEASON, FX.MDL);
}

/**
 * What the engine takes for a Moldovan quote's surplus: the season's weighted price, and the same price month by month.
 * In euro at the day's rate when E carries one (E.fx), the rate every amount on the offer is shown in lei with; it used the
 * code's static rate, so the lei per kWh on the page was not the operator's.
 */
export function mdFeedInputs(r, E, date) {
  const fx = Number(E?.fx?.MDL) > 0 ? Number(E.fx.MDL) : FX.MDL;
  const t = mdTariffFor(r, E?.tariffRules, date, fx);
  return { feedOverride: t?.feedOverride ?? weightedExportPriceEur(SOLAR_SEASON, fx), feedMonthly: t?.feedMonthly || undefined };
}

/**
 * Does this bill of materials actually PRICE a battery?
 * The engine needs to tell "the BOM already covers the battery" apart from "the
 * battery toggle is on but no line in the BOM pays for it" — in the second case
 * it must add the battery cost itself, or the client is quoted the battery's
 * extra savings for free.
 */
export function bomHasBattery(bom) {
  return (Array.isArray(bom) ? bom : [])
    .some((l) => l.kind === "battery" && (Number(l.qty) || 0) > 0);
}

/**
 * The installer's own price for one offer (projects.offer_price, EUR; supabase/add-offer-price.sql), as the engine reads it.
 * Unset or 0: the price follows the system size (kW x the rate in Settings + battery), as it always has. Set: that is the
 * contract value, everything included, so the battery is not added on top of it (bomHasBattery). 2026-12-20.
 * @param {number|string|null|undefined} eur
 */
export function offerPriceInput(eur) {
  const v = Number(eur);
  return v > 0 ? { costOverride: Math.round(v * 100) / 100, bomHasBattery: true } : { costOverride: 0 };
}

/**
 * When a quoted system starts producing, as a fractional year: about a month
 * after the quote (2026.75 = October 2026). Only Ukraine's green tariff, which
 * ends on 31 December 2029, depends on it.
 */
export function startYearOf(when) {
  const d = new Date(when || Date.now());
  const t = Number.isNaN(d.getTime()) ? new Date() : d;
  return t.getUTCFullYear() + (t.getUTCMonth() + 1) / 12;
}

/** @param {object} r a projects row  @param {object} [E] engine settings; E.tariffRules picks the rule */
export function rowToQuoteInput(r, E) {
  return {
    startYear: startYearOf(r.created_at),
    kw: Number(r.kw), price: Number(r.price), cons: Number(r.cons),
    batt: r.batt, battKwh: r.batt_kwh != null ? Number(r.batt_kwh) : 10,
    market: r.market, useMonthly: r.use_monthly, consMonthly: r.cons_monthly,
    // No grant in the price: a quote is the contract value, the same figure on the offer, the proforma and the lists
    // (nothing in the app turns a grant on; the column and the engine's handling stay for offers frozen with one).
    afmSubsidy: false,
    // the day/night split changes the saving, so the lists and exports carry it as the editor does
    tariffMode: r.tariff_mode || "flat",
    yieldOverride: r.yield_per_kwp ? Number(r.yield_per_kwp) : undefined,
    monthlyYieldShape: r.monthly_yield_shape || undefined,
    // Moldova's surplus is bought back at the operator's published monthly
    // price, weighted by the months a system actually exports in. The editor
    // prices it that way, so every recompute downstream — the proposal the
    // client opens, the PDF, the dashboard KPIs — has to use the same figure,
    // or the document contradicts the screen it was built on.
    // The price comes from the versioned tariff rule in force (lib/tariffRules.js).
    ...(r.market === "MD" ? mdFeedInputs(r, E) : {}),
    // who the client is decides how much of the use falls in daylight (engine USE_SHARES)
    clientKind: r.client_kind || undefined,
    // The system size (kW × €/kW rate + battery) drives the quote price, so the
    // size slider always moves the cost. The bill of materials is NOT a price
    // override — it's the installer's equipment cost, shown in the editor as a
    // margin figure (quote price − materials). Previously the BOM total froze the
    // price, which made the size slider look broken once materials were added.
    // The one exception is the installer's own price for this offer, typed in the Price step (offerPriceInput above).
    ...offerPriceInput(r.offer_price),
  };
}
