// lib/clientDocServer.js — SERVER only. A document the installer put on the client's own page (lib/clientPapers.js),
// for its page (app/p/[code]/doc/[kind]) and its Word download (.../word). The offer's code is the capability, as for
// the offer itself (lib/proposalPublic.js): read with the service role, by that code alone, and only once the offer
// is signed. The visitor's own address is rate limited by the callers.
import { supabaseAdmin } from "./supabase.js";
import { normLang } from "./i18n.js";
import { CLIENT_DOC_KINDS, clientDocText } from "./clientPapers.js";
import { buildDocx } from "./docx.js";

const CODE = /^[a-z0-9]{4,32}$/i;

/**
 * @returns {Promise<null | { text: string, at: string|null, company: string, logoUrl: string|null, lang: string }>}
 *   null for a made-up code, an offer not signed, a document not put there, or before add-client-docs.sql
 */
export async function clientDocFor(code, kind) {
  if (!CODE.test(String(code || "")) || !CLIENT_DOC_KINDS.includes(kind)) return null;
  const db = supabaseAdmin();
  const { data: prop } = await db.from("proposals").select("project_id, company_id, accepted_at").eq("code", code).maybeSingle();
  if (!prop?.accepted_at || !prop.project_id) return null;
  const [{ data: pj, error }, { data: co }] = await Promise.all([
    db.from("projects").select("client_docs").eq("id", prop.project_id).maybeSingle(),
    db.from("companies").select("name, short_name, logo_url, lang").eq("id", prop.company_id).maybeSingle(),
  ]);
  if (error || !co) return null;
  const doc = clientDocText(pj?.client_docs, kind);
  if (!doc) return null;
  return { ...doc, company: co.short_name || co.name || "", logoUrl: /^https:\/\//.test(String(co.logo_url || "")) ? co.logo_url : null, lang: normLang(co.lang) };
}

/** The document as a Word file: its text line for line (lib/docx.js { pre }), the installer as its author. */
export function clientDocWord(d, title) {
  return buildDocx([{ pre: d.text }], { title, creator: d.company || "", date: d.at ? new Date(d.at + "T12:00:00Z") : new Date() });
}
