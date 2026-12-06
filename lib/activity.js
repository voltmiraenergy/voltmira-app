// lib/activity.js — the dashboard activity feed, made language-aware.
//
// Feed rows used to store a finished English sentence in `text`, so the feed was
// always English regardless of the company's language. Now each row also carries
// an i18n `key` + `params`, and we translate at RENDER time in the reader's
// language. The English `text` is still written as a fallback (the column is NOT
// NULL, and pre-i18n rows only have text).
import { t } from "./i18n.js";

// Write an activity row. Prefers key+params (translated on display); always
// stores an English `text` fallback too. Degrades gracefully to text-only if the
// key/params columns aren't there yet (before add-activity-i18n.sql runs).
export async function logActivity(sb, { companyId, kind, key, params = {}, text = "", actor = null, link = "" }) {
  const base = { company_id: companyId, kind, text };
  // Richest row first; strip newer columns progressively so the app still works
  // before add-activity-i18n.sql / add-activity-actor.sql have run.
  const attempts = [
    { ...base, key, params, actor_id: actor?.id || null, actor_name: actor?.name || "", link },
    { ...base, key, params, actor_id: actor?.id || null, actor_name: actor?.name || "" },
    { ...base, key, params },
    base,
  ];
  let error;
  for (const row of attempts) {
    ({ error } = await sb.from("activity").insert(row));
    if (!error) return null;
    if (!/(link|actor|key|params|column|schema cache)/i.test(error.message || "")) break;
  }
  return error;
}

// One feed row as plain text pieces, [{ text, b? }], drawn by components/ActivityText.jsx as React text (never as HTML, so nothing a
// client typed into a name can become markup). Prefers the i18n key, whose {b} is the bold part and whose other {placeholders} are
// filled from the row's params ({to}, the address a proposal was e-mailed to, used to show as "{to}"); falls back to the legacy
// stored `text`, whose <b>…</b> marks the bold part.
export function activityParts(a, lang) {
  const out = [];
  const push = (text, b = false) => { if (text) out.push(b ? { text, b: true } : { text }); };
  // t() returns the KEY itself when it isn't in the table, which put the literal
  // string "act_sent" in front of users on the Activity page. Fall through to
  // the stored `text` instead, so a missing translation degrades to English
  // prose rather than to a debug token.
  if (a && a.key && t(a.key, lang) !== a.key) {
    const p = a.params || {};
    for (const piece of t(a.key, lang).split(/(\{[a-z_]+\})/)) {
      const m = /^\{([a-z_]+)\}$/.exec(piece);
      if (!m) push(piece);
      else push(p[m[1]] == null ? "" : String(p[m[1]]), m[1] === "b");
    }
    return out;
  }
  // the stored English: <b>…</b> (or its escaped forms) around the emphasised words, everything else as written
  const text = String(a?.text || "").replace(/&lt;(\/?)b&gt;/g, "<$1b>").replace(/&lt;&#x2F;b&gt;/g, "</b>");
  let bold = false;
  for (const piece of text.split(/(<\/?b>)/)) {
    if (piece === "<b>") bold = true;
    else if (piece === "</b>") bold = false;
    else push(piece, bold);
  }
  return out;
}
