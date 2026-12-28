// lib/signedPrice.js: the price of a job as its client signed it. Pure.
//
// An offer freezes the workspace's rates (euro per kW, battery), its settings and the exchange rate it was shown at. The invoice used to be
// worked out again with today's settings and today's rate, so a price per kW raised after signing raised the invoice of every job already
// signed, and a move of the euro alone changed the lei (found 2026-12-28). Here the job's own size, battery and typed price are read as
// they are now (the installer may have agreed one more panel since) but priced as on the day the client signed; with nothing changed
// since, that is the amount in the contract to the leu.
import { quote } from "@voltmira/engine";
import { snapshotEngine } from "./engineSettings.js";
import { rowToQuoteInput } from "./quoteInput.js";

/**
 * @param {object} p     the projects row
 * @param {object|null} snap  the signed offer's snapshot
 * @param {object} co    the company row
 * @param {string} cur   the currency the amount is wanted in
 * @returns {{ costEur: number, fx: number } | null}  null: nothing signed, or an old offer with no rate kept for this currency
 */
export function signedCost(p, snap, co, cur = "EUR") {
  if (!snap || typeof snap !== "object") return null;
  const E = snapshotEngine(snap.engine, co);
  const fx = cur === "EUR" ? 1 : Number(snap.engine?.fx?.[cur]);
  if (!(fx > 0)) return null;
  const costEur = quote(rowToQuoteInput(p, E), E).e.cost;
  return costEur > 0 ? { costEur, fx } : null;
}
