// app/_verify/results.js: the result sheet of an offer ("Fișa ofertei"). One plain sentence at the top (never a score), then four blocks:
// what was found, what needs attention, what is still unknown, what to do next (lib/offerSummary.js); the label and the questions to ask
// the installer with ways to send them, then seven areas kept apart (lib/offerVerdicts.js), each finding as one sentence and one word for its
// state, with the evidence behind it one click away (what it rests on, where each input came from, the rule, assumptions, limits, what is
// missing). Everything from the assessment goes in with textContent.
// Since the redesign (2026-12-22): under the headline, one bar shows what the verdict rests on (how many findings are supported, need
// clarification, show a problem, or lack data); after the four blocks, where the energy goes in the central case; and the label is
// introduced as the offer's promises against our data, beside the questions.
import { el, clear } from "./dom.js";
import { sentenceOf, noteText, questionText, missingText, inputLabel, inputValue, formats, layoutText, claimIsMeasured, unitText, completenessText, sourceName, sourceFacts, isRegisterSource } from "./facts.js";
import { ruleKey } from "../../lib/assessCodes.js";
import { headlineOf, splitQuestions } from "../../lib/offerHeadline.js";
import { verdictsOf, completenessOf, areaOf, LABEL_RULES } from "../../lib/offerVerdicts.js";
import { summaryOf, mistakeHref } from "../../lib/offerSummary.js";
import { renderLabel, renderLabelKey } from "./label.js";

/** A label's colour: green only when everything checked is fine, ink when nothing is wrong but not all could be checked. */
const LCLS = { verified: "v-green", consistent: "v-ink", clarify: "v-orange", inconsistent: "v-red", insufficient: "v-gray" };
/** The record's place on the sheet, for the links that lead to it. */
export const recAnchor = (id) => "r-" + String(id).replace(/[^A-Za-z0-9_-]/g, "-");
const CLS = { ok: "v-green", attention: "v-orange", problem: "v-red", incomplete: "v-gray", none: "v-gray" };
const RANK = { problem: 4, attention: 3, ok: 2, incomplete: 1, none: 0 };
/** What colour a finding takes: an incomplete one is gray whatever its outcome says. */
export const stateOf = (r) => (r.status === "incomplete" ? "incomplete" : r.outcome);
/** The state of a group: its worst real finding; gray only when everything in it is incomplete. */
export const groupState = (records) => (records.length ? records.map(stateOf).reduce((a, b) => (RANK[b] > RANK[a] ? b : a)) : "none");

/** A state in words, coloured by a thin rule: never a dot, never a pill. */
const verdict = (parent, state, t, cls = "verdict") => el("span", `${cls} ${CLS[state]}`, parent, t("as_st_" + state));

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

/** The month's short name in the page's language, from the browser. */
function monthNamer(lang) {
  try { const f = new Intl.DateTimeFormat(lang, { month: "short", timeZone: "UTC" }); return (i) => f.format(new Date(Date.UTC(2021, i, 15))); } catch { return (i) => String(i + 1); }
}
/** Twelve monthly figures as a table with a bar in each row: a screen reader reads the table, the eye reads the bars. */
function monthBars(parent, months, { lang, n0 }, caption) {
  const max = Math.max(...months, 1), name = monthNamer(lang);
  const tb = el("table", "mini mbars", el("div", "mini-wrap", parent));
  if (caption) el("caption", "", tb, caption);
  const body = el("tbody", "", tb);
  months.forEach((v, i) => {
    const tr = el("tr", "", body);
    el("th", "", tr, name(i));
    const row = el("div", "mrow", el("td", "", tr));
    const bar = el("span", "mbar", el("span", "mtrack", row));
    // through the style object, which the page's content security policy allows (a style attribute it would not)
    if (bar.style) bar.style.width = `${Math.max(0, Math.min(100, Math.round((v / max) * 100)))}%`;
    el("span", "mval", row, n0(v));
  });
}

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
    case "energy.production": {
      const rows = [];
      const signed = (v) => `${v > 0 ? "+" : ""}${n0(v)} %`;
      if (r.differencePct != null) rows.push([t("fg_prod_diff"), signed(r.differencePct)]);
      if (r.specificYield != null) rows.push([t("fg_spec_yield"), t("fg_kwh_kwp", { v: n0(r.specificYield) })]);
      if (r.claimedSpecificYield != null) rows.push([t("fg_spec_yield_claim"), t("fg_kwh_kwp", { v: n0(r.claimedSpecificYield) })]);
      if (r.mounting) rows.push([t("fg_mounting"), t("fg_mount_" + r.mounting)]);
      if (r.seasonsKwh) for (const k of ["winter", "spring", "summer", "autumn"]) rows.push([t("fg_season_" + k), `${n0(r.seasonsKwh[k])} kWh`]);
      if (rows.length) dl(parent, rows);
      if (Array.isArray(r.monthlyKwh)) monthBars(parent, r.monthlyKwh, { lang, n0 }, t("fg_months_caption"));
      // the roof's tilt or direction is not known: every roof that is possible, with what it would make
      if (r.orientation && Array.isArray(r.orientation.cases)) {
        const claim = r.claimedKwh != null;
        table(parent, [t("fg_roof"), t("fg_yield_kwp"), t("fg_expected"), ...(claim ? [t("fg_prod_diff")] : [])],
          r.orientation.cases.map((c) => [t("fg_roof_" + c.key, { angle: n0(c.angle) }), n0(c.yieldPerKwp), n0(c.expectedKwh), ...(claim ? [signed(c.differencePct)] : [])]),
          t("fg_roofs_caption"));
      }
      break;
    }
    case "fin.flows":
      // measured hour by hour: the columns differ only in how much the sun gives, not in an assumed share
      if (r.measured) el("p", "fine", parent, t("fg_measured"));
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
      if (r.firstYear) rows.push([t("fg_y1_avoided"), n0(r.firstYear.avoidedPurchases)], [t("fg_y1_surplus"), n0(r.firstYear.surplusMoney)], ...(r.gross ? [[t("fg_y1_gross"), n0(r.gross.firstYear)]] : []), [t("fg_y1_upkeep"), n0(r.firstYear.upkeep)], [t("fg_y1_net"), n0(r.firstYear.net)]);
      if (r.exportSensitivity) rows.push([t("fg_sens_register"), yrs(r.exportSensitivity.register)], [t("fg_sens_half"), yrs(r.exportSensitivity.half)], [t("fg_sens_retail"), yrs(r.exportSensitivity.atRetail)]);
      if (r.noUpkeep !== undefined) rows.push([t("fg_sens_noupkeep"), yrs(r.noUpkeep)]);
      if (r.batteryReplacement) rows.push([t("fg_sens_replace", { year: n0(r.batteryReplacement.year), cost: n0(r.batteryReplacement.cost), cur }), yrs(r.batteryReplacement.payback)]);
      if (rows.length) dl(parent, rows);
      // over the whole horizon, by scenario: the gross saving, the upkeep, the net, and the net once the price is paid (not discounted)
      if (r.lifetime) table(parent, head, [
        [t("fg_life_gross"), ...sc.map((k) => n0(r.lifetime[k].gross))], [t("fg_life_upkeep"), ...sc.map((k) => n0(r.lifetime[k].upkeep))],
        [t("fg_life_net"), ...sc.map((k) => n0(r.lifetime[k].net))], [t("fg_life_after_price"), ...sc.map((k) => n0(r.lifetime[k].netAfterPrice))],
      ], t("fg_life_caption", { cur, years: n0(r.horizon || 25) }));
      // one assumption at a time, on the central case
      const s = r.sensitivity;
      if (s && Array.isArray(s.price)) table(parent, [t("fg_sens_price_h"), t("fg_payback_central")], s.price.map((x) => [`${n2(x.retailPerKwh)} ${cur}/kWh${x.factor === 1 ? ` (${t("fg_today")})` : ""}`, yrs(x.years)]), t("fg_sens_price_caption"));
      if (s && Array.isArray(s.directShare)) table(parent, [t("fg_sens_share_h"), t("fg_payback_central")], s.directShare.map((x) => [`${n0(x.share * 100)} %${x.central ? ` (${t("fg_central_case")})` : ""}`, yrs(x.years)]), t("fg_sens_share_caption"));
      else if (s && s.measured) el("p", "fine", parent, t("fg_sens_share_measured"));
      break;
    }
    case "fin.claim":
      if (r.valueRange) dl(parent, [claimIsMeasured(rec) ? [t("fg_claim_measured"), `${n0(r.valueRange[0])} ${cur}`] : [t("fg_claim_range"), `${to(n0(r.valueRange[0]), n0(r.valueRange[1]))} ${cur}`], [t("fg_claim_perkwh"), `${n2(r.perKwhProduced)} ${cur}`]]);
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
      // the whole offer's payback with its battery and without it (the price less the battery's lines)
      if (r.system) table(parent, head, [
        [t("fg_pb_with", { price: n0(r.system.priceWith), cur }), ...sc.map((k) => yrs(r.system.withBattery[k]))],
        [t("fg_pb_without", { price: n0(r.system.priceWithout), cur }), ...sc.map((k) => yrs(r.system.withoutBattery[k]))],
      ], t("fg_system_caption"));
      if (r.power) dl(parent, [
        [t("fg_batt_power"), r.power.powerKw == null ? t("fg_not_stated") : `${n1(r.power.powerKw)} kW`],
        ...(r.power.hoursToFill != null ? [[t("fg_hours_fill"), n1(r.power.hoursToFill)]] : []),
      ]);
      break;
    }
    case "tech.string.voc_cold": case "tech.string.vmp_hot": case "tech.string.vmp_cold": {
      const stc = r.stringVocStc ?? r.stringVmpStc;
      // a margin temperature no panel will ever see (a short string reaches 800 V only "at -937 C") is said as such, not printed
      const margin = r.marginTempC < -90 ? t("fg_margin_never_cold") : r.marginTempC > 150 ? t("fg_margin_never_hot") : n1(r.marginTempC);
      const rows = [[t("fg_stc"), V(stc, t("fg_unit_v"))], [t("fg_limit"), V(r.limitV, t("fg_unit_v"))], [t("fg_margin"), margin]];
      // the temperature it was judged at: the installer's, or the one recorded (cold) or modelled (hot) at the site
      if (r.atDesign) rows.push([r.tempSource === "recorded" ? t(rec.id === "tech.string.vmp_hot" ? "fg_rec_hot" : "fg_rec_cold", { temp: n0(r.atDesign.tempC) }) : t("fg_design", { temp: n0(r.atDesign.tempC) }), V(r.atDesign.volts, t("fg_unit_v"))]);
      dl(parent, rows);
      if (r.ladder) el("p", "fine", parent, `${t("fg_ladder")}: ` + r.ladder.map((x) => `${n0(x.tempC)} °C: ${n1(x.volts)} ${t("fg_unit_v")}`).join("; "));
      break;
    }
    case "tech.string.isc": case "tech.string.imp":
      // input by input when the inverter's trackers are known: each against its own limit, never the sum
      if (Array.isArray(r.perTracker)) dl(parent, [...r.perTracker.map((x) => [t("fg_input", { n: n0(x.input) }), t("fg_input_load", { strings: x.strings, a: n1(x.totalA), limit: n1(x.limitA) })]), [t("fg_headroom"), `${n1(r.headroomPct)} %`], ...(r.overConnectors ? [[t("fg_over_connectors"), t("yn_yes")]] : [])]);
      else dl(parent, [[t("fg_current"), V(r.totalA, t("fg_unit_a"))], [t("fg_limit"), V(r.limitA, t("fg_unit_a"))], [t("fg_headroom"), `${n1(r.headroomPct)} %`]]);
      break;
    case "tech.string.search": {
      const L = r.lengths || [];
      const rows = [[t("fg_panels"), n0(r.panels)]];
      if (L.length) rows.push([t("fg_lengths"), t("fg_lengths_range", { lo: n0(L[0]), hi: n0(L[L.length - 1]) })]);
      dl(parent, rows);
      // one wiring per line: "For example: ...", then "Or: ..."
      (Array.isArray(r.layouts) ? r.layouts : []).forEach((x, i) => el("p", "fine", parent, `${t(i ? "fg_or" : "fg_example")}: ${layoutText(x, ctx)}`));
      break;
    }
    case "tech.mppt_count":
      dl(parent, [[t("fg_inputs_used"), n0(r.used)], [t("fg_inputs_have"), n0(r.count)]]);
      break;
    case "tech.ac":
      dl(parent, [[t("fg_ac_computed"), V(r.computedA, t("fg_unit_a"))], ...(r.makerMaxA != null ? [[t("fg_ac_maker"), V(r.makerMaxA, t("fg_unit_a"))]] : [])]);
      break;
    case "price.reference": {
      const pu = r.perUnit || {};
      const rows = [];
      if (r.perKwp != null) rows.push([t("fg_per_kwp"), `${n0(r.perKwp)} ${cur}`]);
      if (pu.panel != null) rows.push([t("fg_per_panel"), `${n0(pu.panel)} ${cur}`]);
      if (pu.inverter != null) rows.push([t("fg_per_inverter"), `${n0(pu.inverter)} ${cur}`]);
      if (pu.battery != null) rows.push([t("fg_per_battery"), `${n0(pu.battery)} ${cur}`]);
      if (rows.length) dl(parent, rows);
      break;
    }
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
  // how sure the finding is and whether an engineer should look, from the written rules (engine/evidence.js); a check saved before they existed shows neither
  if (rec.confidence && rec.confidence !== "none") {
    const cf = el("p", "chain-status", d);
    el("b", "", cf, `${t("ch_conf")}: `);
    cf.append(t("sure_" + rec.confidence));
  }
  if (rec.review === true) el("p", "chain-status", d, t("ch_review"));
  figures(d, rec, ctx);
  if (rec.inputs.length) {
    el("h4", "", d, t("ch_inputs"));
    const shown = rec.inputs.slice(0, 60);
    const rows = shown.map((i) => {
      // the person's own figure, named by where it came from when that is their meter's file
      const from = [i.basis === "meter" ? t("gr_meter_file") : i.basis === "register" ? t("gr_register") : i.basis === "register_confirmed" ? t("gr_register_confirmed") : t("gr_" + gradeOf(i))];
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
      // a tariff register source says who publishes it, for whom, when VoltMira last read it, its status and what is uncertain (A5)
      if (isRegisterSource(s)) {
        const li = el("li", "src", ul);
        el("span", "src-n", li, sourceName(s, ctx));
        const f = sourceFacts(s, ctx);
        const dl = el("dl", "src-f", li);
        for (const [k, v] of f.rows) { const row = el("div", "", dl); el("dt", "", row, k); el("dd", "", row, v); }
        if (f.uncertain) { const row = el("div", "src-u", dl); el("dt", "", row, t("ts_uncertain")); el("dd", "", row, f.uncertain); }
        li.title = s.url || "";
        continue;
      }
      const li = el("li", "", ul, [sourceName(s, ctx), s.date, s.verification ? t(s.verification === "verified" ? "ch_verified" : "ch_unverified") : ""].filter(Boolean).join(", "));
      li.title = s.url || "";
    }
  }
}

function record(parent, rec, ctx) {
  const state = stateOf(rec);
  const art = el("article", `rec ${CLS[state]}`, parent);
  art.id = recAnchor(rec.id);
  const main = el("div", "rec-main", art);
  el("p", "rec-s", main, sentenceOf(rec, ctx));
  verdict(main, state, ctx.t, "rec-v");
  // the public register is one look away: the link opens it, VoltMira does not query it
  if (rec.id === "evidence.installer" && rec.result && rec.result.registerUrl) {
    const a = el("a", "rec-link", art, ctx.t("as_open_register"));
    a.href = rec.result.registerUrl; a.target = "_blank"; a.rel = "noopener noreferrer";
  }
  chain(art, rec, ctx);
}

/** Why a question is asked: the finding that raised it, or that every offer should answer it. */
function whyOf(q, byId, ctx) {
  const from = (q.from || []).map((id) => byId.get(id)).filter(Boolean);
  return from.length ? sentenceOf(from[0], ctx) : ctx.t("as_q_standing");
}

/** What changed since the previous check of this offer (lib/offerDiff.js), in words. */
function changes(parent, diff, a, ctx) {
  const { t, lang } = ctx;
  const { n2 } = formats(lang);
  const sec = el("section", "rs-panel rs-diff", parent);
  el("h3", "vh3", sec, t("as_diff_h"));
  if (!diff.any) { el("p", "vtext", sec, t("as_diff_none")); return; }
  const ul = el("ul", "chain-list", sec);
  const NAME = { "stated.priceTotal": "in_stated_total", "stated.dcKwp": "in_stated_dc", "stated.acKw": "in_stated_ac", "stated.batteryKwhUsable": "in_stated_battery_usable", "stated.batteryKwhNominal": "in_stated_battery_nominal", "claims.annualKwh": "in_claim_kwh", "claims.annualSavings": "in_claim_saving", "claims.paybackYears": "in_claim_payback", "terms.validityDays": "in_validity", "terms.workmanshipYears": "in_warranty_work" };
  const v = (x) => (x == null ? t("none") : n2(x));
  for (const c of diff.numbers) el("li", "", ul, t("as_diff_num", { name: t(NAME[c.key] || c.key), before: v(c.before), after: v(c.after) }));
  if (diff.topologyChanged) el("li", "", ul, t("as_diff_topo"));
  const byId = new Map(a.records.map((r) => [r.id, r]));
  for (const f of diff.findings) { const r = byId.get(f.id); if (r) el("li", "", ul, t("as_diff_find", { before: t("as_st_" + f.before), after: t("as_st_" + f.after), finding: sentenceOf(r, ctx) })); }
  if (diff.cleared.length) el("li", "", ul, t("as_diff_cleared", { n: diff.cleared.length }));
  if (diff.added.length) el("li", "", ul, t("as_diff_added", { n: diff.added.length }));
}

/**
 * The four blocks under the headline (lib/offerSummary.js): what was found, what needs attention, what is still unknown, what to do next.
 * Each finding is the sentence its area shows, with a link down to it; the rest of each block is one link away.
 * o.skipped: the answers about the home the person skipped (their field ids: what waits for an answer, what was estimated), from the page.
 */
function summary(parent, a, o, ctx) {
  const { t } = ctx;
  const { n0 } = formats(ctx.lang);
  const sk = o.skipped && (o.skipped.wait.length || o.skipped.est.length) ? o.skipped : null;
  const s = summaryOf(a, { skipped: sk ? sk.wait.length + sk.est.length : 0 });
  const byId = new Map(a.records.map((r) => [r.id, r]));
  const sec = el("section", "rs-sum", parent);
  if (sec.setAttribute) sec.setAttribute("aria-label", t("sm_h"));
  const block = (cls, key) => { const b = el("div", "sm-b " + cls, sec); el("h3", "vh3", b, t(key)); return b; };
  const link = (parent2, text, href, cls = "sm-go") => { const x = el("a", cls, parent2, text); x.href = href; return x; };
  const button = (parent2, text, fn) => { const b = el("button", "blink", parent2, text); b.type = "button"; b.addEventListener("click", fn); return b; };
  const findings = (ul, ids) => {
    for (const id of ids) {
      const r = byId.get(id);
      if (!r) continue;
      const li = el("li", "", ul);
      el("span", "sm-s", li, sentenceOf(r, ctx));
      link(li, t("sm_go", { area: t("ar_" + areaOf(r)) }), "#" + recAnchor(r.id));
    }
  };
  const more = (b, n) => { if (n > 0) link(b, t("sm_more", { n: n0(n) }), "#rs-areas", "sm-more"); };

  const found = block("sm-found", "sm_found_h");
  if (s.found.ids.length) { findings(el("ul", "sm-list", found), s.found.ids); more(found, s.found.total - s.found.ids.length); }
  else el("p", "sm-none", found, t("sm_found_none"));

  const att = block("sm-att", "sm_att_h");
  if (s.attention.ids.length) { findings(el("ul", "sm-list", att), s.attention.ids); more(att, s.attention.total - s.attention.ids.length); }
  else el("p", "sm-none", att, t("sm_att_none"));

  // values two documents disagreed on and nobody chose (left out of the check), the skipped answers, the checks that could not be made,
  // and the items no document shows
  const unk = block("sm-unk", "sm_unk_h");
  const u = s.unknown;
  if (u.conflicts || sk || u.ids.length || u.notShown) {
    const ul = el("ul", "sm-list", unk);
    if (u.conflicts) el("li", "", ul, t("as_conflicts", { n: n0(u.conflicts) }));
    const words = (ids) => ids.map((id) => t("ak_f_" + id)).join(", ");
    if (sk && sk.wait.length) el("li", "", ul, t("sk_wait", { what: words(sk.wait) }));
    if (sk && sk.est.length) el("li", "", ul, t("sk_est", { what: words(sk.est) }));
    findings(ul, u.ids);
    if (u.notShown) { const li = el("li", "", ul); el("span", "sm-s", li, t("sm_unk_items", { n: n0(u.notShown) })); link(li, t("sm_go", { area: t("ar_completeness") }), "#g-completeness"); }
    more(unk, u.total - u.ids.length);
  } else el("p", "sm-none", unk, t("sm_unk_none"));

  // what to do, in order; the steps the page can start have their button or link
  const nx = block("sm-next", "sm_next_h");
  const ol = el("ol", "sm-steps", nx);
  for (const step of s.next) {
    const li = el("li", "", ol);
    el("span", "sm-s", li, t("sm_nx_" + step.code, { n: n0(step.n || 0) }));
    if (step.code === "choose" && o.onRevise) button(li, t("as_conflicts_go"), () => o.onRevise());
    if (step.code === "answer" && sk) button(li, t("sk_go"), () => sk.go());
    if (step.code === "send") link(li, t("sm_nx_send_go"), "#rs-q");
    if (step.code === "read_limits") link(li, t("sm_nx_limits_go"), "#rs-limits");
  }
}

/** What the verdict rests on: the findings of each kind as parts of one bar (the words are the tally above it). */
function evidenceBar(parent, counts, total, ctx) {
  if (!total) return;
  const box = el("div", "rs-ev", parent);
  el("p", "rs-ev-h", box, ctx.t("ev_h"));
  const bar = el("div", "ev-bar", box);
  if (bar.setAttribute) bar.setAttribute("aria-hidden", "true");
  for (const [k, cls] of [["ok", "ev-ok"], ["attention", "ev-att"], ["problem", "ev-bad"], ["incomplete", "ev-nd"]]) {
    if (!counts[k]) continue;
    const i = el("i", cls, bar);
    if (i.style) i.style.width = `${((counts[k] / total) * 100).toFixed(2)}%`;
  }
}

/** Where the energy goes in the central case (the fin.flows finding): one bar and its four parts in words; nothing when it could not be worked out. */
function energyFlow(parent, rec, ctx) {
  const s = rec && rec.status !== "incomplete" && rec.result && rec.result.scenarios && rec.result.scenarios.central;
  if (!s || !(s.productionKwh > 0)) return;
  const { t } = ctx;
  const { n0 } = formats(ctx.lang);
  const r100 = (v) => Math.round((v || 0) / 100) * 100;
  const sec = el("section", "rs-panel rs-flow", parent);
  el("h3", "vh3", sec, t("fl_h"));
  el("p", "fine", sec, t("fl_p", { p: n0(r100(s.productionKwh)) }));
  const parts = [["directKwh", "fl-direct", "fl_direct"], ["batteryKwh", "fl-bat", "fl_bat"], ["exportKwh", "fl-exp", "fl_exp"], ["batteryLossKwh", "fl-loss", "fl_loss"]].filter(([k]) => s[k] > 0);
  const sum = parts.reduce((x, [k]) => x + s[k], 0) || 1;
  const bar = el("div", "fl-bar", sec);
  if (bar.setAttribute) bar.setAttribute("aria-hidden", "true");
  for (const [k, cls] of parts) { const i = el("i", cls, bar); if (i.style) i.style.width = `${((s[k] / sum) * 100).toFixed(2)}%`; }
  const ul = el("ul", "fl-leg", sec);
  for (const [k, cls, key] of parts) {
    const li = el("li", "", ul);
    el("i", cls, li);
    el("span", "", li, t(key));
    el("b", "", li, `${n0(r100(s[k]))} ${t("un_kwh")}, ${n0(Math.round((s[k] / sum) * 100))} %`);
  }
  if (s.importKwh != null) el("p", "fl-buy", sec, t("fl_buy", { v: n0(r100(s.importKwh)) }));
}

/** The completeness table (lib/offerVerdicts.js): item, status, and what it means or what to ask. */
const CM_CLS = { in_offer: "v-green", other_doc: "v-green", not_in_quote: "v-orange", not_shown: "v-orange", confirmed_missing: "v-orange", conflicting: "v-orange" };
function completenessTable(parent, a, ctx) {
  const { t } = ctx;
  const { rows, documents } = completenessOf(a);
  if (!rows.length) return;
  const box = el("div", "cmx-box", parent);
  el("p", "scope-h", box, t("cmx_h"));
  el("p", "fine", box, t(documents > 1 ? "cmx_p_many" : "cmx_p_one"));
  const tb = el("table", "cmx", el("div", "cmx-wrap", box));
  const hr = el("tr", "", el("thead", "", tb));
  [t("cmx_c_item"), t("cmx_c_status"), t("cmx_c_note")].forEach((h) => el("th", "", hr, h));
  const body = el("tbody", "", tb);
  for (const r of rows) {
    const { name, note } = completenessText(r, ctx);
    const tr = el("tr", "cmx-" + r.state, body);
    el("th", "cmx-item", tr, name);
    el("td", "cmx-st " + CM_CLS[r.state], tr, t("cm_" + r.state));
    el("td", "cmx-note", tr, note);
  }
}

/**
 * @param {HTMLElement} root
 * @param {object} a        the assessment (lib/assessOffer.js)
 * @param {object} notices  { sun, climate, clipping } from the route
 * @param {{ t: Function, lang: string, onCopied?: Function, onAgain?: Function, onRevise?: Function, diff?: object, noAgain?: boolean, after?: Function,
 *   skipped?: { wait: string[], est: string[], go: Function } }} o  skipped: the answers about the home skipped in this tab (only the page knows them)
 */
export function renderAssessment(root, a, notices, o) {
  const { t, lang } = o;
  const ctx = { t, lang, currency: a.currency || "" };
  const { n0 } = formats(lang);
  clear(root);
  root.hidden = false;
  const wrap = el("div", "rs", root);
  const byId = new Map(a.records.map((r) => [r.id, r]));

  // the head: one plain sentence, never a score; then when, on what, and how much evidence it rests on
  const top = el("div", "rs-top", wrap);
  el("p", "rs-kicker", top, t("as_kicker"));
  const h = headlineOf(a);
  el("h3", "rs-headline", top, t(h.code, { problems: n0(h.problems), questions: n0(h.questions) }));
  el("p", "fine", top, t("as_asof", { date: a.asOf }).replace(/[.:]?\s*$/, ". ") + t("as_note"));
  if (a.origin === "demo") el("p", "vnote", top, t("as_demo"));
  // (values two documents disagreed on, and the skipped answers, are said in "Still unknown" below, with a button to settle them)
  const sunNotice = { no_address: "as_notice_no_address", not_found: "as_notice_not_found", upstream: "as_notice_upstream" }[notices && notices.sun];
  if (sunNotice) el("p", "vnote vnote-warn", top, t(sunNotice));
  // the other roofs could not be read, or the meter's hours could not be met with the sun's: what was done instead
  if (notices && notices.range === "unavailable") el("p", "vnote", top, t("as_notice_range"));
  if (notices && notices.hourly === "unavailable") el("p", "vnote vnote-warn", top, t("as_notice_hourly"));
  const counts = { ok: 0, attention: 0, problem: 0, incomplete: 0 };
  for (const r of a.records) counts[stateOf(r)]++;
  const meta = el("p", "rs-meta", top);
  const conf = a.confidence && a.confidence.level;
  if (conf) { el("b", "", meta, t("as_conf_h") + ": "); meta.append(t("as_conf_" + conf) + ". "); }
  meta.append(t("as_tally", { ok: n0(counts.ok), attention: n0(counts.attention), problem: n0(counts.problem), incomplete: n0(counts.incomplete) }));
  evidenceBar(top, counts, a.records.length, ctx);

  // before anything else: what was found, what needs attention (the most severe first), what is still unknown, what to do next
  summary(wrap, a, o, ctx);
  const v = verdictsOf(a);

  if (o.diff) changes(wrap, o.diff, a, ctx);
  energyFlow(wrap, byId.get("fin.flows"), ctx);

  // the offer label (the same rows for every offer, the promises on number lines) beside the questions to send: the two things to read first
  const duo = el("div", "rs-duo", wrap);
  const lcol = el("div", "rs-label", duo);
  el("h3", "vh3 rs-label-h", lcol, t("rs_label_h"));
  renderLabel(lcol, a, { t, lang, date: a.asOf });
  renderLabelKey(lcol, { t });
  el("p", "fine rs-label-note", lcol, t("sh_label_note"));

  // what to ask the installer: the main output, right under the headline, each question with why it is asked
  const qs = el("section", "rs-panel rs-questions", duo);
  qs.id = "rs-q";
  el("h3", "vh3", qs, t("as_q_h"));
  el("p", "fine", qs, t("as_q_p"));
  const { primary, secondary } = splitQuestions(a);
  let lastWhy = null;
  const list = (parent, items, start = 1) => {
    const ol = el("ol", "qlist", parent);
    if (start > 1 && ol.setAttribute) ol.setAttribute("start", String(start));
    lastWhy = null;
    for (const q of items) {
      const li = el("li", "", ol);
      el("span", "q-t", li, questionText(q, ctx));
      // the same reason twice in a row is said once
      const why = whyOf(q, byId, ctx);
      el("span", "q-why", li, why === lastWhy ? t("as_q_why_same") : t("as_q_why", { why }));
      lastWhy = why;
    }
  };
  list(qs, primary);
  let more = null;
  if (secondary.length) {
    more = el("details", "q-more", qs);
    el("summary", "", more, t("as_q_more", { n: n0(secondary.length) }));
    list(more, secondary, primary.length + 1);
  }
  // what is sent: the first questions, and the others only when the person opened them
  const shareText = () => [t("as_q_intro"), ...(more && more.open ? [...primary, ...secondary] : primary).map((q, i) => `${i + 1}. ${questionText(q, ctx)}`)].join("\n");
  const act = el("div", "vact rs-actions", qs);
  const copy = el("button", "btn btn-amber", act, t("as_q_copy")); copy.type = "button";
  copy.addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(shareText()); if (o.onCopied) o.onCopied(t("as_q_copied")); } catch { /* the list above can be selected by hand */ }
  });
  // sent from the visitor's own phone or mail: the text goes nowhere through VoltMira
  const wa = el("a", "btn btn-ghost", act, t("as_q_wa"));
  wa.target = "_blank"; wa.rel = "noopener noreferrer";
  const mail = el("a", "btn btn-ghost", act, t("as_q_mail"));
  // the links carry the list as it stands when they are used (the folded questions join it once opened)
  const links = () => { wa.href = "https://wa.me/?text=" + encodeURIComponent(shareText()); mail.href = "mailto:?subject=" + encodeURIComponent(t("as_q_mail_subject")) + "&body=" + encodeURIComponent(shareText()); };
  links();
  for (const x of [wa, mail]) for (const ev of ["focus", "mouseenter", "click"]) x.addEventListener(ev, links);
  if (o.onRevise) {
    const rev = el("button", "btn btn-ghost", act, t("as_revise")); rev.type = "button";
    rev.addEventListener("click", () => o.onRevise());
  }

  // the seven areas at a glance: each with its label in words and the finding that set it, a link to its section; then how labels are set
  const nav = el("nav", "rs-areas", wrap);
  nav.id = "rs-areas";
  if (nav.setAttribute) nav.setAttribute("aria-label", t("as_areas_h"));
  el("h3", "vh3", nav, t("as_areas_h"));
  const al = el("ul", "area-list", nav);
  for (const x of v.areas) {
    const li = el("li", "area-row " + LCLS[x.label], al);
    const link = el("a", "area-name", li, t("ar_" + x.id));
    link.href = "#g-" + x.id;
    el("span", "area-label", li, t("lb_" + x.label));
    const by = x.decidedBy && x.records.find((r) => r.id === x.decidedBy);
    el("span", "area-why", li, ["any_problem", "any_attention"].includes(x.rule) && by ? sentenceOf(by, ctx) : t("lbr_" + x.rule));
  }
  const how = el("details", "area-how", nav);
  el("summary", "", how, t("as_areas_how"));
  const hl = el("ol", "rule-list", how);
  for (const r of LABEL_RULES) el("li", "", hl, t("lbx_" + r.rule, { label: t("lb_" + r.label) }));
  el("p", "fine", how, t("as_areas_never"));

  // the seven sections, each answered on its own, the most severe finding first; the technical one stays folded when nothing technical
  // could be checked
  for (const x of v.areas) {
    const recs = x.records;
    const folded = x.id === "technical" && recs.every((r) => r.status === "incomplete");
    const sec = el(folded ? "details" : "section", "rgrp" + (folded ? " rgrp-folded" : ""), wrap);
    sec.id = "g-" + x.id;
    const head = el(folded ? "summary" : "header", "rgrp-h", sec);
    el("h3", "vh3", head, t("ar_" + x.id));
    el("span", "verdict " + LCLS[x.label], head, t("lb_" + x.label));
    el("p", "rgrp-lead", sec, t("arl_" + x.id));
    for (const r of recs) record(sec, r, ctx);
    if (!recs.length) el("p", "vtext", sec, t("as_area_empty"));
    // completeness, item by item: what the offer states, what no document shows, and what a document says is not included (never ticks)
    if (x.id === "completeness") completenessTable(sec, a, ctx);
  }

  // what this check does not cover, and what would complete the picture
  const missingItems = new Map();
  for (const r of a.records) for (const m of r.missing) if (!missingItems.has(m.item + "|" + m.where)) missingItems.set(m.item + "|" + m.where, m);
  const gaps = el("section", "rs-panel rs-limits", wrap);
  gaps.id = "rs-limits";
  el("h3", "vh3", gaps, t("as_na_h"));
  const nul = el("ul", "chain-list", gaps);
  for (const x of a.notAssessed) el("li", "", nul, t("na_" + x));
  if (missingItems.size) {
    // a long list (every datasheet value counts) stays one click away
    const md = el("details", "miss-more", gaps);
    el("summary", "vh3", md, t("as_miss_h") + " (" + n0(missingItems.size) + ")");
    const mul = el("ul", "chain-list", md);
    for (const m of missingItems.values()) el("li", "", mul, missingText(m, ctx));
  }
  // a mistake in the result is reported by the person's own e-mail, carrying only this check's fingerprint (lib/offerSummary.js)
  const mk = el("p", "fine rs-mistake", gaps, t("mk_lead") + " ");
  const mkLink = el("a", "", mk, t("mk_link"));
  mkLink.href = mistakeHref(a, { t });

  // the report and the comparison, free like everything else: shown only where the report switch is on (the page passes their handlers)
  if (o.onPdf || o.onCompare) {
    const paid = el("section", "rs-panel rs-paid", wrap);
    el("h3", "vh3", paid, t("rp_h"));
    el("p", "fine", paid, t("rp_free"));
    const pa = el("div", "vact", paid);
    if (o.onPdf) { const b = el("button", "btn btn-amber", pa, t("rp_download")); b.type = "button"; b.addEventListener("click", () => o.onPdf(b)); }
    if (o.onCompare) { const b = el("button", "btn btn-ghost", pa, t("cp_add")); b.type = "button"; b.addEventListener("click", () => o.onCompare(b)); }
    if (o.onShowCompare) { const b = el("button", "btn btn-ghost", pa, t("cp_open")); b.type = "button"; b.addEventListener("click", () => o.onShowCompare()); }
  }

  // keep it: print (every fold-out opens), the data as a file, or start over
  const keep = el("div", "vact rs-actions rs-keep", wrap);
  const print = el("button", "btn btn-ghost", keep, t("as_print")); print.type = "button";
  print.addEventListener("click", () => window.print());
  const json = el("button", "btn btn-ghost", keep, t("as_json")); json.type = "button";
  json.addEventListener("click", () => {
    const blob = new Blob([JSON.stringify({ format: "voltmira-assessment", version: 1, exportedAt: new Date().toISOString(), assessment: a, offer: o.offer || null }, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = el("a", "", document.body); link.href = url; link.download = "voltmira-assessment.json"; link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
  });
  // a saved analysis (app/_verify/viewer.js) has nothing to "check again": the person starts a new one from the page's own buttons
  if (!o.noAgain) {
    const again = el("button", "btn btn-ghost", keep, t("as_again")); again.type = "button";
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
