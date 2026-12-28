"use server";
// lib/offerStateActions.js: does the client's link show what the quote says now? The link never changes and its content is fixed when it is
// sent (lib/actions.js createProposal, regenerateProposal), so after an edit "Send" hands out the earlier version. The editor and the
// project list ask here first and say so. Read on the installer's own session: the row rules decide what they may see.
import { supabaseServer } from "./supabase.js";
import { currentCompany } from "./session.js";
import { projectVisibility } from "./projectAccess.js";
import { unsentChanges } from "./proposalVersions.js";

/** @returns {Promise<{ code: string, accepted: boolean, changes: {k: string, from?: number, to?: number}[] } | null>} null: no offer yet */
export async function offerState(projectId) {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return null;
  const [{ data: p }, { data: prop }] = await Promise.all([
    sb.from("projects").select("*").eq("id", String(projectId || "")).maybeSingle(),
    sb.from("proposals").select("code, accepted_at, snapshot").eq("project_id", String(projectId || "")).limit(1).maybeSingle(),
  ]);
  if (!p || !prop || !(await projectVisibility(user, await currentCompany()))(p)) return null;
  return { code: prop.code, accepted: !!prop.accepted_at, changes: prop.accepted_at ? [] : unsentChanges(p, prop.snapshot) };
}
