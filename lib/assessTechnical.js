// lib/assessTechnical.js — the string-sizing SCREENING (engine/electrical.js) on the equipment's own values, and what stays unknown.
//
// WHERE THE VALUES COME FROM, best first (since 2026-12-12; one parameter at a time, the first source that has it wins):
//   1. VoltMira's equipment register (engine/equipment, lib/equipmentLines.js): the maker's datasheet for a model the offer names exactly
//      (grade "datasheet"), or for the close model the person confirmed (grade "user_entered", basis "register_confirmed": the values are
//      the maker's, but WHICH model rests on the person's answer, so they can raise a question, never a red finding)
//   2. a datasheet the person added (offer.datasheets), when it is the one sheet of its kind for the model offered (lib/docMerge.js
//      crossCheck): a value whose printed words were found on its page and confirmed counts as "datasheet"; any other as its field says
//   3. the offer itself: the panel's power, the inverter's AC power and phases, the string layout it prints (lib/assessCommon.js gradeOf)
//   4. values sent in the request's `tech` by an older client (grade "user_entered"); the page no longer asks anyone for them
// Temperature coefficients are converted to %/K with the module's own Voc (tcToPct). The voltage and power coefficients stay apart; a Vmp
// coefficient no datasheet prints is approximated by the power one, said on the finding, and never makes a red finding.
//
// TEMPERATURES. The installer's design temperatures (tech.design), when given, govern. Otherwise the coldest and hottest air temperatures
// recorded at the site (NASA POWER, public data) stand in, under engine/electrical.js's rules: the cold one needs a 10 K margin before "ok"
// and is red only when the limit is crossed at the recorded temperature itself; the hot cell one is modelled and never red.
//
// A RED FINDING needs every value it rests on to be the maker's or the offer's (or a recorded temperature), and the limit crossed. A
// confirmed model, an approximated coefficient, a modelled temperature or a caveat the register carries for that value (a module made in
// two voltage versions, an input current that depends on the hardware version) turns it into a question, with the reason named.
//
// This is a preliminary screening, not a design verification: it never cites a standard and never fills in a default.
import { record, input, derived, note, missing, effectiveGrade } from "@voltmira/engine/evidence";
import { screenStrings, feasibleLayouts, tcToPct, hotCellTemp, acCurrent, PARAM, CLIMATE_MARGIN_K } from "@voltmira/engine/electrical";
import { value as regValue, unitOf as regUnit, listedCompatible, labelOf } from "@voltmira/engine/equipment";
import { linesOf, field, fv, gradeOf } from "./assessCommon.js";
import { toKw } from "./offerModel.js";
import { resolveLine } from "./equipmentLines.js";
import { crossCheck } from "./docMerge.js";
import { scopeGrade } from "./assessScope.js";

const UNITS = {
  "module.voc": "V", "module.vmp": "V", "module.isc": "A", "module.imp": "A", "module.pmax": "W", "module.tcVocPct": "%/K", "module.tcVmpPct": "%/K", "module.tcPmaxPct": "%/K",
  "module.noct": "C", "module.maxSystemV": "V", "inverter.maxDcV": "V", "inverter.mpptMinV": "V", "inverter.mpptMaxV": "V", "inverter.maxInputA": "A", "inverter.maxIscA": "A",
  "inverter.maxDcKw": "kW", "inverter.acKw": "kW", "inverter.mpptCount": "", "inverter.phases": "", "inverter.maxAcA": "A",
  "layout.modulesPerString": "", "layout.stringsPerMppt": "", "layout.mpptsUsed": "", "layout.strings": "", "design.coldC": "C", "design.hotCellC": "C",
};

const LAYOUT = ["layout.stringsPerMppt", "layout.strings", "layout.mpptsUsed"];
const CHECK_PARAMS = {
  voc_cold: ["module.voc", "module.tcVocPct", "layout.modulesPerString", "inverter.maxDcV", "module.maxSystemV", "design.coldC"],
  vmp_hot: ["module.vmp", "module.tcVmpPct", "layout.modulesPerString", "inverter.mpptMinV", "design.hotCellC"],
  vmp_cold: ["module.vmp", "module.tcVmpPct", "layout.modulesPerString", "inverter.mpptMaxV", "design.coldC"],
  isc: ["module.isc", ...LAYOUT, "inverter.maxIscA"],
  imp: ["module.imp", ...LAYOUT, "inverter.maxInputA"],
  dc_power: ["module.pmax", "layout.modulesPerString", ...LAYOUT, "inverter.maxDcKw", "inverter.acKw"],
};
const FORMULA = {
  voc_cold: "N x Voc(T) = limit, with Voc(T) = Voc x (1 + tcVoc/100 x (T - 25)); the margin is T = 25 + (limit / (N x Voc) - 1) / (tcVoc/100); the limit is the lower of the inverter's maximum DC voltage and the module's maximum system voltage",
  vmp_hot: "N x Vmp(T) = MPPT minimum, with Vmp(T) = Vmp x (1 + tcVmp/100 x (T - 25)); the margin is the cell temperature at which the string reaches the bottom of the MPPT window",
  vmp_cold: "N x Vmp(T) = MPPT maximum; the margin is the temperature at which the string reaches the top of the MPPT window",
  isc: "strings on one input x module Isc <= that input's short-circuit current limit, input by input",
  imp: "strings on one input x module Imp <= that input's operating current, input by input",
  dc_power: "modules x module Pmax <= the inverter's maximum DC power; DC/AC = array kW / inverter AC kW",
};
/** Which caveat of a register entry weakens which check (engine/equipment CAVEATS): a red finding there becomes a question. A voltage
 *  caveat counts only when its own limit is the one that decided (the module's or the inverter's). */
const CAVEAT_CHECKS = { max_system_v_two_versions: ["voc_cold"], max_dc_v_from_range: ["voc_cold"], current_hardware_version: ["isc", "imp"] };
const CAVEAT_LIMIT = { max_system_v_two_versions: "module", max_dc_v_from_range: "inverter" };
/** Caveats that are only said beside a check, never lower it. */
const CAVEAT_NOTES = { full_load_mppt_range: ["vmp_hot", "vmp_cold"] };

const isMethod = (i) => i && i.grade === "assumption" && i.basis === "method";
// where a part's papers are, as the basis the electrical inputs use (the register's exact model, the close one confirmed, a datasheet added)
const BASIS_OF_DS = { ds_register: "register", ds_confirmed: "register_confirmed", ds_added: "sheet" };
const NOT_MATCHED = new Set(["sheet_not_in_offer", "sheet_other_column", "sheet_other_model", "model_not_in_offer", "sheet_differs"]);
const SHEET_MODULE = { "module.voc": "vocV", "module.vmp": "vmpV", "module.isc": "iscA", "module.imp": "impA", "module.pmax": "pmaxW", "module.noct": "noctC", "module.maxSystemV": "maxSystemV" };
const SHEET_INVERTER = { "inverter.acKw": "acKw", "inverter.maxDcV": "maxDcV", "inverter.mpptMinV": "mpptMinV", "inverter.mpptMaxV": "mpptMaxV", "inverter.mpptCount": "mpptCount", "inverter.maxInputA": "maxInputA", "inverter.maxIscA": "maxIscA", "inverter.maxDcKw": "maxDcKw", "inverter.phases": "phases" };

/** The one register entry all the lines of a category resolve to, with how; null when they differ or none resolves. */
function registerFor(lines) {
  const rs = lines.map(resolveLine).filter(Boolean);
  if (!rs.length || rs.some((r) => !r.entry)) return null;
  const ids = new Set(rs.map((r) => r.entry.id));
  if (ids.size !== 1) return null;
  return { entry: rs[0].entry, how: rs.some((r) => r.how === "confirmed") ? "confirmed" : "exact" };
}
/** The one datasheet of a kind that is for the model offered (two of a kind: which applies is not for the check to guess). */
function sheetFor(offer, kind) {
  const sheets = (offer.datasheets || []).filter((sh) => sh.kind === kind && !crossCheck(offer, sh).some((x) => NOT_MATCHED.has(x.code)));
  return sheets.length === 1 ? sheets[0] : null;
}
/** A datasheet value's grade: words found on the sheet's page and confirmed are the maker's; anything else as its field says. */
const sheetGrade = (f) => (gradeOf(f) === "proposal" ? "datasheet" : gradeOf(f));
const sheetExtra = (sh, f) => ({ basis: "sheet", doc: sh.doc || null, ...(f && f.source && f.source.quote ? { page: f.source.page ?? null, quote: f.source.quote } : {}) });

export function assessTechnical(ctx) {
  const { offer, sys, tech } = ctx;
  const out = [];
  const typed = tech || {};

  // ---------- the equipment: one panel model, one inverter
  const panelLines = linesOf(offer, "panel");
  const invLines = linesOf(offer, "inverter");
  const oneInverter = invLines.length === 1 && (fv(invLines[0].quantity) == null || fv(invLines[0].quantity) === 1);
  const modReg = registerFor(panelLines);
  const invReg = oneInverter ? registerFor(invLines) : null;
  const modSheet = panelLines.length ? sheetFor(offer, "module") : null;
  const invSheet = oneInverter ? sheetFor(offer, "inverter") : null;

  // ---------- every value with where it came from; the first source that has a value wins
  const src = {};
  const put = (name, v, grade, extra = {}) => {
    if (src[name] || v == null || v === "" || !Number.isFinite(Number(v))) return;
    src[name] = input(name, Number(v), UNITS[name] ?? "", grade, extra);
  };
  const regExtra = (r) => ({ basis: r.how === "exact" ? "register" : "register_confirmed", model: r.entry.id, source: r.entry.source });
  const regGrade = (r) => (r.how === "exact" ? "datasheet" : "user_entered");
  let twoVersions = null, vmpFromPmax = false;

  if (modReg) {
    const e = modReg.entry, g = regGrade(modReg), x = regExtra(modReg);
    for (const [name, key] of [["module.voc", "voc"], ["module.vmp", "vmp"], ["module.isc", "isc"], ["module.imp", "imp"], ["module.pmax", "pmax"], ["module.noct", "noct"]]) put(name, regValue(e, key), g, x);
    put("module.tcVocPct", tcToPct(regValue(e, "tcVoc"), regUnit(e, "tcVoc"), regValue(e, "voc")), g, x);
    put("module.tcVmpPct", tcToPct(regValue(e, "tcVmp"), regUnit(e, "tcVmp"), regValue(e, "vmp")), g, x);
    put("module.tcPmaxPct", tcToPct(regValue(e, "tcPmax"), regUnit(e, "tcPmax")), g, x);
    const ms = e.params && e.params.maxSystemV;
    if (ms && ms.value == null && Array.isArray(ms.options) && ms.options.length) {
      // made in two voltage versions: the lower one is the limit, and crossing only it is a question (which version is it?)
      twoVersions = { options: ms.options };
      put("module.maxSystemV", Math.min(...ms.options), g, { ...x, options: ms.options });
    } else put("module.maxSystemV", regValue(e, "maxSystemV"), g, x);
  }
  if (modSheet) {
    for (const [name, key] of Object.entries(SHEET_MODULE)) { const f = modSheet.values[key]; put(name, fv(f), sheetGrade(f), sheetExtra(modSheet, f)); }
    const voc = src["module.voc"] ? src["module.voc"].value : fv(modSheet.values.vocV);
    const u = modSheet.units || {};
    put("module.tcVocPct", tcToPct(fv(modSheet.values.tcVoc), u.tcVoc, voc), sheetGrade(modSheet.values.tcVoc), sheetExtra(modSheet, modSheet.values.tcVoc));
    put("module.tcPmaxPct", tcToPct(fv(modSheet.values.tcPmax), u.tcPmax), sheetGrade(modSheet.values.tcPmax), sheetExtra(modSheet, modSheet.values.tcPmax));
  }
  // the panel's power from the offer's line (one rating in W, or all lines the same)
  const ratings = [...new Set(panelLines.map((l) => (fv(l.unitRating) != null && toKw(fv(l.unitRating), l.ratingUnit) != null ? Math.round(toKw(fv(l.unitRating), l.ratingUnit) * 1000) : null)))];
  if (ratings.length === 1 && ratings[0] != null) put("module.pmax", ratings[0], gradeOf(panelLines[0].unitRating), { basis: "offer" });

  let trackers = null, trackerGrade = null, trackerExtra = null, invCaveats = [], maxPvKind = null, makerAcA = null;
  if (invReg) {
    const e = invReg.entry, g = regGrade(invReg), x = regExtra(invReg);
    for (const [name, key] of [["inverter.maxDcV", "maxDcV"], ["inverter.mpptMinV", "mpptMinV"], ["inverter.mpptMaxV", "mpptMaxV"], ["inverter.mpptCount", "mpptCount"], ["inverter.phases", "phases"], ["inverter.maxAcA", "maxAcA"]]) put(name, regValue(e, key), g, x);
    put("inverter.acKw", regValue(e, "acW") != null ? regValue(e, "acW") / 1000 : null, g, x);
    const pv = regValue(e, "maxPvW") ?? regValue(e, "maxPvInputW");
    maxPvKind = regValue(e, "maxPvW") != null ? e.params.maxPvKind : "input";
    put("inverter.maxDcKw", pv != null ? pv / 1000 : null, g, x);
    if (Array.isArray(e.mppts) && e.mppts.length) {
      trackers = e.mppts.map((t) => ({ maxInputA: t.maxInputA && t.maxInputA.value, maxIscA: t.maxIscA && t.maxIscA.value, strings: t.strings ?? null }));
      trackerGrade = g; trackerExtra = x;
    }
    invCaveats = e.caveats || [];
    makerAcA = regValue(e, "maxAcA");
  }
  if (invSheet) {
    for (const [name, key] of Object.entries(SHEET_INVERTER)) { const f = invSheet.values[key]; put(name, fv(f), sheetGrade(f), sheetExtra(invSheet, f)); }
    // a datasheet prints one input's limits: every tracker gets them, the number of connectors stays unknown
    const count = fv(invSheet.values.mpptCount);
    if (!trackers && count && (fv(invSheet.values.maxInputA) != null || fv(invSheet.values.maxIscA) != null)) {
      trackers = Array.from({ length: Math.min(count, 12) }, () => ({ maxInputA: fv(invSheet.values.maxInputA), maxIscA: fv(invSheet.values.maxIscA), strings: null }));
      trackerGrade = sheetGrade(invSheet.values.maxIscA || invSheet.values.maxInputA); trackerExtra = sheetExtra(invSheet, invSheet.values.maxIscA);
    }
  }
  if (sys.ac.value != null) put("inverter.acKw", sys.ac.value, effectiveGrade(sys.ac.inputs[0] || {}) || "proposal", { basis: "offer" });

  // the layout the offer prints, then what an older client typed
  const ly = offer.layout || {};
  for (const [name, key] of [["layout.modulesPerString", "modulesPerString"], ["layout.strings", "strings"], ["layout.mpptsUsed", "mpptsUsed"]]) put(name, fv(ly[key]), gradeOf(ly[key]), { basis: "offer", ...(ly[key] && ly[key].source && ly[key].source.quote ? { page: ly[key].source.page ?? null, quote: ly[key].source.quote } : {}) });
  put("inverter.phases", fv(ly.phases), gradeOf(ly.phases), { basis: "offer" });
  for (const group of ["module", "inverter", "layout", "design"]) for (const [k, v] of Object.entries(typed[group] || {})) put(`${group}.${k}`, v, "user_entered", { basis: "typed" });

  // the Vmp coefficient no datasheet prints: the power one stands in, as an approximation of the method
  if (!src["module.tcVmpPct"] && src["module.tcPmaxPct"]) {
    vmpFromPmax = true;
    src["module.tcVmpPct"] = input("module.tcVmpPct", src["module.tcPmaxPct"].value, "%/K", "assumption", { basis: "method", from: "module.tcPmaxPct" });
  }

  // ---------- the temperatures: the installer's, else the recorded ones at the site
  const cl = ctx.climate && ctx.climate.tMinC != null ? ctx.climate : null;
  const climateSource = cl ? [{ name: `${cl.db || "NASA POWER"}`, url: "https://power.larc.nasa.gov/", date: cl.period || "", verification: "verified" }] : [];
  const coldIn = cl ? input("recorded coldest temperature", cl.tMinC, "C", "public_data", { source: "NASA POWER", period: cl.period || "" }) : null;
  const hotAir = cl && cl.tMaxC != null ? input("recorded hottest temperature", cl.tMaxC, "C", "public_data", { source: "NASA POWER", period: cl.period || "" }) : null;
  const hotCellC = hotAir && src["module.noct"] ? hotCellTemp({ ambientC: cl.tMaxC, noctC: src["module.noct"].value }) : null;
  const hotIn = hotCellC != null ? [derived("hot cell temperature, modelled", hotCellC, "C", [hotAir, src["module.noct"]]), input("NOCT model at full sun", 1000, "W/m2", "assumption", { basis: "method" })] : [];
  const climate = { coldC: cl ? cl.tMinC : null, hotCellC };
  const context = cl ? { coldMinC: cl.tMinC, hotMaxC: cl.tMaxC ?? null } : {};

  const val = (name) => (src[name] ? src[name].value : undefined);
  const mod = { voc: val("module.voc"), vmp: val("module.vmp"), isc: val("module.isc"), imp: val("module.imp"), pmax: val("module.pmax"), tcVocPct: val("module.tcVocPct"), tcVmpPct: val("module.tcVmpPct"), tcPmaxPct: val("module.tcPmaxPct"), noct: val("module.noct"), maxSystemV: val("module.maxSystemV") };
  const inv = { maxDcV: val("inverter.maxDcV"), mpptMinV: val("inverter.mpptMinV"), mpptMaxV: val("inverter.mpptMaxV"), maxInputA: val("inverter.maxInputA"), maxIscA: val("inverter.maxIscA"), maxDcKw: val("inverter.maxDcKw"), acKw: val("inverter.acKw"), ...(trackers ? { trackers } : {}) };
  const layout = { modulesPerString: val("layout.modulesPerString"), stringsPerMppt: val("layout.stringsPerMppt"), mpptsUsed: val("layout.mpptsUsed"), strings: val("layout.strings") };
  const design = { coldC: val("design.coldC"), hotCellC: val("design.hotCellC") };

  // the sources a finding rests on, in words, and the notes they bring
  const basisNotes = (inputs) => {
    const b = new Set(inputs.map((i) => i && i.basis));
    return [...(b.has("register") ? [note("as_register_values")] : []), ...(b.has("register_confirmed") ? [note("as_confirmed_model")] : []), ...(b.has("sheet") ? [note("as_sheet_values")] : []), ...(b.has("typed") ? [note("as_typed_values")] : [])];
  };
  /** The status and outcome a check's result allows, from what it rests on (the rules in the header). */
  function verdict(checkId, result, inputs, pair, values = {}) {
    const real = inputs.filter((i) => !isMethod(i));
    const lowered = [];
    if (result === "problem") {
      if (inputs.some(isMethod)) lowered.push(note(vmpFromPmax && checkId.startsWith("vmp") ? "as_vmp_from_pmax" : "hot_cell_modelled"));
      if (real.some((i) => i.basis === "register_confirmed")) lowered.push(note("as_confirmed_model"));
      for (const [cv, checks] of Object.entries(CAVEAT_CHECKS)) {
        const applies = invCaveats.includes(cv) || (cv === "max_system_v_two_versions" && twoVersions);
        if (applies && checks.includes(checkId) && (!CAVEAT_LIMIT[cv] || values.limitingName === CAVEAT_LIMIT[cv])) lowered.push(note("cav_" + cv));
      }
    }
    if (lowered.length) return { status: "estimated", outcome: "attention", lowered };
    if (result !== "problem" || !pair) return { status: "estimated", outcome: result, lowered };
    if (real.some((i) => effectiveGrade(i) === "user_entered" || effectiveGrade(i) === "assumption")) return { status: "incompatible", outcome: "problem", lowered };   // record() caps it, with its own words
    if (real.some((i) => effectiveGrade(i) === "public_data")) return { status: "estimated", outcome: "problem", lowered };
    return { status: "incompatible", outcome: "problem", lowered };
  }

  const anyValues = !!(modReg || invReg || modSheet || invSheet) || Object.values(src).some((i) => i.basis === "typed");
  const resolve = (name) => {
    if (name === "design.coldC") return src[name] ? [src[name]] : coldIn ? [coldIn] : [];
    if (name === "design.hotCellC") return src[name] ? [src[name]] : hotIn;
    return src[name] ? [src[name]] : [];
  };

  if (!anyValues) {
    // nothing to check with: one honest record instead of six empty ones
    const all = [...new Set(Object.values(CHECK_PARAMS).flat())].filter((p) => !p.startsWith("design.") && !["module.maxSystemV", "inverter.acKw", "layout.strings"].includes(p));
    out.push(record({
      dimension: "technical", id: "tech.string", code: "string_not_checked", status: "incomplete", outcome: "attention",
      rule: { id: "tech.string", formula: "string voltage and current limits of the modules in this layout against the inverter's limits" },
      missing: all.map((p) => missing(p, p.startsWith("layout.") ? "installer" : "datasheet", p.startsWith("layout.") ? "q_string_layout" : "q_tech_params")),
      limitations: [note("screening_only")], questions: [{ code: "q_tech_params" }, { code: "q_string_layout" }, { code: "q_datasheets" }],
    }));
  } else {
    const r = screenStrings({ module: mod, inverter: inv, layout, design, climate, context });
    const offered = panelLines.reduce((a, l) => a + (fv(l.quantity) ?? 0), 0);

    // the offer does not say how the panels are wired: does any wiring pass? (then the six checks waiting for the layout are not listed)
    let searched = null;
    if (layout.modulesPerString == null && offered > 0 && trackers) {
      const coldC = design.coldC ?? climate.coldC, hot = design.hotCellC ?? climate.hotCellC;
      const f = feasibleLayouts({ module: mod, inverter: inv, panels: offered, coldC, hotCellC: hot, coldIsRecorded: design.coldC == null });
      if (f.status !== "incomplete") {
        searched = f;
        const inputs = [
          ...["module.voc", "module.vmp", "module.isc", "module.tcVocPct", "module.tcVmpPct", "module.maxSystemV", "inverter.maxDcV", "inverter.mpptMinV", "inverter.mpptMaxV"].flatMap(resolve),
          ...(trackers ? [input("inverter.maxIscA", Math.min(...trackers.map((t) => t.maxIscA).filter((x) => x != null)), "A", trackerGrade, trackerExtra)] : []),
          ...resolve("design.coldC"), ...resolve("design.hotCellC"),
          ...panelLines.map((l) => field(`panel quantity (${l.id})`, l.quantity)).filter(Boolean),
        ];
        out.push(record({
          dimension: "technical", id: "tech.string.search", code: f.status === "found" ? "layout_search_found" : "layout_search_none", status: "estimated", outcome: f.status === "found" ? "ok" : "attention",
          inputs, rule: { id: "string.search", formula: "every wiring of the offer's panels into strings of one length per input, each passing the voltage, MPPT-window and short-circuit checks above", parameters: { climateMarginK: design.coldC == null ? CLIMATE_MARGIN_K : 0 } },
          result: { panels: offered, lengths: f.lengths, layouts: f.layouts, count: f.count, coldC, hotCellC: hot },
          sources: climateSource,
          assumptions: [...basisNotes(inputs), ...(design.coldC == null ? [note("design_temp_recorded", { margin: CLIMATE_MARGIN_K })] : []), ...(design.hotCellC == null ? [note("hot_cell_modelled")] : []), ...(vmpFromPmax ? [note("as_vmp_from_pmax")] : [])],
          limitations: [note("screening_only"), note("no_cable_protection")], questions: [{ code: "q_string_layout" }],
        }));
      }
    }

    for (const c of r.checks) {
      // waiting only for the layout, and the search above already answered: not listed again
      if (searched && c.result === "incomplete" && c.missing.every((p) => p.startsWith("layout."))) continue;
      const params = CHECK_PARAMS[c.id];
      let inputs = params.flatMap(resolve);
      if (["isc", "imp"].includes(c.id) && c.values && c.values.perTracker) {
        // the limit that decided it: the busiest input's own
        const key = c.id === "isc" ? "inverter.maxIscA" : "inverter.maxInputA";
        inputs = [...inputs.filter((i) => i.name !== key), input(key, c.values.limitA, "A", trackerGrade, trackerExtra)];
      }
      if (c.id === "voc_cold" && c.values && c.values.limitingName === "inverter") inputs = inputs.filter((i) => i.name !== "module.maxSystemV");
      const base = { dimension: "technical", id: `tech.string.${c.id}`, level: "screening", rule: { id: `string.${c.id}`, formula: FORMULA[c.id], parameters: { screening: true } }, sources: c.id === "voc_cold" || c.id.startsWith("vmp") ? climateSource : [] };
      if (c.result === "incomplete") {
        out.push(record({
          ...base, code: `string_${c.id}_incomplete`, status: "incomplete", outcome: "attention", inputs,
          missing: c.missing.map((p) => missing(p, p.startsWith("layout.") ? "installer" : "datasheet", p.startsWith("layout.") ? "q_string_layout" : "q_tech_params")),
          result: c.values && c.values.indicativeMarginTempC ? { indicativeMarginTempC: c.values.indicativeMarginTempC } : {},
          limitations: [note("screening_only")], questions: [{ code: c.missing.some((p) => p.startsWith("layout.")) ? "q_string_layout" : "q_tech_params" }],
        }));
        continue;
      }
      const v = c.values;
      const pair = c.id === "voc_cold" && v.atDesign ? [v.atDesign.volts, v.limitV] : c.id === "vmp_hot" && v.atDesign ? [v.atDesign.volts, v.limitV] : c.id === "isc" || c.id === "imp" ? [v.totalA, v.limitA] : c.id === "dc_power" ? [v.arrayKw, v.limitKw] : null;
      const vd = verdict(c.id, c.result, inputs, pair, v);
      const voltage = ["voc_cold", "vmp_hot", "vmp_cold"].includes(c.id);
      const tempSource = v.tempSource || null;
      const limitations = [
        // "the designer's temperature governs" is said where none stood in; where a recorded one did, its own note says what it is
        note("screening_only"), ...(voltage && tempSource !== "recorded" ? [note("design_temp_governs")] : []), ...(["isc", "imp"].includes(c.id) ? [note("no_irradiance_factor")] : []), note("no_cable_protection"),
        ...vd.lowered.filter((n) => n.code.startsWith("cav_")),
        ...Object.entries(CAVEAT_NOTES).filter(([cv, checks]) => checks.includes(c.id) && invCaveats.includes(cv)).map(([cv]) => note("cav_" + cv)),
      ];
      const assumptions = [
        ...(voltage && !tempSource ? [note("no_design_temp")] : []),
        ...(tempSource === "recorded" && (c.id === "voc_cold" || c.id === "vmp_cold") ? [note("design_temp_recorded", { margin: CLIMATE_MARGIN_K })] : []),
        ...(tempSource === "recorded" && c.id === "vmp_hot" ? [note("hot_cell_modelled")] : []),
        ...(vmpFromPmax && c.id.startsWith("vmp") ? [note("as_vmp_from_pmax")] : []),
        ...basisNotes(inputs),
      ].filter((n, i, a) => a.findIndex((m) => m.code === n.code) === i);
      if (!assumptions.length) assumptions.push(note("as_typed_values"));
      const questions = [
        ...(voltage && tempSource !== "installer" && vd.outcome !== "ok" ? [{ code: "q_design_temps" }] : []),
        ...(vd.outcome === "problem" || v.overConnectors ? [{ code: "q_string_layout" }] : []),
        ...(["isc", "imp"].includes(c.id) && (vd.outcome !== "ok" || (v.headroomPct != null && v.headroomPct < 25)) ? [{ code: "q_current_factors" }] : []),
        ...(c.id === "dc_power" && vd.outcome !== "ok" ? [{ code: "q_dc_oversize" }] : []),
      ];
      out.push(record({
        ...base, code: `string_${c.id}_${vd.outcome}`, status: vd.status, outcome: vd.outcome, inputs,
        result: { ...v, ...(c.id === "dc_power" && maxPvKind ? { limitKind: maxPvKind } : {}), ...(vd.status === "incompatible" || vd.outcome === "problem" ? (pair ? { values: pair } : {}) : {}) },
        assumptions, limitations, questions,
      }));
    }

    // the inputs the offer uses against the trackers the inverter has
    const usedIn = src["layout.mpptsUsed"], countIn = src["inverter.mpptCount"];
    if (usedIn && countIn) {
      const over = usedIn.value > countIn.value;
      const vd = verdict("mppt_count", over ? "problem" : "ok", [usedIn, countIn], [usedIn.value, countIn.value]);
      out.push(record({
        dimension: "technical", id: "tech.mppt_count", code: over ? "mppt_count_over" : "mppt_count_ok", status: over ? vd.status : "stated", outcome: vd.outcome,
        inputs: [usedIn, countIn], rule: { id: "string.mppt_count", formula: "inputs (MPP trackers) the layout uses <= inputs the inverter has" },
        result: { used: usedIn.value, count: countIn.value, ...(over ? { values: [usedIn.value, countIn.value] } : {}) },
        assumptions: over ? [...basisNotes([usedIn, countIn]), ...vd.lowered] : [], limitations: [note("screening_only")], questions: over ? [{ code: "q_string_layout" }] : [],
      }));
    }

    // the layout against the panels the offer lists
    if (r.layout.modules != null && offered > 0) {
      const same = r.layout.modules === offered;
      const layIn = ["layout.modulesPerString", ...LAYOUT].flatMap(resolve);
      out.push(record({
        dimension: "technical", id: "tech.string.layout_count", code: same ? "layout_count_ok" : "layout_count_off", status: "estimated", outcome: same ? "ok" : "attention",
        inputs: [...layIn, ...panelLines.map((l) => field(`panel quantity (${l.id})`, l.quantity)).filter(Boolean)],
        rule: { id: "string.layout_count", formula: "modules per string x strings = panels in the offer" },
        result: { layoutModules: r.layout.modules, offeredPanels: offered, ...(same ? {} : { values: [r.layout.modules, offered] }) },
        limitations: [note("screening_only")], questions: same ? [] : [{ code: "q_string_layout" }],
        assumptions: layIn.some((i) => i.basis === "typed") ? [note("as_typed_layout")] : [note("as_layout_from_offer")],
      }));
    }
  }

  // ---------- the AC side: the inverter's output current; cables and breakers only when the offer states them (it never does yet)
  {
    const kw = src["inverter.acKw"], ph = src["inverter.phases"];
    if (kw && ph && (ph.value === 1 || ph.value === 3) && (invReg || invSheet)) {
      const computed = acCurrent({ acKw: kw.value, phases: ph.value });
      const maker = src["inverter.maxAcA"] || null;
      const inputs = [kw, ph, ...(maker ? [maker] : [])];
      const confirmed = inputs.some((i) => i.basis === "register_confirmed");
      out.push(record({
        dimension: "technical", id: "tech.ac", code: "ac_current", status: confirmed ? "estimated" : "stated", outcome: "ok", inputs,
        rule: { id: "tech.ac", formula: "I = P / 230 V on one phase, P / (sqrt(3) x 400 V) on three; beside it, the maker's maximum output current" },
        result: { acKw: kw.value, phases: ph.value, computedA: computed, makerMaxA: maker ? maker.value : null },
        assumptions: [...(confirmed ? [note("as_confirmed_model")] : []), note("as_grid_voltage")],
        limitations: [note("no_cable_protection")], questions: [{ code: "q_cabling" }],
      }));
    }
  }

  // ---------- protection, in three states: in the offer, not shown in any document added, or the offer says it is not included. Said only
  // when something is not in the offer: a complete list is already the scope check's "ok" (lib/assessScope.js), and a green line here
  // would make the technical side look checked when its strings were not
  {
    const items = ["dc_protection", "ac_protection", "earthing"];
    const st = (k) => ((offer.scope && offer.scope[k]) || { status: "not_stated" }).status;
    const included = items.filter((k) => st(k) === "included"), excluded = items.filter((k) => st(k) === "excluded"), notShown = items.filter((k) => !["included", "excluded"].includes(st(k)));
    const gaps = excluded.length + notShown.length;
    if (gaps) out.push(record({
      dimension: "technical", id: "tech.protection", code: "protection_gaps", status: "stated", outcome: "attention",
      inputs: items.map((k) => { const e = (offer.scope && offer.scope[k]) || { status: "not_stated", source: {} }; return input(`scope: ${k}`, e.status, "", scopeGrade(e), e.source && e.source.quote ? { page: e.source.page ?? null, quote: e.source.quote } : {}); }),
      rule: { id: "tech.protection", formula: "DC protection, AC protection and earthing: in the offer, not shown in any document added, or stated as not included" },
      result: { included, excluded, notShown },
      limitations: [note("protection_not_sized")],
      questions: [...(excluded.concat(notShown).some((k) => k !== "earthing") ? [{ code: "q_protections" }] : []), ...(excluded.concat(notShown).includes("earthing") ? [{ code: "q_earthing" }] : [])],
    }));
  }

  // ---------- the battery and the inverter: the battery maker's own list when the register has it, else nothing computable
  if (sys.battery.present) {
    const batReg = registerFor(linesOf(offer, "battery"));
    const listed = batReg && invReg ? listedCompatible(batReg.entry, invReg.entry) : null;
    if (listed != null) {
      const confirmed = batReg.how === "confirmed" || invReg.how === "confirmed";
      const inputs = [
        input("battery model (register)", labelOf(batReg.entry), "", regGrade(batReg), regExtra(batReg)),
        input("inverter model (register)", labelOf(invReg.entry), "", regGrade(invReg), regExtra(invReg)),
      ];
      out.push(record({
        dimension: "technical", id: "tech.battery_link", code: listed ? "battery_link_listed" : "battery_link_not_listed", status: confirmed ? "estimated" : "stated", outcome: listed ? "ok" : "attention", inputs,
        rule: { id: "tech.battery_link", formula: "the inverter is on the battery maker's own list of compatible inverters" },
        result: { battery: labelOf(batReg.entry), inverter: labelOf(invReg.entry), listed },
        assumptions: confirmed ? [note("as_confirmed_model")] : [], limitations: [note("screening_only"), ...(batReg.entry.caveats || []).map((cv) => note("cav_" + cv))],
        questions: listed ? [] : [{ code: "q_compat_statement" }],
      }));
    } else {
      out.push(record({
        dimension: "technical", id: "tech.battery_link", code: "battery_link_unknown", status: "incomplete", outcome: "attention",
        inputs: sys.battery.inputs.filter(Boolean),
        rule: { id: "tech.battery_link", formula: "battery and inverter voltage, current and communication protocol must be stated compatible by the makers" },
        missing: [missing("battery_inverter_compat", "maker_statement", "q_compat_statement"), missing("battery_voltage_current", "datasheet", "q_tech_params")],
        limitations: [note("screening_only")], questions: [{ code: "q_compat_statement" }],
      }));
    }
  }

  // ---------- the equipment's own papers: for each main part, the maker's datasheet in VoltMira's register (the exact model, or the close
  // model you confirmed) or a datasheet you added for that model. A part with neither can be checked only on what the offer prints. This
  // says whether the papers exist, never that the equipment is good.
  {
    const batLines = sys.battery.present ? linesOf(offer, "battery") : [];
    const parts = [
      ["panel", panelLines, modReg, modSheet],
      // two inverters or more are still documented when their model is: the electrical checks need one, the papers do not
      ["inverter", invLines, invReg || (invLines.length ? registerFor(invLines) : null), invSheet || (invLines.length ? sheetFor(offer, "inverter") : null)],
      ["battery", batLines, batLines.length ? registerFor(batLines) : null, batLines.length ? sheetFor(offer, "battery") : null],
    ].filter(([, lines]) => lines.length);
    if (parts.length) {
      const how = (reg, sheet) => (reg && reg.how === "exact" ? "ds_register" : sheet ? "ds_added" : reg ? "ds_confirmed" : "ds_none");
      const rows = parts.map(([category, , reg, sheet]) => ({ category, source: how(reg, sheet), model: reg ? reg.entry.id : null }));
      const without = rows.filter((x) => x.source === "ds_none").map((x) => x.category);
      const grade = (s) => (s === "ds_register" || s === "ds_added" ? "datasheet" : s === "ds_confirmed" ? "user_entered" : "proposal");
      const none = without.length === rows.length;
      out.push(record({
        dimension: "evidence", id: "evidence.documentation", code: none ? "docs_none" : without.length ? "docs_some" : "docs_all",
        // a model you confirmed rests on your answer: the finding is then an estimate, as the electrical ones are
        status: none ? "incomplete" : rows.some((x) => x.source === "ds_confirmed") ? "estimated" : "stated", outcome: without.length ? "attention" : "ok",
        // with the same basis as the electrical inputs, so a report names the register as the register, not as a datasheet someone added;
        // `part` says which part each source covers, so "Based on" never pairs "no datasheet for the battery" with an unattributed register
        inputs: rows.map((x) => ({ ...input(`${x.category} datasheet`, x.source, "", grade(x.source)), part: x.category, ...(BASIS_OF_DS[x.source] ? { basis: BASIS_OF_DS[x.source] } : {}) })),
        rule: { id: "equipment.docs", formula: "each panel, inverter and battery of the offer: the maker's datasheet in VoltMira's register, or one you added for that model" },
        result: { parts: rows, without },
        assumptions: rows.some((x) => x.source === "ds_confirmed") ? [note("as_confirmed_model")] : [],
        missing: without.map((c) => missing(`datasheet_${c}`, "installer", "q_datasheets")),
        questions: without.length ? [{ code: "q_datasheets" }] : [],
      }));
    }
  }
  return out;
}
