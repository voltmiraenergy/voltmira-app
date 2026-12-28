"use client";
// app/(app)/projects/NewQuoteMenu.jsx — "New quote" split button: the main
// button opens the short window (components/NewOfferHost.jsx); the caret opens saved templates so an installer
// doing the same system every week spins up a pre-filled quote in one click.
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { createProjectFromTemplate } from "../../../lib/actions.js";
import { t } from "../../../lib/i18n.js";
import { dec } from "../../../lib/decimals.js";
import { kwUnit } from "../../p/[code]/text.js";
import { isNetworkError } from "../../../lib/offline.js";
import { offlineDraftGo, openNewOffer } from "../../../components/NewOfferHost.jsx";

export default function NewQuoteMenu({ templates = [], lang }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();

  // with no signal a quote starts as a draft on the device (lib/offlineDrafts.js)
  const go = (make) => {
    if (navigator.onLine === false) { offlineDraftGo(lang); return; }
    start(() => make().then(id => id && router.push(`/projects/${id}`)).catch((e) => { if (isNetworkError(e)) offlineDraftGo(lang); else throw e; }));
  };
  const plus = <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>;

  return (
    <div style={{ position: "relative", display: "inline-flex" }} onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false); }}>
      <button type="button" className="btn amber" disabled={pending} style={templates.length ? { borderTopRightRadius: 0, borderBottomRightRadius: 0 } : undefined} aria-haspopup="dialog"
        onClick={openNewOffer}>{plus}{t("btn_new_quote", lang)}</button>
      {templates.length > 0 && (
        <button className="btn amber" disabled={pending} aria-label={t("tpl_from", lang)} aria-expanded={open}
          onClick={() => setOpen(o => !o)}
          style={{ borderTopLeftRadius: 0, borderBottomLeftRadius: 0, borderLeft: "1px solid rgba(27,19,5,.18)", padding: "10.5px 11px" }}>
          <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6" /></svg>
        </button>
      )}
      {open && templates.length > 0 && (
        <div style={{ position: "absolute", top: "calc(100% + 6px)", right: 0, zIndex: 30, minWidth: 240,
          background: "var(--paper-2)", border: "1px solid var(--line)", borderRadius: 0, boxShadow: "var(--shadow-lg)", padding: 6 }}>
          <div style={{ fontSize: 12.5, color: "var(--ink-soft)", padding: "6px 10px 4px", fontWeight: 600 }}>{t("tpl_from", lang)}</div>
          {templates.map(tp => (
            <button key={tp.id} className="tpl-item" disabled={pending}
              onClick={() => { setOpen(false); go(() => createProjectFromTemplate(tp.id)); }}
              style={{ display: "flex", width: "100%", alignItems: "center", gap: 10, textAlign: "left",
                padding: "9px 10px", borderRadius: "var(--btn-r,6px)", cursor: "pointer", background: "none", border: "none", color: "var(--ink)" }}>
              <span style={{ fontWeight: 600, fontSize: 13.5, flex: 1, minWidth: 0, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{tp.name}</span>
              <span style={{ fontSize: 11.5, color: "var(--muted)", whiteSpace: "nowrap" }}>{dec(tp.kw, 1, lang)} {kwUnit(lang)}{tp.batt ? t("pp_plus_batt", lang) : ""}, {tp.market}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
