// lib/roofTile.js — a drawn roof as two lines of an SVG: the outlines of its sides and the panels on them, in pixels of the
// satellite photograph's level 18 round the middle of the roof. The Oferte page puts it on an offer's card, small, and over
// the photograph when the offer is opened (components/side/HouseView.jsx), so both are the same drawing. Pure, no I/O.
import { project } from "./portfolioMap.js";

const Z = 18;
const r1 = (n) => String(Math.round(n * 10) / 10);

/**
 * @param {{ sides: { polygon: [number, number][] }[], panels: [number, number][][][] }|null} drawn  lib/roofDrawn.js roofDrawn()
 * @returns {{ at: [number, number], ring: string, panels: string, half: number }|null}
 *   at: the middle of the roof; ring, panels: path data round it; half: how far the roof reaches from it, for a box that holds it all
 */
export function roofTile(drawn) {
  const rings = (drawn?.sides || []).map((s) => s.polygon).filter((r) => r?.length >= 3 && r.every((p) => p.every(Number.isFinite)));
  if (!rings.length) return null;
  const span = (i) => { const v = rings.flat().map((p) => p[i]); return (Math.min(...v) + Math.max(...v)) / 2; };
  const at = [span(0), span(1)], c = project(at[0], at[1], Z);
  let half = 0;
  const line = (ring, edge) => "M" + ring.map(([lat, lon]) => {
    const p = project(lat, lon, Z), x = p.x - c.x, y = p.y - c.y;
    if (edge) half = Math.max(half, Math.abs(x), Math.abs(y));
    return r1(x) + " " + r1(y);
  }).join("L") + "Z";
  const ring = rings.map((r) => line(r, true)).join("");
  return { at, ring, panels: (drawn.panels || []).flat().filter((r) => r?.length >= 3).map((r) => line(r)).join(""), half: Math.ceil(half) };
}
