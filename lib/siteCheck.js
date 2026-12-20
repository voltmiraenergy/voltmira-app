// lib/siteCheck.js: what an installer checks on site before a roof designed from the satellite picture is marked
// "verified on site": one edge measured on each roof that holds panels, the pitch measured or typed on each side with
// panels (not the designer's estimate), and a height typed for each obstacle and tree (not the kind's usual height).
// The offer's mark rests on it, so the button waits for all three; a roof verified before the check existed stays
// verified. Pure.

/**
 * @param {{planes?:object[], obstacles?:object[]}} siteDesign  the roof as the designer saves it
 * @param {Record<string, number>} counts  panels placed on each side, by side id
 * @returns {{edges:{done:number,total:number}, pitches:{done:number,total:number}, heights:{done:number,total:number}, ready:boolean}}
 */
export function siteCheck(siteDesign, counts = {}) {
  const planes = Array.isArray(siteDesign?.planes) ? siteDesign.planes : [];
  const withPanels = planes.filter((p) => Number(counts?.[p.id]) > 0);
  // a roof: the sides split from one outline (one group), or a side drawn on its own
  const roofs = new Map();
  for (const p of withPanels) {
    const key = p.group ? "g:" + p.group : "p:" + p.id;
    if (!roofs.has(key)) roofs.set(key, planes.filter((q) => (p.group ? q.group === p.group : q.id === p.id)));
  }
  const edgesDone = [...roofs.values()].filter((sides) => sides.some((q) => Array.isArray(q.edgesMeasured) && q.edgesMeasured.some(Boolean))).length;
  const pitchesDone = withPanels.filter((p) => p.tiltSource === "measured" || p.tiltSource === "typed").length;
  const obstacles = Array.isArray(siteDesign?.obstacles) ? siteDesign.obstacles : [];
  const heightsDone = obstacles.filter((o) => o?.heightTyped === true).length;
  const edges = { done: edgesDone, total: roofs.size };
  const pitches = { done: pitchesDone, total: withPanels.length };
  const heights = { done: heightsDone, total: obstacles.length };
  return { edges, pitches, heights, ready: roofs.size > 0 && edges.done === edges.total && pitches.done === pitches.total && heights.done === heights.total };
}
