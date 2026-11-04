// lib/assessTechnical.js — a string-sizing SCREENING from the technical values the person entered (engine/electrical.js), and what stays unknown.
//
// Until the datasheet reader and a verified equipment library exist (Session 3) every module and inverter value here is `user_entered`:
// the person typed it, maybe from a datasheet, and it is never treated as manufacturer data. So these records are at most "estimated";
// a limit shown as exceeded only by typed values is "estimated" with outcome "problem" and the plain limitation "based on values you
// typed: check them against the datasheet" (engine/evidence.js). With the values missing, a check is "incomplete" and lists them.
//
// This is a preliminary screening, not a design verification: it never cites a standard, never fills in a default, never uses a
// representative panel, and treats the site's recorded temperature extremes as context to read, never as a design temperature.
import { record, input, note, missing } from "@voltmira/engine/evidence";
import { screenStrings, PARAM } from "@voltmira/engine/electrical";
import { linesOf, field, fv } from "./assessCommon.js";
import { toKw } from "./offerModel.js";

const UNITS = { "module.voc": "V", "module.vmp": "V", "module.isc": "A", "module.imp": "A", "module.pmax": "W", "module.tcVocPct": "%/K", "module.tcVmpPct": "%/K", "module.tcPmaxPct": "%/K", "module.noct": "C", "module.maxSystemV": "V", "inverter.maxDcV": "V", "inverter.mpptMinV": "V", "inverter.mpptMaxV": "V", "inverter.maxInputA": "A", "inverter.maxIscA": "A", "inverter.maxDcKw": "kW", "inverter.acKw": "kW", "layout.modulesPerString": "", "layout.stringsPerMppt": "", "layout.mpptsUsed": "", "design.coldC": "C", "design.hotCellC": "C" };

const CHECK_PARAMS = {
  voc_cold: ["module.voc", "module.tcVocPct", "layout.modulesPerString", "inverter.maxDcV", "module.maxSystemV", "design.coldC"],
  vmp_hot: ["module.vmp", "module.tcVmpPct", "layout.modulesPerString", "inverter.mpptMinV", "design.hotCellC", "module.noct"],
  vmp_cold: ["module.vmp", "module.tcVmpPct", "layout.modulesPerString", "inverter.mpptMaxV", "design.coldC"],
  isc: ["module.isc", "layout.stringsPerMppt", "inverter.maxIscA"],
  imp: ["module.imp", "layout.stringsPerMppt", "inverter.maxInputA"],
  dc_power: ["module.pmax", "layout.modulesPerString", "layout.stringsPerMppt", "layout.mpptsUsed", "inverter.maxDcKw", "inverter.acKw"],
};
const FORMULA = {
  voc_cold: "N x Voc(T) = limit, with Voc(T) = Voc x (1 + tcVoc/100 x (T - 25)); the margin is T = 25 + (limit / (N x Voc) - 1) / (tcVoc/100); the limit is the lower of the inverter's maximum DC voltage and the module's maximum system voltage",
  vmp_hot: "N x Vmp(T) = MPPT minimum, with Vmp(T) = Vmp x (1 + tcVmp/100 x (T - 25)); the margin is the cell temperature at which the string reaches the bottom of the MPPT window",
  vmp_cold: "N x Vmp(T) = MPPT maximum; the margin is the temperature at which the string reaches the top of the MPPT window",
  isc: "strings on one input x module Isc <= the inverter's short-circuit current limit per input",
  imp: "strings on one input x module Imp <= the inverter's operating input current per input",
  dc_power: "modules x module Pmax <= the inverter's maximum DC power; DC/AC = array kW / inverter AC kW",
};

const get = (o, path) => path.split(".").reduce((x, k) => (x == null ? undefined : x[k]), o);

export function assessTechnical(ctx) {
  const { offer, sys, tech } = ctx;
  const out = [];

  // a module's power can come from the offer's panel line when the person did not type it (one panel line, a rating in W)
  const panelLines = linesOf(offer, "panel").filter((l) => fv(l.unitRating) != null && toKw(fv(l.unitRating), l.ratingUnit) != null);
  const wpFromOffer = panelLines.length === 1 ? Math.round(toKw(fv(panelLines[0].unitRating), panelLines[0].ratingUnit) * 1000) : null;
  const typed = tech || {};
  const mod = { ...(typed.module || {}) };
  const usedOfferWp = (mod.pmax == null || mod.pmax === "") && wpFromOffer != null;
  if (usedOfferWp) mod.pmax = wpFromOffer;
  const inv = { ...(typed.inverter || {}) };
  if ((inv.acKw == null || inv.acKw === "") && sys.ac.value != null) inv.acKw = sys.ac.value;
  const layout = typed.layout || {};
  const design = typed.design || {};
  const context = ctx.climate && ctx.climate.tMinC != null ? { coldMinC: ctx.climate.tMinC, hotMaxC: ctx.climate.tMaxC ?? null } : {};

  const anyTyped = ["module", "inverter", "layout", "design"].some((k) => Object.values(typed[k] || {}).some((v) => v != null && v !== ""));
  const climateSource = ctx.climate && ctx.climate.tMinC != null ? [{ name: `${ctx.climate.db || "NASA POWER"} ${ctx.climate.period || ""}: historical reanalysis at this location, smoothed, not a design temperature`, url: "https://power.larc.nasa.gov/", date: ctx.climate.period || "", verification: "verified" }] : [];

  if (!anyTyped) {
    // nothing was entered: one honest record instead of six empty ones
    const all = [...new Set(Object.values(CHECK_PARAMS).flat())].filter((p) => !p.startsWith("design.") && p !== "module.noct" && p !== "module.maxSystemV" && p !== "inverter.acKw");
    out.push(record({
      dimension: "technical", id: "tech.string", code: "string_not_checked", status: "incomplete", outcome: "attention",
      rule: { id: "tech.string", formula: "string voltage and current limits of the modules in this layout against the inverter's limits" },
      missing: all.map((p) => missing(p, p.startsWith("layout.") ? "installer" : "datasheet", p.startsWith("layout.") ? "q_string_layout" : "q_tech_params")),
      limitations: [note("screening_only")], questions: [{ code: "q_tech_params" }, { code: "q_string_layout" }, { code: "q_datasheets" }],
    }));
  } else {
    const r = screenStrings({ module: mod, inverter: inv, layout, design, context });
    const resolve = (name) => {
      const v = get({ module: mod, inverter: inv, layout, design }, name);
      if (v == null || v === "") return null;
      const grade = name === "module.pmax" && usedOfferWp ? "proposal" : name === "inverter.acKw" && typed.inverter?.acKw == null ? "proposal" : "user_entered";
      return input(name, Number(v), UNITS[name] ?? "", grade);
    };
    for (const c of r.checks) {
      const params = CHECK_PARAMS[c.id];
      const inputs = params.map(resolve).filter(Boolean);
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
      const problem = c.result === "problem";
      const pair = c.id === "voc_cold" && v.atDesign ? [v.atDesign.volts, v.limitV] : c.id === "vmp_hot" && v.atDesign ? [v.atDesign.volts, v.limitV] : c.id === "isc" || c.id === "imp" ? [v.totalA, v.limitA] : c.id === "dc_power" ? [v.arrayKw, v.limitKw] : null;
      const needsDesignTemp = ["voc_cold", "vmp_hot", "vmp_cold"].includes(c.id) && !v.designGiven;
      const limitations = [note("screening_only"), ...(c.id.startsWith("v") ? [note("design_temp_governs")] : []), ...(["isc", "imp"].includes(c.id) ? [note("no_irradiance_factor")] : []), note("no_cable_protection")];
      const questions = [
        ...(needsDesignTemp ? [{ code: "q_design_temps" }] : []),
        ...(problem ? [{ code: "q_string_layout" }] : []),
        ...(["isc", "imp"].includes(c.id) && (c.result !== "ok" || (v.headroomPct != null && v.headroomPct < 25)) ? [{ code: "q_current_factors" }] : []),
        ...(c.id === "dc_power" && c.result !== "ok" ? [{ code: "q_dc_oversize" }] : []),
      ];
      out.push(record({
        ...base, code: `string_${c.id}_${c.result}`, status: problem && pair ? "incompatible" : "estimated", outcome: c.result, inputs,
        result: { ...v, ...(problem && pair ? { values: pair } : {}) },
        assumptions: [...(needsDesignTemp ? [note("no_design_temp")] : []), note("as_typed_values")], limitations, questions,
      }));
    }

    // the layout against the panels the offer lists
    const offered = linesOf(offer, "panel").reduce((a, l) => a + (fv(l.quantity) ?? 0), 0);
    if (r.layout.modules != null && offered > 0) {
      const same = r.layout.modules === offered;
      out.push(record({
        dimension: "technical", id: "tech.string.layout_count", code: same ? "layout_count_ok" : "layout_count_off", status: "estimated", outcome: same ? "ok" : "attention",
        inputs: [...["layout.modulesPerString", "layout.stringsPerMppt", "layout.mpptsUsed"].map(resolve).filter(Boolean), ...linesOf(offer, "panel").map((l) => field(`panel quantity (${l.id})`, l.quantity)).filter(Boolean)],
        rule: { id: "string.layout_count", formula: "modules per string x strings per input x inputs used = panels in the offer" },
        result: { layoutModules: r.layout.modules, offeredPanels: offered, ...(same ? {} : { values: [r.layout.modules, offered] }) },
        limitations: [note("screening_only")], questions: same ? [] : [{ code: "q_string_layout" }],
        assumptions: [note("as_typed_layout")],
      }));
    }
  }

  // the battery and the inverter: nothing computable without the maker's statement
  if (sys.battery.present) {
    out.push(record({
      dimension: "technical", id: "tech.battery_link", code: "battery_link_unknown", status: "incomplete", outcome: "attention",
      inputs: sys.battery.inputs.filter(Boolean),
      rule: { id: "tech.battery_link", formula: "battery and inverter voltage, current and communication protocol must be stated compatible by the makers" },
      missing: [missing("battery_inverter_compat", "maker_statement", "q_compat_statement"), missing("battery_voltage_current", "datasheet", "q_tech_params")],
      limitations: [note("screening_only")], questions: [{ code: "q_compat_statement" }],
    }));
  }
  return out;
}
