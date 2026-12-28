"use client";
// app/(app)/projects/[id]/ClientDocShare.jsx — under the contract or the handover act in Documents (LegalDocsModal.jsx):
// put the text as it is now on the client's own page, update the client's copy, or take it off
// (lib/clientDocActions.js; the rules in lib/clientPapers.js). The client finds it under "Your documents" on their
// signed offer. Says what the client sees, and why a change could not be saved.
import { useState } from "react";
import { setClientDoc } from "../../../../lib/clientDocActions.js";
import { CLIENT_DOC_MAX } from "../../../../lib/clientPapers.js";
import { ot } from "../../../../lib/opsText.js";
import { fmtDate } from "../../../../lib/tz.js";

const LOC = { en: "en-GB", ro: "ro-RO", ru: "ru-RU", uk: "uk-UA" };

/**
 * @param {{ projectId: string, kind: "contract"|"commissioning", text: string, lang: string,
 *   shared: { migrated: boolean, doc: { text: string, at: string|null } | null } | null,
 *   onShared: (doc: { text: string, at: string|null } | null) => void, onTemplate: () => void }} p
 */
export default function ClientDocShare({ projectId, kind, text, lang, shared, onShared, onTemplate }) {
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(null);
  if (!projectId || !shared) return null;
  const day = (d) => (d ? fmtDate(`${d}T12:00:00Z`, LOC[lang] || LOC.ro, { day: "numeric", month: "long", year: "numeric" }) : "");
  const doc = shared.doc;
  const changed = !!doc && doc.text !== String(text || "").replace(/\r\n?/g, "\n").trim();

  const run = async (next) => {
    if (busy) return;
    setBusy(true);
    setMsg(null);
    const r = await setClientDoc(projectId, kind, next).catch(() => ({ ok: false, error: "save" }));
    setBusy(false);
    if (r.ok) {
      onShared(next == null ? null : { text: String(next).replace(/\r\n?/g, "\n").trim(), at: r.at });
      setMsg({ ok: true, text: ot(next == null ? "cd_removed" : "cd_saved", lang) });
      return;
    }
    const key = { needs_db: "cd_needs_db", empty: "cd_err_empty", too_long: "cd_err_long" }[r.error] || "cd_err";
    setMsg({ ok: false, text: ot(key, lang, { n: CLIENT_DOC_MAX.toLocaleString(LOC[lang] || LOC.ro) }) });
  };

  return (
    <div className="ld-share" aria-live="polite">
      <div className="ld-share-t">
        <b>{ot("cd_h", lang)}</b>
        <span>{!shared.migrated ? ot("cd_needs_db", lang) : doc ? ot(changed ? "cd_on_changed" : "cd_on", lang, { date: day(doc.at) }) : ot("cd_off", lang)}</span>
      </div>
      {shared.migrated && (
        <div className="ld-share-b">
          {!doc && <button type="button" className="btn ghost sm" disabled={busy} onClick={() => run(text)}>{busy ? ot("cd_saving", lang) : ot("cd_share", lang)}</button>}
          {doc && changed && <button type="button" className="btn ghost sm" disabled={busy} onClick={() => run(text)}>{busy ? ot("cd_saving", lang) : ot("cd_update", lang)}</button>}
          {doc && <button type="button" className="btn ghost sm" disabled={busy} onClick={() => run(null)}>{ot("cd_remove", lang)}</button>}
          {doc && <button type="button" className="btn ghost sm" disabled={busy} onClick={onTemplate}>{ot("cd_template", lang)}</button>}
        </div>
      )}
      {msg && <p className={"ld-share-msg " + (msg.ok ? "ok" : "bad")} role="status">{msg.text}</p>}
    </div>
  );
}
