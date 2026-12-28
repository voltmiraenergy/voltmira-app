// lib/studioSystem.js — how the parts picked for a Workshop job go together: modules, inverters, strings, and what does not fit.
//
// The Workshop had its own string rule: a fixed +13 % for the cold, strings of about 5.5 kW whatever the inverter took, one inverter for
// any size, and the green "these parts work together" as soon as that one voltage passed, also for a 100 kW inverter on a 5 kW roof or a
// single-phase one on a three-phase connection (2026-12-28). It now uses the rules of the quote's design check (lib/stringDesign.js):
// Moldova's -25 °C, the panel's own coefficient, the inverter's own window.
//
// Pure.
import { stringRange } from "./stringDesign.js";

/** "2 × 8", or "1 × 8 + 1 × 7" when the modules do not divide evenly: every module once, the longest strings first. */
export function stringLayout({ modules, strings }) {
  const n = Math.max(1, strings), short = Math.floor(modules / n), longer = modules - short * n;
  return [[longer, short + 1], [n - longer, short]].filter(([k, m]) => k > 0 && m > 0).map(([k, m]) => `${k} × ${m}`).join(" + ");
}

/** Panels per inverter power: above it another inverter is needed; below it the inverter is far too large for the roof. */
export const DCAC_MAX = 1.3, DCAC_MIN = 0.55;

/**
 * @param {{ kw: number, phases?: number, market?: string }} job
 * @param {{ panel: object, inverter: object }} sys  supplier catalog rows
 * @returns {{ modules, dcKw, inverters, acKw, dcac, strings, perString, vocCold, coldT, maxDcV, issues: ("phases"|"voltage"|"short"|"large")[] }}
 */
export function systemLayout(job, { panel, inverter }) {
  const modules = Math.max(1, Math.ceil(((Number(job?.kw) || 0) * 1000) / panel.watt - 1e-9));
  const dcKw = (modules * panel.watt) / 1000;
  const unitKw = Number(inverter?.kw) || 0;
  const inverters = unitKw > 0 ? Math.max(1, Math.ceil(dcKw / (unitKw * DCAC_MAX) - 1e-9)) : 1;
  const acKw = inverters * unitKw;
  const range = stringRange(panel, inverter, job?.market);
  const strings = Math.max(inverters, range.max > 0 ? Math.ceil(modules / range.max) : 1);
  const perString = Math.ceil(modules / strings);
  const vocCold = perString * range.vocCold;
  const issues = [];
  if (inverter?.phases && job?.phases && Number(inverter.phases) !== Number(job.phases)) issues.push("phases");
  if (!range.possible || (inverter?.maxDcV > 0 && vocCold > inverter.maxDcV)) issues.push("voltage");
  else if (Math.floor(modules / strings) < range.min) issues.push("short");
  const dcac = acKw > 0 ? dcKw / acKw : 0;
  if (acKw > 0 && dcac < DCAC_MIN) issues.push("large");
  return { modules, dcKw, inverters, acKw, dcac, strings, perString, vocCold, coldT: range.coldT, maxDcV: Number(inverter?.maxDcV) || 0, issues };
}
