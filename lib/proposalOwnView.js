// lib/proposalOwnView.js: is the person on an offer link the installer whose company sent it? Their own looks (and
// their own PDF downloads) are not the client reading it, so they are neither counted nor e-mailed about. Shared by
// the offer's event route and its PDF route. Server only; never throws.
import { supabaseServer } from "./supabase.js";

/** @param {object} db the service-role client @param {string} companyId the offer's company */
export async function isOwnView(db, companyId) {
  try {
    const sb = await supabaseServer();
    const { data: { user } } = await sb.auth.getUser();
    if (!user) return false;
    const { data: me } = await db.from("profiles").select("company_id").eq("id", user.id).maybeSingle();
    return !!me && me.company_id === companyId;
  } catch {
    return false;
  }
}
