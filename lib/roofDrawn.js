// lib/roofDrawn.js — the roof the installer drew, as the client's offer shows it: the outline of each side with only the
// panels the offer sells, and the obstacles. The offer freezes it when it is sent (lib/proposalSnapshot.js), and the
// dashboard's client map draws it over the satellite picture when a client is opened (app/api/client-map/route.js). Pure, no I/O.
import { fitSidesFor, limitPanels } from "./roofLayout.js";
import { designCheck, matchSpec } from "./designCheck.js";
import { PANELS } from "./supplierCatalog.js";

const ring = (r) => Array.isArray(r) && r.length >= 3;

/**
 * @param {{ design: object|null, bom?: object[], kw?: number }} p  projects.site_design, its bill of materials and its power
 * @returns {{ sides: object[], obstacles: number[][][], panels: number[][][][], modules: number }|null}
 *   `sides`: the sides that have an outline, as drawn; `panels[i]`: the rings of side i's panels, never more in total than
 *   the offer sells; `modules`: how many it sells. null when no roof was drawn
 */
export function roofDrawn({ design, bom, kw }) {
  const sides = (Array.isArray(design?.planes) ? design.planes : []).filter((pl) => ring(pl.polygon));
  if (!sides.length) return null;
  const obstacles = (Array.isArray(design?.obstacles) ? design.obstacles : []).map((o) => o.polygon).filter(ring);
  const lines = Array.isArray(bom) ? bom : [];
  const dc = designCheck({ bom: lines, kw: Number(kw) || 0 });
  // the panel's size from its supplier-catalog entry (the equipment register holds electrical values only), else the
  // recommended panel's, as Site Designer's own layout uses
  const listed = matchSpec(PANELS, lines.find((l) => l?.kind === "panel" && (Number(l.qty) || 0) > 0));
  const { w, h } = listed?.dimensionsMm || dc.panel.dimensionsMm || { w: 1909, h: 1134 };
  // the orientation, gaps and setback the installer chose in Site Designer, the obstacles with their clearance and shadows,
  // the shade of a higher level; only the panels the quote sells, the sides facing nearest south first
  const panels = limitPanels(fitSidesFor(design, { w, h }), Math.max(0, Number(dc.modules) || 0)).map((f) => f.panels);
  return { sides, obstacles, panels, modules: dc.modules };
}
