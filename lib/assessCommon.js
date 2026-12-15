// lib/assessCommon.js — what every check shares: turning a confirmed offer field into a graded input, and reading the system an offer
// describes (size, battery, price, claims) from what it states, falling back to what its lines add up to. Pure.
//
// GRADES. A value in the confirmed offer counts as `proposal` only when the document backs it: it was read from the document and its
// quote contains the value. A value the person typed, or one they confirmed although the text did not back it ("words found, but not
// this number", "not found in the text"), is `user_entered`: the person vouches for it, the document does not. A value that was never
// confirmed is the weakest, `assumption`. So the status ceiling (engine/evidence.js) can never be beaten by a number nobody checked.
import { input, derived } from "@voltmira/engine/evidence";
import { offerTotals } from "./offerModel.js";
import { USABLE_OF_NOMINAL } from "@voltmira/engine/flows";

export const round = (v, d = 2) => (v == null || !Number.isFinite(v) ? null : Math.round(v * 10 ** d) / 10 ** d);
export const isNum = (v) => typeof v === "number" && Number.isFinite(v);

/** The number in a field, or null. */
export function fv(f) {
  if (!f || f.value == null || f.value === "") return null;
  const n = Number(f.value);
  return Number.isFinite(n) ? n : null;
}

/** Where a confirmed value came from, as an evidence grade. */
export function gradeOf(f) {
  if (!f) return "assumption";
  if (f.confirmed !== true) return "assumption";
  const s = f.source || {};
  if (s.kind === "user") return "user_entered";
  if (s.kind === "proposal" && s.check === "verified") return "proposal";
  if (s.kind === "scan") return "proposal";   // a scan-read value the person confirmed against the original (Session 2C refines this)
  return "user_entered";
}

/** A field as an input of a check (with its page and printed words when the document gave them), or null when it has no value. */
export function field(name, f, unit = "") {
  const v = fv(f);
  if (v == null) return null;
  const s = f.source || {};
  const extra = s.kind === "proposal" || s.kind === "scan" ? { page: s.page ?? null, quote: s.quote || "" } : {};
  return input(name, v, unit, gradeOf(f), extra);
}

const clean = (a) => a.filter(Boolean);

/** The equipment lines of a category the client is buying (a line marked "I already own this" is not part of the offer's price or size). */
export const linesOf = (offer, category) => (offer.lines || []).filter((l) => l.category === category && !l.owned);

/** Two documents of the check give different values for this figure and the person has not chosen: it is not used, and nothing stands in for it. */
export const disputed = (f) => !!f && Array.isArray(f.conflict) && f.conflict.length > 1 && fv(f) == null;

/**
 * The system the offer describes. Each size is the offer's own stated figure when it gives one, else what its lines add up to; either
 * way it comes with the inputs it stands on, so a check built from it inherits their grades. A stated figure the documents disagree on is
 * missing (source "conflict"): what the lines add up to never takes its place, since that would choose for the person.
 */
export function systemOf(offer) {
  const totals = offerTotals(offer);
  const st = offer.stated || {}, cl = offer.claims || {};

  const lineInputs = (cat, unitName, unit) => clean(linesOf(offer, cat).flatMap((l) => [field(`${cat} quantity (${l.id})`, l.quantity), field(`${cat} rating (${l.id})`, l.unitRating, unit)]));
  const sized = (statedField, statedName, lineTotal, cat, unit, lineUnit) => {
    const sv = fv(statedField);
    const stated = field(statedName, statedField, unit);
    if (disputed(statedField)) return { value: null, source: "conflict", statedValue: null, linesValue: lineTotal, inputs: [] };
    if (sv != null) return { value: sv, source: "stated", statedValue: sv, linesValue: lineTotal, inputs: [stated] };
    if (lineTotal != null) return { value: lineTotal, source: "lines", statedValue: null, linesValue: lineTotal, inputs: [derived(`${statedName} from the lines`, lineTotal, unit, lineInputs(cat, "", lineUnit))] };
    return { value: null, source: null, statedValue: null, linesValue: null, inputs: [] };
  };

  const dc = sized(st.dcKwp, "stated DC capacity", totals.dcKwp.value, "panel", "kWp", "Wp");
  const ac = sized(st.acKw, "stated AC capacity", totals.acKw.value, "inverter", "kW", "kW");

  // battery: nominal capacity from the document; usable capacity is its own figure, else a labelled share of the nominal one
  const nominalDisputed = disputed(st.batteryKwhNominal);
  const nominal = nominalDisputed ? null : fv(st.batteryKwhNominal) ?? totals.batteryKwh.value;
  const nominalInputs = nominalDisputed ? [] : fv(st.batteryKwhNominal) != null ? [field("stated battery capacity", st.batteryKwhNominal, "kWh")] : totals.batteryKwh.value != null ? [derived("battery capacity from the lines", totals.batteryKwh.value, "kWh", lineInputs("battery", "", "kWh"))] : [];
  const usableStated = fv(st.batteryKwhUsable);
  // a usable capacity the documents disagree on is not replaced by the assumed share of the nominal one either
  const usable = disputed(st.batteryKwhUsable) ? null : usableStated ?? (nominal != null ? nominal * USABLE_OF_NOMINAL : null);
  const battery = {
    present: nominal != null || usableStated != null || linesOf(offer, "battery").length > 0,
    nominalKwh: nominal, usableKwh: usable, usableIsAssumed: usableStated == null && nominal != null,
    powerKw: fv(st.batteryPowerKw), lines: linesOf(offer, "battery"),
    inputs: usableStated != null ? [field("stated usable battery capacity", st.batteryKwhUsable, "kWh")] : nominalInputs,
  };

  // price: the stated total, else the lines' totals; the currency is the offer's own
  const statedPrice = fv(st.priceTotal);
  const price = disputed(st.priceTotal)
    ? { value: null, source: "conflict", linesValue: totals.linesTotal, inputs: [] }
    : statedPrice != null
    ? { value: statedPrice, source: "stated", linesValue: totals.linesTotal, inputs: [field("stated total price", st.priceTotal, offer.currency.value || "")] }
    : totals.linesTotal != null
      ? { value: totals.linesTotal, source: "lines", linesValue: totals.linesTotal, inputs: [derived("price from the lines", totals.linesTotal, offer.currency.value || "", clean((offer.lines || []).map((l) => field(`line total (${l.id})`, l.lineTotal, offer.currency.value || ""))))] }
      : { value: null, source: null, linesValue: null, inputs: [] };

  return {
    currency: offer.currency.value || null,
    vat: { included: offer.vatIncluded.value, ratePct: fv(offer.vatRatePct) },
    dc, ac, battery, price, totals,
    claims: {
      annualKwh: fv(cl.annualKwh), annualSavings: fv(cl.annualSavings), paybackYears: fv(cl.paybackYears), selfConsumptionPct: fv(cl.selfConsumptionPct), tariffPerKwh: fv(cl.tariffPerKwh),
      fields: { annualKwh: field("claimed annual production", cl.annualKwh, "kWh"), annualSavings: field("claimed annual saving", cl.annualSavings, offer.currency.value || ""), paybackYears: field("claimed payback", cl.paybackYears, "years"), selfConsumptionPct: field("claimed self-consumption", cl.selfConsumptionPct, "%"), tariffPerKwh: field("claimed tariff", cl.tariffPerKwh, `${offer.currency.value || ""}/kWh`) },
    },
  };
}

/** A source entry for PVGIS (the sun data every energy check starts from). */
export function pvgisSource(sun) {
  const api = sun && sun.api ? sun.api : "5.2";
  const db = sun && sun.db ? `, ${sun.db} ${sun.years || ""}`.trim() : "";
  // `key` puts the publisher's name in the page's language (app/_verify/facts.js sourceName); `name` stays for saved checks and the manifest
  return { name: `PVGIS ${api} (European Commission JRC)${db}`, key: "src_pvgis", params: { api, db }, url: "https://re.jrc.ec.europa.eu/pvg_tools/en/", date: "", verification: "verified" };
}

/** The PVGIS hourly year the hourly path used. */
export function pvgisHourlySource(hy) {
  const db = hy.db ? ", " + hy.db : "";
  return { name: `PVGIS 5.2 hourly series (European Commission JRC), ${hy.year}${db}`, key: "src_pvgis_hourly", params: { year: hy.year, db }, url: "https://re.jrc.ec.europa.eu/pvg_tools/en/", date: "", verification: "verified" };
}
