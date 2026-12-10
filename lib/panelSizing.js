// lib/panelSizing.js: the system's power comes from its panels (Batch 14, 2026-12-07; the installer's choice in the editor redo).
//
// A quote used to carry its power (kw) and its panels (the panel lines of the bill of materials) as two numbers nobody kept in step:
// "65.5 kW" over 44 panels of 450 W (19.8 kWp) priced, sized the inverter and promised production for a system the installer was not
// selling. Now, once the bill names its panels and their rating, the power IS their count times their rating; the "target power"
// box sets the count for you. With no panel line yet (or one whose rating we cannot read) the power is typed as before.
//
// Pure functions. The engine still receives `kw` (its formulas are not touched): the editor writes the power these return into
// the quote, so the price, the production and every check read the same figure.
import { lineWatt, matchSpec } from "./designCheck.js";
import { PANELS, DATASHEET_PANELS } from "./supplierCatalog.js";

const round2 = (x) => Math.round(x * 100) / 100;

/** A panel line's rating in watts: from its spec or model ("450 W"), else from the panel data we hold for it; 0 when unknown. */
export function panelWattOf(line) {
  if (!line || line.kind !== "panel") return 0;
  return lineWatt(line) || Number(matchSpec([...PANELS, ...DATASHEET_PANELS], line)?.watt) || 0;
}

/**
 * What the bill's panels add up to.
 * @returns {{ lines: {i:number, watt:number, qty:number}[], kwp: number, count: number, known: boolean } | null}
 *   null when the bill has no panel line; known is false when a panel line's rating cannot be read (the power is then typed).
 */
export function panelPower(bom) {
  const lines = (Array.isArray(bom) ? bom : [])
    .map((l, i) => ({ l, i }))
    .filter(({ l }) => l?.kind === "panel");
  if (!lines.length) return null;
  const rows = lines.map(({ l, i }) => ({ i, watt: panelWattOf(l), qty: Math.max(0, Number(l.qty) || 0) }));
  const known = rows.every((r) => r.watt > 0);
  const count = rows.reduce((s, r) => s + r.qty, 0);
  const kwp = known ? round2(rows.reduce((s, r) => s + (r.qty * r.watt) / 1000, 0)) : 0;
  return { lines: rows, kwp, count, known };
}

/** Whether a quote's typed power and its panels say the same thing (within 1%, at least 50 W). */
export function powerAgrees(kw, pp) {
  if (!pp || !pp.known || !(pp.kwp > 0)) return true;
  return Math.abs((Number(kw) || 0) - pp.kwp) <= Math.max(0.05, pp.kwp * 0.01);
}

/** Panels of `watt` needed for `kw`: at least one. */
export function panelsForKw(kw, watt) {
  if (!(watt > 0)) return 0;
  return Math.max(1, Math.round(((Number(kw) || 0) * 1000) / watt));
}

/**
 * The bill with its panel count set for a target power, and the power that count gives. With more than one panel line the largest
 * one takes up the difference (the others keep their count). Returns null when there is nothing to size from.
 */
export function sizeToTarget(bom, targetKw) {
  const pp = panelPower(bom);
  if (!pp || !pp.known) return null;
  const main = pp.lines.reduce((a, b) => (b.qty * b.watt > a.qty * a.watt ? b : a), pp.lines[0]);
  const others = pp.lines.filter((r) => r !== main).reduce((s, r) => s + (r.qty * r.watt) / 1000, 0);
  const qty = Math.max(1, Math.round(((Math.max(0, Number(targetKw) || 0) - others) * 1000) / main.watt));
  const next = bom.map((l, i) => (i === main.i ? { ...l, qty } : l));
  return { bom: next, kw: panelPower(next).kwp };
}

/**
 * The patch that keeps a quote's power on its panels after its bill changed: { kw } when the panels say a power, {} otherwise.
 * `follow` is false for an older quote whose power and panels disagreed when it was opened, until the installer chose which one
 * stands (the editor asks); its power is then never moved without that choice.
 */
export function powerPatch(bom, { follow = true } = {}) {
  if (!follow) return {};
  const pp = panelPower(bom);
  return pp && pp.known && pp.kwp > 0 ? { kw: pp.kwp } : {};
}
