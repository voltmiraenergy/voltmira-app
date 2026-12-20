// lib/skyShare.js: how much of the light on a roof side comes straight from the sun, month by month, and what the shade of
// what is drawn on the roof takes off a side's production. Pure, no I/O.
//
// Shade (lib/roofShade.js) is the share of the clear-day direct sun that chimneys, trees and other parts of the roof block,
// per month. It does not take the light from the open sky, which still reaches a shaded panel. So a side loses, each month,
// its shade times the direct share of that month's light on it:
//   kWh_m × (1 − shade_m × direct_m)
// (the user's decision of 2026-12-19: only the direct-sun share is lowered, and the offer says how much).
//
// The direct share comes from PVGIS's monthly radiation at the house (MRcalc, lib/pvgisSky.js): the sunlight on level ground
// each month and the share of it that is diffuse (Kd). On the side's own pitch and facing:
//   direct  = (1 − Kd) × H × Rb        Rb: clear-day direct sun on the side over that on level ground, from the sun's path
//   sky     = Kd × H × (1 + cos β) / 2  (light from the sky, taken as even across it)
//   ground  = 0.2 × H × (1 − cos β) / 2 (light reflected off the ground)
// and direct_m = direct / (direct + sky + ground). The sky is taken as unblocked: a tall tree also takes some sky light, so
// next to one the real loss can be a little more than this.
import { sunSteps } from "./sunPath.js";
import { downOf } from "./roofShapes.js";

const D2R = Math.PI / 180;
/** The share of light the ground reflects back up: the usual value for grass and soil. */
export const ALBEDO = 0.2;

const clamp01 = (v) => Math.max(0, Math.min(1, Number(v) || 0));
const twelve = (a) => Array.isArray(a) && a.length === 12 && a.every((v) => Number.isFinite(Number(v)));

/** A usable answer from lib/pvgisSky.js: twelve months of sunlight on level ground and its diffuse share. */
export function validSky(sky) {
  return !!sky && twelve(sky.hh) && twelve(sky.kd) && sky.hh.some((v) => Number(v) > 0);
}

/**
 * The share of each month's light on a side that comes straight from the sun, January first.
 * @param {{hh:number[], kd:number[]}} sky  lib/pvgisSky.js getSky
 * @param {{tiltDeg:number, azimuthDeg:number}} side  azimuth as PVGIS has it: 0 south, -90 east, 90 west
 * @param {object[]} steps  the sun's steps (lib/sunPath.js sunSteps) at the house
 * @returns {number[]|null}  twelve shares, 0 to 1; null without sky data
 */
export function directShares(sky, { tiltDeg, azimuthDeg } = {}, steps) {
  if (!validSky(sky) || !Array.isArray(steps)) return null;
  const tilt = Math.max(0, Math.min(90, Number(tiltDeg) || 0)) * D2R;
  const down = downOf(azimuthDeg);
  const n = [down[0] * Math.sin(tilt), down[1] * Math.sin(tilt), Math.cos(tilt)];
  const onSide = new Array(12).fill(0), onFlat = new Array(12).fill(0);
  for (const st of steps) {
    if (!st?.s || !(st.dni > 0) || !Number.isInteger(st.month) || st.month < 1 || st.month > 12) continue;
    const c = n[0] * st.s[0] + n[1] * st.s[1] + n[2] * st.s[2];
    if (c > 0) onSide[st.month - 1] += st.dni * c;
    if (st.s[2] > 0) onFlat[st.month - 1] += st.dni * st.s[2];
  }
  return Array.from({ length: 12 }, (_, m) => {
    const h = Number(sky.hh[m]) || 0, kd = clamp01(sky.kd[m]);
    if (!(h > 0) || !(onFlat[m] > 0)) return 0;
    const direct = (1 - kd) * h * (onSide[m] / onFlat[m]);
    const fromSky = kd * h * ((1 + Math.cos(tilt)) / 2);
    const ground = ALBEDO * h * ((1 - Math.cos(tilt)) / 2);
    const all = direct + fromSky + ground;
    return all > 0 ? Math.round((direct / all) * 10000) / 10000 : 0;
  });
}

/**
 * Each month's share of a side's energy that the shade takes: shade_m × direct_m. Saved with the side
 * (site_design.sides[].shadeLoss), so a fresh PVGIS lookup for the side gets the same shade taken off.
 * @param {number[]} shadeMonthly  lib/roofShade.js, the side's share of direct sun blocked each month, 0 to 1
 * @param {number[]} direct  directShares()
 * @returns {number[]|null}
 */
export function lossOf(shadeMonthly, direct) {
  if (!twelve(shadeMonthly) || !twelve(direct)) return null;
  return shadeMonthly.map((v, m) => Math.round(clamp01(v) * clamp01(direct[m]) * 10000) / 10000);
}

/** A usable shadeLoss: twelve shares, 0 to 1. */
export const validLoss = (loss) => twelve(loss) && loss.every((v) => Number(v) >= 0 && Number(v) <= 1);

/**
 * A side's yield with each month's loss taken off: kWh_m × (1 − loss_m).
 * @param {{yieldPerKwp:number, monthlyShape:number[]}} y  the side's yield (PVGIS); monthlyShape: twelve month weights
 * @param {number[]} loss  lossOf()
 * @returns {{yieldPerKwp:number, monthlyShape:number[], shadePct:number}|null}  shadePct: the energy lost, per cent of
 *   the year's; null when something needed is missing (the production is then left as it was, and said so)
 */
export function withLoss(y, loss) {
  const total = Number(y?.yieldPerKwp);
  if (!(total > 0) || !twelve(y?.monthlyShape) || !validLoss(loss)) return null;
  const sum = y.monthlyShape.reduce((a, v) => a + (Number(v) || 0), 0);
  if (!(sum > 0)) return null;
  const after = y.monthlyShape.map((v, m) => ((total * (Number(v) || 0)) / sum) * (1 - Number(loss[m])));
  const left = after.reduce((a, v) => a + v, 0);
  if (!(left > 0)) return null;
  return { yieldPerKwp: left, monthlyShape: after.map((v) => (v / left) * 12), shadePct: Math.round((1 - left / total) * 1000) / 10 };
}

/**
 * A side's yield with its shade taken off, month by month: kWh_m × (1 − shade_m × direct_m).
 * @param {{yieldPerKwp:number, monthlyShape:number[]}} y
 * @param {number[]} shadeMonthly  lib/roofShade.js
 * @param {number[]} direct  directShares()
 */
export function withShade(y, shadeMonthly, direct) {
  return withLoss(y, lossOf(shadeMonthly, direct));
}

/**
 * The energy the shade takes off the whole roof, per cent: the sides' losses weighted by what each would make
 * unshaded (its kWh with the shade, over 1 − its shadePct).
 * @param {{kwh:number|null, shadePct?:number|null}[]} sides  lib/sideYield.js sideSummaries, or the offer's sides
 * @returns {number|null}  null when no side has its shade counted
 */
export function roofShadePct(sides) {
  let raw = 0, left = 0;
  for (const s of Array.isArray(sides) ? sides : []) {
    const kwh = Number(s?.kwh), p = s?.shadePct;
    if (!(kwh > 0) || p == null || !Number.isFinite(Number(p)) || Number(p) < 0 || Number(p) >= 100) continue;
    raw += kwh / (1 - Number(p) / 100);
    left += kwh;
  }
  return raw > 0 ? Math.round((1 - left / raw) * 1000) / 10 : null;
}

/** The sun's steps at a place, once per place (they do not change while a roof is designed). */
const stepCache = new Map();
export function stepsAt(lat, lon) {
  const k = `${Number(lat).toFixed(3)},${Number(lon).toFixed(3)}`;
  if (!stepCache.has(k)) stepCache.set(k, sunSteps(Number(lat), Number(lon)));
  return stepCache.get(k);
}

/**
 * The sky data for a place, from the app's own endpoint (app/api/pvgis/sky/route.js). Never throws: null when it fails.
 * @param {number} lat
 * @param {number} lon
 * @param {typeof fetch} [fetchImpl]
 */
export async function fetchSky(lat, lon, fetchImpl = globalThis.fetch) {
  try {
    const r = await fetchImpl(`/api/pvgis/sky?lat=${Number(lat).toFixed(4)}&lon=${Number(lon).toFixed(4)}`);
    if (!r.ok) return null;
    const j = await r.json();
    return validSky(j) ? { hh: j.hh.map(Number), kd: j.kd.map(Number) } : null;
  } catch { return null; }
}
