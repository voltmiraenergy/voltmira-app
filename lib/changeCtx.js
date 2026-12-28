// lib/changeCtx.js — SERVER only. Who is asking and what a change may touch, for lib/changeServer.js runChange: the
// person's own session, their company and access rights, and the side effects (Activity, the CRM hook, the dormant fee,
// the stock). Not a "use server" file on purpose: nothing here is callable from the browser.
import { supabaseServer, supabaseAdmin } from "./supabase.js";
import { currentCompany, currentUser, currentActor } from "./session.js";
import { projectVisibility } from "./projectAccess.js";
import { feeFollowsStatus, signedWorkOnly } from "./jobFeeServer.js";
import { followStock } from "./stockServer.js";
import { logActivity } from "./activity.js";
import { sendCrmWebhook } from "./crmWebhook.js";
import { removeProjectFiles } from "./workspaceFiles.js";

/** null when nobody is signed in or the person has no company. */
export async function changeCtx() {
  const [user, co] = await Promise.all([currentUser(), currentCompany()]);
  if (!user || !co) return null;
  const sb = await supabaseServer();
  const [{ data: me }, canSee, actor] = await Promise.all([
    sb.from("profiles").select("role").eq("id", user.id).maybeSingle(), projectVisibility(user, co), currentActor(),
  ]);
  return {
    sb, db: supabaseAdmin(), user, co, actor, canSee, isOwner: me?.role === "owner",
    io: { logActivity, webhook: sendCrmWebhook, feeFollows: feeFollowsStatus, followStock, signedOnly: (p) => signedWorkOnly(p, user),
      removeFiles: (p) => removeProjectFiles(supabaseAdmin().storage, co.id, p.id) },
  };
}
