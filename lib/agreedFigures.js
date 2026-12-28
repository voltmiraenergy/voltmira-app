// lib/agreedFigures.js: a won job's figures at the rates its client agreed to, wherever jobs are listed or added up. Server only.
//
// An offer freezes the price per kW, the battery price, the settings and the exchange rate it was sent with. The lists, the dashboard, the
// exports and the team page worked every job out again with today's settings, so raising the price per kW in Settings raised the value of
// jobs signed months ago (2026-12-28). A quote not won yet follows the settings of the day, as before.
import { quote } from "@voltmira/engine";
import { snapshotEngine } from "./engineSettings.js";
import { rowToQuoteInput } from "./quoteInput.js";

/**
 * The settings frozen with each project's offer: the one signed online, else the one sent. Never throws: a list is still shown without them.
 * @returns {Promise<Map<string, object>>} project id -> the offer's frozen settings
 */
export async function agreedEngines(sb, co) {
  const map = new Map();
  try {
    const { data } = await sb.from("proposals").select("project_id, accepted_at, engine:snapshot->engine");
    for (const r of data || []) {
      if (!r.engine || typeof r.engine !== "object") continue;
      if (map.has(r.project_id) && !r.accepted_at) continue;
      map.set(r.project_id, snapshotEngine(r.engine, co));
    }
  } catch { /* the figures of the day */ }
  return map;
}

/**
 * The expected case of one row. For a won job: at its offer's settings, with the price moved to today's rate of `cur`, so that the caller's
 * own formatting (which converts at today's rate) prints the lei the client agreed to.
 */
export function rowFigures(p, E, agreed = null, cur = null) {
  const own = p.status === "won" ? agreed?.get?.(p.id) : null;
  if (!own) return quote(rowToQuoteInput(p, E), E).e;
  const q = quote(rowToQuoteInput(p, own), own).e;
  const then = Number(own.fx?.[cur]), now = Number(E?.fx?.[cur]);
  const k = cur && cur !== "EUR" && then > 0 && now > 0 ? then / now : 1;
  return k === 1 ? q : { ...q, cost: q.cost * k, grossCost: q.grossCost * k };
}
