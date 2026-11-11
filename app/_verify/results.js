// app/_verify/results.js: the assessment on the page. Five questions kept apart (never one score), each finding with its status in words,
// an evidence chain one click away (what it rests on and where each input came from, the rule, assumptions, limits, what is missing),
// what the check does not cover, and the questions to ask the installer. Everything from the assessment goes in with textContent.
import { el, clear } from "./dom.js";
import { sentenceOf, noteText, questionText, missingText, inputLabel, inputValue, formats } from "./facts.js";
import { ruleKey } from "../../lib/assessCodes.js";

export const GROUPS = [
  { id: "document", dims: ["document"] },
  { id: "energy", dims: ["energy"] },
  { id: "financial", dims: ["register", "financial"] },
  { id: "technical", dims: ["technical"] },
  { id: "evidence", dims: ["evidence", "price"] },
];
const CLS = { ok: "v-green", attention: "v-orange", problem: "v-red", incomplete: "v-gray", none: "v-gray" };
const RANK = { problem: 4, attention: 3, ok: 2, incomplete: 1, none: 0 };
/** What colour a finding takes: an incomplete one is gray whatever its outcome says. */
export const stateOf = (r) => (r.status === "incomplete" ? "incomplete" : r.outcome);
/** The state of a group: its worst real finding; gray only when everything in it is incomplete. */
export const groupState = (records) => (records.length ? records.map(stateOf).reduce((a, b) => (RANK[b] > RANK[a] ? b : a)) : "none");

const pill = (parent, state, t) => { const p = el("span", `pill ${CLS[state]}`, parent); el("i", "vm", p); p.append(t("as_st_" + state)); return p; };

function table(parent, head, rows, caption) {
  const wrap = el("div", "mini-wrap", parent);
  const tb = el("table", "mini", wrap);
  if (caption) el("caption", "", tb, caption);
  const hr = el("tr", "", el("thead", "", tb));
  head.forEach((h) => el("th", "", hr, h));
  const body = el("tbody", "", tb);
  for (const r of rows) { const tr = el("tr", "", body); r.forEach((c, i) => el(i ? "td" : "th", "", tr, c)); }
}
const dl = (parent, rows) => {
  const d = el("dl", "figs", parent);
  for (const [k, v] of rows) { const row = el("div", "", d); el("dt", "", row, k); el("dd", "", row, v); }
};

/** The numbers behind a finding: scenario tables for the money, the margins for the voltage checks. */
function figures(parent, rec, ctx) {
  const { t, lang } = ctx;
  const { n0, n1, n2 } = formats(lang);
  const r = rec.result || {};
  const cur = ctx.currency;
  const sc = ["worst", "central", "best"];
  const head = ["", ...sc.map((k) => t("sn_" + k))];
  const yrs = (v) => (v == null ? t("as_beyond_horizon", { years: r.horizon || 25 }) : n1(v));
  const per = (f) => sc.map((k) => f(r.scenarios[k]));
  const V = (v, unit) => `${n1(v)} ${unit}`;
  const to = (a, b) => t("as_to", { a, b });
  // an incomplete finding has no scenarios or margins to show, except the indicative one a voltage check may carry
  if (rec.status === "incomplete") {
    if (rec.id === "tech.string.vmp_hot" && r.indicativeMarginTempC) dl(parent, [[t("fg_indicative"), to(n1(r.indicativeMarginTempC[0]), n1(r.indicativeMarginTempC[1]))]]);
    return;
  }
  switch (rec.id) {
    case "fin.flows":
      table(parent, head, [
        [t("fg_prod"), ...per((s) => n0(s.productionKwh))], [t("fg_direct"), ...per((s) => n0(s.directKwh))], [t("fg_batt"), ...per((s) => n0(s.batteryKwh))],
        [t("fg_export"), ...per((s) => n0(s.exportKwh))], [t("fg_import"), ...per((s) => n0(s.importKwh))], [t("fg_loss"), ...per((s) => n0(s.batteryLossKwh))],
        [t("fg_share"), ...per((s) => n0(s.selfSharePct) + " %")],
      ], t("fg_unit_kwh"));
      break;
    case "fin.value":
      table(parent, head, [[t("fg_dir_value"), ...per((s) => n0(s.direct))], [t("fg_batt_value"), ...per((s) => n0(s.battery))], [t("fg_export_value"), ...per((s) => n0(s.export))], [t("fg_total"), ...per((s) => n0(s.total))]], `${cur} ${t("as_unit_year")}`);
      break;
    case "fin.payback": {
      table(parent, head, [[t("fg_payback"), ...sc.map((k) => yrs(r.years[k]))]]);
      // the parts of the payback, apart: the investment, what the first year earns and costs, and how the central case moves with each assumption
      const rows = [];
      if (r.price != null) rows.push([t("fg_invest"), `${n0(r.price)} ${cur}`]);
      if (r.firstYear) rows.push([t("fg_y1_avoided"), n0(r.firstYear.avoidedPurchases)], [t("fg_y1_surplus"), n0(r.firstYear.surplusMoney)], [t("fg_y1_upkeep"), n0(r.firstYear.upkeep)], [t("fg_y1_net"), n0(r.firstYear.net)]);
      if (r.exportSensitivity) rows.push([t("fg_sens_register"), yrs(r.exportSensitivity.register)], [t("fg_sens_half"), yrs(r.exportSensitivity.half)], [t("fg_sens_retail"), yrs(r.exportSensitivity.atRetail)]);
      if (r.noUpkeep !== undefined) rows.push([t("fg_sens_noupkeep"), yrs(r.noUpkeep)]);
      if (r.batteryReplacement) rows.push([t("fg_sens_replace", { year: n0(r.batteryReplacement.year), cost: n0(r.batteryReplacement.cost), cur }), yrs(r.batteryReplacement.payback)]);
      if (rows.length) dl(parent, rows);
      break;
    }
    case "fin.claim":
      if (r.valueRange) dl(parent, [[t("fg_claim_range"), `${to(n0(r.valueRange[0]), n0(r.valueRange[1]))} ${cur}`], [t("fg_claim_perkwh"), `${n2(r.perKwhProduced)} ${cur}`]]);
      break;
    case "fin.ceiling":
      dl(parent, [[t("fg_claim_ceiling"), `${n0(r.ceilingValue)} ${cur}`], [t("fg_claim_perkwh"), `${n2(r.perKwhProduced)} ${cur}`]]);
      break;
    case "fin.battery": {
      const a = r.addedValuePerYear || {}, sp = r.simplePaybackYears;
      const rows = [[t("fg_added"), ...sc.map((k) => n0(a[k]))]];
      if (sp) rows.push([t("fg_batt_payback"), ...sc.map((k) => yrs(sp[k]))]);
      if (r.singleRate) {
        rows.push([t("fg_added_single"), ...sc.map((k) => n0(r.singleRate.addedValuePerYear[k]))]);
        if (r.singleRate.simplePaybackYears) rows.push([t("fg_batt_payback_single"), ...sc.map((k) => yrs(r.singleRate.simplePaybackYears[k]))]);
      }
      table(parent, head, rows, `${cur} ${t("as_unit_year")}`);
      break;
    }
    case "tech.string.voc_cold": case "tech.string.vmp_hot": case "tech.string.vmp_cold": {
      const stc = r.stringVocStc ?? r.stringVmpStc;
      const rows = [[t("fg_stc"), V(stc, t("fg_unit_v"))], [t("fg_limit"), V(r.limitV, t("fg_unit_v"))], [t("fg_margin"), n1(r.marginTempC)]];
      if (r.atDesign) rows.push([t("fg_design", { temp: n0(r.atDesign.tempC) }), V(r.atDesign.volts, t("fg_unit_v"))]);
      dl(parent, rows);
      if (r.ladder) el("p", "fine", parent, `${t("fg_ladder")}: ` + r.ladder.map((x) => `${n0(x.tempC)} °C: ${n1(x.volts)} ${t("fg_unit_v")}`).join("; "));
      break;
    }
    case "tech.string.isc": case "tech.string.imp":
      dl(parent, [[t("fg_current"), V(r.totalA, t("fg_unit_a"))], [t("fg_limit"), V(r.limitA, t("fg_unit_a"))], [t("fg_headroom"), `${n1(r.headroomPct)} %`]]);
      break;
    case "tech.string.dc_power":
      dl(parent, [[t("fg_array"), V(r.arrayKw, t("fg_unit_kw"))], [t("fg_limit"), V(r.limitKw, t("fg_unit_kw"))], ...(r.dcAc != null ? [[t("fg_dcac"), n2(r.dcAc)]] : [])]);
      break;
    default: break;
  }
}

const gradeOf = (i) => (i.grade === "derived" ? "derived" : i.grade);

function chain(parent, rec, ctx) {
  const { t } = ctx;
  const d = el("details", "chain", parent);
  el("summary", "", d, t("ch_how"));
  const st = el("p", "chain-status", d);
  el("b", "", st, `${t("as_status")}: ${t("ss_" + rec.status)}. `);
  st.append(t("stm_" + rec.status));
  figures(d, rec, ctx);
  if (rec.inputs.length) {
    el("h4", "", d, t("ch_inputs"));
    const shown = rec.inputs.slice(0, 60);
    const rows = shown.map((i) => {
      const from = [t("gr_" + gradeOf(i))];
      if (i.page) from.push(t("ch_page", { n: i.page }));
      return [inputLabel(i.name, ctx), inputValue(i, ctx), from.join(", "), i.quote || ""];
    });
    const wrap = el("div", "mini-wrap", d);
    const tb = el("table", "mini intable", wrap);
    const hr = el("tr", "", el("thead", "", tb));
    [t("ch_c_name"), t("ch_c_value"), t("ch_c_from")].forEach((h) => el("th", "", hr, h));
    const body = el("tbody", "", tb);
    for (const [name, value, from, quote] of rows) {
      const tr = el("tr", "", body);
      el("th", "", tr, name); el("td", "", tr, value);
      const c = el("td", "", tr, from);
      if (quote) el("span", "srcq", c, quote);
    }
  }
  if (rec.rule) { el("h4", "", d, t("ch_rule")); el("p", "chain-rule", d, t(ruleKey(rec.rule.id))); }
  const list = (key, items) => {
    if (!items.length) return;
    el("h4", "", d, t(key));
    const ul = el("ul", "chain-list", d);
    for (const x of items) el("li", "", ul, x);
  };
  list("ch_assumptions", rec.assumptions.map((n) => noteText(n, ctx)));
  list("ch_limitations", rec.limitations.map((n) => noteText(n, ctx)));
  list("ch_missing", rec.missing.map((m) => missingText(m, ctx)));
  if (rec.sources.length) {
    el("h4", "", d, t("ch_sources"));
    const ul = el("ul", "chain-list", d);
    for (const s of rec.sources) {
      const li = el("li", "", ul, [s.name, s.date, s.verification ? t(s.verification === "verified" ? "ch_verified" : "ch_unverified") : ""].filter(Boolean).join(", "));
      li.title = s.url || "";
    }
  }
}

function record(parent, rec, ctx) {
  const state = stateOf(rec);
  const art = el("article", `rec ${CLS[state]}`, parent);
  const main = el("div", "rec-main", art);
  el("i", "vm", main);
  el("p", "rec-s", main, sentenceOf(rec, ctx));
  const tag = el("span", "tag", main, ctx.t("ss_" + rec.status));
  tag.title = ctx.t("stm_" + rec.status);
  chain(art, rec, ctx);
}

/**
 * @param {HTMLElement} root
 * @param {object} a        the assessment (lib/assessOffer.js)
 * @param {object} notices  { sun, climate, clipping } from the route
 * @param {{ t: Function, lang: string, onCopied?: Function, onAgain?: Function }} o
 */
export function renderAssessment(root, a, notices, o) {
  const { t, lang } = o;
  const ctx = { t, lang, currency: a.currency || "" };
  const { n0 } = formats(lang);
  clear(root);
  root.hidden = false;
  const wrap = el("div", "rs", root);

  // the head: what this is, how much evidence it rests on, what was found
  const top = el("div", "rs-top", wrap);
  el("h3", "vh2", top, t("as_h"));
  el("p", "fine", top, t("as_asof", { date: a.asOf }));
  el("p", "vtext", top, t("as_note"));
  if (a.origin === "demo") el("p", "vnote", top, t("as_demo"));
  const sunNotice = { no_address: "as_notice_no_address", not_found: "as_notice_not_found", upstream: "as_notice_upstream" }[notices && notices.sun];
  if (sunNotice) el("p", "vnote vnote-warn", top, t(sunNotice));
  const conf = a.confidence && a.confidence.level;
  if (conf) { const c = el("p", "rs-conf", top); el("b", "", c, t("as_conf_h") + ": "); c.append(t("as_conf_" + conf)); }
  const counts = { ok: 0, attention: 0, problem: 0, incomplete: 0 };
  for (const r of a.records) counts[stateOf(r)]++;
  el("p", "fine", top, t("as_tally", { ok: n0(counts.ok), attention: n0(counts.attention), problem: n0(counts.problem), incomplete: n0(counts.incomplete) }));

  // the five questions, each answered on its own
  for (const g of GROUPS) {
    const recs = a.records.filter((r) => g.dims.includes(r.dimension));
    const sec = el("section", "rgrp", wrap);
    const head = el("header", "rgrp-h", sec);
    el("h3", "vh3", head, t("as_g_" + g.id));
    pill(head, groupState(recs), t);
    for (const r of recs) record(sec, r, ctx);
  }

  // what this check does not cover, and what would complete the picture
  const missingItems = new Map();
  for (const r of a.records) for (const m of r.missing) if (!missingItems.has(m.item + "|" + m.where)) missingItems.set(m.item + "|" + m.where, m);
  const gaps = el("section", "rs-panel", wrap);
  el("h3", "vh3", gaps, t("as_na_h"));
  const nul = el("ul", "chain-list", gaps);
  for (const x of a.notAssessed) el("li", "", nul, t("na_" + x));
  if (missingItems.size) {
    el("h3", "vh3", gaps, t("as_miss_h"));
    const mul = el("ul", "chain-list", gaps);
    for (const m of missingItems.values()) el("li", "", mul, missingText(m, ctx));
  }

  // what to ask the installer
  const qs = el("section", "rs-panel rs-questions", wrap);
  el("h3", "vh3", qs, t("as_q_h"));
  const ul = el("ul", "qlist", qs);
  for (const q of a.questions) { const li = el("li", "", ul); el("i", "vm", li); li.append(questionText(q, ctx)); }
  const act = el("div", "vact rs-actions", qs);
  const copy = el("button", "btn btn-amber", act, t("as_q_copy")); copy.type = "button";
  copy.addEventListener("click", async () => {
    const text = a.questions.map((q) => "- " + questionText(q, ctx)).join("\n");
    try { await navigator.clipboard.writeText(text); if (o.onCopied) o.onCopied(t("as_q_copied")); } catch { /* the list above can be selected by hand */ }
  });
  const print = el("button", "btn btn-ghost", act, t("as_print")); print.type = "button";
  print.addEventListener("click", () => window.print());
  const json = el("button", "btn btn-ghost", act, t("as_json")); json.type = "button";
  json.addEventListener("click", () => {
    const blob = new Blob([JSON.stringify({ format: "voltmira-assessment", version: 1, exportedAt: new Date().toISOString(), assessment: a }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = el("a", "", document.body); link.href = url; link.download = "voltmira-assessment.json"; link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  });
  // a saved analysis (app/_verify/viewer.js) has nothing to "check again": the person starts a new one from the page's own buttons
  if (!o.noAgain) {
    const again = el("button", "btn btn-ghost", act, t("as_again")); again.type = "button";
    again.addEventListener("click", () => { if (o.onAgain) o.onAgain(); });
  }
  if (o.after) o.after(wrap, a);   // a place for the page to add something after the result (the "Save this analysis" panel)

  printRoot = wrap;
  return wrap;
}

// a printed page shows every chain open (one pair of listeners for the page, whatever number of assessments it has shown)
let printRoot = null;
const opened = [];
window.addEventListener("beforeprint", () => { if (printRoot) for (const d of printRoot.querySelectorAll("details:not([open])")) { d.open = true; opened.push(d); } });
window.addEventListener("afterprint", () => { for (const d of opened.splice(0)) d.open = false; });
