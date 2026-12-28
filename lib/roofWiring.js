// lib/roofWiring.js: one answer to "which panels make which string, on which inverter input", shared by the roof designer
// (components/SiteDesigner.jsx), the roof plan (lib/roofPlanDoc.js), the design-check card (components/DesignChecks.jsx),
// the single-line diagram (components/SingleLineDiagram.jsx) and the offer's engineering annex (lib/proposalSnapshot.js
// freezes it at send time). Pure, no I/O.
//
// Before (until 2026-12-19) the card, the diagram and the annex split the strings evenly over the inputs from the quote's
// panel count, while the roof plan grouped them by the way each side faces: on a roof with two facings they disagreed.
// Now, when a roof is drawn with panels on it, every one of them shows the roof's strings.
//
// The panel and inverter the strings are planned on: the equipment register's datasheet values where the register holds the
// exact model in the quote (lib/designCheck.js registerMatch); else the supplier catalog's entry (the designer's chosen panel,
// the catalog's inverter of that model), whose limits are typical for the class rather than read from one datasheet. The
// design checks themselves stay on the register only: a layout planned on catalog values shows its strings, and the checks
// that need a datasheet say "not checked" (Verify Phase 3).
import { designCheck, matchSpec } from "./designCheck.js";
import { PANELS, INVERTERS, recommendPanel } from "./supplierCatalog.js";
import { fitSidesFor, limitPanels, capSide } from "./roofLayout.js";
import { roofStrings, handStrings, facingGroups, trackersFor, stringCounts } from "./roofStrings.js";

const qtyOf = (l) => Number(l?.qty) || 0;

/**
 * The panel and the inverter the roof's strings are planned on.
 * @param {{bom?:object[], kw?:number, market?:string, panelId?:string, dc?:object}} o  the quote; the designer's panel
 * @returns {{panel:object, shape:object, regPanel:object|null, inverter:object|null, inverters:number, name:string,
 *   source:{panel:"register"|"catalog", inverter:"register"|"catalog"|null}, market?:string, dc:object}}
 */
export function wiringGear({ bom, kw = 0, market, panelId, dc } = {}) {
  const lines = Array.isArray(bom) ? bom : [];
  let d = dc;
  if (!d) { try { d = designCheck({ bom: lines, kw, market }); } catch { d = null; } }
  const panelLine = lines.find((l) => l?.kind === "panel" && qtyOf(l) > 0);
  const invLine = lines.find((l) => l?.kind === "inverter" && qtyOf(l) > 0);
  // the panel's size: the designer's choice, else the quote's panel in the catalog, else the best one in stock (as the designer picks it)
  let shape = PANELS.find((p) => p.id === panelId) || null;
  if (!shape) { try { shape = matchSpec(PANELS, panelLine) || null; } catch { shape = null; } }
  if (!shape) shape = recommendPanel();
  const regPanel = d?.fromBom?.panel ? d.panel : null;
  const panel = regPanel ? { ...regPanel, dimensionsMm: shape.dimensionsMm } : shape;
  let inverter = null, invSource = null;
  if (invLine) {
    // (an order with different inverter models: the roof is planned on the first one, as before)
    const reg = d?.inverter || d?.mixed?.first || null;
    if (reg) { inverter = reg; invSource = "register"; }
    else { try { inverter = matchSpec(INVERTERS, invLine) || null; } catch { inverter = null; } if (inverter) invSource = "catalog"; }
  }
  const inverters = invLine ? Math.max(1, Math.round(qtyOf(invLine) || 1)) : 1;
  const base = invLine ? [invLine.brand, invLine.model].filter(Boolean).join(" ") || [inverter?.brand, inverter?.model].filter(Boolean).join(" ") : "";
  return {
    panel, shape, regPanel, inverter, inverters, name: inverters > 1 ? `${base} × ${inverters}` : base,
    source: { panel: regPanel ? "register" : "catalog", inverter: invSource }, market, dc: d,
  };
}

/** The panels the quote sells: its first panel line's quantity (as lib/designCheck.js counts them), else 0. */
export function quotePanels(bom) {
  const line = (Array.isArray(bom) ? bom : []).find((l) => l?.kind === "panel" && qtyOf(l) > 0);
  return line ? Math.max(1, Math.round(qtyOf(line))) : 0;
}

/**
 * How many panels a saved roof holds, read the same way by the design checks, the diagram, the roof plan and the offer:
 * a roof set to follow the quote (layout.fill "target") holds the quote's own panels, as many as fit, so a quote changed
 * after the roof was designed is followed; a count set by hand ("own") is kept; "roof" (fill it) places every panel that
 * fits. undefined = no limit.
 */
export function roofCountFor(siteDesign, bom) {
  const l = siteDesign?.layout && typeof siteDesign.layout === "object" ? siteDesign.layout : {};
  if (l.fill === "target") { const q = quotePanels(bom); if (q > 0) return q; }
  if (l.fill === "roof") return undefined;
  const n = Number(l.fillCount);
  return n > 0 ? Math.floor(n) : undefined;
}

/**
 * The panels on the roof: fitted to every side (lib/roofLayout.js fitSidesFor), then as many as the designer was set to
 * place (site_design.layout.fillCount), unless `count` says otherwise.
 */
export function placedFits(siteDesign, shape, count) {
  const sd = siteDesign && typeof siteDesign === "object" ? siteDesign : {};
  const dims = shape?.dimensionsMm?.w && shape?.dimensionsMm?.h ? shape.dimensionsMm : { w: 1909, h: 1134 };
  return limitPanels(fitSidesFor(sd, dims), count ?? sd.layout?.fillCount);
}

/**
 * The strings for panels already placed: the ones set by hand while they still fit the panels, else the automatic plan.
 * `dropped` says strings set by hand were there and no longer fit (the designer then says so and saves the roof without them).
 */
export function stringsFor(fits, saved, gear) {
  const g = gear || {};
  const count = (Array.isArray(fits) ? fits : []).reduce((s, f) => s + (f?.panels?.length || 0), 0);
  if (!count) return null;
  const opts = { panel: g.panel, inverter: g.inverter, inverters: g.inverters || 1, market: g.market };
  let hand = null;
  if (saved) { try { hand = handStrings(fits, saved, opts); } catch { hand = null; } }
  if (hand) return hand;
  let auto = null;
  try { auto = roofStrings(fits, opts); } catch { auto = null; }
  if (!auto) return null;
  // nothing to plan on (no inverter, no panel data): the strings set by hand are kept for when there is
  if (auto.error) return auto;
  return saved ? { ...auto, dropped: true } : auto;
}

/**
 * The roof designed on its own (the designer's "Design it for me"): how many panels, and on which sides. The quote's count,
 * or as many as fit when fewer do; every one of them on a string within the inverter's limits, and no string across two
 * facings (east and west panels in one string drag each other down). Where the plain way (the sides nearest south filled
 * first) leaves panels on no string, the sides are planned one by one: a facing too small for one string stays empty, and
 * each facing gets a count its inverter inputs can wire, the most panels in all first, then the sides nearest south.
 * `caps` then says how many panels each side holds (site_design plane.maxPanels; a side left out of `caps` holds all that
 * fit). Without an inverter or panel data to plan strings on, simply the most that fit (`wired` null: not checked).
 * @param {object[]} fits  the panels fitted per side (lib/roofLayout.js fitSidesFor, no side limited), none limited yet
 * @param {number} target  panels wanted (the quote's); 0 or less: as many as fit
 * @param {{panel:object, inverter:object|null, inverters?:number, market?:string}} gear  as stringsFor() takes it
 * @returns {{count:number, capacity:number, wanted:number, wired:boolean|null, strings:number, caps:Object<string,number>|null,
 *   empty:{id:string, azimuthDeg:number, n:number, small:boolean}[], min:number|null}}
 */
export function autoRoofCount(fits, target, gear) {
  const list = Array.isArray(fits) ? fits : [];
  const capacity = list.reduce((s, f) => s + (Array.isArray(f?.panels) ? f.panels.length : 0), 0);
  const wanted = Number(target) > 0 ? Math.floor(Number(target)) : capacity;
  const top = Math.min(wanted, capacity);
  const out = (count, wired, strings = 0, more = {}) => ({ count, capacity, wanted, wired, strings, caps: null, empty: [], min: null, ...more });
  if (!top) return out(0, null);
  const g = gear || {};
  const opts = { panel: g.panel, inverter: g.inverter, inverters: g.inverters || 1, market: g.market };
  const wire = (f) => { try { return roofStrings(f, opts); } catch { return null; } };
  const first = wire(limitPanels(list, top));
  if (!first || first.error) return out(top, null);
  const min = first.range?.min || null;
  if (cleanPlan(first)) return out(top, true, first.strings.length, { min });
  const best = planSides(list, top, opts, first.range, wire);
  if (best) return out(best.count, true, best.strings, { caps: best.caps, empty: best.empty, min });
  return out(top, false, first.strings?.length || 0, { min });
}

// every panel on a string, every input within its limits, no string across two facings
function cleanPlan(w) {
  return !!w && !w.error && w.leftover.length === 0 && w.mppts.length > 0 && w.mppts.every((m) => m.ok && !m.mixed);
}

// how much a facing's panel makes, roughly, for choosing between plans with as many panels: south 1, east or west 0.75, north 0.5
const worthOf = (az) => 1 - Math.abs((((Number(az) || 0) % 360) + 540) % 360 - 180) / 360;

// The sides planned one by one (autoRoofCount): every way to hand the inverter inputs to the facings (at most three to a
// facing; up to 20,000 ways, else the strongest inputs to the biggest facings), each facing a count those inputs wire
// completely, the best total checked by planning the strings themselves.
function planSides(list, wanted, opts, range, wire) {
  const sides = list.filter((f) => Array.isArray(f?.panels) && f.panels.length);
  const groups = facingGroups(sides);
  const trackers = trackersFor(opts.panel, opts.inverter, opts.inverters);
  const G = groups.length, T = trackers.length;
  if (!G || !T || !(range?.min > 0)) return null;
  const worth = groups.map((x) => worthOf(x.az));
  const counts = new Map();
  const countsFor = (gi, lims) => {
    const key = `${gi}:${lims.map((l) => l.k).join(",")}`;
    if (!counts.has(key)) counts.set(key, lims.length ? stringCounts(lims, range, groups[gi].n) : []);
    return counts.get(key);
  };
  // the best counts for one way of handing out the inputs: the most panels up to `wanted`, then the most worth
  const choose = (per) => {
    let dp = new Map([[0, { worth: 0, pick: [] }]]);
    groups.forEach((_, gi) => {
      const next = new Map();
      const options = [0, ...countsFor(gi, per[gi].map((t) => trackers[t]))];
      for (const [total, at] of dp) for (const c of options) {
        const t = total + c;
        if (t > wanted) break;
        const w = at.worth + c * worth[gi];
        const was = next.get(t);
        if (!was || w > was.worth + 1e-9) next.set(t, { worth: w, pick: [...at.pick, c] });
      }
      dp = next;
    });
    let best = null;
    for (const [total, at] of dp) if (!best || total > best.total || (total === best.total && at.worth > best.worth + 1e-9)) best = { total, ...at };
    return best;
  };
  const found = [];
  const seen = new Set();
  const keep = (per) => {
    const b = choose(per);
    if (!b || !b.total) return;
    const key = b.pick.join(",");
    if (seen.has(key)) return;
    seen.add(key);
    found.push(b);
  };
  if ((G + 1) ** T <= 20000) {
    const owner = new Array(T).fill(-1);
    const walk = (t) => {
      if (t === T) {
        const per = groups.map(() => []);
        owner.forEach((o, i) => { if (o >= 0) per[o].push(i); });
        if (per.every((l) => l.length <= 3)) keep(per);
        return;
      }
      for (let o = -1; o < G; o++) { owner[t] = o; walk(t + 1); }
    };
    walk(0);
  } else {
    const order = groups.map((x, i) => i).sort((a, b) => groups[b].n - groups[a].n);
    const strong = trackers.map((t, i) => ({ i, k: t.k })).sort((a, b) => b.k - a.k || a.i - b.i).map((t) => t.i);
    const per = groups.map(() => []);
    strong.forEach((t, j) => { const gi = order[j % G]; if (per[gi].length < 3) per[gi].push(t); });
    keep(per);
  }
  found.sort((a, b) => b.total - a.total || b.worth - a.worth);
  // each facing's count, side by side: the sides nearest south full first, the last one cut to what is left
  for (const plan of found.slice(0, 24)) {
    const caps = {};
    groups.forEach((grp, gi) => {
      let left = plan.pick[gi];
      const order = grp.fits.map((f, i) => ({ f, i })).sort((a, b) => Math.abs(Number(a.f.azimuthDeg) || 0) - Math.abs(Number(b.f.azimuthDeg) || 0) || a.i - b.i);
      for (const { f } of order) {
        const n = f.panels.length;
        const k = Math.max(0, Math.min(n, left));
        left -= k;
        if (k < n) caps[f.id] = k;
      }
    });
    const capped = list.map((f) => (f && caps[f.id] != null ? capSide(f, caps[f.id]) : f));
    const w = wire(limitPanels(capped, plan.total));
    if (!cleanPlan(w)) continue;
    const empty = sides.filter((f) => caps[f.id] === 0).map((f) => {
      const grp = groups.find((x) => x.fits.includes(f));
      return { id: f.id, azimuthDeg: Number(f.azimuthDeg) || 0, n: f.panels.length, small: !!grp && grp.n < range.min };
    });
    return { count: plan.total, strings: w.strings.length, caps, empty };
  }
  return null;
}

/**
 * A saved roof set to hold `n` panels (the design checks' "keep the inverter, with n panels"): it follows the quote
 * (layout.fill "target"), and where the sides nearest south first would leave a panel on no string or a string across two
 * facings, its sides are planned again the way the roof designed on its own plans them (autoRoofCount), when that wires all
 * n. The roof's packing, its panel direction and everything drawn stay. Null when there is no roof.
 * @param {object} siteDesign
 * @param {{bom?:object[], kw?:number, market?:string}} quote  the quote with its new count
 * @param {number} n
 */
export function roofForCount(siteDesign, { bom, kw, market } = {}, n) {
  const sd = siteDesign && typeof siteDesign === "object" ? siteDesign : null;
  const count = Math.round(Number(n));
  if (!sd || !Array.isArray(sd.planes) || !sd.planes.length || !(count >= 1)) return null;
  const next = { ...sd, layout: { ...(sd.layout || {}), fill: "target", fillCount: count } };
  try {
    const gear = wiringGear({ bom, kw, market, panelId: next.layout.panelId });
    const rw = roofWiring(next, gear, { count });
    if (!rw || !rw.wiring || rw.wiring.error || (rw.count === count && cleanPlan(rw.wiring))) return next;
    const free = { ...next, planes: next.planes.map(({ maxPanels, ...pl }) => pl) };
    const dims = gear.shape?.dimensionsMm?.w && gear.shape?.dimensionsMm?.h ? gear.shape.dimensionsMm : { w: 1909, h: 1134 };
    const r = autoRoofCount(fitSidesFor(free, dims), count, gear);
    if (r.wired !== true || r.count !== count) return next;
    const caps = r.caps || {};
    return { ...next, planes: free.planes.map((pl) => (caps[pl.id] != null ? { ...pl, maxPanels: caps[pl.id] } : pl)) };
  } catch { return next; }
}

/**
 * Everything at once, for a roof read from the database: the panels placed and their strings.
 * @returns {{fits:object[], count:number, wiring:object|null}|null}  null when no side is drawn
 */
export function roofWiring(siteDesign, gear, { count } = {}) {
  const sd = siteDesign && typeof siteDesign === "object" ? siteDesign : {};
  const planes = (Array.isArray(sd.planes) ? sd.planes : []).filter((p) => Array.isArray(p?.polygon) && p.polygon.length >= 3);
  if (!planes.length) return null;
  let fits = [];
  try { fits = placedFits(sd, gear?.shape || gear?.panel, count); } catch { fits = []; }
  const n = fits.reduce((s, f) => s + (f?.panels?.length || 0), 0);
  // every panel that fits, placed or not: whether the roof could hold more
  const capacity = fits.reduce((s, f) => s + (f?.panels?.length || 0) + (Array.isArray(f?.spare) ? f.spare.length : 0), 0);
  return { fits, count: n, capacity, wiring: n ? stringsFor(fits, sd.wiring, gear) : null };
}

/**
 * What the design checks, the diagram and the offer keep of a roof's strings: per input the strings' numbers and lengths
 * and the sides they are on; no geometry. Null when there is nothing to show (no panels, no inverter, an error).
 * @returns {{count:number, strings:number, leftover:number, hand:boolean, source:object, mppts:{label:string, numbers:number[], lengths:number[], sides:string[], mixed:boolean}[]}|null}
 */
export function wiringSummary(rw, gear) {
  const w = rw?.wiring;
  if (!w || w.error || !Array.isArray(w.mppts) || !w.mppts.length) return null;
  return {
    count: Number(rw.count) || 0,
    ...(Number(rw.capacity) > 0 ? { capacity: Number(rw.capacity) } : {}),
    strings: w.strings.length,
    leftover: Array.isArray(w.leftover) ? w.leftover.length : 0,
    hand: !!w.hand,
    source: { panel: gear?.source?.panel || null, inverter: gear?.source?.inverter || null },
    mppts: w.mppts.map((m) => ({ label: m.label, numbers: [...m.numbers], lengths: Array.isArray(m.lengths) ? [...m.lengths] : m.numbers.map(() => m.perString), sides: [...m.sides], mixed: !!m.mixed })),
  };
}

/** The roof's strings for a project, ready for designCheck({ roof }): the one call the card and the diagram make. */
export function roofSummaryFor(siteDesign, { bom, kw, market } = {}) {
  try {
    const gear = wiringGear({ bom, kw, market, panelId: siteDesign?.layout?.panelId });
    return wiringSummary(roofWiring(siteDesign, gear, { count: roofCountFor(siteDesign, bom) }), gear);
  } catch { return null; }
}
