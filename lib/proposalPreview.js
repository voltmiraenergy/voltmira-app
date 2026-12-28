// lib/proposalPreview.js: what the installer previews before sending (app/offer-preview/[id]): the offer exactly as
// the client would receive it if it were made or updated now, or an earlier version exactly as the client was shown
// it. Built with the same code that freezes a real offer (lib/proposalSnapshot.js) and drawn by the same view
// (app/p/[code]/OfferView.jsx), so the preview cannot differ from what is sent. Nothing is written: the starter
// equipment of a quote with none is shown, not saved; no offer, version or event is created.
//
// Access: the signed-in installer, their own company's quote (row security), and a Sales member only their own
// quotes when the owner turned access control on (lib/projectAccess.js). Server only.
import { supabaseServer, supabaseAdmin } from "./supabase.js";
import { currentUser, currentCompany } from "./session.js";
import { projectVisibility } from "./projectAccess.js";
import { buildProposalSnapshot, starterBom } from "./proposalSnapshot.js";
import { proposalPayload } from "./proposalPublic.js";
import { latestVersion, versionChanges, versionHistory, versionOf, isMissingTable } from "./proposalVersions.js";

const UUID_RE = /^[0-9a-f-]{36}$/i;

/**
 * @param {string} projectId
 * @param {{version?: number|null}} [o]  a recorded version to show; none = the draft (what would be sent now)
 * @param {boolean} [o.asSent]  the offer the client has, with its own number and dates, for as long as the quote still says the same
 *   (and always once it is signed); changed since, the draft
 * @returns {Promise<{error: string} | {data: object, code: string|null, mode: "draft"|"version", version: number,
 *   project: {id: string, title: string}, accepted: boolean, history: {missing: boolean, versions: object[]}}>}
 */
export async function previewData(projectId, { version = null, asSent = false } = {}) {
  const id = String(projectId || "");
  if (!UUID_RE.test(id)) return { error: "not_found" };
  const user = await currentUser();
  if (!user) return { error: "unauthorized" };
  const co = await currentCompany();
  if (!co) return { error: "unauthorized" };
  const sb = await supabaseServer();
  const { data: p } = await sb.from("projects").select("*").eq("id", id).maybeSingle();
  if (!p || p.company_id !== co.id || !(await projectVisibility(user, co))(p)) return { error: "not_found" };

  const { data: existing } = await sb.from("proposals").select("*").eq("project_id", id)
    .order("created_at", { ascending: true }).limit(1).maybeSingle();
  const history = existing ? await versionHistory(sb, { code: existing.code, acceptedAt: existing.accepted_at }) : { missing: false, versions: [] };
  const project = { id, title: p.title || "" };
  const db = supabaseAdmin();

  // an earlier (or the current) version, as the client was shown it
  const want = Math.floor(Number(version) || 0);
  if (want > 0) {
    if (!existing) return { error: "not_found" };
    const { data: row, error } = await sb.from("proposal_versions").select("version, snapshot, created_at")
      .eq("code", existing.code).eq("version", want).maybeSingle();
    if (error) return { error: isMissingTable(error) ? "needs_db" : "load_failed" };
    if (!row) return { error: "not_found" };
    const latest = history.versions[0]?.version ?? null;
    const isCurrent = row.version === latest;
    const prop = { ...existing, snapshot: row.snapshot, created_at: row.created_at, accepted_at: isCurrent ? existing.accepted_at : null };
    const data = await proposalPayload(db, prop, { preview: true });
    return { data, code: existing.code, mode: "version", version: row.version, project, accepted: isCurrent && !!existing.accepted_at, history };
  }

  const sent = async () => ({ data: await proposalPayload(db, existing, { preview: true }), code: existing.code, mode: "version", version: versionOf(existing.snapshot), project, accepted: !!existing.accepted_at, history });
  if (asSent && existing?.accepted_at) return sent();

  // the draft: the offer made, or updated, from the quote as it is now
  p.bom = await starterBom(sb, p);
  const snapshot = await buildProposalSnapshot(sb, p);
  // a new day's exchange rate alone is not a change (lib/offerServer.js says "changed" by the same rule)
  if (asSent && existing && !versionChanges(existing.snapshot, snapshot).some((c) => c.k !== "fx")) return sent();
  let next = 1;
  if (existing) {
    const rec = await latestVersion(sb, existing.code);
    next = Math.max(rec.version || 0, versionOf(existing.snapshot)) + 1;
  }
  snapshot.version = next;
  const prop = { code: existing?.code || "", project_id: id, company_id: p.company_id, snapshot, created_at: new Date().toISOString(), accepted_at: null };
  const data = await proposalPayload(db, prop, { preview: true });
  return { data, code: existing?.code || null, mode: "draft", version: next, project, accepted: !!existing?.accepted_at, history };
}
