// lib/labelPlaces.js — names on a map that never touch. Given the points in view and the size of each one's label, it finds
// every label the free place nearest its point: not over another label or point, not off the map, not under a panel, and
// not closer to somebody else's point than to its own. A label that has no such place is left out, and its point still
// stands (the least important go first). Every label looks round the few near it, over and over, from a few different
// starts, and the best total wins; then, the most important first, whoever still touches something looks for another place.
// Sixty labels take a few milliseconds. Pure: numbers in, numbers out.

const both = (a, b, m = 0) => {
  const w = Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) + m;
  if (w <= 0) return 0;
  const h = Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) + m;
  return h <= 0 ? 0 : w * h;
};
const away = (r, x, y) => Math.hypot(Math.max(r.x0 - x, 0, x - r.x1), Math.max(r.y0 - y, 0, y - r.y1));

/** Whether the line from a point to its label (spot r) runs through a box. */
function crosses(r, box) {
  const ex = Math.min(Math.max(r.px, r.x0), r.x1), ey = Math.min(Math.max(r.py, r.y0), r.y1);
  if (Math.min(r.px, ex) > box.x1 + 2 || Math.max(r.px, ex) < box.x0 - 2 || Math.min(r.py, ey) > box.y1 + 2 || Math.max(r.py, ey) < box.y0 - 2) return false;
  for (let i = 0; i <= 8; i++) {
    const x = r.px + ((ex - r.px) * i) / 8, y = r.py + ((ey - r.py) * i) / 8;
    if (x > box.x0 - 2 && x < box.x1 + 2 && y > box.y0 - 2 && y < box.y1 + 2) return true;
  }
  return false;
}

const STEPS = [0, 11, 25, 43];                       // how far a label may step back from its point
const SIDE = [-0.5, -0.85, -0.15, -1.25, 0.25];      // beside the point, by how much of its height it is raised
const OVER = [-0.5, -0.15, -0.85];                   // above and below it, by how much of its width it is moved

/**
 * @param {{ x: number, y: number, w: number, h: number, r?: number, was?: { dx: number, dy: number }|null }[]} items  the points
 *   in view with their labels' sizes, the most important first; `r` is the radius of the point itself, `was` where its label
 *   stood before: it stays there unless another place is clearly better. An item without a size (w 0) is a point nothing may
 *   cover
 * @param {{ x0: number, y0: number, x1: number, y1: number }} box  the part of the map labels may use
 * @param {{ x0: number, y0: number, x1: number, y1: number }[]} [fixed]  what already stands over the map
 * @param {{ max?: number }} [o]  how many labels are tried at all
 * @returns {({ dx: number, dy: number }|null)[]}  each label's top left corner from its point, or null: no room for it
 */
export function placeLabels(items, box, fixed = [], { max = 60 } = {}) {
  const n = items.length, out = Array(n).fill(null);
  const tried = [];
  for (let i = 0; i < n && tried.length < max; i++) if (items[i].w > 0) tried.push(i);
  if (!tried.length) return out;

  const spots = new Map();
  for (const i of tried) {
    const { x, y, w, h, r = 7, was } = items[i], gap = r + 5, list = [];
    const near = items.filter((o, j) => j !== i && Math.abs(o.x - x) < w + gap + 70 && Math.abs(o.y - y) < h + gap + 70);
    const add = (dx, dy) => {
      const s = { dx, dy, px: x, py: y, x0: x + dx, y0: y + dy, x1: x + dx + w, y1: y + dy + h };
      const own = away(s, x, y);
      s.cost = (w * h - both(s, box)) * 6 + Math.max(0, own - gap) * 9 + list.length * 0.6;
      if (was && Math.abs(was.dx - dx) < 2 && Math.abs(was.dy - dy) < 2) s.cost -= 30;
      for (const f of fixed) s.cost += both(s, f, 8) * 6;
      for (const o of near) {
        const d = away(s, o.x, o.y) - (o.r ?? 7);
        if (d < 3) s.cost += 900;
        if (d + (o.r ?? 7) < own + 9) s.cost += 220;
      }
      list.push(s);
    };
    for (const step of STEPS) {
      const d = gap + step;
      for (const k of SIDE) { add(d, h * k); add(-d - w, h * k); }
      for (const k of OVER) { add(w * k, -d - h); add(w * k, d); }
    }
    spots.set(i, list.sort((a, b) => a.cost - b.cost));
  }
  // only labels that can reach each other are ever compared
  const reach = (i) => items[i].w + 90, tall = (i) => items[i].h + 90;
  const near = new Map(tried.map((i) => [i, tried.filter((j) => j !== i && Math.abs(items[i].x - items[j].x) < reach(i) + reach(j) && Math.abs(items[i].y - items[j].y) < tall(i) + tall(j))]));
  const clash = (a, b) => both(a, b, 7) * 6 + (crosses(a, b) || crosses(b, a) ? 500 : 0);

  let best = null;
  for (let start = 0; start < Math.min(3, tried.length); start++) {
    const at = new Map(tried.map((i) => [i, spots.get(i)[0]]));
    const cut = Math.floor((tried.length * start) / 3), order = [...tried.slice(cut), ...tried.slice(0, cut)];
    for (let turn = 0, moved = true; moved && turn < 8; turn++) {
      moved = false;
      for (const i of order) {
        let pick = at.get(i), low = Infinity;
        for (const s of spots.get(i)) {
          if (s.cost >= low) break;                   // cheapest first: nothing after this can be better
          let c = s.cost;
          for (const j of near.get(i)) { c += clash(s, at.get(j)); if (c >= low) break; }
          if (c < low) { low = c; pick = s; }
        }
        if (pick !== at.get(i)) { at.set(i, pick); moved = true; }
      }
    }
    let total = 0;
    for (const i of tried) { total += at.get(i).cost; for (const j of near.get(i)) if (j > i) total += clash(at.get(i), at.get(j)); }
    if (!best || total < best.total) best = { total, at };
  }

  // what is shown is clear of everything. The most important ones are asked first; one whose place is not free takes the best
  // of its others, out of the way of those still to come if it can
  const kept = [];
  for (const i of tried) {
    const { w, h } = items[i];
    const free = (s) => both(s, box) > w * h - 1 && !fixed.some((f) => both(s, f) > 0)
      && !items.some((o, j) => j !== i && away(s, o.x, o.y) < (o.r ?? 7) + 1)
      && !kept.some((k) => both(s, k, 2) > 0 || crosses(s, k) || crosses(k, s));
    let s = best.at.get(i);
    if (!free(s)) {
      let low = Infinity;
      s = null;
      for (const o of spots.get(i)) {
        if (o.cost >= low) break;
        if (!free(o)) continue;
        let c = o.cost;
        for (const j of near.get(i)) if (j > i) c += clash(o, best.at.get(j));
        if (c < low) { low = c; s = o; }
      }
    }
    if (s) { kept.push(s); out[i] = { dx: s.dx, dy: s.dy }; }
  }
  return out;
}

/** The thin line from a point to a label that had to step aside: its length and its angle, or null when they touch. */
export function stemOf({ dx, dy }, { w, h, r = 7 }) {
  const x = Math.min(Math.max(0, dx), dx + w), y = Math.min(Math.max(0, dy), dy + h), l = Math.hypot(x, y);
  return l > r + 7 ? { l, a: Math.atan2(y, x) } : null;
}

/**
 * Points that stand on top of each other at this zoom, put together: each group stands on its first member, so the most
 * important one keeps its exact place.
 * @template T
 * @param {T[]} items        most important first
 * @param {(t: T) => { x: number, y: number }} at
 * @param {number} reach     closer than this, two points are one
 * @returns {T[][]}
 */
export function together(items, at, reach) {
  const groups = [];
  for (const t of items) {
    const p = at(t), g = groups.find((q) => Math.hypot(q.p.x - p.x, q.p.y - p.y) < reach);
    if (g) g.all.push(t); else groups.push({ p, all: [t] });
  }
  return groups.map((g) => g.all);
}
