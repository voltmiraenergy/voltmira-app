// lib/offerLabel.js — "Eticheta ofertei", the offer label: the same short set of facts for every solar offer, the way a nutrition label works.
//
// Why a label. California requires a standardized one-page disclosure on the front of every residential solar contract (CSLB, AB 1070);
// research on consumer labels (CMU CyLab's broadband labels) finds a short summary with the detail one step behind it is what people use
// to compare; and studies of test results shown to patients (Zikmund-Fisher and colleagues) find a number line with a reference range is
// understood better than a table. So: the same rows for every offer, the promises drawn on a number line against the range the check
// computed, and the full sheet one click below.
//
// It is built ONLY from the assessment's own records (never from what a browser says about the offer), so the same label can be drawn on
// the page, in the signed PDF, on the homepage and in My VoltMira, and it never says more than the engine found. Codes and numbers only;
// the words come from the page's dictionary. Nothing here ranks an offer or gives it a score.
import { headlineOf, splitQuestions } from "./offerHeadline.js";
import { yearsWord, daysWord } from "./plural.js";

const num = (v) => (v == null || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));
const stateOf = (r) => (r.status === "incomplete" ? "incomplete" : r.outcome);

/** The label's facts, from an assessment (lib/assessOffer.js). */
export function labelOf(a) {
  const recs = (a && a.records) || [];
  const rec = (id) => recs.find((r) => r.id === id) || null;
  const real = (r) => !!r && r.status !== "incomplete";
  const sys = a.system || {};
  const prod = rec("energy.production"), val = rec("fin.value"), claim = rec("fin.claim"), pay = rec("fin.payback");
  const price = rec("price.reference"), out = rec("outage.behaviour"), terms = rec("evidence.terms"), adv = rec("terms.advance");
  const valid = rec("terms.validity"), scope = rec("evidence.scope"), inst = rec("evidence.installer");
  const w = (terms && terms.result && terms.result.warranties) || {};
  const h = headlineOf(a);
  const qs = splitQuestions(a);
  const yrs = pay && pay.result && pay.result.years;
  return {
    headline: h.code, problems: h.problems,
    installer: (inst && inst.result && inst.result.name) || null,
    currency: a.currency || null,
    price: num(sys.price), perKwp: price && price.result ? num(price.result.perKwp) : null,
    dcKwp: num(sys.dcKwp), acKw: num(sys.acKw), batteryKwh: sys.battery ? num(sys.battery.usableKwh ?? sys.battery.nominalKwh) : null,
    // the promises against what the check computed: the range is the check's own (sun data for the roof; the value and payback scenarios)
    production: {
      claim: prod && prod.result ? num(prod.result.claimedKwh) : null,
      lo: real(prod) && Array.isArray(prod.result.range) ? num(prod.result.range[0]) : null,
      hi: real(prod) && Array.isArray(prod.result.range) ? num(prod.result.range[1]) : null,
      mid: real(prod) ? num(prod.result.expectedKwh) : null,
    },
    saving: {
      claim: claim && claim.result ? num(claim.result.claimedSavings) : null,
      lo: real(val) && val.result.scenarios ? num(val.result.scenarios.worst && val.result.scenarios.worst.total) : null,
      hi: real(val) && val.result.scenarios ? num(val.result.scenarios.best && val.result.scenarios.best.total) : null,
      mid: real(val) && val.result.scenarios ? num(val.result.scenarios.central && val.result.scenarios.central.total) : null,
    },
    // a payback: the best case is the low end; a worst case beyond the horizon leaves the range open to the right
    payback: {
      claim: pay && pay.result ? num(pay.result.claimedYears) : null,
      lo: real(pay) && yrs ? num(yrs.best) : null,
      hi: real(pay) && yrs ? num(yrs.worst) : null,
      mid: real(pay) && yrs ? num(yrs.central) : null,
      open: real(pay) && yrs ? yrs.best != null && yrs.worst == null : false,
      horizon: pay && pay.result ? num(pay.result.horizon) || 25 : 25,
    },
    outage: out ? { code: out.code, state: stateOf(out) } : null,
    warranty: { panel: num(w["panel product warranty"]), performance: num(w["panel performance warranty"]), inverter: num(w["inverter warranty"]), battery: num(w["battery warranty"]), work: num(w["workmanship warranty"]) },
    advancePct: adv && adv.result ? num(adv.result.firstPct) : null, advanceState: adv ? stateOf(adv) : null,
    validityDays: valid && valid.result ? num(valid.result.days) : null, validityState: valid ? stateOf(valid) : null,
    scopeGaps: scope && scope.result && Array.isArray(scope.result.essentialGaps) ? scope.result.essentialGaps.slice() : [],
    scope: scope && scope.result ? { included: scope.result.included || [], excluded: scope.result.excluded || [], notStated: scope.result.notStated || [] } : null,
    questions: qs.primary.length, questionsAll: (a.questions || []).filter((q) => (q.from || []).length).length,
  };
}

/**
 * Where to draw a range and a promise on one number line, in percent of its width. The scale holds the range, its middle and the promise,
 * with a margin on each side. `relation` says where the promise sits: "in", "above" or "below" the range; null when either is missing.
 * @param {{ lo:number|null, hi:number|null, mid?:number|null, claim?:number|null, open?:boolean }} r
 */
export function rangeGeometry({ lo = null, hi = null, mid = null, claim = null, open = false }) {
  const vals = [lo, hi, mid, claim].filter((v) => v != null && Number.isFinite(v));
  if (!vals.length) return null;
  const min = Math.min(...vals), max = Math.max(...vals);
  const span = max - min || Math.abs(max) * 0.4 || 1;
  const s0 = Math.max(0, min - span * 0.22), s1 = max + span * (open ? 0.5 : 0.22);
  const pos = (v) => Math.round(Math.min(100, Math.max(0, ((v - s0) / (s1 - s0)) * 100)) * 10) / 10;
  const band = lo != null && (hi != null || open) ? { left: pos(lo), width: Math.max(1.5, (open ? 100 : pos(hi)) - pos(lo)), open: !!open && hi == null } : null;
  const rel = claim == null || lo == null ? null : claim < lo ? "below" : hi != null && claim > hi ? "above" : "in";
  return { band, mid: mid != null ? pos(mid) : null, claim: claim != null ? pos(claim) : null, lo: lo != null ? pos(lo) : null, hi: hi != null ? pos(hi) : null, relation: rel };
}

/** A payback is a concern when it is faster than our scenarios; one that is slower is a cautious promise, worded as such. */
const PAYBACK = { concern: "below", words: { above: "lb_rel_slower", below: "lb_rel_faster" } };

/**
 * The label as a small tree of nodes { t: tag, c: class, x: text, s: style, a: attributes, k: children }, drawn by app/_verify/label.js on
 * the page (as DOM, text only) and by lib/offerLabelHtml.js in the PDF and on the homepage (as escaped HTML). One drawing, three places.
 * @param {object} m          labelOf(...)
 * @param {{ t: Function, n0: Function, n1: Function, lang?: string, date?: string, example?: boolean, mini?: boolean }} o
 */
export function labelTree(m, { t, n0, n1, lang = "en", date = null, example = false, mini = false }) {
  const cur = m.currency || "";
  // years agree with their number (4,9 года, 20 de ani); kWh is the language's own unit (кВт·ч)
  const years = (v) => yearsWord(v, t, lang);
  const kwh = t("un_kwh");
  const none = t("lb_none");
  const val = (v, unit, f = n0) => (v == null ? none : `${f(v)}${unit ? " " + unit : ""}`);
  const row = (k, v, c = "") => ({ t: "div", c: "lb-row" + (c ? " " + c : ""), k: [{ t: "span", c: "lb-k", x: k }, { t: "span", c: "lb-v", x: v }] });
  const rule = (c) => ({ t: "div", c: "lb-rule " + c });

  // a promise on its number line, the range the check computed, and a sentence saying the same in words. Only one side of a range is a concern:
  // more production or saving than the sun data supports, or a payback faster than our scenarios. A promise on the other side is cautious, so
  // it is drawn in plain ink and worded as what it is (a slower payback), never in the warning colour.
  const range = (key, r, unitOf, f, rangeKey, { concern = "above", words = {} } = {}) => {
    // a unit is a word, or a function of the number it follows (years); a range takes the unit of its last number
    const u = (v) => (typeof unitOf === "function" ? unitOf(v) : unitOf);
    const unit = u(r.hi != null ? r.hi : r.lo);
    const g = rangeGeometry(r);
    const claimText = r.claim == null ? t("lb_claim_none") : t("lb_claim", { v: `${f(r.claim)} ${u(r.claim)}`.trim() });
    const rel = g && g.relation;
    const tone = !rel ? "none" : rel === "in" ? "in" : rel === concern ? "warn" : "safe";
    const relWord = rel ? t(words[rel] || "lb_rel_" + rel) : "";
    const head = { t: "div", c: "lb-row lb-rh", k: [{ t: "span", c: "lb-k", x: t(key) }, { t: "span", c: "lb-v", k: [{ t: "span", x: claimText }, ...(relWord ? [{ t: "span", c: "lb-rel lb-rel-" + tone, x: relWord }] : [])] }] };
    const lo = r.lo != null ? `${f(r.lo)}` : null, hi = r.hi != null ? `${f(r.hi)}` : r.open ? t("as_beyond_horizon", { years: r.horizon }) : null;
    const note = r.open && lo != null ? t("lb_rng_open", { lo, unit: u(r.lo), h: n0(r.horizon) }) : lo != null && hi != null ? t(rangeKey, { lo, hi, unit }) : t("lb_rng_none");
    const kids = [head];
    if (g && (g.band || g.claim != null)) {
      const track = [];
      if (g.band) track.push({ t: "span", c: "rb-band" + (g.band.open ? " rb-open" : ""), s: { left: g.band.left + "%", width: g.band.width + "%" } });
      if (g.mid != null && g.band) track.push({ t: "span", c: "rb-mid", s: { left: g.mid + "%" } });
      if (g.claim != null) track.push({ t: "span", c: "rb-claim rb-" + tone + (g.claim > 82 ? " rb-flip" : g.claim < 12 ? " rb-start" : ""), s: { left: g.claim + "%" }, k: [{ t: "span", c: "rb-tag", x: t("lb_offer") }] });
      const ticks = [];
      if (g.band && g.lo != null) ticks.push({ t: "span", c: "rb-t rb-t-lo", s: { left: g.lo + "%" }, x: lo });
      if (g.band && g.hi != null) ticks.push({ t: "span", c: "rb-t rb-t-hi", s: { left: g.hi + "%" }, x: hi });
      kids.push({ t: "div", c: "rb", a: { "aria-hidden": "true" }, k: [{ t: "div", c: "rb-track", k: track }, { t: "div", c: "rb-ticks", k: ticks }] });
    }
    kids.push({ t: "p", c: "lb-note", x: note });
    return { t: "div", c: "lb-range", k: kids };
  };

  const sysParts = [m.dcKwp != null ? t("lb_sys_pv", { v: n1(m.dcKwp) }) : null, m.acKw != null ? t("lb_sys_inv", { v: n1(m.acKw) }) : null, m.batteryKwh != null ? t("lb_sys_bat", { v: n1(m.batteryKwh) }) : t("lb_sys_nobat")].filter(Boolean).join(", ");
  const wy = (v) => (v == null ? "?" : `${n0(v)} ${years(v)}`);
  const warranties = [m.warranty.panel, m.warranty.inverter, m.warranty.work].every((v) => v == null) ? t("lb_w_none") : t("lb_w", { p: wy(m.warranty.panel), i: wy(m.warranty.inverter), w: wy(m.warranty.work) });
  const gaps = m.scopeGaps.length ? t("lb_gaps", { n: n0(m.scopeGaps.length), items: m.scopeGaps.map((k) => t("sc_" + k)).join(", ") }) : t("lb_gaps_none");

  // the short version, for a teaser card: who, the price, the two promises that matter most on their number lines, and the questions
  if (mini) {
    return {
      t: "div", c: "lb lb-mini" + (example ? " lb-example" : ""), a: { role: "figure", "aria-label": t("lb_title") },
      k: [
        { t: "div", c: "lb-head", k: [{ t: "p", c: "lb-title", x: t("lb_title") }, { t: "p", c: "lb-sub", x: m.installer ? t("lb_by", { name: m.installer }) : t("lb_by_none") }] },
        rule("lb-rule-xl"),
        row(t("lb_price"), val(m.price, cur), "lb-big"),
        rule("lb-rule-s"),
        range("lb_prod", m.production, kwh, n0, "lb_rng_prod"),
        range("lb_payback", m.payback, years, n1, "lb_rng_years", PAYBACK),
        row(t("lb_questions"), t("cp_q_total", { n: n0(m.questions), all: n0(m.questionsAll) })),
        ...(example ? [{ t: "p", c: "lb-foot", x: t("lb_foot_example") }] : []),
      ],
    };
  }
  return {
    t: "div", c: "lb" + (example ? " lb-example" : ""), a: { role: "figure", "aria-label": t("lb_title") },
    k: [
      { t: "div", c: "lb-head", k: [
        { t: "p", c: "lb-title", x: t("lb_title") },
        { t: "p", c: "lb-sub", x: m.installer ? t("lb_by", { name: m.installer }) : t("lb_by_none") },
        ...(date ? [{ t: "p", c: "lb-date", x: t("lb_date", { date }) }] : []),
      ] },
      rule("lb-rule-xl"),
      row(t("lb_price"), val(m.price, cur), "lb-big"),
      row(t("lb_perkwp"), val(m.perKwp, cur)),
      rule("lb-rule-s"),
      row(t("lb_system"), sysParts || none),
      rule("lb-rule-l"),
      range("lb_prod", m.production, kwh, n0, "lb_rng_prod"),
      range("lb_save", m.saving, cur, n0, "lb_rng_money"),
      range("lb_payback", m.payback, years, n1, "lb_rng_years", PAYBACK),
      rule("lb-rule-l"),
      row(t("lb_outage"), m.outage ? t("cp_out_" + m.outage.code) : none),
      row(t("lb_warranty"), warranties),
      row(t("lb_advance"), m.advancePct == null ? t("lb_advance_none") : t("lb_advance_v", { pct: n0(m.advancePct) }), m.advanceState === "attention" ? "lb-flag" : ""),
      row(t("lb_validity"), m.validityDays == null ? t("lb_validity_none") : `${n0(m.validityDays)} ${daysWord(m.validityDays, t, lang)}`, m.validityState === "attention" ? "lb-flag" : ""),
      rule("lb-rule-l"),
      row(t("lb_missing"), gaps, m.scopeGaps.length ? "lb-flag" : ""),
      row(t("lb_questions"), t("cp_q_total", { n: n0(m.questions), all: n0(m.questionsAll) })),
      rule("lb-rule-s"),
      { t: "p", c: "lb-foot", x: example ? t("lb_foot_example") : t("lb_foot") },
    ],
  };
}

/** The key under a label: the three marks of a number line, drawn the same way, with what each one means. */
export function labelKeyTree(t) {
  const item = (cls, key) => ({ t: "div", c: "lb-key-i", k: [{ t: "span", c: "lk " + cls, a: { "aria-hidden": "true" } }, { t: "span", x: t(key) }] });
  return { t: "div", c: "lb-keybox", k: [{ t: "p", c: "lb-key-h", x: t("lb_key_h") }, item("lk-band", "lb_key_band"), item("lk-mid", "lb_key_mid"), item("lk-claim", "lb_key_claim")] };
}
