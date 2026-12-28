// lib/offerServer.js: when an offer counts as sent, and whether the client still reads the current one (2026-12-26).
//
// Making the link and sending the offer used to be one act: opening the send window, or downloading the PDF to look at
// it, marked the offer sent and started its validity and its reminders. Now the link is only a link (lib/actions.js
// createProposal); the offer is sent when it really leaves: on Viber, WhatsApp, Telegram, by e-mail, as a copied link,
// or as a PDF the installer says they gave to the client. The first send sets the status, starts the validity, writes
// one line in Activity and tells the webhook; sending again changes nothing.
// Server only; the actions in lib/actions.js pass the signed-in session's client, so row security applies.
import { versionChanges, versionOf } from "./proposalVersions.js";

/** How an offer can leave. The app names are written as they are in every language. */
export const SENT_VIA = { viber: "Viber", whatsapp: "WhatsApp", telegram: "Telegram", email: "e-mail", link: null, pdf: null };

/** @returns {Promise<{ok: boolean, already?: boolean, sentAt?: string, error?: string, project?: object, code?: string, key?: string}>} */
export async function markSentWith(sb, projectId, via, now = new Date().toISOString()) {
  if (!Object.hasOwn(SENT_VIA, via)) return { ok: false, error: "via" };
  const { data: p, error } = await sb.from("projects").select("id, company_id, title, status").eq("id", projectId).maybeSingle();
  if (error || !p) return { ok: false, error: "not_found" };
  const { data: prop, error: pe } = await sb.from("proposals").select("code, created_at, accepted_at").eq("project_id", projectId).limit(1).maybeSingle();
  if (pe || !prop) return { ok: false, error: "no_offer" };
  if (p.status !== "draft") return { ok: true, already: true, sentAt: prop.created_at };
  // only a draft becomes sent: a job signed or lost meanwhile keeps its status, and of two sends at once one counts
  const { data: moved, error: me } = await sb.from("projects").update({ status: "sent" }).eq("id", p.id).eq("status", "draft").select("id");
  if (me) return { ok: false, error: "save_failed" };
  if (!moved?.length) return { ok: true, already: true, sentAt: prop.created_at };
  // the validity runs from the day it was sent, not from the day the link was made
  let sentAt = prop.created_at;
  if (!prop.accepted_at) {
    const { error: de } = await sb.from("proposals").update({ created_at: now }).eq("code", prop.code).is("accepted_at", null);
    if (de) console.error("[offer] sent date not moved:", de.message); else sentAt = now;
  }
  const key = via === "link" ? "act_offer_sent_link" : via === "pdf" ? "act_offer_sent_pdf" : "act_offer_sent";
  return { ok: true, already: false, sentAt, project: p, code: prop.code, key };
}

/**
 * What changed on the quote since the version the client reads. The exchange rate moves every day and is not a change
 * anyone made. Nothing to say (changes: []) for a quote with no offer, or one the client accepted.
 * @param {(sb: object, p: object) => Promise<object>} build  lib/proposalSnapshot.js buildProposalSnapshot
 */
export async function offerStateWith(sb, projectId, build) {
  const { data: p } = await sb.from("projects").select("*").eq("id", projectId).maybeSingle();
  if (!p) return { error: "not_found" };
  const { data: prop } = await sb.from("proposals").select("code, snapshot, created_at, accepted_at").eq("project_id", projectId).limit(1).maybeSingle();
  if (!prop) return { status: p.status, code: null, changes: [] };
  const out = { status: p.status, code: prop.code, at: prop.created_at, version: versionOf(prop.snapshot), accepted: !!prop.accepted_at, changes: [] };
  if (prop.accepted_at || p.status === "won") return out;
  out.changes = versionChanges(prop.snapshot, await build(sb, p)).filter((c) => c.k !== "fx");
  return out;
}
