// lib/sunPath.js: the sun through a year at one place, for the roof designer's shading (lib/roofShade.js).
// The sun's position is the one the homepage's sun already uses and tests (public/landing/v11/sunmath.js, NOAA-style formulae,
// about 0.01 degree), so there is one formula in the codebase, not two.
// The strength of the direct sun on a clear day: Meinel & Meinel (1976), DNI = 1353 x 0.7^(AM^0.678) W/m2, with the air mass
// of Kasten & Young (1989). Clouds are not modelled: the shading figures are shares of the clear-day direct sun, and say so.
import { sunPosition } from "../public/landing/v11/sunmath.js";

export { sunPosition };

const D2R = Math.PI / 180;

/** Kasten & Young (1989): the relative air mass at a sun elevation in degrees. */
export function airMass(elDeg) {
  if (!(elDeg > 0)) return Infinity;
  return 1 / (Math.sin(elDeg * D2R) + 0.50572 * Math.pow(elDeg + 6.07995, -1.6364));
}

/** Direct (beam) sun on a clear day, W/m2 facing the sun, at a sun elevation in degrees (Meinel & Meinel 1976). */
export function clearSkyDni(elDeg) {
  if (!(elDeg > 0)) return 0;
  return 1353 * Math.pow(0.7, Math.pow(airMass(elDeg), 0.678));
}

/**
 * The sun through a year: the 15th of every month, every `stepMin` minutes while it stands above `minEl` degrees.
 * Each step: the month, the elevation and compass azimuth (degrees clockwise from north), the unit vector toward the sun in local
 * metres (x east, y north, z up), and the clear-day direct sun.
 * @returns {{month:number, el:number, az:number, s:number[], dni:number}[]}
 */
export function sunSteps(lat, lon, { year = 2026, stepMin = 30, minEl = 2 } = {}) {
  const out = [];
  if (!Number.isFinite(Number(lat)) || !Number.isFinite(Number(lon))) return out;
  for (let m = 0; m < 12; m++) {
    for (let min = 0; min < 1440; min += stepMin) {
      const p = sunPosition(Date.UTC(year, m, 15, 0, min), Number(lat), Number(lon));
      if (!(p.elevation > minEl)) continue;
      const e = p.elevation * D2R, a = p.azimuth * D2R;
      out.push({ month: m + 1, el: p.elevation, az: p.azimuth, s: [Math.sin(a) * Math.cos(e), Math.cos(a) * Math.cos(e), Math.sin(e)], dni: clearSkyDni(p.elevation) });
    }
  }
  return out;
}
