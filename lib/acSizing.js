// lib/acSizing.js — the AC breaker and cable printed on the Workshop's technical annex.
//
// The annex picked the cable from a short list that stopped following the breaker: 10 mm² behind a 63 A breaker, 3G6 behind any
// single-phase breaker above 20 A, 95 mm² behind 400 A (2026-12-28). The cable's current-carrying capacity must be at least the
// breaker's rating (IEC 60364-4-43: In <= Iz). Iz here is IEC 60364-5-52, tables B.52.2 (two loaded conductors) and B.52.4 (three),
// copper, PVC insulation, clipped direct (method C), 30 °C ambient, no grouping: the starting point a design engineer then corrects for
// the route, the length and the voltage drop, which is why the annex asks for that check.
//
// Pure.

export const BREAKERS = [10, 16, 20, 25, 32, 40, 50, 63, 80, 100, 125, 160, 200, 250];
//            mm²   two loaded, three loaded (A)
const COPPER = [[4, 36, 32], [6, 46, 41], [10, 63, 57], [16, 85, 76], [25, 112, 96], [35, 138, 119], [50, 168, 144], [70, 213, 184], [95, 258, 223], [120, 299, 259]];

/** The inverter's rated AC current per phase (A), at power factor 0.95. */
export const acCurrent = (kw, phases) => (phases === 3 ? (kw * 1000) / (Math.sqrt(3) * 400 * 0.95) : (kw * 1000) / (230 * 0.95));

/**
 * The breaker and cable for an AC output.
 * @param {number} kw  the inverters' total rated power
 * @param {1|3} phases
 * @returns {{ amps: number, breaker: number|null, mm2: number|null, cable: string|null }} nulls: too large for this table, sized in the project
 */
export function acOutput(kw, phases) {
  const amps = acCurrent(Number(kw) || 0, phases);
  const breaker = BREAKERS.find((b) => b >= amps * 1.25) ?? null;
  const row = breaker == null ? null : COPPER.find((r) => (phases === 3 ? r[2] : r[1]) >= breaker) || null;
  const mm2 = row ? row[0] : null;
  return { amps, breaker, mm2, cable: mm2 ? `${phases === 3 ? "5G" : "3G"}${mm2} mm²` : null };
}

/** The residual-current device: its rating covers the breaker; above 63 A the type and sensitivity are the project's to choose. */
export const rcdRating = (breaker) => [25, 40, 63].find((r) => breaker != null && r >= breaker) ?? null;
