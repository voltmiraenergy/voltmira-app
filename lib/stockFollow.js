// lib/stockFollow.js — stock that follows the job (the dashboard's stock item, 2026-12-23). Pure, no I/O.
//
// A catalog product with stock tracking on (products.track_stock) has a count on hand that the installer types in
// the catalog. From then on the count follows the jobs:
//   reserve  a signed job holds the units on its bill of materials from the day it is won until it is installed.
//            Nothing is stored for this: it is counted live from the quotes, so a job marked lost or deleted lets
//            go of its units by itself.
//   take     when the installation is recorded, the server takes the units from the count on hand and writes one
//            stock_moves row per product (lib/stockServer.js, add-stock-moves.sql). Installed means what every
//            screen means by it (lib/workflow.js jobStepDates): the checklist's tick, or in Moldova the grid file's
//            installed, meter or contract stage.
//   return   taking the installation back returns exactly what was taken.
// Only the change moves stock. A job installed before this existed is never taken by a later, unrelated tick: its
// count was already the installer's own.
//
// Free = on hand minus what signed jobs not yet installed need. When signed jobs need more than there is, the units
// go to the jobs in the order they were signed, so the job told it is short is the one signed last.
import { jobStepDates } from "./workflow.js";

/** The catalog is on: the only place the counts can be seen and corrected, so the stock follows the jobs only then.
 *  On by default since 2026-12-23 (the user: "bring back the catalog page"); CATALOG_PAGE=off hides it again. */
export const catalogOn = (env = process.env) => String(env?.CATALOG_PAGE || "").trim().toLowerCase() !== "off";

/** Free units at or below this are "running low" (the catalog's own threshold, CatalogManager.jsx LOW_STOCK). */
export const LOW_STOCK = 2;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Whole units per catalog product on a bill of materials. Lines with no catalog product or no quantity are skipped;
 *  a part unit counts as a whole one, since a job needs the whole one. */
export function bomNeeds(bom) {
  const sum = new Map();
  if (!Array.isArray(bom)) return sum;
  for (const l of bom) {
    const id = l && typeof l.productId === "string" ? l.productId : "";
    const q = Number(l?.qty);
    if (!UUID.test(id) || !Number.isFinite(q) || q <= 0) continue;
    sum.set(id, (sum.get(id) || 0) + q);
  }
  const out = new Map();
  for (const [id, q] of sum) {
    const n = Math.ceil(q - 1e-9);
    if (n > 0) out.set(id, n);
  }
  return out;
}

/** The day the installation was recorded, by the rule every screen uses; null while it is not. */
export function installedOn(project) {
  return jobStepDates(project || {}).install || null;
}

/**
 * What a change to a job means for the stock: "take" when it has just become installed, "return" when the
 * installation was taken back, null otherwise.
 * @param {{ install_progress?: object, market?: string }} before
 * @param {{ install_progress?: object, market?: string }} after
 */
export function stockChange(before, after) {
  const was = !!installedOn(before);
  const is = !!installedOn(after);
  return !was && is ? "take" : was && !is ? "return" : null;
}

/** The count on hand as a whole number, never below zero. */
export const onHandOf = (p) => Math.max(0, Math.round(Number(p?.stock) || 0));

/** A product's name as the catalog shows it. */
export const productName = (p) => [p?.brand, p?.model].filter(Boolean).join(" ").trim();

/** A signed job that still holds its units: won and not installed. */
export const holdsStock = (r) => !!r && r.status === "won" && !installedOn(r);

/**
 * The stock picture.
 * @param {object}   a
 * @param {object[]} a.products  catalog rows ({ id, brand, model, stock, track_stock }); only tracked ones count
 * @param {object[]} a.projects  quotes ({ id, status, bom, install_progress, market, updated_at })
 * @param {Map|object} [a.signedAt]  project id -> when the client signed (ISO); else the job's last change
 * @returns {{ items: object[], short: object[] }}
 *   items  per tracked product: { id, name, onHand, reserved, free, tier: "ok"|"low"|"out", sent }
 *          (sent: units on offers still out with the client, the demand coming next)
 *   short  per signed job and product it cannot be served: { projectId, productId, name, need, have }
 */
export function stockPicture({ products = [], projects = [], signedAt = null }) {
  const tracked = new Map();
  for (const p of products || []) if (p && p.track_stock === true && UUID.test(String(p.id || ""))) tracked.set(p.id, p);
  const when = (r) => String((signedAt && (typeof signedAt.get === "function" ? signedAt.get(r.id) : signedAt[r.id])) || r.updated_at || "");

  const sent = new Map();
  const jobs = [];
  for (const r of projects || []) {
    if (!r) continue;
    if (r.status === "sent") {
      for (const [id, n] of bomNeeds(r.bom)) if (tracked.has(id)) sent.set(id, (sent.get(id) || 0) + n);
      continue;
    }
    if (!holdsStock(r)) continue;
    const needs = bomNeeds(r.bom);
    if ([...needs.keys()].some((id) => tracked.has(id))) jobs.push({ r, needs, at: when(r) });
  }
  jobs.sort((a, b) => a.at.localeCompare(b.at) || String(a.r.id).localeCompare(String(b.r.id)));

  const reserved = new Map();
  const left = new Map([...tracked.values()].map((p) => [p.id, onHandOf(p)]));
  const short = [];
  for (const j of jobs) {
    for (const [id, need] of j.needs) {
      if (!tracked.has(id)) continue;
      reserved.set(id, (reserved.get(id) || 0) + need);
      const have = left.get(id);
      if (have < need) short.push({ projectId: j.r.id, productId: id, name: productName(tracked.get(id)), need, have: Math.max(0, have) });
      left.set(id, have - need);
    }
  }

  const items = [...tracked.values()].map((p) => {
    const onHand = onHandOf(p);
    const res = reserved.get(p.id) || 0;
    const free = onHand - res;
    return { id: p.id, name: productName(p), onHand, reserved: res, free, tier: free <= 0 ? "out" : free <= LOW_STOCK ? "low" : "ok", sent: sent.get(p.id) || 0 };
  });
  return { items, short };
}

/** The products worth a row on the dashboard: low or none free, and wanted (a signed job holds some, or an offer
 *  out with a client has some), most urgent first. A tracked product nobody is selling stays quiet. */
export function stockAlerts(picture, max = 4) {
  const items = (picture && picture.items) || [];
  return items
    .filter((i) => i.tier !== "ok" && (i.reserved > 0 || i.sent > 0))
    .sort((a, b) => a.free - b.free || a.name.localeCompare(b.name))
    .slice(0, max);
}
