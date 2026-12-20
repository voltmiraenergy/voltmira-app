// lib/buildingOutline.js: the buildings around a house's pin, from OpenStreetMap (Overpass), as outlines the roof
// designer can split into a roof in one click (lib/roofShapes.js roofFromOutline). Pure: the route (app/api/building-
// outline/route.js) does the asking, through lib/overpass.js.
//
// An outline in OpenStreetMap follows the walls, traced by volunteers from aerial imagery: it can sit a metre or two off
// the satellite picture, and the roof usually reaches a little past the walls. The designer says so, and the roof can be
// moved and its edges measured afterwards. The shape is guessed from the outline once it is tidied: four square corners
// make a gable roof with the ridge along the long walls (or the shape OpenStreetMap records, when it records one), six
// square corners make an L; anything else is drawn side by side by hand over the outline.
import { project, unproject } from "./roofLayout.js";
import { squareXY } from "./roofShapes.js";

/** How far round the pin the buildings are looked for, metres. */
export const OUTLINE_RADIUS_M = 40;

const D2R = Math.PI / 180;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const len = (v) => Math.hypot(v[0], v[1]);
const areaXY = (r) => r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2;
function pip([px, py], ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function segDist(p, a, b) {
  const d = sub(b, a), L2 = d[0] * d[0] + d[1] * d[1];
  const t = L2 > 0 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * d[0] + (p[1] - a[1]) * d[1]) / L2)) : 0;
  return len(sub(p, [a[0] + t * d[0], a[1] + t * d[1]]));
}

// the roof shapes OpenStreetMap records (roof:shape), as the designer's
const ROOF_TAG = { gabled: "gable", "half-hipped": "gable", hipped: "hip", pyramidal: "hip", skillion: "shed", lean_to: "shed", flat: "flat" };

/** The Overpass query: every building within `radiusM` of the point, with its outline. */
export function buildingsQuery(lat, lon, radiusM = OUTLINE_RADIUS_M) {
  const r = Math.max(5, Math.min(100, Math.round(Number(radiusM) || OUTLINE_RADIUS_M)));
  const at = `${Number(lat).toFixed(6)},${Number(lon).toFixed(6)}`;
  return `[out:json][timeout:20];(way["building"](around:${r},${at});relation["building"]["type"="multipolygon"](around:${r},${at}););out geom;`;
}

/**
 * The buildings in Overpass's answer, the one under the pin first, then the nearest.
 * @param {object} json  Overpass's answer (out geom)
 * @param {{lat:number, lon:number}} at  the pin
 * @returns {{id:string, ring:number[][], areaM2:number, inside:boolean, distM:number, roofShape:string|null, ridge:"long"|"short"|null, use:string}[]}
 */
export function parseBuildings(json, at) {
  const els = Array.isArray(json?.elements) ? json.elements : [];
  const out = [];
  const seen = new Set();
  for (const e of els) {
    let pts = null;
    if (e?.type === "way" && Array.isArray(e.geometry)) pts = e.geometry;
    else if (e?.type === "relation" && Array.isArray(e.members)) {
      // a building drawn as a multipolygon: only one with a single outer ring (a courtyard or two parts is drawn by hand)
      const outers = e.members.filter((m) => m?.type === "way" && (m.role === "outer" || m.role === "") && Array.isArray(m.geometry));
      if (outers.length === 1) pts = outers[0].geometry;
    }
    if (!pts) continue;
    let ring = pts.map((p) => [Number(p?.lat), Number(p?.lon)]).filter(([a, b]) => Number.isFinite(a) && Number.isFinite(b));
    if (ring.length > 1 && Math.abs(ring[0][0] - ring.at(-1)[0]) < 1e-9 && Math.abs(ring[0][1] - ring.at(-1)[1]) < 1e-9) ring = ring.slice(0, -1);
    if (ring.length < 3) continue;
    const id = `${e.type === "relation" ? "r" : "w"}${e.id}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const xy = project(ring, at.lat, at.lon);
    const areaM2 = Math.abs(areaXY(xy));
    // a garden shed's outline is too small for a roof of panels; a block of flats is not a house
    if (areaM2 < 8 || areaM2 > 5000) continue;
    const inside = pip([0, 0], xy);
    const distM = inside ? 0 : Math.min(...xy.map((p, i) => segDist([0, 0], p, xy[(i + 1) % xy.length])));
    const t = e.tags || {};
    out.push({
      id, ring, areaM2: Math.round(areaM2 * 10) / 10, inside, distM: Math.round(distM * 10) / 10,
      roofShape: ROOF_TAG[String(t["roof:shape"] || "").toLowerCase()] || null,
      ridge: t["roof:orientation"] === "across" ? "short" : t["roof:orientation"] === "along" ? "long" : null,
      use: String(t.building || "yes").slice(0, 30),
    });
  }
  out.sort((a, b) => a.distM - b.distM || b.areaM2 - a.areaM2);
  return out.slice(0, 30);
}

/**
 * An outline tidied for splitting into a roof: corners closer than 30 cm merged, a corner that bends the wall by less
 * than 35 cm dropped (a node in the middle of a wall, a small jog), then nearly square corners made square.
 * @param {number[][]} ring  [lat, lon] corners
 * @returns {{ring:number[][], corners:number, square:boolean}}
 */
export function tidyOutline(ring) {
  if (!Array.isArray(ring) || ring.length < 3) return { ring: ring || [], corners: ring?.length || 0, square: false };
  const [lat0, lon0] = ring[0];
  let xy = project(ring, lat0, lon0);
  xy = xy.filter((p, i) => len(sub(p, xy[(i + 1) % xy.length])) >= 0.3);
  for (let guard = 0; guard < 200 && xy.length > 3; guard++) {
    let worst = -1, low = 0.35;
    for (let i = 0; i < xy.length; i++) {
      const d = segDist(xy[i], xy[(i - 1 + xy.length) % xy.length], xy[(i + 1) % xy.length]);
      if (d < low) { low = d; worst = i; }
    }
    if (worst < 0) break;
    xy = xy.filter((_, i) => i !== worst);
  }
  if (xy.length < 3) return { ring, corners: ring.length, square: false };
  const sq = squareXY(xy, 12).ring;
  const square = sq.every((p, i) => {
    const a = sub(sq[(i - 1 + sq.length) % sq.length], p), b = sub(sq[(i + 1) % sq.length], p);
    const c = (a[0] * b[0] + a[1] * b[1]) / ((len(a) * len(b)) || 1);
    return Math.abs(c) < Math.sin(3 * D2R);
  });
  return { ring: unproject(sq, lat0, lon0), corners: sq.length, square };
}

/**
 * The roof the designer splits a building into: its tidied outline, and the shape (null: drawn side by side by hand).
 * @param {{ring:number[][], roofShape?:string|null, ridge?:string|null}} b  parseBuildings()
 * @returns {{kind:"gable"|"hip"|"shed"|"flat"|"l"|null, ring:number[][], corners:number, ridge:"long"|"short"}}
 */
export function roofGuess(b) {
  const t = tidyOutline(b?.ring);
  const ridge = b?.ridge === "short" ? "short" : "long";
  let kind = null;
  if (t.corners === 4 && t.square) kind = b?.roofShape || "gable";
  else if (t.corners === 6 && t.square && b?.roofShape !== "flat") kind = "l";
  return { kind, ring: t.ring, corners: t.corners, ridge };
}
