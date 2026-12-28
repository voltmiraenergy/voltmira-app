// lib/stockServer.js — the server side of stock that follows the job (lib/stockFollow.js).
//
// When a job's installation is recorded, the units on its bill of materials leave the catalog's count on hand, one
// stock_moves row per product (add-stock-moves.sql); when the installation is taken back they return. Called with
// the service role after the action has checked the job is the caller's, so every read and write here names the
// job's own workspace by hand.
//
//   lock     the stock_moves row is written before the count moves; a second tick, or a teammate's at the same
//            moment, finds it there and takes nothing
//   count    moved by compare-and-set (written only if it still holds the value read), retried, so a teammate
//            editing the same product in the catalog at that moment is not overwritten; never below zero, and the
//            row keeps what really left the shelf, which is what a return gives back
//   switch   taking needs the catalog on (the default; CATALOG_PAGE=off hides it), the only place the counts can be seen and corrected;
//            returning what was taken works either way
//
// Never throws: the stock is a consequence of the tick, and a failure here must not block or undo the tick itself.
import { bomNeeds, stockChange, catalogOn } from "./stockFollow.js";
import { writeAudit } from "./audit.js";

const missing = (e) => !!e && (e.code === "42P01" || e.code === "PGRST205" || /does not exist|schema cache/i.test(e.message || ""));
const dup = (e) => !!e && (e.code === "23505" || /duplicate key/i.test(e.message || ""));
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Move a product's count by `delta`, never below zero. Returns how far it really moved. */
async function shift(db, productId, companyId, delta, tries = 5) {
  for (let i = 0; i < tries; i++) {
    const { data: p, error } = await db.from("products").select("id, stock").eq("id", productId).eq("company_id", companyId).maybeSingle();
    if (error || !p) return { ok: false, moved: 0 };
    const cur = Math.round(Number(p.stock) || 0);
    // a count below zero (typed outside the app) counts as none
    const base = Math.max(0, cur);
    const next = Math.max(0, base + delta);
    if (next === cur) return { ok: true, moved: 0 };
    const { data: rows, error: wErr } = await db.from("products").update({ stock: next })
      .eq("id", productId).eq("company_id", companyId).eq("stock", p.stock).select("id");
    if (wErr) return { ok: false, moved: 0 };
    if (Array.isArray(rows) && rows.length) return { ok: true, moved: next - base };
    // someone changed the count between the read and the write: read it again
  }
  return { ok: false, moved: 0 };
}

async function take(db, project) {
  const needs = bomNeeds(project.bom);
  if (!needs.size) return { ok: true, lines: [] };
  const { data: prods, error } = await db.from("products").select("id, track_stock")
    .eq("company_id", project.company_id).in("id", [...needs.keys()]);
  if (error) return { ok: false, error: "read" };
  const lines = [];
  for (const p of (prods || []).filter((x) => x.track_stock === true)) {
    const need = needs.get(p.id);
    const { data: row, error: insErr } = await db.from("stock_moves")
      .insert({ company_id: project.company_id, project_id: project.id, product_id: p.id, kind: "install", qty: need, need })
      .select("id").single();
    if (missing(insErr)) return { ok: false, needsDb: true, lines };
    if (dup(insErr)) continue;
    if (insErr || !row) return { ok: false, error: "write", lines };
    const s = await shift(db, p.id, project.company_id, -need);
    if (!s.ok) {
      // the count did not move: let the lock go, so a later tick can try again
      await db.from("stock_moves").delete().eq("id", row.id);
      return { ok: false, error: "count", lines };
    }
    const qty = Math.max(0, -s.moved);
    if (qty !== need) await db.from("stock_moves").update({ qty }).eq("id", row.id);
    lines.push({ productId: p.id, need, qty });
  }
  return { ok: true, lines };
}

async function giveBack(db, project) {
  const { data: rows, error } = await db.from("stock_moves").delete()
    .eq("project_id", project.id).eq("company_id", project.company_id).eq("kind", "install")
    .select("product_id, qty, need");
  if (missing(error)) return { ok: false, needsDb: true, lines: [] };
  if (error) return { ok: false, error: "read", lines: [] };
  const lines = [];
  let failed = false;
  for (const r of rows || []) {
    const qty = Math.max(0, Math.round(Number(r.qty) || 0));
    if (!qty) continue;
    const s = await shift(db, r.product_id, project.company_id, qty);
    if (!s.ok) {
      // the units are still out: keep their row, so the next tick or untick sees them
      await db.from("stock_moves").insert({ company_id: project.company_id, project_id: project.id, product_id: r.product_id, kind: "install", qty, need: r.need ?? qty });
      failed = true;
      continue;
    }
    lines.push({ productId: r.product_id, qty: s.moved });
  }
  return failed ? { ok: false, error: "count", lines } : { ok: true, lines };
}

/**
 * The stock after a change to a job's installation: taken when it has just been installed, returned when the
 * installation was taken back, untouched otherwise.
 * @param {object} db        the service role
 * @param {object} a
 * @param {string} a.projectId
 * @param {object} a.before  { install_progress, market } as it was
 * @param {object} a.after   { install_progress, market } as written
 * @param {object} [a.actor] who ticked it, for the audit log
 * @param {object} [a.env]
 * @returns {Promise<{ ok: boolean, change: "take"|"return"|null, lines?: object[], needsDb?: boolean, error?: string }>}
 */
export async function followStock(db, { projectId, before, after, actor = null, env = process.env }) {
  try {
    const change = stockChange(before, after);
    if (!change) return { ok: true, change: null };
    if (change === "take" && !catalogOn(env)) return { ok: true, change: null, off: true };
    if (!UUID.test(String(projectId || ""))) return { ok: false, change, error: "bad_id" };
    const { data: project, error } = await db.from("projects").select("*").eq("id", projectId).maybeSingle();
    if (error || !project || !project.company_id) return { ok: false, change, error: "read" };
    const r = change === "take" ? await take(db, project) : await giveBack(db, project);
    if (!r.ok && !r.needsDb) console.warn("[stock] not followed:", change, r.error, project.id);
    if (r.lines && r.lines.length) {
      await writeAudit(db, { companyId: project.company_id, actor, action: change === "take" ? "stock.install_take" : "stock.install_return",
        entity: "project", entityId: project.id, after: { lines: r.lines } });
    }
    return { ...r, change };
  } catch (e) {
    console.warn("[stock] not followed:", e?.message);
    return { ok: false, change: null, error: "failed" };
  }
}
