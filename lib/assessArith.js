// lib/assessArith.js — does the proposal agree with itself? Quantity times price, lines against total, panels against the stated size.
//
// These are arithmetic re-done on what the proposal states. When every number is the document's own and the sums hold, the record is
// VALIDATED (a calculation re-done and consistent: it says nothing about whether the equipment fits or the price is fair). When they do
// not hold, both numbers are shown. A number the person typed caps the record at "estimated" (engine/evidence.js), never "validated".
import { record, note, missing } from "@voltmira/engine/evidence";
import { checkLineMath } from "./offerModel.js";
import { field, fv, linesOf, round } from "./assessCommon.js";

const SRC = { dimension: "document" };
const close = (a, b, tol) => Math.abs(a - b) <= tol * Math.max(Math.abs(a), Math.abs(b), 1e-9);

/** @returns {object[]} evidence records */
export function assessArith(ctx) {
  const { offer, sys } = ctx;
  const out = [];
  const cur = sys.currency || "";

  // ---- every line: quantity x unit price = line total
  {
    const checked = (offer.lines || []).map((l) => ({ l, m: checkLineMath(l, 0.01) })).filter((x) => x.m.status !== "unknown");
    const rule = { id: "arith.line", formula: "quantity x unit price = line total", parameters: { tolerance: 0.01 } };
    if (!checked.length) {
      out.push(record({
        ...SRC, id: "doc.arith.lines", code: "arith_lines_incomplete", status: "incomplete", outcome: "attention", rule,
        missing: [missing("line_prices", "proposal", "q_itemised")], questions: [{ code: "q_itemised" }],
      }));
    } else {
      const bad = checked.filter((x) => x.m.status === "inconsistent");
      const inputs = checked.flatMap(({ l }) => [field(`quantity (${l.id})`, l.quantity), field(`unit price (${l.id})`, l.unitPrice, cur), field(`line total (${l.id})`, l.lineTotal, cur)].filter(Boolean));
      const values = bad.flatMap(({ l }) => [{ line: l.id, expected: round(l.quantity.value * l.unitPrice.value), stated: l.lineTotal.value }]);
      out.push(record({
        ...SRC, id: "doc.arith.lines", code: bad.length ? "arith_lines_off" : "arith_lines_ok",
        status: bad.length ? "incompatible" : "validated", outcome: bad.length ? (bad.length > 1 ? "problem" : "attention") : "ok",
        inputs, rule,
        result: { checked: checked.length, consistent: checked.length - bad.length, lines: values, values: bad.length ? [values[0].expected, values[0].stated] : undefined, unit: cur },
        questions: bad.length ? [{ code: "q_arith_lines", params: { lines: bad.map((x) => x.l.id).join(", ") } }] : [],
      }));
    }
  }

  // ---- the lines against the stated total (with VAT either way round)
  {
    const lines = offer.lines || [];
    const priced = lines.filter((l) => l.lineTotal.value != null);
    const stated = fv(offer.stated.priceTotal);
    const rule = { id: "arith.total", formula: "sum of line totals = stated total (or x (1 + VAT rate) when the lines are before VAT)", parameters: { tolerance: 0.005 } };
    if (stated == null || priced.length === 0 || priced.length < lines.length / 2) {
      out.push(record({
        ...SRC, id: "doc.arith.total", code: "arith_total_incomplete", status: "incomplete", outcome: "attention", rule,
        missing: [...(stated == null ? [missing("stated_total", "proposal", "q_itemised")] : []), ...(priced.length < lines.length / 2 || priced.length === 0 ? [missing("line_totals", "proposal", "q_itemised")] : [])],
        questions: [{ code: "q_itemised" }],
      }));
    } else {
      const S = priced.reduce((a, l) => a + l.lineTotal.value, 0);
      const vat = sys.vat.ratePct != null ? sys.vat.ratePct / 100 : null;
      const readings = [{ which: "same", expected: S }, ...(vat != null ? [{ which: "with_vat", expected: S * (1 + vat) }] : [])];
      const hit = readings.find((r) => close(r.expected, stated, 0.005));
      const best = readings.reduce((a, b) => (Math.abs(b.expected - stated) < Math.abs(a.expected - stated) ? b : a));
      const gap = Math.abs(best.expected - stated) / Math.max(stated, 1e-9);
      const inputs = [field("stated total price", offer.stated.priceTotal, cur), ...priced.map((l) => field(`line total (${l.id})`, l.lineTotal, cur))].filter(Boolean);
      if (vat != null) inputs.push(field("VAT rate", offer.vatRatePct, "%"));
      out.push(record({
        ...SRC, id: "doc.arith.total", code: hit ? (hit.which === "with_vat" ? "arith_total_ok_vat" : "arith_total_ok") : "arith_total_off",
        status: hit ? "validated" : "incompatible", outcome: hit ? "ok" : gap > 0.05 ? "problem" : "attention",
        inputs, rule,
        result: { linesTotal: round(S), statedTotal: stated, differencePct: round(gap * 100, 1), pricedLines: priced.length, lines: lines.length, unit: cur, values: hit ? undefined : [round(best.expected), stated] },
        limitations: priced.length < lines.length ? [note("some_lines_unpriced")] : [],
        questions: hit ? [] : [{ code: "q_arith_total", params: { lines: round(best.expected), total: stated } }],
      }));
    }
  }

  // ---- the panels' size: count x rating = the stated DC capacity
  sizeCheck({ out, ctx, id: "doc.arith.dc", code: "dc", category: "panel", statedField: offer.stated.dcKwp, statedName: "stated DC capacity", unit: "kWp", tol: 0.015, formula: "panels x rating = stated DC capacity" });
  // ---- the inverters' size
  sizeCheck({ out, ctx, id: "doc.arith.ac", code: "ac", category: "inverter", statedField: offer.stated.acKw, statedName: "stated AC capacity", unit: "kW", tol: 0.015, formula: "inverters x rating = stated AC capacity" });

  // ---- the batteries: the lines' capacity against the stated one (usable can only be at most the nominal)
  {
    const bat = linesOf(offer, "battery");
    const nominal = fv(offer.stated.batteryKwhNominal), usable = fv(offer.stated.batteryKwhUsable);
    const have = sys.totals.batteryKwh.value;
    const rule = { id: "arith.battery", formula: "batteries x capacity = stated nominal capacity; stated usable capacity <= nominal", parameters: { tolerance: 0.015 } };
    if (bat.length && (nominal != null || usable != null)) {
      const parts = [];
      let okNominal = true, okUsable = true;
      if (have == null) {
        out.push(record({ ...SRC, id: "doc.arith.battery", code: "arith_battery_incomplete", status: "incomplete", outcome: "attention", rule, missing: [missing("battery_lines_capacity", "proposal", "q_battery_usable")], questions: [{ code: "q_battery_usable" }] }));
      } else {
        if (nominal != null) okNominal = close(have, nominal, 0.015);
        if (usable != null) okUsable = usable <= have * (1 + 0.015);
        const inputs = [field("stated nominal battery capacity", offer.stated.batteryKwhNominal, "kWh"), field("stated usable battery capacity", offer.stated.batteryKwhUsable, "kWh"), ...bat.flatMap((l) => [field(`battery quantity (${l.id})`, l.quantity), field(`battery capacity (${l.id})`, l.unitRating, "kWh")])].filter(Boolean);
        const ok = okNominal && okUsable;
        out.push(record({
          ...SRC, id: "doc.arith.battery", code: ok ? "arith_battery_ok" : "arith_battery_off", status: ok ? "validated" : "incompatible", outcome: ok ? "ok" : "attention", inputs, rule,
          result: { linesKwh: round(have), nominalKwh: nominal, usableKwh: usable, unit: "kWh", values: ok ? undefined : [round(have), nominal ?? usable] },
          questions: ok ? [] : [{ code: "q_battery_usable" }],
        }));
      }
    }
  }
  return out;
}

function sizeCheck({ out, ctx, id, code, category, statedField, statedName, unit, tol, formula }) {
  const { offer, sys } = ctx;
  const stated = fv(statedField);
  if (stated == null) return;   // nothing stated, nothing to compare: the size itself comes from the lines elsewhere
  const own = linesOf(offer, category);
  const rule = { id: `arith.${code}`, formula, parameters: { tolerance: tol } };
  const t = sys.totals[category === "panel" ? "dcKwp" : "acKw"];
  if (!own.length || t.value == null || t.incomplete.length) {
    out.push(record({
      dimension: "document", id, code: `arith_${code}_incomplete`, status: "incomplete", outcome: "attention", rule,
      inputs: [field(statedName, statedField, unit)].filter(Boolean),
      missing: [missing(own.length ? `${category}_ratings` : `${category}_lines`, "proposal", "q_itemised")], questions: [{ code: "q_itemised" }],
    }));
    return;
  }
  const ok = close(t.value, stated, tol);
  const inputs = [field(statedName, statedField, unit), ...own.flatMap((l) => [field(`${category} quantity (${l.id})`, l.quantity), field(`${category} rating (${l.id})`, l.unitRating, l.ratingUnit)])].filter(Boolean);
  out.push(record({
    dimension: "document", id, code: ok ? `arith_${code}_ok` : `arith_${code}_off`, status: ok ? "validated" : "incompatible", outcome: ok ? "ok" : "attention", inputs, rule,
    result: { linesValue: round(t.value, 3), statedValue: stated, unit, values: ok ? undefined : [round(t.value, 3), stated] },
    questions: ok ? [] : [{ code: `q_arith_${code}`, params: { lines: round(t.value, 3), stated } }],
  }));
}
