// app/_verify/facts.js — an evidence record in words. Pure: no DOM, so a test can word every record in every language.
//
// The assessment returns CODES and numbers (lib/assessOffer.js); the page's strings (#jsStrings) hold one sentence per code with
// {placeholders}; this fills them. `t(key, params)` is the page's string lookup (it returns the key itself when a string is missing, so
// a test can see the gap). Numbers are formatted for the page's language. Nothing here judges anything.
import { missingKey, inputKey, UNIT_KEYS } from "../../lib/assessCodes.js";
import { countWord } from "../../lib/plural.js";

const PCT = (x) => (x == null ? null : x * 100);

/** Number formatters for a language: whole numbers, one decimal, two decimals. */
export function formats(lang) {
  const mk = (d) => new Intl.NumberFormat(lang || "en", { maximumFractionDigits: d });
  const f0 = mk(0), f1 = mk(1), f2 = mk(2);
  const ok = (v) => v != null && v !== "" && Number.isFinite(Number(v));
  return { n0: (v) => (ok(v) ? f0.format(Number(v)) : "?"), n1: (v) => (ok(v) ? f1.format(Number(v)) : "?"), n2: (v) => (ok(v) ? f2.format(Number(v)) : "?") };
}

const cur = (rec, ctx) => ctx.currency || String(((rec.result || {}).unit || "").split("/")[0]) || "";

/** The placeholders a finding's sentence may use, from the record's own result. */
export function factsOf(rec, ctx) {
  const { n0, n1, n2 } = formats(ctx.lang);
  const r = rec.result || {};
  const c = cur(rec, ctx);
  const years = (v) => (v == null ? ctx.t("as_beyond_horizon", { years: r.horizon || 25 }) : n1(v));
  const f = { cur: c };
  switch (rec.id) {
    case "doc.arith.lines": Object.assign(f, { checked: n0(r.checked), off: n0((r.checked || 0) - (r.consistent || 0)), expected: n2(r.values && r.values[0]), stated: n2(r.values && r.values[1]) }); break;
    case "doc.arith.total": Object.assign(f, { linesTotal: n2(r.linesTotal), statedTotal: n2(r.statedTotal), differencePct: n1(r.differencePct) }); break;
    case "doc.arith.dc": case "doc.arith.ac": Object.assign(f, { linesValue: n2(r.linesValue), statedValue: n2(r.statedValue) }); break;
    case "doc.arith.battery": Object.assign(f, { linesKwh: n2(r.linesKwh), stated: n2(r.nominalKwh ?? r.usableKwh) }); break;
    case "evidence.scope": Object.assign(f, { n: n0((r.essentialGaps || []).length), items: (r.essentialGaps || []).map((k) => ctx.t("sc_" + k)).join(", ") }); break;
    case "evidence.terms": Object.assign(f, { items: [...(r.missing || []).map((k) => ctx.t("tg_" + k)), ...(r.paymentOff ? [ctx.t("tg_payment_off", { sum: n1(r.paymentSumPct) })] : [])].join(", ") }); break;
    case "price.reference": Object.assign(f, { total: n2(r.total), currency: r.currency || "", perKwp: n0(r.perKwp) }); break;
    case "terms.advance": Object.assign(f, { pct: n0(r.firstPct), threshold: n0(r.thresholdPct) }); break;
    case "terms.validity": Object.assign(f, { days: n0(r.days), threshold: n0(r.thresholdDays) }); break;
    case "evidence.installer": Object.assign(f, { name: r.name || ctx.t("none") }); break;
    case "energy.production": Object.assign(f, { expectedKwh: n0(r.expectedKwh), low: n0(r.range && r.range[0]), high: n0(r.range && r.range[1]), claimedKwh: n0(r.claimedKwh) }); break;
    case "energy.sizing": Object.assign(f, { coveragePct: n0(r.coveragePct), useKwh: n0(r.useKwh) }); break;
    case "energy.dcac": Object.assign(f, { ratio: n2(r.ratio) }); break;
    case "energy.clipping": Object.assign(f, { lossPct: n1(r.lossPct) }); break;
    case "fin.register": Object.assign(f, { operator: ctx.t("op_" + r.operator), version: n0(r.version) }); break;
    case "fin.flows": { const s = (r.scenarios && r.scenarios.central) || {}; Object.assign(f, { productionKwh: n0(s.productionKwh), directKwh: n0(s.directKwh), batteryKwh: n0(s.batteryKwh), exportKwh: n0(s.exportKwh), importKwh: n0(s.importKwh) }); break; }
    case "fin.value": { const s = r.scenarios || {}; Object.assign(f, { low: n0(s.worst && s.worst.total), high: n0(s.best && s.best.total), central: n0(s.central && s.central.total) }); break; }
    case "fin.payback": Object.assign(f, { best: years(r.years && r.years.best), worst: years(r.years && r.years.worst), central: years(r.years && r.years.central), claimed: n1(r.claimedYears) }); break;
    case "fin.claim": Object.assign(f, { savings: n0(r.claimedSavings), perKwh: n2(r.perKwhProduced), low: n0(r.valueRange && r.valueRange[0]), high: n0(r.valueRange && r.valueRange[1]), retail: n2(r.retailPerKwh) }); break;
    case "fin.ceiling": Object.assign(f, { savings: n0(r.claimedSavings), productionKwh: n0(r.productionKwh), ceilingPerKwh: n2(r.ceilingPerKwh), ceilingValue: n0(r.ceilingValue) }); break;
    case "fin.stated_tariff": Object.assign(f, { statedPerKwh: n2(r.statedPerKwh), referencePerKwh: n2(r.referencePerKwh), ceilingPerKwh: n2(r.ceilingPerKwh) }); break;
    case "fin.stated_selfshare": Object.assign(f, { statedPct: n0(r.statedPct), lowPct: n0(r.scenarioPct && r.scenarioPct[0]), highPct: n0(r.scenarioPct && r.scenarioPct[1]), physicalPct: n0(r.physicalPct) }); break;
    case "fin.battery": {
      const e = (r.energy && r.energy.central) || {}, a = r.addedValuePerYear || {}, sp = r.simplePaybackYears || null, one = r.singleRate && r.singleRate.simplePaybackYears;
      Object.assign(f, { addedLow: n0(a.worst), addedHigh: n0(a.best), kwh: n0(e.onSiteExtraKwh), loss: n0(e.lossKwh), price: r.batteryPrice == null ? "?" : n0(r.batteryPrice), payback: sp ? years(sp.central) : "?", warranty: n0(r.warrantyYears), single: one ? years(one.central) : "?" });
      break;
    }
    case "tech.string.layout_count": Object.assign(f, { layoutModules: n0(r.layoutModules), offeredPanels: n0(r.offeredPanels) }); break;
    case "tech.string.search": {
      const L = r.lengths || [];
      Object.assign(f, {
        panels: n0(r.panels), example: layoutText((r.layouts || [])[0], ctx),
        why: L.length ? ctx.t("ls_range", { lo: n0(L[0]), hi: n0(L[L.length - 1]) }) : ctx.t("ls_none"),
      });
      break;
    }
    case "tech.mppt_count": Object.assign(f, { used: n0(r.used), count: n0(r.count) }); break;
    case "tech.ac": Object.assign(f, { amps: n1(r.makerMaxA ?? r.computedA), phaseText: ctx.t(r.phases === 1 ? "ph_1" : "ph_3") }); break;
    case "tech.protection": {
      const part = (k, why) => `${ctx.t("sc_" + k)} (${ctx.t(why)})`;
      Object.assign(f, { list: [...(r.notShown || []).map((k) => part(k, "pr_not_shown")), ...(r.excluded || []).map((k) => part(k, "pr_excluded"))].join("; ") });
      break;
    }
    case "tech.battery_link": Object.assign(f, { battery: r.battery || "", inverter: r.inverter || "" }); break;
    default: break;
  }
  return f;
}

/** One wiring of the panels in words: "input 1: 2 strings of 10; input 2: 1 string of 8". */
export function layoutText(layout, ctx) {
  if (!Array.isArray(layout) || !layout.length) return "";
  const { n0 } = formats(ctx.lang);
  return layout.map((x) => ctx.t("fg_layout_part", { input: n0(x.input), strings: x.strings, n: n0(x.n) })).join("; ");
}

const stringCheck = /^string_(voc_cold|vmp_hot|vmp_cold|isc|imp|dc_power)_(ok|attention|problem|incomplete)$/;

/** A string check's figure beyond its limit (over a maximum, under a minimum), from its own result. */
function crossed(id, r) {
  const d = r.atDesign;
  if (id === "voc_cold" || id === "vmp_cold") return !!d && d.volts > r.limitV;
  if (id === "vmp_hot") return !!d && d.volts < r.limitV;
  if (id === "isc" || id === "imp") return r.totalA > r.limitA;
  if (id === "dc_power") return r.arrayKw > r.limitKw;
  return false;
}

/** The one-sentence finding for a record. A question about a figure that is beyond its limit says so, and why it is only a question. */
export function sentenceOf(rec, ctx) {
  const m = stringCheck.exec(rec.code);
  if (m && m[2] === "attention" && crossed(m[1], rec.result || {})) return ctx.t("rt_" + m[1]) + ": " + ctx.t(m[1] === "imp" ? "rr_imp_over" : "rr_crossed");
  if (m) return ctx.t("rt_" + m[1]) + ": " + ctx.t("rr_" + m[2]);
  return ctx.t("rc_" + rec.code, factsOf(rec, ctx));
}

/** An assumption or a limitation, in words, with its numbers (shares as percentages). */
export function noteText(n, ctx) {
  const { n0, n1 } = formats(ctx.lang);
  const p = n.params || {};
  const share = n.code === "as_direct_share", band = n.code === "as_planning_band";
  return ctx.t("nt_" + n.code, {
    low: share ? n0(PCT(p.low)) : band ? n1(p.low) : p.low, mid: share ? n0(PCT(p.mid)) : p.mid, high: share ? n0(PCT(p.high)) : band ? n1(p.high) : p.high,
    kind: p.kind ? ctx.t("kind_" + p.kind) : undefined,
    angle: p.angle, aspect: p.aspect, pct: p.pct != null ? n0(p.pct) : undefined, lossPct: p.lossPct != null ? n0(p.lossPct) : undefined, currency: p.currency,
    margin: p.margin != null ? n0(p.margin) : undefined,
  });
}

/** A question for the installer, with its numbers. */
export function questionText(q, ctx) {
  const { n0, n1, n2 } = formats(ctx.lang);
  const p = q.params || {};
  return ctx.t("qs_" + q.code, {
    lines: typeof p.lines === "number" ? n2(p.lines) : p.lines, total: p.total != null ? n2(p.total) : undefined, stated: p.stated != null ? n2(p.stated) : undefined, claimed: p.claimed != null ? n1(p.claimed) : undefined,
    low: p.low != null ? n0(p.low) : undefined, high: p.high != null ? n0(p.high) : undefined, coveragePct: p.coveragePct != null ? n0(p.coveragePct) : undefined, ratio: p.ratio != null ? n2(p.ratio) : undefined,
    best: p.best != null ? n1(p.best) : undefined, savings: p.savings != null ? n0(p.savings) : undefined, pct: p.pct != null ? n0(p.pct) : undefined, sharePct: p.sharePct != null ? n0(p.sharePct) : undefined, reference: p.reference != null ? n2(p.reference) : undefined,
  });
}

/** What is missing, and who can supply it. */
export function missingText(m, ctx) {
  return ctx.t(missingKey(m.item)) + " (" + ctx.t("mw_" + m.where) + ")";
}

const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : s);

/** The name of an input, in words: the wording of its code, with the line or the category it belongs to. */
export function inputLabel(name, ctx) {
  const k = inputKey(name);
  if (!k) return String(name);
  if (k.scope) return ctx.t("sc_" + k.scope);
  if (k.param) return cap(ctx.t(k.param));
  const base = ctx.t(k.key, k.n ? { n: k.n } : {});
  return k.line ? (k.category ? ctx.t("cat_" + k.category) + ": " : "") + base + " (" + k.line + ")" : base;
}

/** A unit in words: the table's wording, or a currency code per kWh, or the unit as it is (a currency code, %). */
export function unitText(unit, ctx, value = null) {
  if (!unit) return "";
  if ((unit === "years" || unit === "days") && value != null) return countWord(unit, value, ctx.t, ctx.lang);
  if (UNIT_KEYS[unit]) return ctx.t(UNIT_KEYS[unit]);
  const per = /^([A-Z]{3})\/kWh$/.exec(unit);
  return per ? `${per[1]}/${ctx.t("un_kwh")}` : unit;
}

/** An input's value with its unit, as text: numbers formatted for the language, a pair as a range, a scope status in words. */
export function inputValue(i, ctx) {
  const { n2 } = formats(ctx.lang);
  const v = i.value;
  let text;
  if (typeof v === "number") text = n2(v);
  else if (Array.isArray(v) && v.length === 2) text = ctx.t("as_to", { a: n2(v[0]), b: n2(v[1]) });
  else if (v == null || v === "") text = ctx.t("none");
  else if (["included", "excluded", "not_stated"].includes(v)) text = ctx.t("ss_" + v);
  else if (["on_grid", "hybrid", "off_grid", "unknown"].includes(v)) text = ctx.t("tp_" + v);
  else if (v === "yes" || v === "no") text = ctx.t("yn_" + v);
  else text = String(v);
  // a range takes the unit of its last number
  const u = unitText(i.unit, ctx, typeof v === "number" ? v : Array.isArray(v) && v.length === 2 ? v[1] : null);
  return u ? `${text} ${u}` : text;
}
