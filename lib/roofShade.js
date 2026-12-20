// lib/roofShade.js: how much of the year's direct sun each panel loses to what stands round it. Pure geometry, no I/O.
//
// The roof in local metres (x east, y north, z up). Each side is a sloped plane: its own step height (`heightM`, above the
// lowest roof) plus the rise up its slope from its lowest corner. Things that can stand in the sun's way:
//  - an obstacle (a chimney, a vent, a dormer, a tree): its outline raised from the roof surface under its middle (or from the
//    lowest roof, off the roof) to its height above that roof (`heightM`, as the designer records it);
//  - every other side of the roof: a higher level, the far side of a ridge, the wing of an L.
// For each panel, five points (its middle and four quarter points) look toward the sun on the 15th of each month, every half
// hour (lib/sunPath.js). A step counts by the direct sun that would reach the panel then on a clear day: the clear-sky beam
// times the cosine of its angle to the panel. The loss is the share of that sun the obstacles take, over the year.
// Light from the open sky is not counted: a shaded panel still gets some, so the energy lost is less than this share, and the
// designer says so. Rows of racks on a flat roof shading each other are kept apart by the row spacing rule instead
// (lib/roofLayout.js fitPanels, no shade 10:00 to 14:00 on 21 December) and are not counted again here.
import { project, RACK_ROOFS } from "./roofLayout.js";
import { downOf } from "./roofShapes.js";
import { sunSteps } from "./sunPath.js";

const D2R = Math.PI / 180;
const ROOF_TOL = 0.05;   // metres: a ray grazing a shared ridge is not a shadow
const LIFT = 0.1;        // a panel stands about 10 cm off a pitched roof
const LIFT_RACK = 0.25;  // and its middle about 25 cm above a flat roof on racks

function pip([px, py], ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function bbox(ring) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const [x, y] of ring) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return { x0, x1, y0, y1 };
}
const boxDist = ([x, y], b) => Math.hypot(Math.max(b.x0 - x, 0, x - b.x1), Math.max(b.y0 - y, 0, y - b.y1));

// Where a horizontal ray from p along the unit vector h enters and leaves a polygon: [from, to] distances along the ray.
function spans(p, h, ring) {
  const us = [];
  for (let i = 0, n = ring.length; i < n; i++) {
    const a = ring[i], b = ring[(i + 1) % n];
    const ex = b[0] - a[0], ey = b[1] - a[1];
    const den = h[0] * ey - h[1] * ex;
    if (Math.abs(den) < 1e-12) continue;
    const wx = a[0] - p[0], wy = a[1] - p[1];
    const u = (wx * ey - wy * ex) / den, v = (wx * h[1] - wy * h[0]) / den;
    if (u > 1e-9 && v >= 0 && v < 1) us.push(u);
  }
  us.sort((a, b) => a - b);
  const list = pip(p, ring) ? [0, ...us] : us;
  const out = [];
  for (let i = 0; i + 1 < list.length; i += 2) out.push([list[i], list[i + 1]]);
  return out;
}

// A roof side as a surface: its outline in metres, the height of any point on it, and its panels' facing.
function surfaceOf(pl, lat0, lon0) {
  const xy = project(pl.polygon, lat0, lon0);
  const rack = RACK_ROOFS.includes(pl.roofType);
  const tilt = Math.max(0, Math.min(60, Number(pl.tiltDeg) || 0));
  const az = Number(pl.azimuthDeg) || 0;
  const down = downOf(az);
  const up = [-down[0], -down[1]];
  const slope = rack ? 0 : Math.tan(tilt * D2R);
  const low = Math.min(...xy.map((p) => p[0] * up[0] + p[1] * up[1]));
  const h0 = Math.max(0, Number(pl.heightM) || 0);
  const z = (p) => h0 + slope * (p[0] * up[0] + p[1] * up[1] - low);
  // the panels lie on the roof, or on racks at the side's angle facing its way: the same normal either way
  const n = [down[0] * Math.sin(tilt * D2R), down[1] * Math.sin(tilt * D2R), Math.cos(tilt * D2R)];
  return { id: pl.id, xy, z, zmax: Math.max(...xy.map(z)), box: bbox(xy), n, lift: rack ? LIFT_RACK : LIFT };
}

/**
 * The share of the clear-day direct sun each fitted panel loses to shade over a year.
 * @param {{planes?:object[], obstacles?:object[]}} siteDesign  the roof as the designer saves it
 * @param {{id:string, panels:number[][][]}[]} fits  the panels on each side (lib/roofLayout.js fitSidesFor, after limitPanels)
 * @param {{steps?:object[]}} [opts]  the sun's steps (lib/sunPath.js sunSteps); worked out from the roof's place when left out
 * @returns {{sides:{id:string, lossPct:number, panels:number[], monthly:number[]}[], lossPct:number}}  panels: each panel's loss, 0 to 1,
 *   in fit order; monthly: the side's loss in each month, 0 to 1, January first (what lib/skyShare.js withShade takes off the
 *   production, by the direct share of each month's light)
 */
export function roofShade(siteDesign, fits, opts = {}) {
  const planes = (Array.isArray(siteDesign?.planes) ? siteDesign.planes : []).filter((p) => Array.isArray(p?.polygon) && p.polygon.length >= 3);
  const list = (Array.isArray(fits) ? fits : []).filter((f) => Array.isArray(f?.panels) && f.panels.length);
  if (!planes.length || !list.length) return { sides: [], lossPct: 0 };
  const [lat0, lon0] = planes[0].polygon[0];
  const surfaces = planes.map((pl) => surfaceOf(pl, lat0, lon0));
  const byId = new Map(surfaces.map((s) => [s.id, s]));
  const steps = Array.isArray(opts.steps) ? opts.steps : sunSteps(lat0, lon0);

  // what stands on the roof: raised from the surface under its middle, or from the lowest roof when it stands off the roof
  const boxes = [];
  for (const o of Array.isArray(siteDesign?.obstacles) ? siteDesign.obstacles : []) {
    if (!Array.isArray(o?.polygon) || o.polygon.length < 3) continue;
    const h = Number(o.heightM);
    if (!(h > 0)) continue;
    const xy = project(o.polygon, lat0, lon0);
    const mid = [xy.reduce((s, p) => s + p[0], 0) / xy.length, xy.reduce((s, p) => s + p[1], 0) / xy.length];
    const under = surfaces.find((s) => pip(mid, s.xy));
    const zb = under ? under.z(mid) : 0;
    boxes.push({ xy, zb, zt: zb + h, box: bbox(xy) });
  }

  // the sun's steps once: the horizontal direction and how fast a ray climbs
  const sun = steps.filter((st) => st && st.s && st.dni > 0).map((st) => {
    const hl = Math.hypot(st.s[0], st.s[1]) || 1e-9;
    return { s: st.s, dni: st.dni, month: st.month, h: [st.s[0] / hl, st.s[1] / hl], rise: st.s[2] / hl };
  });

  function blocked(p, pz, sid, st) {
    for (const b of boxes) {
      if (b.zt <= pz) continue;
      if (boxDist(p, b.box) > (b.zt - pz) / st.rise) continue;
      for (const [ua, ub] of spans(p, st.h, b.xy)) if (pz + ua * st.rise < b.zt && pz + ub * st.rise > b.zb) return true;
    }
    for (const q of surfaces) {
      if (q.id === sid || q.zmax <= pz + ROOF_TOL) continue;
      if (boxDist(p, q.box) > (q.zmax - pz) / st.rise) continue;
      for (const [ua, ub] of spans(p, st.h, q.xy)) {
        for (const u of [ua, ub]) {
          const at = [p[0] + u * st.h[0], p[1] + u * st.h[1]];
          if (pz + u * st.rise < q.z(at) - ROOF_TOL) return true;
        }
      }
    }
    return false;
  }

  let lostAll = 0, sunAll = 0;
  const sides = list.map((fit) => {
    const surf = byId.get(fit.id);
    if (!surf) return { id: fit.id, lossPct: 0, panels: fit.panels.map(() => 0), monthly: new Array(12).fill(0) };
    const lit = [];
    for (const st of sun) {
      const c = surf.n[0] * st.s[0] + surf.n[1] * st.s[1] + surf.n[2] * st.s[2];
      if (c > 0) lit.push({ st, w: st.dni * c, m: Number.isInteger(st.month) && st.month >= 1 && st.month <= 12 ? st.month - 1 : -1 });
    }
    let lostSide = 0, sunSide = 0;
    const lostM = new Array(12).fill(0), gotM = new Array(12).fill(0);
    const panels = fit.panels.map((ring) => {
      const c = project(ring, lat0, lon0);
      const at = (a, b) => [c[0][0] + a * (c[1][0] - c[0][0]) + b * (c[3][0] - c[0][0]), c[0][1] + a * (c[1][1] - c[0][1]) + b * (c[3][1] - c[0][1])];
      const pts = [at(0.5, 0.5), at(0.25, 0.25), at(0.75, 0.25), at(0.25, 0.75), at(0.75, 0.75)].map((p) => ({ p, z: surf.z(p) + surf.lift }));
      let lost = 0, got = 0;
      for (const { st, w, m } of lit) {
        let k = 0;
        for (const q of pts) if (blocked(q.p, q.z, surf.id, st)) k++;
        lost += (w * k) / pts.length;
        got += w;
        if (m >= 0) { lostM[m] += (w * k) / pts.length; gotM[m] += w; }
      }
      lostSide += lost; sunSide += got;
      return got > 0 ? lost / got : 0;
    });
    lostAll += lostSide; sunAll += sunSide;
    const monthly = gotM.map((g, m) => (g > 0 ? Math.round((lostM[m] / g) * 10000) / 10000 : 0));
    return { id: fit.id, lossPct: sunSide > 0 ? Math.round((lostSide / sunSide) * 1000) / 10 : 0, panels, monthly };
  });
  return { sides, lossPct: sunAll > 0 ? Math.round((lostAll / sunAll) * 1000) / 10 : 0 };
}

/** The middle of every panel that loses more than `pct` per cent of its direct sun, by side: what "take out the shaded ones" removes. */
export function shadedPanels(fits, shade, pct) {
  const limit = Number(pct) / 100;
  const out = [];
  if (!(limit >= 0)) return out;
  for (const fit of Array.isArray(fits) ? fits : []) {
    const s = (shade?.sides || []).find((x) => x.id === fit.id);
    if (!s) continue;
    (fit.panels || []).forEach((ring, i) => {
      if (s.panels[i] > limit) out.push({ id: fit.id, at: [ring.reduce((a, p) => a + p[0], 0) / ring.length, ring.reduce((a, p) => a + p[1], 0) / ring.length] });
    });
  }
  return out;
}
