// lib/roofShapes.js: drawing a roof fast and exactly. Pure geometry on the same local metres lib/roofLayout.js fits panels in
// (x east, y north), no I/O, no geometry library.
//
//  - squareXY / squareRing: an outline clicked on a satellite picture is never quite square. Edges within a few degrees of the
//    longest edge's direction, or of its right angle, are turned onto it, and the corners are rebuilt where the turned edges
//    meet. A slanted edge (the side of a hip, a cut corner) keeps its own direction. A change that would move a corner far is
//    refused, so a shape that is not meant to be square stays as drawn.
//  - roofFromOutline: the building's outline plus a roof shape (gable, hip, shed, flat, L) becomes the roof's sides, each with
//    its exact facing and the pitch given. All sides of one roof share the pitch, as on a real gable or hip roof.
//  - edgeLengths / setEdgeLength: an edge's length as seen from above and on the slope itself (what a tape measures on the roof);
//    a length typed in stretches the outline along that edge, so a rectangle stays a rectangle.
//  - moveRings / turnRings: a roof drawn a little off the picture is moved or turned as one piece.
import { project, unproject } from "./roofLayout.js";

const D2R = Math.PI / 180;
const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
const cross = (a, b) => a[0] * b[1] - a[1] * b[0];
const len = (a) => Math.hypot(a[0], a[1]);
const unit = (a) => { const l = len(a) || 1; return [a[0] / l, a[1] / l]; };

/** The roof shapes the designer can build from one outline. */
export const ROOF_SHAPES = ["gable", "hip", "shed", "flat", "l"];

/** A PVGIS azimuth (0 south, -90 east, 90 west, 180 north) for a downslope direction in local metres (x east, y north). */
export function azimuthOfDown([x, y]) {
  let az = Math.atan2(x, y) / D2R - 180;
  while (az <= -180) az += 360;
  while (az > 180) az -= 360;
  return az;
}
/** The downslope direction of a PVGIS azimuth, as a unit vector in local metres. */
export function downOf(azDeg) {
  const a = (Number(azDeg) || 0) * D2R;
  return [-Math.sin(a), -Math.cos(a)];
}

function areaXY(xy) {
  let s = 0;
  for (let i = 0; i < xy.length; i++) { const p = xy[i], q = xy[(i + 1) % xy.length]; s += p[0] * q[1] - q[0] * p[1]; }
  return s / 2;
}
function segmentsCross(a, b, c, d) {
  const o = (p, q, r) => (q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]);
  const d1 = o(a, b, c), d2 = o(a, b, d), d3 = o(c, d, a), d4 = o(c, d, b);
  return ((d1 > 1e-9 && d2 < -1e-9) || (d1 < -1e-9 && d2 > 1e-9)) && ((d3 > 1e-9 && d4 < -1e-9) || (d3 < -1e-9 && d4 > 1e-9));
}
function selfCrossing(ring) {
  const n = ring.length;
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
    if (i === 0 && j === n - 1) continue;
    if (segmentsCross(ring[i], ring[(i + 1) % n], ring[j], ring[(j + 1) % n])) return true;
  }
  return false;
}
function intersect(A, B) {
  const den = cross(A.u, B.u);
  if (Math.abs(den) < 1e-9) return null;
  const s = cross(sub(B.p, A.p), B.u) / den;
  return [A.p[0] + s * A.u[0], A.p[1] + s * A.u[1]];
}

/**
 * Square an outline drawn by eye (a ring of [x, y] metres).
 * @param {number[][]} xy
 * @param {number} [tolDeg=8]  an edge this close to the reference direction or its right angle is turned onto it
 * @returns {{ring:number[][], changed:boolean}}  the outline unchanged when squaring it would move a corner too far
 */
export function squareXY(xy, tolDeg = 8) {
  if (!Array.isArray(xy) || xy.length < 3) return { ring: xy, changed: false };
  const n = xy.length;
  const edges = [];
  let ref = 0, best = -1;
  for (let i = 0; i < n; i++) {
    const a = xy[i], b = xy[(i + 1) % n], d = sub(b, a), L = len(d);
    if (L < 1e-6) continue;
    edges.push({ a, b, L, ang: Math.atan2(d[1], d[0]) });
    if (L > best) { best = L; ref = Math.atan2(d[1], d[0]); }
  }
  if (edges.length < 3) return { ring: xy, changed: false };
  const tol = tolDeg * D2R, Q = Math.PI / 2;
  let lines = edges.map((e) => {
    const k = Math.round((e.ang - ref) / Q), off = e.ang - ref - k * Q;
    const ang = Math.abs(off) <= tol ? ref + k * Q : e.ang;
    return { p: [(e.a[0] + e.b[0]) / 2, (e.a[1] + e.b[1]) / 2], u: [Math.cos(ang), Math.sin(ang)], L: e.L };
  });
  // two edges that now run the same way one after the other (a slight kink along one wall) become one
  for (let guard = 0; guard < n && lines.length > 3; guard++) {
    const i = lines.findIndex((A, k) => { const B = lines[(k + 1) % lines.length]; return Math.abs(cross(A.u, B.u)) < 1e-9 && dot(A.u, B.u) > 0; });
    if (i < 0) break;
    const j = (i + 1) % lines.length, A = lines[i], B = lines[j], w = A.L + B.L;
    const merged = { p: [(A.p[0] * A.L + B.p[0] * B.L) / w, (A.p[1] * A.L + B.p[1] * B.L) / w], u: A.u, L: w };
    lines = lines.filter((_, k) => k !== i && k !== j);
    lines.splice(Math.min(i, j === 0 ? lines.length : i), 0, merged);
  }
  if (lines.length < 3) return { ring: xy, changed: false };
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    const v = intersect(lines[(i - 1 + lines.length) % lines.length], lines[i]);
    if (!v) return { ring: xy, changed: false };
    out.push(v);
  }
  // a squared outline stays close to the one drawn: every corner within 75 cm (or 6 % of the outline's size) of a corner drawn
  const size = Math.sqrt(Math.abs(areaXY(xy))) || 1;
  const reach = Math.max(0.75, 0.06 * size);
  const moved = Math.max(...out.map((v) => Math.min(...xy.map((p) => len(sub(v, p))))));
  const ratio = Math.abs(areaXY(out)) / (Math.abs(areaXY(xy)) || 1);
  if (moved > reach || ratio < 0.85 || ratio > 1.15 || selfCrossing(out)) return { ring: xy, changed: false };
  const changed = out.length !== xy.length || out.some((v, i) => len(sub(v, xy[i] || v)) > 1e-4);
  return { ring: out, changed };
}

/** squareXY for a ring of [lat, lon] corners. */
export function squareRing(ring, tolDeg = 8) {
  if (!Array.isArray(ring) || ring.length < 3) return { ring, changed: false };
  const [lat0, lon0] = ring[0];
  const r = squareXY(project(ring, lat0, lon0), tolDeg);
  return r.changed ? { ring: unproject(r.ring, lat0, lon0), changed: true } : { ring, changed: false };
}

// Whether four [x, y] corners make a rectangle (every corner within 1.5 degrees of square).
function isRect(xy) {
  if (xy.length !== 4) return false;
  for (let i = 0; i < 4; i++) {
    const a = unit(sub(xy[(i + 3) % 4], xy[i])), b = unit(sub(xy[(i + 1) % 4], xy[i]));
    if (Math.abs(dot(a, b)) > Math.sin(1.5 * D2R)) return false;
  }
  return true;
}

// One side of a roof as the designer keeps it, from [x, y] corners and the way it slopes down.
function side(pts, down, tiltDeg, toLL, roofType) {
  const ring = [];
  for (const p of pts) if (!ring.length || len(sub(p, ring[ring.length - 1])) > 1e-6) ring.push(p);
  while (ring.length > 1 && len(sub(ring[0], ring[ring.length - 1])) < 1e-6) ring.pop();
  if (ring.length < 3) return null;
  return { polygon: toLL(ring), azimuthDeg: Math.round(azimuthOfDown(down)) || 0, tiltDeg, ...(roofType ? { roofType } : {}) };
}

/**
 * A roof's sides from the building's outline.
 * @param {"gable"|"hip"|"shed"|"flat"|"l"} kind
 * @param {number[][]} ring  the outline as [lat, lon] corners: four for gable, hip, shed and flat, six (all square) for an L
 * @param {object} [opts]
 * @param {number} [opts.pitch=35]  the roof's pitch, the same on every side
 * @param {"long"|"short"} [opts.ridge="long"]  the ridge along the long walls (usual) or the short ones
 * @param {boolean} [opts.flip=false]  a shed roof sloping the other way
 * @param {number} [opts.rackTilt=15]  a flat roof: the angle of the racks, facing south
 * @returns {{sides?:{polygon:number[][], azimuthDeg:number, tiltDeg:number, roofType?:string}[], ridge?:number[][], error?:"outline"|"four"|"six"}}
 */
export function roofFromOutline(kind, ring, opts = {}) {
  if (!ROOF_SHAPES.includes(kind) || !Array.isArray(ring) || ring.length < 3) return { error: "outline" };
  const pitch = Math.max(0, Math.min(60, Number(opts.pitch ?? 35) || 0));
  const [lat0, lon0] = ring[0];
  const sq = squareXY(project(ring, lat0, lon0), 12).ring;
  const toLL = (pts) => unproject(pts, lat0, lon0);
  if (kind === "l") return lRoof(sq, pitch, toLL);
  if (sq.length !== 4 || !isRect(sq)) return { error: "four" };

  const e0 = sub(sq[1], sq[0]), e1 = sub(sq[2], sq[1]);
  const longFirst = len(e0) >= len(e1);
  let U = unit(longFirst ? e0 : e1);
  let L = Math.max(len(e0), len(e1)), W = Math.min(len(e0), len(e1));
  if (opts.ridge === "short") { U = [-U[1], U[0]]; [L, W] = [W, L]; }
  const V = [-U[1], U[0]];
  const c = [sq.reduce((s, p) => s + p[0], 0) / 4, sq.reduce((s, p) => s + p[1], 0) / 4];
  const at = (u, v) => [c[0] + u * U[0] + v * V[0], c[1] + u * U[1] + v * V[1]];
  const neg = (d) => [-d[0], -d[1]];
  const ridgeLL = (a, b) => toLL([at(a, 0), at(b, 0)]);

  if (kind === "flat") {
    const s = side([at(-L / 2, -W / 2), at(L / 2, -W / 2), at(L / 2, W / 2), at(-L / 2, W / 2)], [0, -1], Math.max(0, Math.min(60, Number(opts.rackTilt ?? 15) || 0)), toLL, "flat");
    return { sides: [{ ...s, azimuthDeg: 0 }] };
  }
  if (kind === "shed") {
    // the slope runs across the ridge line; of its two ways, the one nearer south (or the other, when flipped)
    const southish = Math.abs(azimuthOfDown(V)) <= Math.abs(azimuthOfDown(neg(V))) ? V : neg(V);
    const down = opts.flip ? neg(southish) : southish;
    return { sides: [side([at(-L / 2, -W / 2), at(L / 2, -W / 2), at(L / 2, W / 2), at(-L / 2, W / 2)], down, pitch, toLL)] };
  }
  if (kind === "gable") {
    return {
      sides: [
        side([at(-L / 2, 0), at(L / 2, 0), at(L / 2, W / 2), at(-L / 2, W / 2)], V, pitch, toLL),
        side([at(-L / 2, -W / 2), at(L / 2, -W / 2), at(L / 2, 0), at(-L / 2, 0)], neg(V), pitch, toLL),
      ],
      ridge: ridgeLL(-L / 2, L / 2),
    };
  }
  // hip: the ridge is shorter than the building by its width; hips run at 45 degrees from each corner (one pitch all round)
  const r = Math.max(0, L - W);
  return {
    sides: [
      side([at(-L / 2, W / 2), at(-r / 2, 0), at(r / 2, 0), at(L / 2, W / 2)], V, pitch, toLL),
      side([at(-L / 2, -W / 2), at(L / 2, -W / 2), at(r / 2, 0), at(-r / 2, 0)], neg(V), pitch, toLL),
      side([at(L / 2, -W / 2), at(L / 2, W / 2), at(r / 2, 0)], U, pitch, toLL),
      side([at(-L / 2, W / 2), at(-L / 2, -W / 2), at(-r / 2, 0)], neg(U), pitch, toLL),
    ].filter(Boolean),
    ridge: r > 0 ? ridgeLL(-r / 2, r / 2) : undefined,
  };
}

// An L-shaped building with two gable roofs at one pitch: the wider arm carries the main roof, the narrower one meets it, and
// the valleys run at 45 degrees from the two corners where they join.
function lRoof(sq, pitch, toLL) {
  if (sq.length !== 6) return { error: "six" };
  for (let i = 0; i < 6; i++) {
    const a = unit(sub(sq[(i + 5) % 6], sq[i])), b = unit(sub(sq[(i + 1) % 6], sq[i]));
    if (Math.abs(dot(a, b)) > Math.sin(1.5 * D2R)) return { error: "six" };
  }
  // a frame with the walls along the axes
  let ang = 0, best = -1;
  for (let i = 0; i < 6; i++) { const d = sub(sq[(i + 1) % 6], sq[i]); if (len(d) > best) { best = len(d); ang = Math.atan2(d[1], d[0]); } }
  const cs = Math.cos(ang), sn = Math.sin(ang);
  const toF = ([x, y]) => [x * cs + y * sn, -x * sn + y * cs];
  const fromF = ([x, y]) => [x * cs - y * sn, x * sn + y * cs];
  const box = (pts) => ({ x0: Math.min(...pts.map((p) => p[0])), x1: Math.max(...pts.map((p) => p[0])), y0: Math.min(...pts.map((p) => p[1])), y1: Math.max(...pts.map((p) => p[1])) });
  const f = sq.map(toF);
  const b0 = box(f);
  const eps = 0.01;
  const notch = [[b0.x0, b0.y0], [b0.x1, b0.y0], [b0.x1, b0.y1], [b0.x0, b0.y1]].find((cn) => !f.some((p) => len(sub(p, cn)) < eps));
  if (!notch) return { error: "six" };
  // turned and mirrored so the missing corner is the top right one, and the main arm runs along x
  const sx = Math.abs(notch[0] - b0.x1) < eps ? 1 : -1, sy = Math.abs(notch[1] - b0.y1) < eps ? 1 : -1;
  let g = f.map(([x, y]) => [sx * x, sy * y]);
  let b = box(g);
  let R = g.find((p) => p[0] > b.x0 + eps && p[0] < b.x1 - eps && p[1] > b.y0 + eps && p[1] < b.y1 - eps);
  if (!R) return { error: "six" };
  const swap = R[1] - b.y0 < R[0] - b.x0;
  if (swap) { g = g.map(([x, y]) => [y, x]); b = box(g); R = [R[1], R[0]]; }
  const A = b.x1 - b.x0, B = R[1] - b.y0, C = R[0] - b.x0, D = b.y1 - R[1];
  if (!(A > C + eps) || !(D > eps) || !(C > eps)) return { error: "six" };
  // back from the canonical frame (main arm [0,A] x [0,B], the wing below y = 0 on x in [0,C]) to the map
  const back = ([xc, yc]) => {
    let p = [xc + b.x0, R[1] - yc];
    if (swap) p = [p[1], p[0]];
    return fromF([sx * p[0], sy * p[1]]);
  };
  const backDir = ([dx, dy]) => {
    let d = [dx, -dy];
    if (swap) d = [d[1], d[0]];
    return fromF([sx * d[0], sy * d[1]]);
  };
  const mk = (pts, dir) => side(pts.map(back), backDir(dir), pitch, toLL);
  return {
    sides: [
      mk([[0, B / 2], [A, B / 2], [A, B], [0, B]], [0, 1]),
      mk([[0, B / 2], [0, 0], [C / 2, C / 2], [C, 0], [A, 0], [A, B / 2]], [0, -1]),
      mk([[0, -D], [C / 2, -D], [C / 2, C / 2], [0, 0]], [-1, 0]),
      mk([[C / 2, -D], [C, -D], [C, 0], [C / 2, C / 2]], [1, 0]),
    ].filter(Boolean),
    ridge: toLL([back([0, B / 2]), back([A, B / 2])]),
  };
}

// An edge's length on the slope from its length seen from above: the part running down the slope is longer by 1 / cos(pitch).
function slopeFactor(dirXY, tiltDeg, azimuthDeg) {
  const t = Number(tiltDeg);
  if (!(t > 0 && t < 80)) return 1;
  const c = Math.abs(dot(unit(dirXY), downOf(azimuthDeg)));
  const k = 1 / Math.cos(t * D2R);
  return Math.sqrt(1 - c * c + c * c * k * k);
}

/**
 * Each edge of an outline, from corner i to corner i + 1: its length seen from above, and on the slope (what a tape measures
 * along the roof). On a flat roof or the ground (tilt 0, or `flat`) the two are the same.
 * @returns {{plan:number, slope:number}[]}
 */
export function edgeLengths(ring, tiltDeg = 0, azimuthDeg = 0) {
  if (!Array.isArray(ring) || ring.length < 2) return [];
  const [lat0, lon0] = ring[0];
  const xy = project(ring, lat0, lon0);
  return xy.map((a, i) => {
    const d = sub(xy[(i + 1) % xy.length], a), plan = len(d);
    return { plan, slope: plan * slopeFactor(d, tiltDeg, azimuthDeg) };
  });
}

/**
 * The stretch that gives edge `i` a new length: every point moves along that edge's direction, measured from the edge's first
 * corner, so edges parallel to it change by the same factor and edges at right angles to it keep their length.
 * @param {number[][]} ring  [lat, lon] corners of the side whose edge was measured
 * @param {number} i  the edge, from corner i to corner i + 1
 * @param {number} lengthM  the length measured, on the slope
 * @returns {{origin:number[], axis:number[], factor:number}|null}  in local metres from ring[0]; null when it cannot be applied
 */
export function edgeStretch(ring, i, lengthM, tiltDeg = 0, azimuthDeg = 0) {
  const want = Number(lengthM);
  if (!Array.isArray(ring) || ring.length < 3 || !(want > 0) || want > 500) return null;
  const [lat0, lon0] = ring[0];
  const xy = project(ring, lat0, lon0);
  const a = xy[i % xy.length], b = xy[(i + 1) % xy.length];
  const d = sub(b, a), plan = len(d);
  if (!(plan > 0.05)) return null;
  const nowSlope = plan * slopeFactor(d, tiltDeg, azimuthDeg);
  const factor = want / nowSlope;
  if (!(factor > 0.2 && factor < 5)) return null;
  return { lat0, lon0, origin: a, axis: unit(d), factor };
}

/** Apply a stretch from edgeStretch() to any [lat, lon] ring (the side itself, the other sides of its roof, what stands on it). */
export function applyStretch(ring, st) {
  if (!st || !Array.isArray(ring)) return ring;
  const xy = project(ring, st.lat0, st.lon0).map((p) => {
    const t = dot(sub(p, st.origin), st.axis) * (st.factor - 1);
    return [p[0] + st.axis[0] * t, p[1] + st.axis[1] * t];
  });
  return unproject(xy, st.lat0, st.lon0);
}

/** Every ring moved by dx metres east and dy metres north. */
export function moveRings(rings, dxM, dyM) {
  const list = (Array.isArray(rings) ? rings : []).filter((r) => Array.isArray(r) && r.length);
  if (!list.length) return rings;
  const [lat0, lon0] = list[0][0];
  return rings.map((r) => (Array.isArray(r) && r.length ? unproject(project(r, lat0, lon0).map(([x, y]) => [x + dxM, y + dyM]), lat0, lon0) : r));
}

/** Every ring turned by `deg` (counter-clockwise seen from above) round the middle of all their corners. */
export function turnRings(rings, deg) {
  const list = (Array.isArray(rings) ? rings : []).filter((r) => Array.isArray(r) && r.length);
  if (!list.length) return rings;
  const [lat0, lon0] = list[0][0];
  const all = list.flatMap((r) => project(r, lat0, lon0));
  const c = [all.reduce((s, p) => s + p[0], 0) / all.length, all.reduce((s, p) => s + p[1], 0) / all.length];
  const a = (Number(deg) || 0) * D2R, cs = Math.cos(a), sn = Math.sin(a);
  return rings.map((r) => (Array.isArray(r) && r.length
    ? unproject(project(r, lat0, lon0).map(([x, y]) => { const dx = x - c[0], dy = y - c[1]; return [c[0] + dx * cs - dy * sn, c[1] + dx * sn + dy * cs]; }), lat0, lon0)
    : r));
}

/**
 * A pitch from two heights measured on site: how far the ridge stands above the eaves, and the level distance from the
 * eaves to the ridge (seen from above). atan(rise / run), to a tenth of a degree.
 * @returns {number|null}  null when either is missing or the pitch would be steeper than 70 degrees
 */
export function pitchFromHeights(riseM, runM) {
  const rise = Number(riseM), run = Number(runM);
  if (!(rise > 0) || !(run > 0)) return null;
  const deg = Math.atan(rise / run) / D2R;
  return deg > 70 ? null : Math.round(deg * 10) / 10;
}

/** A side's level depth from its lowest edge to its highest, seen from above, metres: the run for pitchFromHeights. */
export function sideRunM(ring, azimuthDeg = 0) {
  if (!Array.isArray(ring) || ring.length < 3) return 0;
  const [lat0, lon0] = ring[0];
  const d = downOf(azimuthDeg);
  const along = project(ring, lat0, lon0).map((p) => dot(p, d));
  return Math.round((Math.max(...along) - Math.min(...along)) * 100) / 100;
}
