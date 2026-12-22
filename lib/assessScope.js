// lib/assessScope.js — what the proposal says it includes, names, promises and charges, against the things a proposal should state.
//
// These records say what the DOCUMENT states, not whether it is true: status "stated" at best. They find gaps, and each gap is a
// question for the installer. The price is never judged: there is no sourced price list, so the price record is "incomplete" and shows
// only the plain ratios (price per kWp, how the price splits), never a market comparison.
import { record, input, note, missing } from "@voltmira/engine/evidence";
import { SCOPE_ITEMS } from "./offerModel.js";
import { field, fv, linesOf, round, gradeOf } from "./assessCommon.js";

/** The scope items whose absence matters most (protection, earthing, the grid application, commissioning and handover papers). */
export const ESSENTIAL_SCOPE = ["dc_protection", "ac_protection", "earthing", "grid_application", "commissioning", "documents"];
const ASK = { dc_protection: "q_protections", ac_protection: "q_protections", earthing: "q_earthing", grid_application: "q_grid_application", commissioning: "q_commissioning", documents: "q_documents", monitoring: "q_monitoring", meter: "q_meter", permits: "q_permits", maintenance: "q_maintenance", mounting: "q_mounting", cabling: "q_cabling" };

export const scopeGrade = (e) => {
  const s = e.source || {};
  if (e.status === "not_stated") return "proposal";            // the document does not say: that is a fact about the document
  if (s.kind === "user") return "user_entered";
  if (s.kind === "proposal" && s.check === "verified") return "proposal";
  return s.kind === "scan" ? "proposal" : "user_entered";
};

export function assessScope(ctx) {
  const { offer, sys } = ctx;
  const out = [];

  // ---- scope of work
  {
    const entries = SCOPE_ITEMS.map((k) => [k, (offer.scope && offer.scope[k]) || { status: "not_stated", source: {} }]);
    const by = (st) => entries.filter(([, e]) => e.status === st).map(([k]) => k);
    const included = by("included"), excluded = by("excluded"), notStated = by("not_stated");
    const gaps = [...excluded, ...notStated].filter((k) => ESSENTIAL_SCOPE.includes(k));
    const asks = [...new Set([...excluded, ...notStated].map((k) => ASK[k]).filter(Boolean))];
    // for the completeness table (lib/offerVerdicts.js): which document stated each item, the items two documents disagree on, and the
    // documents of the check (what they are, never what they contain), so "not in this quote" and "not shown in any document" can be told apart
    const docOf = Object.fromEntries(entries.filter(([, e]) => e.status !== "not_stated" && e.source && e.source.doc).map(([k, e]) => [k, e.source.doc]));
    const conflicting = entries.filter(([, e]) => Array.isArray(e.conflict) && e.conflict.length).map(([k]) => k);
    const documents = (offer.documents || []).map((d) => ({ id: d.id, role: d.role }));
    // An offer typed in by hand (no document, nothing said about the work) was never asked about its scope: the items are not "left out",
    // they are unknown, and each is a question to ask (2026-12-22: three typed numbers came back as "leaves out 6 important items").
    const unasked = offer.origin === "manual" && !(offer.documents && offer.documents.length) && !included.length && !excluded.length;
    out.push(record({
      dimension: "evidence", id: "evidence.scope", code: unasked ? "scope_unasked" : gaps.length ? "scope_gaps" : "scope_ok",
      status: unasked ? "incomplete" : "stated", outcome: gaps.length ? "attention" : "ok",
      inputs: entries.map(([k, e]) => input(`scope: ${k}`, e.status, "", scopeGrade(e), e.source && e.source.quote ? { page: e.source.page ?? null, quote: e.source.quote } : {})),
      rule: { id: "scope.checklist", formula: "each usual item of a proposal against what the proposal states", parameters: { essential: ESSENTIAL_SCOPE } },
      result: { included, excluded, notStated, essentialGaps: gaps, docOf, conflicting, documents, unasked },
      ...(unasked ? { missing: [missing("scope_of_work", "proposal", asks[0] || "q_scope")] } : {}),
      questions: asks.map((code) => ({ code })),
    }));
  }

  // ---- equipment named
  {
    const cats = ["panel", "inverter", "battery"];
    const lines = cats.flatMap((c) => linesOf(offer, c));
    const rule = { id: "scope.equipment", formula: "each panel, inverter and battery line names its make and model" };
    if (!lines.length) {
      out.push(record({ dimension: "evidence", id: "evidence.equipment", code: "equipment_no_lines", status: "incomplete", outcome: "attention", rule, missing: [missing("equipment_lines", "proposal", "q_equipment")], questions: [{ code: "q_equipment" }] }));
    } else {
      const unnamed = lines.filter((l) => !l.maker || !l.model);
      const names = lines.map((l) => ({ line: l.id, category: l.category, maker: l.maker || null, model: l.model || null }));
      const hasPanel = linesOf(offer, "panel").length > 0, hasInv = linesOf(offer, "inverter").length > 0;
      out.push(record({
        dimension: "evidence", id: "evidence.equipment", code: unnamed.length || !hasPanel || !hasInv ? "equipment_unnamed" : "equipment_named", status: "stated", outcome: unnamed.length || !hasPanel || !hasInv ? "attention" : "ok",
        inputs: lines.map((l) => input(`${l.category} make and model (${l.id})`, [l.maker, l.model].filter(Boolean).join(" ") || null, "", gradeOf(l.quantity), { page: l.page, quote: l.quote })),
        rule, result: { lines: names, unnamed: unnamed.map((l) => l.id), hasPanel, hasInverter: hasInv },
        questions: unnamed.length || !hasPanel || !hasInv ? [{ code: "q_equipment" }, { code: "q_datasheets" }] : [{ code: "q_datasheets" }],
      }));
    }
  }

  // ---- warranties, validity, delivery, payment
  {
    const t = offer.terms || {};
    const fields = [["panel product warranty", t.warrantyPanelProductYears, "years"], ["panel performance warranty", t.warrantyPanelPerformanceYears, "years"], ["inverter warranty", t.warrantyInverterYears, "years"], ["battery warranty", t.warrantyBatteryYears, "years"], ["workmanship warranty", t.workmanshipYears, "years"], ["offer validity", t.validityDays, "days"], ["delivery time", t.deliveryWeeks, "weeks"]];
    const pay = (t.payment || []).filter((p) => Number.isFinite(p.pct));
    const paySum = pay.reduce((a, p) => a + p.pct, 0);
    const hasPanel = linesOf(offer, "panel").length > 0, hasInv = linesOf(offer, "inverter").length > 0;
    const hasBat = sys.battery.present;
    const lacks = [];
    if (hasPanel && fv(t.warrantyPanelProductYears) == null) lacks.push("warranty_panel");
    if (hasInv && fv(t.warrantyInverterYears) == null) lacks.push("warranty_inverter");
    if (hasBat && fv(t.warrantyBatteryYears) == null) lacks.push("warranty_battery");
    if (fv(t.validityDays) == null) lacks.push("validity");
    if (!pay.length) lacks.push("payment");
    const paySumOff = pay.length > 0 && Math.abs(paySum - 100) > 0.5;
    const inputs = [...fields.map(([n, f, u]) => field(n, f, u)).filter(Boolean), ...pay.map((p, i) => input(`payment step ${i + 1}`, p.pct, "%", p.source && p.source.kind === "user" ? "user_entered" : p.source && p.source.check === "verified" ? "proposal" : "user_entered", { quote: (p.source && p.source.quote) || "" }))];
    const asks = [];
    if (lacks.some((x) => x.startsWith("warranty"))) asks.push("q_warranty");
    if (!pay.length || paySumOff) asks.push("q_payment");
    if (lacks.includes("validity")) asks.push("q_validity");
    out.push(record({
      dimension: "evidence", id: "evidence.terms", code: lacks.length || paySumOff ? "terms_gaps" : "terms_ok", status: "stated", outcome: lacks.length || paySumOff ? "attention" : "ok",
      inputs, rule: { id: "scope.terms", formula: "warranties of the equipment offered, validity, and a payment schedule adding up to 100 %", parameters: { paymentTolerancePct: 0.5 } },
      result: { missing: lacks, paymentSumPct: pay.length ? round(paySum, 1) : null, paymentSteps: pay.length, paymentOff: paySumOff, warranties: Object.fromEntries(fields.slice(0, 5).map(([n, f]) => [n, fv(f)])) },
      questions: [...new Set(asks)].map((code) => ({ code })),
    }));
  }

  // ---- the price: facts only, never a verdict
  {
    const lines = offer.lines || [];
    const priceInputs = sys.price.inputs.filter(Boolean);
    const total = sys.price.value;
    const byCat = {};
    for (const l of lines) if (!l.owned && fv(l.lineTotal) != null) byCat[l.category] = (byCat[l.category] || 0) + fv(l.lineTotal);
    // the price of each part per unit of what it is (panels per kWp, inverter per kW, battery per kWh): plain division, never a verdict
    const per = (cat, size) => (byCat[cat] != null && size ? round(byCat[cat] / size) : null);
    const perUnit = { panel: per("panel", sys.dc.value), inverter: per("inverter", sys.ac.value), battery: per("battery", sys.battery.nominalKwh) };
    out.push(record({
      dimension: "price", id: "price.reference", code: "price_no_reference", status: "incomplete", outcome: "attention",
      inputs: [...priceInputs, ...sys.dc.inputs.filter(Boolean)],
      rule: { id: "price.facts", formula: "price per kWp = total price / DC capacity; share of the price by kind of line" },
      result: { total: total != null ? round(total) : null, currency: sys.currency, dcKwp: sys.dc.value != null ? round(sys.dc.value, 2) : null, perKwp: total != null && sys.dc.value ? round(total / sys.dc.value) : null, byCategory: Object.fromEntries(Object.entries(byCat).map(([k, v]) => [k, round(v)])), perUnit, vat: sys.vat },
      missing: [missing("price_reference", "market_data", "q_price_basis")], questions: [{ code: "q_price_basis" }],
      limitations: [note("no_sourced_prices")],
    }));
  }
  return out;
}
