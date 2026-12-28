"use client";
// app/(app)/settings/EstimateSettings.jsx — Settings, "Estimate page": the installer's public estimate page (its
// address and colour, the link and the embed code). The follow-up days are beside their switch (NudgeDays.jsx). Loaded and saved through
// lib/leadSettings.js with its own Save, owner only. The lead score (its weights and served districts) was taken out
// of the product on 2026-12-20 at the user's request; the stored columns are left as they are, unread.
import { useEffect, useState } from "react";
import { loadLeadSettings, saveLeadSettings } from "../../../lib/leadSettings.js";
import { qft } from "../../../lib/quoteFastText.js";
import { cleanSlug } from "../../../lib/publicPage.js";

export default function EstimateSettings({ lang }) {
  const [s, setS] = useState(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    loadLeadSettings().then((r) => setS(r?.error ? { error: r.error } : r)).catch(() => setS({ error: "load" }));
  }, []);

  if (!s) return <section className="dx-card st-card" aria-busy="true"><div className="st-card-h"><div><h3>{qft("page_h", lang)}</h3><p>{qft("loading", lang)}</p></div></div></section>;
  if (s.error) return <section className="dx-card st-card"><p className="set-note">{qft("err_save_failed", lang)}</p></section>;

  const edit = (patch) => { setS({ ...s, ...patch }); setMsg(""); };
  const locked = !s.isOwner || s.needsDb;
  const key = s.slug || s.companyId;
  // shown only once loaded, in the browser
  const url = `${location.origin}/estimate/${key}`;
  const snippet = `<iframe src="${url}?embed=1" width="100%" height="760" style="border:none;max-width:560px" title="${qft("page_h", lang)}"></iframe>`;
  async function save() {
    setBusy(true); setMsg(qft("saving", lang));
    const r = await saveLeadSettings({ slug: s.slug, color: s.color })
      .catch(() => ({ ok: false, error: "save_failed" }));
    setBusy(false);
    setMsg(r.ok ? qft("saved", lang) : qft(r.error === "needs_db" ? "needs_db" : r.error === "owner_only" ? "owner_only" : "err_" + r.error, lang));
  }

  return (
    <>
      {s.needsDb && <p className="set-note st-warn" role="status">{qft("needs_db", lang)}</p>}
      {!s.isOwner && <p className="set-note" role="status">{qft("owner_only", lang)}</p>}

      <section className="dx-card st-card">
        <div className="st-card-h"><div><h3>{qft("page_h", lang)}</h3><p>{qft("page_p", lang)}</p></div></div>
        {!s.pageOn && <p className="set-note st-note-top">{qft("not_live", lang)}</p>}
        <div className="set-grid">
          <div className="field">
            <label htmlFor="esSlug">{qft("slug", lang)}</label>
            <input className="input" id="esSlug" value={s.slug} disabled={locked} placeholder={s.suggested}
              onChange={(e) => edit({ slug: e.target.value.toLowerCase() })}
              onBlur={() => s.slug && edit({ slug: cleanSlug(s.slug) || s.slug })} />
            <p className="set-note st-note-tight">{qft("slug_hint", lang)}
              {!s.slug && s.suggested && !locked && <> <button type="button" className="btn ghost sm" onClick={() => edit({ slug: s.suggested })}>{qft("slug_use", lang, { s: s.suggested })}</button></>}
            </p>
          </div>
          <div className="field">
            <label htmlFor="esColor">{qft("color", lang)}</label>
            <span style={{ display: "flex", gap: 10, alignItems: "center" }}>
              <input id="esColor" type="color" value={s.color || "#1e6b4e"} disabled={locked} onChange={(e) => edit({ color: e.target.value })}
                style={{ width: 48, height: 40, border: "1px solid var(--line)", borderRadius: "var(--btn-r,6px)", background: "var(--paper-2)", padding: 2 }} />
              <code>{s.color || "#1e6b4e"}</code>
            </span>
          </div>
        </div>
        {s.pageOn && (
          <>
            <p><a className="btn ghost sm" href={url} target="_blank" rel="noopener noreferrer">{qft("open", lang)}</a></p>
            <p className="set-note st-note-tight">{qft("embed", lang)}</p>
            <div className="st-embed">
              <code className="embed-code">{snippet}</code>
              <button type="button" className="btn ghost sm" onClick={() => { navigator.clipboard?.writeText(snippet); setCopied(true); setTimeout(() => setCopied(false), 1800); }}>
                {copied ? qft("copied", lang) : qft("copy", lang)}
              </button>
            </div>
          </>
        )}
      </section>

      {!locked && (
        <div className="es-save">
          <button type="button" className="btn primary" disabled={busy} onClick={save}>{busy ? qft("saving", lang) : qft("save", lang)}</button>
          {msg && <span className="set-note" role="status">{msg}</span>}
        </div>
      )}
      <style>{`
        .app .es-save{display:flex;align-items:center;gap:12px;flex-wrap:wrap;margin:4px 0 20px}
      `}</style>
    </>
  );
}
