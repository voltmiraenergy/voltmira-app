// lib/pipelineMap.js — which quotes and jobs go on the Projects map, and in which phase (2026-12-20, the Glint review:
// "a pipeline map"). Pure, so it is tested (lib/pipelineMap.test.js).
//
// A quote is placed only where the installer gave it a position (projects.lat / lon, set when the place is pinned or
// picked in the quote). Nothing is looked up here: a position guessed from a town would put a pin on the wrong street.
// Lost quotes are left out (the map shows work that is open or done); a quote without a position is counted, so the
// page can say how many are missing instead of quietly showing fewer.
import { PHASES } from "./workflow.js";

const given = (v) => v !== null && v !== undefined && v !== "" && Number.isFinite(Number(v));

/** True when a project row carries a usable position (not 0,0, inside the map). */
export function hasPlace(p) {
  if (!p || !given(p.lat) || !given(p.lon)) return false;
  const lat = Number(p.lat), lon = Number(p.lon);
  return Math.abs(lat) <= 85 && Math.abs(lon) <= 180 && !(lat === 0 && lon === 0);
}

/**
 * @param {Array<{ p: object, w?: { phase?: string, lost?: boolean } }>} rows  the Projects page rows (project + workflow)
 * @returns {{ points: Array<{ id: string, lat: number, lon: number, phase: string, row: object }>, counts: Record<string, number>, unplaced: number }}
 */
export function pipelinePlaces(rows) {
  const points = [];
  const counts = Object.fromEntries(PHASES.map((ph) => [ph, 0]));
  let unplaced = 0;
  for (const r of rows || []) {
    const w = r?.w;
    if (!w || w.lost || !PHASES.includes(w.phase)) continue;
    if (!hasPlace(r.p)) { unplaced++; continue; }
    counts[w.phase]++;
    points.push({ id: r.p.id, lat: Number(r.p.lat), lon: Number(r.p.lon), phase: w.phase, row: r });
  }
  return { points, counts, unplaced };
}
