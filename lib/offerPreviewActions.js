"use server";
// lib/offerPreviewActions.js: the installer's actions around an offer before and after sending it: their own
// introduction (projects.offer_intro), and the offer's history for the "link to the client" window (versions, and
// what the client did: PDF downloads, a decline). Row security keeps each workspace to its own quotes; a Sales member
// with access control on reaches only their own (lib/projectAccess.js).
import { supabaseServer } from "./supabase.js";
import { currentUser, currentCompany } from "./session.js";
import { projectVisibility } from "./projectAccess.js";
import { cleanIntro } from "./offerIntro.js";
import { versionHistory } from "./proposalVersions.js";
import { missingColumn } from "./projectSave.js";
import { revalidatePath } from "next/cache";

async function ownProject(projectId) {
  const user = await currentUser();
  const co = await currentCompany();
  if (!user || !co) return { error: "unauthorized" };
  const sb = await supabaseServer();
  const { data: p } = await sb.from("projects").select("id, company_id, owner_id").eq("id", String(projectId || "")).maybeSingle();
  if (!p || p.company_id !== co.id || !(await projectVisibility(user, co))(p)) return { error: "not_found" };
  return { sb, p };
}

/** Save the introduction ("" clears it). @returns {Promise<{ok: boolean, intro?: string, error?: string}>} */
export async function saveOfferIntro(projectId, text) {
  const w = await ownProject(projectId);
  if (w.error) return { ok: false, error: w.error };
  const intro = cleanIntro(text);
  const { error } = await w.sb.from("projects").update({ offer_intro: intro || null }).eq("id", w.p.id);
  if (error) return { ok: false, error: missingColumn(error) === "offer_intro" ? "needs_db" : "save_failed" };
  revalidatePath(`/offer-preview/${w.p.id}`);
  return { ok: true, intro };
}

/**
 * The offer's history for the installer. @returns {Promise<{error: string} | {code: string|null, accepted: boolean,
 * missing: boolean, versions: object[], pdf: number, declines: {at: string, r: string, n: string}[]}>}
 */
export async function offerHistory(projectId) {
  const w = await ownProject(projectId);
  if (w.error) return { error: w.error };
  const { data: prop } = await w.sb.from("proposals").select("code, accepted_at").eq("project_id", w.p.id)
    .order("created_at", { ascending: true }).limit(1).maybeSingle();
  if (!prop) return { code: null, accepted: false, missing: false, versions: [], pdf: 0, declines: [] };
  const [hist, { data: evs }] = await Promise.all([
    versionHistory(w.sb, { code: prop.code, acceptedAt: prop.accepted_at }),
    w.sb.from("proposal_events").select("kind, meta, created_at").eq("code", prop.code).in("kind", ["pdf", "decline"])
      .order("created_at", { ascending: false }).limit(500),
  ]);
  const rows = evs || [];
  return {
    code: prop.code, accepted: !!prop.accepted_at, missing: hist.missing, versions: hist.versions,
    pdf: rows.filter((e) => e.kind === "pdf").length,
    declines: rows.filter((e) => e.kind === "decline").slice(0, 5)
      .map((e) => ({ at: e.created_at, r: String(e.meta?.r || "other"), n: String(e.meta?.n || "") })),
  };
}
