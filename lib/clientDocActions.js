"use server";
// lib/clientDocActions.js — the installer puts a document from the job's Documents (the service contract, the
// handover act) on the client's own page, takes it off, or reads what is there (LegalDocsModal.jsx). The rules and the
// shape are lib/clientPapers.js; the client reads it on app/p/[code] once they have signed. Written with the signed-in
// member's own client, so row security keeps it to their workspace, after the same project access check the other
// document actions make (lib/feeActions.js openPaperwork). Each change is audited.
import { supabaseAdmin, supabaseServer } from "./supabase.js";
import { currentCompany, currentUser, currentActor } from "./session.js";
import { projectVisibility } from "./projectAccess.js";
import { writeAudit } from "./audit.js";
import { CLIENT_DOC_KINDS, cleanClientDoc, clientDocText, withClientDoc } from "./clientPapers.js";

const ID = /^[0-9a-f-]{36}$/i;
const missingCol = (e) => e?.code === "42703" || /client_docs/i.test(String(e?.message || ""));

async function projectFor(projectId) {
  if (!ID.test(String(projectId || ""))) return { error: "bad_id" };
  const [user, co] = await Promise.all([currentUser(), currentCompany()]);
  if (!user || !co) return { error: "unauthorized" };
  const sb = await supabaseServer();
  const { data: p } = await sb.from("projects").select("*").eq("id", projectId).maybeSingle();
  if (!p || p.company_id !== co.id || !(await projectVisibility(user, co))(p)) return { error: "not_found" };
  return { user, co, sb, p };
}

/**
 * What is on the client's page for this job.
 * @returns {Promise<{ ok: true, migrated: boolean, docs: Record<string, { text: string, at: string|null } | null> } | { ok: false, error: string }>}
 */
export async function clientDocState(projectId) {
  const r = await projectFor(projectId);
  if (r.error) return { ok: false, error: r.error };
  // select("*") brings the column once add-client-docs.sql has run
  const migrated = Object.prototype.hasOwnProperty.call(r.p, "client_docs");
  return { ok: true, migrated, docs: Object.fromEntries(CLIENT_DOC_KINDS.map((k) => [k, clientDocText(r.p.client_docs, k)])) };
}

/**
 * Put `text` on the client's page as the job's `kind` document, or take it off with text null.
 * @returns {Promise<{ ok: true, at: string|null } | { ok: false, error: "bad_id"|"unauthorized"|"not_found"|"bad_kind"|"empty"|"too_long"|"needs_db"|"save" }>}
 */
export async function setClientDoc(projectId, kind, text) {
  if (!CLIENT_DOC_KINDS.includes(kind)) return { ok: false, error: "bad_kind" };
  let clean = null;
  if (text != null) {
    const c = cleanClientDoc(kind, text);
    if (!c.ok) return { ok: false, error: c.error };
    clean = c.text;
  }
  const r = await projectFor(projectId);
  if (r.error) return { ok: false, error: r.error };
  if (!Object.prototype.hasOwnProperty.call(r.p, "client_docs")) return { ok: false, error: "needs_db" };
  const at = new Date().toISOString();
  const next = withClientDoc(r.p.client_docs, kind, clean, { at, by: r.user.id });
  const { data, error } = await r.sb.from("projects").update({ client_docs: next }).eq("id", r.p.id).eq("company_id", r.co.id).select("id");
  if (error) return { ok: false, error: missingCol(error) ? "needs_db" : "save" };
  if (!data?.length) return { ok: false, error: "not_found" };
  // the audit log takes the server's writes only, as everywhere else (lib/cashActions.js)
  await writeAudit(supabaseAdmin(), {
    companyId: r.co.id, actor: await currentActor(), action: clean == null ? "client_doc.remove" : "client_doc.share",
    entity: "project", entityId: r.p.id, before: null, after: { kind, chars: clean == null ? 0 : clean.length },
  });
  return { ok: true, at: clean == null ? null : at.slice(0, 10) };
}
