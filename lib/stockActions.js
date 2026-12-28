"use server";
// lib/stockActions.js — "Stock for this job" on a signed job (lib/stockFollow.js, JobStock.jsx): what the job holds in
// the catalog's stock until it is installed, then what left the stock at the installation. Read through the person's
// own session, so row security keeps each workspace to its own rows; the quote is also checked against access
// control (a Sales title sees its own). The free count is the workspace's, the units going to the jobs signed first,
// the same picture the dashboard draws.
import { supabaseServer } from "./supabase.js";
import { currentCompany, currentUser } from "./session.js";
import { projectVisibility } from "./projectAccess.js";
import { bomNeeds, stockPicture, installedOn, productName, catalogOn } from "./stockFollow.js";

const missing = (e) => !!e && (e.code === "42P01" || e.code === "PGRST205" || /does not exist|schema cache/i.test(e.message || ""));
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * @returns {Promise<{ ok: boolean, on?: boolean, needsDb?: boolean, installed?: boolean,
 *   lines?: { id: string, name: string, need: number, taken: number|null, have: number|null }[], error?: string }>}
 *   on: the catalog is on; lines: the job's products whose stock is tracked (none: the card stays hidden);
 *   taken: what left the stock at the installation; have: what is free for it when that is less than it needs
 */
export async function jobStockState(projectId) {
  if (!catalogOn()) return { ok: true, on: false, lines: [] };
  if (!UUID.test(String(projectId || ""))) return { ok: false, error: "bad_id" };
  const [user, co] = await Promise.all([currentUser(), currentCompany()]);
  if (!user || !co) return { ok: false, error: "unauthorized" };
  const sb = await supabaseServer();
  const { data: p } = await sb.from("projects").select("*").eq("id", projectId).maybeSingle();
  const canSee = await projectVisibility(user, co);
  if (!p || p.company_id !== co.id || !canSee(p)) return { ok: false, error: "not_found" };

  const needs = bomNeeds(p.bom);
  if (!needs.size) return { ok: true, on: true, lines: [] };
  const { data: prods } = await sb.from("products").select("id, brand, model, stock, track_stock").in("id", [...needs.keys()]);
  const tracked = (prods || []).filter((x) => x.track_stock === true);
  if (!tracked.length) return { ok: true, on: true, lines: [] };

  const installed = !!installedOn(p);
  const { data: moves, error: mErr } = await sb.from("stock_moves").select("product_id, qty, need").eq("project_id", p.id);
  const needsDb = missing(mErr);
  const taken = new Map((mErr ? [] : moves || []).map((m) => [m.product_id, Math.max(0, Math.round(Number(m.qty) || 0))]));

  // what is free for this job while it waits for its installation
  const have = new Map();
  if (!installed && p.status === "won") {
    const { data: won } = await sb.from("projects").select("id, status, bom, install_progress, market, updated_at").eq("status", "won");
    const ids = (won || []).map((r) => r.id);
    const { data: props } = ids.length
      ? await sb.from("proposals").select("project_id, accepted_at").in("project_id", ids).not("accepted_at", "is", null)
      : { data: [] };
    const signedAt = new Map();
    for (const x of props || []) if (!signedAt.has(x.project_id) || signedAt.get(x.project_id) > x.accepted_at) signedAt.set(x.project_id, x.accepted_at);
    for (const s of stockPicture({ products: tracked, projects: won || [], signedAt }).short) if (s.projectId === p.id) have.set(s.productId, s.have);
  }

  const lines = tracked.map((x) => ({
    id: x.id, name: productName(x), need: needs.get(x.id),
    taken: taken.has(x.id) ? taken.get(x.id) : null,
    have: have.has(x.id) ? have.get(x.id) : null,
  })).sort((a, b) => a.name.localeCompare(b.name));
  return { ok: true, on: true, needsDb, installed, lines };
}
