// lib/preflightText.js — a pre-send finding (lib/preflight.js) as a sentence,
// in the reader's language. The words are lib/bankText.js pf_*. Pure.
import { bt } from "./bankText.js";
import { plt } from "./plantText.js";
import { num } from "./portfolioFormat.js";

/** @param {{id:string, level:string, part?:string, [k:string]:any}} f */
export function checkText(f, lang = "en") {
  const part = f.part ? plt(f.part === "wind" ? "c_wind" : "c_solar", lang) : "";
  switch (f.id) {
    case "cf_range": return bt("pf_cf_range", lang, { part, cf: num(f.cf * 100, lang, 1), lo: num(f.lo * 100, lang, 0), hi: num(f.hi * 100, lang, 0) });
    case "study_vs_public": return bt("pf_study_vs_public", lang, { part, x: num(Math.abs(f.ratio - 1) * 100, lang, 0), dir: bt(f.ratio > 1 ? "pf_above" : "pf_below", lang) });
    case "study_old": return bt("pf_study_old", lang, { part, date: f.date, years: f.years });
    case "eq_total": return bt("pf_eq_total", lang, { item: plt("eq_" + f.item, lang), total: num(f.total, lang, 2), declared: num(f.declared, lang, 2), unit: f.unit, pct: num(Math.abs(f.pct), lang, 1) });
    case "eq_transformer": return bt("pf_eq_transformer", lang, { mva: num(f.mva, lang, 1), mw: num(f.mw, lang, 1) });
    case "eq_catalogue": return bt("pf_eq_catalogue", lang, { part: plt("eq_" + f.part, lang), catalogue: num(f.catalogue, lang, 1), entered: num(f.entered, lang, 1), unit: f.unit });
    case "eq_tilt": return bt("pf_eq_tilt", lang, { at_t: num(f.at.tilt, lang, 0), at_a: num(f.at.azimuth, lang, 0), d_t: num(f.design.tilt, lang, 0), d_a: num(f.design.azimuth, lang, 0) });
    case "climate_moved": return bt("pf_climate_moved", lang, { km: num(f.km, lang, 1) });
    case "turbines_small": return bt("pf_turbines_small", lang, { n: f.n, need: f.need });
    case "layout_small": return bt("pf_layout_small", lang, { fit: num(f.fit, lang, 1), need: num(f.need, lang, 1) });
    case "dcac_range": return bt("pf_dcac_range", lang, { r: num(f.r, lang, 2), lo: num(f.lo, lang, 1), hi: num(f.hi, lang, 1) });
    case "atr_over": case "atr_under": return bt("pf_" + f.id, lang, { a: num(f.a, lang, 2), b: num(f.b, lang, 2) });
    case "clip_high": return bt("pf_clip_high", lang, { x: num(f.x, lang, 1) });
    case "dup_file": return bt("pf_dup_file", lang, { name: f.name });
    case "done_no_doc": return bt("pf_done_no_doc", lang, { item: plt("pm_" + f.item, lang) });
    default: return bt("pf_" + f.id, lang, { part });
  }
}
