// lib/powerCheck.js: whether the connection approval, the drawing and the
// offer state the same power. An operator, a bank and an installer each read a
// different paper, and a plant approved for 8 MW, drawn for 9 and priced for 10
// is refused late. Each place's own figure is set side by side, and what
// differs by more than it may is said.
//
// Panels (DC) are compared with panels and what goes to the grid (AC) with the
// approval, never one with the other: panels above the inverters' power are
// normal. Pure.
import { plantExport } from "./plantFinance.js";
import { layoutFor } from "./plantLayout.js";
import { permitItem, gridSteps } from "./plantPermits.js";
import { productionPower } from "./gridPower.js";
import { panelPower } from "./panelSizing.js";

/** How far two statements of one power may sit apart: rounding, or the last table of a row. */
export const TOLERANCE = 0.02;
/** An approval this much above the plant is probably another plant's. */
export const UNUSED_SHARE = 0.25;

const differ = (a, b, slack = 0) => Math.abs(a - b) > Math.max(slack, TOLERANCE * Math.max(a, b)) + 1e-9;
const r3 = (x) => (x == null ? null : Math.round(x * 1000) / 1000);

/**
 * A plant's power in each place, MW (MWp for panels).
 * @param {object} pl  a normalised plant
 * @returns {{ rows: {id:"figures"|"equipment"|"drawing"|"approval", dc:number|null, wind:number|null, ac:number|null}[],
 *   issues: {id:string, level:"stop"|"check", a?:number, b?:number, unit?:string}[], missing:string[] }}
 */
export function plantPowerCheck(pl) {
  const rows = [], issues = [], missing = [];
  if (!pl?.solar && !pl?.wind) return { rows, issues, missing };
  const eq = pl.equipment;
  const ex = pl.solar ? plantExport(pl) : null;
  const dc = pl.solar?.mwp ?? null, wind = pl.wind?.mw ?? null;
  // what the plant could put on the line, before any limit: the inverters and the turbines
  const solarAc = ex?.acMw ?? null;
  const send = pl.solar && solarAc == null ? null : (solarAc || 0) + (wind || 0);
  rows.push({ id: "figures", dc, wind, ac: r3(send) });

  // ---- the equipment list
  const eqDc = eq?.modules?.count > 0 && eq.modules.wp > 0 ? (eq.modules.count * eq.modules.wp) / 1e6 : null;
  const eqAc = eq?.inverters?.count > 0 && eq.inverters.kw > 0 ? (eq.inverters.count * eq.inverters.kw) / 1000 : null;
  const eqWind = eq?.turbines?.count > 0 && eq.turbines.mw > 0 ? eq.turbines.count * eq.turbines.mw : null;
  if (eqDc != null || eqAc != null || eqWind != null) rows.push({ id: "equipment", dc: pl.solar ? r3(eqDc) : null, wind: pl.wind ? r3(eqWind) : null, ac: null });
  if (pl.solar && eqDc != null && differ(eqDc, dc)) issues.push({ id: "eq_pv", level: "check", a: eqDc, b: dc, unit: "MWp" });
  if (pl.solar && eqAc != null && pl.solar.acMw > 0 && differ(eqAc, pl.solar.acMw)) issues.push({ id: "eq_ac", level: "check", a: eqAc, b: pl.solar.acMw, unit: "MW" });
  if (pl.wind && eqWind != null && differ(eqWind, wind)) issues.push({ id: "eq_wind", level: "check", a: eqWind, b: wind, unit: "MW" });

  // ---- the drawing: the tables and turbines placed on the plots
  const lay = pl.solar && pl.layout ? layoutFor(pl) : null;
  const s = lay?.result?.stats;
  if (s && (s.modulesPlaced > 0 || s.turbineCount > 0)) {
    const perTurbine = pl.wind ? pl.wind.mw / Math.max(1, pl.wind.turbines) : 0;
    rows.push({ id: "drawing", dc: r3(s.mwpPlaced), wind: pl.wind ? r3(s.turbineCount * perTurbine) : null, ac: null });
    // the last table is whole: up to one table more than the plant needs is not a difference
    if (differ(s.mwpPlaced, dc, (s.kwpPerTable || 0) / 1000)) issues.push({ id: "draw_pv", level: "check", a: s.mwpPlaced, b: dc, unit: "MWp" });
    if (pl.wind && s.turbineCount !== s.needTurbines) issues.push({ id: "draw_wind", level: "check", a: s.turbineCount, b: s.needTurbines, unit: "" });
  } else if (pl.solar) missing.push("drawing");

  // ---- the approval
  const steps = gridSteps(pl.permits);
  const done = (steps ? steps.find((x) => x.id === "approval") : permitItem(pl.permits, "grid")).status === "done";
  if (pl.exportMw > 0) {
    rows.push({ id: "approval", dc: null, wind: null, ac: pl.exportMw });
    if (send == null) missing.push("inverters");
    if (send != null && differ(send, pl.exportMw)) {
      if (send > pl.exportMw) issues.push({ id: "over", level: "check", a: send, b: pl.exportMw, unit: "MW" });
      else if (send < pl.exportMw * (1 - UNUSED_SHARE)) issues.push({ id: "under", level: "check", a: send, b: pl.exportMw, unit: "MW" });
    }
  } else if (done) issues.push({ id: "no_mw", level: "check" });
  else missing.push("approval");
  return { rows, issues, missing };
}

/**
 * The same for a quote (a roof or a small ground system), kW.
 * @param {object} q
 * @param {number} q.kw  the offer's power, kWp
 * @param {object[]} [q.bom]
 * @param {boolean} [q.batt] @param {number} [q.batt_kwh]
 * @param {{count:number}[]|null} [q.sides]  the sides drawn in the roof designer (site_design.sides)
 * @param {number|null} [q.approvedKw]  as printed on the operator's approval
 */
export function quotePowerCheck({ kw, bom = [], batt = false, batt_kwh = 0, sides = null, approvedKw = null } = {}) {
  const rows = [], issues = [], missing = [];
  const dc = Number(kw) || 0;
  if (!(dc > 0)) return { rows, issues, missing };
  const pw = productionPower({ kw: dc, bom, batt, batt_kwh });
  rows.push({ id: "offer", dc, wind: null, ac: pw.fromInverter ? pw.kw : null });
  const drawn = (Array.isArray(sides) ? sides : []).reduce((s, x) => s + (Number(x?.count) || 0), 0);
  // the drawing counts panels: their rating comes from the offer's one panel line, or is not known
  const pp = panelPower(bom);
  const watt = pp?.known && new Set(pp.lines.map((l) => l.watt)).size === 1 ? pp.lines[0].watt : 0;
  if (drawn > 0 && watt > 0) {
    const roof = (drawn * watt) / 1000;
    rows.push({ id: "roof", dc: Math.round(roof * 100) / 100, wind: null, ac: null });
    if (differ(roof, dc, 0.05)) issues.push({ id: "roof", level: "check", a: roof, b: dc, unit: "kWp" });
  } else missing.push(drawn > 0 ? "panels" : "drawing");
  const ap = Number(approvedKw) || 0;
  if (ap > 0) {
    rows.push({ id: "approval", dc: null, wind: null, ac: ap });
    if (!pw.fromInverter) missing.push("inverters");
    if (pw.fromInverter && differ(pw.kw, ap, 0.05)) {
      if (pw.kw > ap) issues.push({ id: "q_over", level: "stop", a: pw.kw, b: ap, unit: "kW" });
      else if (pw.kw < ap * (1 - UNUSED_SHARE)) issues.push({ id: "q_under", level: "check", a: pw.kw, b: ap, unit: "kW" });
    }
  } else missing.push("approval");
  return { rows, issues, missing };
}
