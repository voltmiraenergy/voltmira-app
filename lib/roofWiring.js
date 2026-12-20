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
import { fitSidesFor, limitPanels } from "./roofLayout.js";
import { roofStrings, handStrings } from "./roofStrings.js";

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
    if (d?.inverter) { inverter = d.inverter; invSource = "register"; }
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
