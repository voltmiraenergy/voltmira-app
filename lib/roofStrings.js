// lib/roofStrings.js: the panels the roof designer placed, wired into strings, and the cable runs to the inverter. Pure, no I/O.
//
// The electrical limits are lib/stringDesign.js's, unchanged: a string is as long as the inverter's DC maximum allows on the
// coldest morning (cold Voc) and as short as its tracker needs on the hottest afternoon (hot Vmp); strings in parallel on one
// tracker (MPPT input) stay under its current limit, per tracker where the datasheet gives one (lib/designCheck.js
// registerInverter). Strings on one tracker are the same length, and a tracker takes one facing: sides facing the same way
// (within 10 degrees and 3 degrees of pitch) share trackers; more facings than trackers share one and are flagged.
// Within a facing the panels are taken row by row, turning at each row's end (a snake), so each string is one block of
// neighbouring panels and its cable stays short.
//
// The installer can move panels between strings by hand (the roof designer's wiring step). Those strings are saved with the
// roof (site_design.wiring) and checked against the same limits, string by string and input by input; they stand only while
// the panels are the ones they were made on (wiringKey), otherwise the automatic strings return.
import { stringRange, tcVocOf, tcVmpOf } from "./stringDesign.js";
import { project } from "./roofLayout.js";

const angleGap = (a, b) => Math.abs((((a - b) % 360) + 540) % 360 - 180);

/**
 * The trackers (MPPT inputs) there are, A, B, C... across all the inverters: each with its current limit, how many strings
 * its connectors take (when the datasheet says) and how many strings the automatic plan puts on it at most.
 */
export function trackersFor(panel, inverter, inverters = 1) {
  const nInv = Math.max(1, Math.round(Number(inverters) || 1));
  const out = [];
  for (let v = 0; v < nInv; v++) {
    const list = Array.isArray(inverter?.trackers) && inverter.trackers.length ? inverter.trackers : Array.from({ length: Math.max(1, Number(inverter?.mppt) || 1) }, () => ({}));
    for (const t of list) {
      const maxA = Number(t.maxIscA) || Number(t.maxInputA) || Number(inverter?.maxIscA) || Number(inverter?.maxInputCurrentA) || 0;
      const isc = Number(panel?.isc) || 0;
      // no current rating on file: not invented as a limit, but no more than four strings in parallel
      const byCurrent = maxA > 0 && isc > 0 ? Math.floor(maxA / isc + 1e-9) : 4;
      const inputs = Number(t.strings) > 0 ? Number(t.strings) : null;
      out.push({ label: String.fromCharCode(65 + out.length), maxA: maxA || null, inputs, k: Math.max(1, Math.min(byCurrent, inputs || 4, 4)) });
    }
  }
  return out;
}

// The order a crew wires a side: row by row, each row back the other way.
function snake(fit) {
  const order = [];
  let at = 0, back = false;
  const rows = Array.isArray(fit.rows) && fit.rows.length ? fit.rows : [{ count: fit.panels.length }];
  for (const r of rows) {
    const idx = Array.from({ length: r.count }, (_, k) => at + k).filter((i) => i < fit.panels.length);
    order.push(...(back ? idx.reverse() : idx));
    at += r.count;
    back = !back;
  }
  return order.map((i) => ({ side: fit.id, i }));
}

// The best way to put N panels on `m` trackers: per tracker k strings of n panels (n inside the window, k within its current
// limit). Fewest panels left over first, then fewest strings, then the most even lengths.
function partition(N, m, range, limits) {
  const options = limits.map((lim) => {
    const list = [];
    for (let k = 1; k <= lim.k; k++) for (let n = range.min; n <= range.max; n++) list.push({ k, n });
    // a tracker left unused is tried last, so a tie goes to the first trackers (A before B)
    list.push(null);
    return list;
  });
  let best = null;
  const score = (pick) => {
    const used = pick.filter(Boolean);
    const total = used.reduce((s, p) => s + p.k * p.n, 0);
    if (!used.length || total > N) return null;
    const ns = used.map((p) => p.n);
    return [N - total, used.reduce((s, p) => s + p.k, 0), Math.max(...ns) - Math.min(...ns), -used.length];
  };
  const better = (a, b) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i]; return false; };
  const walk = (t, pick, total) => {
    if (t === m) { const s = score(pick); if (s && (!best || better(s, best.s))) best = { s, pick: [...pick] }; return; }
    for (const o of options[t]) {
      const add = o ? o.k * o.n : 0;
      if (total + add > N) continue;
      pick.push(o); walk(t + 1, pick, total + add); pick.pop();
    }
  };
  walk(0, [], 0);
  return best ? best.pick : null;
}

/**
 * Strings for the panels on a roof.
 * @param {{id:string, panels:number[][][], rows?:object[], tiltDeg:number, azimuthDeg:number}[]} fits  the panels placed per side
 *   (lib/roofLayout.js fitSidesFor, then limitPanels)
 * @param {{panel:object, inverter:object, inverters?:number, market?:string}} gear  the panel and the inverter from the quote
 * @returns {{error?:"no_inverter"|"no_panel"|"incompatible", range?:object, mppts?:object[], strings?:object[], leftover?:object[]}}
 */
export function roofStrings(fits, { panel, inverter, inverters = 1, market } = {}) {
  if (!inverter || !(Number(inverter.maxDcV) > 0)) return { error: "no_inverter" };
  if (!panel || !(Number(panel.voc) > 0)) return { error: "no_panel" };
  const range = stringRange(panel, inverter, market);
  if (!range.possible) return { error: "incompatible", range };
  const sides = (Array.isArray(fits) ? fits : []).filter((f) => Array.isArray(f?.panels) && f.panels.length);

  const trackers = trackersFor(panel, inverter, inverters);

  // sides that face the same way share trackers
  const groups = [];
  for (const f of sides) {
    const g = groups.find((x) => angleGap(x.az, f.azimuthDeg) <= 10 && Math.abs(x.tilt - f.tiltDeg) <= 3);
    if (g) { g.fits.push(f); g.n += f.panels.length; } else groups.push({ az: f.azimuthDeg, tilt: f.tiltDeg, fits: [f], n: f.panels.length, mixed: false });
  }
  // more facings than trackers: the two closest facings share one, until they fit
  while (groups.length > trackers.length) {
    let bi = 0, bj = 1, bd = Infinity;
    for (let i = 0; i < groups.length; i++) for (let j = i + 1; j < groups.length; j++) {
      const d = angleGap(groups[i].az, groups[j].az) + Math.abs(groups[i].tilt - groups[j].tilt);
      if (d < bd) { bd = d; bi = i; bj = j; }
    }
    const a = groups[bi], b = groups[bj];
    groups.splice(bj, 1);
    groups[bi] = { ...a, fits: [...a.fits, ...b.fits], n: a.n + b.n, mixed: true };
  }
  // the biggest facing first; every facing one tracker, and the trackers left over to the biggest ones
  groups.sort((a, b) => b.n - a.n);
  const share = groups.map(() => 1);
  for (let left = trackers.length - groups.length, g = 0; left > 0 && groups.length; left--, g = (g + 1) % groups.length) share[g]++;

  const mppts = [], strings = [], leftover = [];
  const vocCold = range.vocCold, vmpHot = range.vmppHot;
  const isc = Number(panel.isc) || 0;
  let t0 = 0, no = 0;
  groups.forEach((g, gi) => {
    const lims = trackers.slice(t0, t0 + Math.min(share[gi], 3));
    const pick = partition(g.n, lims.length, range, lims) || lims.map(() => null);
    const queue = g.fits.flatMap(snake);
    pick.forEach((p, k) => {
      const label = String.fromCharCode(65 + t0 + k);
      if (!p) return;
      const here = [];
      for (let s = 0; s < p.k; s++) {
        no++;
        const panels = queue.splice(0, p.n);
        strings.push({ no, mppt: label, n: p.n, panels, ok: true });
        here.push(no);
      }
      const lim = lims[k];
      mppts.push({
        label, sides: [...new Set(g.fits.map((f) => f.id))], mixed: g.mixed, strings: p.k, perString: p.n, lengths: here.map(() => p.n), uneven: false, numbers: here,
        vocCold: p.n * vocCold, maxDcV: Number(inverter.maxDcV), vmpHot: p.n * vmpHot, minMpptV: Number(inverter.minMpptV) || null,
        isc: p.k * isc, maxA: lim.maxA,
        ok: p.n * vocCold <= Number(inverter.maxDcV) && (!(Number(inverter.minMpptV) > 0) || p.n * vmpHot >= Number(inverter.minMpptV)) && (!lim.maxA || p.k * isc <= lim.maxA),
      });
    });
    leftover.push(...queue);
    t0 += share[gi];
  });
  return { range, mppts, strings, leftover, coefficients: { voc: tcVocOf(panel), vmp: tcVmpOf(panel) } };
}

/** What the panels on a roof are, for telling whether strings set by hand still fit them: each side and its rows. */
export function wiringKey(fits) {
  return (Array.isArray(fits) ? fits : []).filter((f) => Array.isArray(f?.panels) && f.panels.length)
    .map((f) => `${f.id}:${Array.isArray(f.rows) && f.rows.length ? f.rows.map((r) => r.count).join(".") : f.panels.length}`).join("|");
}

const keyOf = (p) => `${p.side}:${p.i}`;
function parseKey(k) {
  const m = /^(.+):(\d+)$/.exec(String(k || ""));
  return m ? { side: m[1], i: Number(m[2]) } : null;
}

/** Any strings (automatic or by hand) in the shape they are saved in with the roof: site_design.wiring. */
export function savedWiring(wiring, fits) {
  if (!Array.isArray(wiring?.strings)) return null;
  return { key: wiringKey(fits), strings: wiring.strings.map((s) => ({ no: s.no, mppt: s.mppt, panels: s.panels.map(keyOf) })) };
}

/**
 * Strings set by hand (site_design.wiring), checked on the panels placed now. Null when they no longer fit: the panels
 * changed (another side, another row, a panel more or less), a panel is named twice or not at all on the roof, or an input
 * they use is not on this inverter. A panel on no string is left over, as in the automatic plan.
 * @param {object[]} fits  as roofStrings
 * @param {{key:string, strings:{no:number, mppt:string, panels:string[]}[]}} saved
 * @param {{panel:object, inverter:object, inverters?:number, market?:string}} gear
 */
export function handStrings(fits, saved, { panel, inverter, inverters = 1, market } = {}) {
  if (!saved || typeof saved !== "object" || !Array.isArray(saved.strings) || saved.key !== wiringKey(fits)) return null;
  if (!inverter || !(Number(inverter.maxDcV) > 0) || !panel || !(Number(panel.voc) > 0)) return null;
  const range = stringRange(panel, inverter, market);
  if (!range.possible) return null;
  const sides = (Array.isArray(fits) ? fits : []).filter((f) => Array.isArray(f?.panels) && f.panels.length);
  const byId = new Map(sides.map((f) => [f.id, f]));
  // each panel's place in the order a crew wires it, so a string's panels run as one line whatever order they were tapped in
  const order = new Map();
  sides.flatMap(snake).forEach((p, k) => order.set(keyOf(p), k));
  const trackers = trackersFor(panel, inverter, inverters);
  const labels = trackers.map((t) => t.label);
  const used = new Set();
  const strings = [];
  for (const s of [...saved.strings].sort((a, b) => (Number(a?.no) || 0) - (Number(b?.no) || 0))) {
    if (!labels.includes(s?.mppt) || !Array.isArray(s.panels)) return null;
    const panels = [];
    for (const k of s.panels) {
      const p = parseKey(k);
      if (!p || used.has(`${p.side}:${p.i}`) || !(p.i < (byId.get(p.side)?.panels.length || 0))) return null;
      used.add(`${p.side}:${p.i}`);
      panels.push(p);
    }
    if (!panels.length) continue;
    panels.sort((a, b) => order.get(keyOf(a)) - order.get(keyOf(b)));
    strings.push({ no: strings.length + 1, mppt: s.mppt, n: panels.length, panels, ok: panels.length >= range.min && panels.length <= range.max });
  }
  const leftover = sides.flatMap(snake).filter((p) => !used.has(keyOf(p)));
  const vocCold = range.vocCold, vmpHot = range.vmppHot, isc = Number(panel.isc) || 0, maxDcV = Number(inverter.maxDcV), minMpptV = Number(inverter.minMpptV) || null;
  const mppts = [];
  trackers.forEach((t) => {
    const here = strings.filter((s) => s.mppt === t.label);
    if (!here.length) return;
    const lengths = here.map((s) => s.n), nMax = Math.max(...lengths), nMin = Math.min(...lengths);
    const sideIds = [...new Set(here.flatMap((s) => s.panels.map((p) => p.side)))];
    const facings = sideIds.map((id) => byId.get(id));
    const mixed = facings.some((f) => angleGap(f.azimuthDeg, facings[0].azimuthDeg) > 10 || Math.abs(f.tiltDeg - facings[0].tiltDeg) > 3);
    const k = here.length;
    mppts.push({
      label: t.label, sides: sideIds, mixed, strings: k, perString: nMax, lengths, uneven: nMax !== nMin, numbers: here.map((s) => s.no),
      vocCold: nMax * vocCold, maxDcV, vmpHot: nMin * vmpHot, minMpptV, isc: k * isc, maxA: t.maxA, inputs: t.inputs,
      ok: nMax * vocCold <= maxDcV && (!minMpptV || nMin * vmpHot >= minMpptV) && (!t.maxA || k * isc <= t.maxA) && (!t.inputs || k <= t.inputs) && nMax === nMin,
    });
  });
  return { range, mppts, strings, leftover, coefficients: { voc: tcVocOf(panel), vmp: tcVmpOf(panel) }, hand: true };
}

/**
 * Moves panels to a string, by hand. `to` is a string's number, "new" for a new string (on the input given, else the first
 * input with none, else the input the first panel was on), or null to leave them on no string. Strings left empty go, and the
 * rest are numbered again from 1.
 * @param {{key:string, strings:object[]}} saved  savedWiring() of the strings shown now
 * @param {string[]} keys  the panels, "side:index"
 * @param {number|"new"|null} to
 * @param {{labels?:string[], mppt?:string}} [o]  the inputs there are; the input for a new string
 */
export function movePanels(saved, keys, to, { labels = ["A"], mppt } = {}) {
  if (!saved || !Array.isArray(saved.strings)) return saved;
  const moving = new Set((Array.isArray(keys) ? keys : []).map(String));
  if (!moving.size) return saved;
  const from = saved.strings.find((s) => s.panels.some((k) => moving.has(k)));
  let strings = saved.strings.map((s) => ({ ...s, panels: s.panels.filter((k) => !moving.has(k)) }));
  if (to === "new") {
    const busy = new Set(strings.filter((s) => s.panels.length).map((s) => s.mppt));
    const input = labels.includes(mppt) ? mppt : labels.find((l) => !busy.has(l)) || from?.mppt || labels[0];
    strings.push({ no: Infinity, mppt: input, panels: [...moving] });
  } else if (to != null) {
    const target = strings.find((s) => s.no === Number(to));
    if (target) target.panels = [...target.panels, ...moving];
  }
  strings = strings.filter((s) => s.panels.length).map((s, i) => ({ ...s, no: i + 1 }));
  return { ...saved, strings };
}

/** Puts a string on another input, by hand. */
export function setStringInput(saved, no, mppt) {
  if (!saved || !Array.isArray(saved.strings)) return saved;
  return { ...saved, strings: saved.strings.map((s) => (s.no === Number(no) ? { ...s, mppt: String(mppt) } : s)) };
}

/** A cable route's length on the ground, metres: the sum of its legs ([lat, lon] points). */
export function routeLengthM(path) {
  if (!Array.isArray(path) || path.length < 2) return 0;
  const xy = project(path, path[0][0], path[0][1]);
  let s = 0;
  for (let i = 1; i < xy.length; i++) s += Math.hypot(xy[i][0] - xy[i - 1][0], xy[i][1] - xy[i - 1][1]);
  return s;
}

/**
 * The cable each route needs. A DC route (roof to inverter) carries two conductors, plus and minus, for every string; an AC
 * route (inverter to the meter or the panel board) is one cable. The height a route climbs or drops (`dropM`, typed in: the
 * map cannot see it) is added to its length.
 * @param {{id:string, kind:"dc"|"ac", path:number[][], dropM?:number}[]} cables
 * @param {number} stringCount
 * @returns {{routes:{id:string, kind:string, lengthM:number, cableM:number}[], dcM:number, acM:number}}
 */
export function cableRuns(cables, stringCount) {
  const routes = (Array.isArray(cables) ? cables : []).filter((c) => c && (c.kind === "dc" || c.kind === "ac") && Array.isArray(c.path) && c.path.length >= 2).map((c) => {
    const lengthM = routeLengthM(c.path) + Math.max(0, Math.min(50, Number(c.dropM) || 0));
    const cableM = c.kind === "dc" ? lengthM * 2 * Math.max(0, Number(stringCount) || 0) : lengthM;
    return { id: c.id, kind: c.kind, lengthM, cableM };
  });
  return {
    routes,
    dcM: routes.filter((r) => r.kind === "dc").reduce((s, r) => s + r.cableM, 0),
    acM: routes.filter((r) => r.kind === "ac").reduce((s, r) => s + r.cableM, 0),
  };
}
