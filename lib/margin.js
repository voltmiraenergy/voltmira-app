// lib/margin.js: what the installer keeps from a quote. Pure.
//
// The quote's price includes VAT when the company charges it (Settings, VAT rate; lib/invoiceMath.js), and that VAT goes to the state,
// so it is taken off before the costs are (until 2026-12-28 it was counted as margin: 20% VAT on a 100,000 lei job showed 16,667 lei the
// installer never keeps). The costs are taken as the installer types them, without VAT when they are registered for it, because they
// deduct it. A company that charges no VAT keeps the whole price and types its costs as it pays them.
//
// Labour: a list without a labour line gives a margin before labour, and says so (labour false), instead of passing for the profit.
import { bomTotal } from "./quoteAnalysis.js";

const LABOUR = "labour";

/** @param {{ grossEur: number, bom?: object[], vatPct?: number }} o */
export function quoteMargin({ grossEur, bom = [], vatPct = 0 }) {
  const gross = Math.max(0, Number(grossEur) || 0);
  const vat = Math.min(100, Math.max(0, Number(vatPct) || 0));
  const net = gross / (1 + vat / 100);
  const list = Array.isArray(bom) ? bom : [];
  const costs = bomTotal(list);
  const labourCost = bomTotal(list.filter((l) => l?.kind === LABOUR));
  const margin = net - costs;
  return {
    net, vat: gross - net, vatPct: vat, costs,
    /** the list prices the work itself, so the margin is the job's and not the equipment's */
    labour: labourCost > 0,
    margin, pct: net > 0 ? Math.round((margin / net) * 100) : 0,
  };
}
