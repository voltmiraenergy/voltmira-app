// lib/offerOptions.js: the price of the other versions compared on an offer. Pure.
//
// The offer's own price comes from the size (kW x the rate in Settings, plus the battery) or is typed by the installer. A compared version has
// another size or battery, so with a typed price it cannot have the same one: until 2026-12-28 it did, and an 8 kW version with a
// battery stood beside a 5 kW one at one price. A version keeps the proportion the installer chose: typed 10% under the rate, every version
// is 10% under the rate. An offer already sent keeps what it showed (scaled: false).
import { quote } from "@voltmira/engine";

/** The engine input of one compared version. @param {object} input the offer's own input @param {{kw:number, battKwh:number}} o */
export function optionInput(input, o, E, { scaled = true } = {}) {
  const kw = Number(o?.kw) || 0, battKwh = Math.max(0, Number(o?.battKwh) || 0);
  const next = { ...input, kw, batt: battKwh > 0, battKwh };
  const own = Number(input?.costOverride) || 0;
  if (!scaled || !(own > 0)) return next;
  const rate = { costOverride: 0, bomHasBattery: false };
  const base = quote({ ...input, ...rate }, E).e.grossCost;
  const theirs = quote({ ...next, ...rate }, E).e.grossCost;
  if (!(base > 0) || !(theirs > 0)) return next;
  return { ...next, costOverride: Math.round((own * theirs) / base), bomHasBattery: true };
}

/** What the comparison cards show for each version (at most three, those with a size). */
export function optionFigures(input, options, E, o) {
  return (Array.isArray(options) ? options : []).slice(0, 3).filter((x) => Number(x?.kw) > 0).map((x) => {
    const e = quote(optionInput(input, x, E, o), E).e;
    return { label: String(x.label || "").slice(0, 40), kw: Number(x.kw), battKwh: Math.max(0, Number(x.battKwh) || 0), cost: e.cost, grossCost: e.grossCost, payback: e.payback, year1: e.year1 };
  });
}
