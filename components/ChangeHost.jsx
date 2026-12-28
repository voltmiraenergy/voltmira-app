"use client";
// components/ChangeHost.jsx — the one window that asks before a change with consequences: signing, losing, reopening or
// deleting an offer, a step that issues an invoice, an advance received. It says what will happen with the real figures
// (lib/changeServer.js worked them out), its button names the action, and the safe answer has the focus. After an invoice
// is issued it shows the number, the amount and the ways to send the payment link. Mounted once in app/(app)/layout.jsx;
// opened through lib/changeClient.js requestChange().
import { useEffect, useId, useRef, useState } from "react";
import AppPortal from "./AppPortal.jsx";
import { ct } from "../lib/changeText.js";
import { money, dayName } from "../lib/payText.js";
import { waLink } from "../lib/contactLinks.js";
import { setChangeHost } from "../lib/changeClient.js";
import { isNetworkError } from "../lib/offline.js";

const SHOWN = 4;   // more invoices than this are said as a count and a sum
const REASONS = ["owner_only", "has_payments", "signed_online", "advance_paid", "not_signed", "not_found", "held"];

/** "240.000 lei", or "240.000 lei, 1.200 €" when the invoices are in more than one currency. */
function sums(list, lang) {
  const by = new Map();
  for (const r of list) by.set(r.currency, (by.get(r.currency) || 0) + r.amount_minor);
  return [...by].map(([cur, v]) => money(v, cur, lang)).join(", ");
}

/** The question's lines: what happens to the job, then to its invoices. */
export function askLines(a, lang) {
  const C = (k, v) => ct(k, lang, v);
  const out = [];
  if (a.kind === "payment") return [C("payment_p", { v: money(a.pay.amount_minor, a.pay.currency, lang), no: a.pay.invoice_no, d: dayName(a.pay.day, lang) }), C("payment_part")];
  if (a.count > 1) out.push(C("offers_n", { n: a.count }));
  if (a.kind === "won" || a.kind === "delete" || ((a.kind === "lost" || a.kind === "reopen") && a.wasWon)) out.push(C(a.kind + "_p"));
  if (a.issue.length > SHOWN) out.push(C("issue_all", { n: a.issue.length, v: sums(a.issue, lang) }));
  else for (const r of a.issue) out.push((a.count > 1 ? `${r.name}. ` : "") + C("issue", { n: r.n, of: r.of, v: money(r.amount_minor, r.currency, lang) }));
  if (a.kind === "won" && !a.issue.length) out.push(C(a.noPrice ? "no_price" : "issue_none"));
  if (a.kind !== "delete") {
    if (a.cancel.length > SHOWN) out.push(C("cancel_all", { n: a.cancel.length, v: sums(a.cancel, lang) }));
    else for (const r of a.cancel) out.push(C("cancel", { no: r.invoice_no, v: money(r.amount_minor, r.currency, lang) }));
  }
  if (a.skipped) out.push(C("delete_skip", { n: a.skipped }));
  return out;
}

export default function ChangeHost({ lang }) {
  const C = (k, v) => ct(k, lang, v);
  const [view, setView] = useState(null);   // { ask, run, resolve } | { issued } | { error } | { unsynced }
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(null);
  const [copied, setCopied] = useState(null);
  const box = useRef(null);
  const back = useRef(null);
  const live = useRef(null);
  const id = useId();
  useEffect(() => { live.current = view; }, [view]);

  useEffect(() => {
    const open = (v) => {
      // a second question while one is open answers the first with "no"
      live.current?.resolve?.({ ok: false, cancelled: true });
      back.current ||= document.activeElement;
      setErr(null); setBusy(false); setCopied(null); live.current = v; setView(v);
    };
    return setChangeHost({
      ask: (ask, run) => new Promise((resolve) => open({ ask, run, resolve })),
      after: (r) => { if (r.issued?.length) open({ issued: r.issued }); else if (r.unsynced) open({ unsynced: true }); },
      refused: (error) => open({ error }),
    });
  }, []);

  // the safe button first, and the page behind does not scroll
  useEffect(() => {
    if (!view) return;
    // opened from a menu, the window can be drawn a frame late, or the closing menu can take the focus back: try until it is inside
    let left = 20, at = 0;
    const hold = () => {
      if (box.current?.contains(document.activeElement)) return;
      box.current?.querySelector("[data-safe]")?.focus();
      if (--left > 0) at = requestAnimationFrame(hold);
    };
    at = requestAnimationFrame(hold);
    const before = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => { cancelAnimationFrame(at); document.documentElement.style.overflow = before; };
  }, [view]);

  function shut() {
    if (busy) return;
    view?.resolve?.({ ok: false, cancelled: true });
    live.current = null;
    setView(null);
    const el = back.current; back.current = null;
    if (el?.isConnected) el.focus?.();
  }

  async function yes() {
    if (busy) return;
    setBusy(true); setErr(null);
    let r;
    try { r = await view.run(); } catch (e) { r = { ok: false, error: isNetworkError(e) ? "offline" : "other" }; }
    setBusy(false);
    if (!r.ok) { setErr(r.error); return; }
    view.resolve(r);
    if (r.issued?.length) { live.current = { issued: r.issued }; setView({ issued: r.issued }); return; }
    if (r.unsynced) { live.current = { unsynced: true }; setView({ unsynced: true }); return; }
    live.current = null;
    setView(null);
    const el = back.current; back.current = null;
    if (el?.isConnected) el.focus?.();
  }

  function onKey(e) {
    if (e.key === "Escape") { e.stopImmediatePropagation(); shut(); return; }
    if (e.key !== "Tab") return;
    const els = [...(box.current?.querySelectorAll("button:not([disabled]),a[href]") || [])];
    if (!els.length) return;
    const first = els[0], last = els[els.length - 1];
    if (!box.current.contains(document.activeElement)) { e.preventDefault(); first.focus(); return; }
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  }

  // the keys belong to the window wherever the focus is, so Escape always closes it
  const keys = useRef(onKey);
  useEffect(() => { keys.current = onKey; });
  useEffect(() => {
    if (!view) return;
    const key = (e) => keys.current(e);
    document.addEventListener("keydown", key, true);
    return () => document.removeEventListener("keydown", key, true);
  }, [view]);

  if (!view) return null;
  const reason = (code) => C(code === "offline" ? "e_offline" : REASONS.includes(code) ? "e_" + code : "e_other");
  const a = view.ask;
  const many = a && a.count > 1;
  const urlOf = (r) => `${window.location.origin}/pay/${r.token}`;
  const vars = (r) => ({ no: r.invoice_no, v: money(r.amount_minor, r.currency, lang), d: dayName(r.due_on, lang) });
  async function copy(r) {
    try { await navigator.clipboard.writeText(urlOf(r)); setCopied(r.id); } catch { window.prompt(C("copy"), urlOf(r)); }
  }

  return (
    <AppPortal>
      <div className="overlay chg-over" onClick={shut}>
        <div ref={box} className="modal chg" role={view.issued ? "dialog" : "alertdialog"} aria-modal="true" aria-labelledby={`${id}-h`} aria-describedby={`${id}-p`}
          onClick={(e) => e.stopPropagation()}>
          {a && (
            <>
              <h4 id={`${id}-h`}>{C(a.kind + (many ? "_qs" : "_q"))}</h4>
              <div id={`${id}-p`} className="chg-lines">
                {a.name && <p className="chg-name">{a.name}</p>}
                {askLines(a, lang).map((l) => <p key={l}>{l}</p>)}
              </div>
              {err && <p className="chg-err" role="alert">{reason(err)}</p>}
              <div className="modal-acts">
                <button type="button" className="btn ghost" data-safe disabled={busy} onClick={shut}>{C("back")}</button>
                <button type="button" className={"btn " + (a.kind === "delete" ? "danger" : "amber")} disabled={busy} aria-busy={busy} onClick={yes}>
                  {busy ? C("busy") : many && CT_MANY[a.kind] ? C(CT_MANY[a.kind]) : C(a.kind + "_yes")}
                </button>
              </div>
            </>
          )}
          {view.issued && (
            <>
              <h4 id={`${id}-h`}>{view.issued.length === 1 ? C("done_h", { no: view.issued[0].invoice_no }) : C("done_hs", { n: view.issued.length })}</h4>
              <div id={`${id}-p`} className="chg-list">
                {view.issued.map((r) => {
                  const text = C("m_client", { ...vars(r), url: urlOf(r) });
                  return (
                    <div key={r.id} className="chg-inv">
                      <p className="chg-name">{[r.name, view.issued.length > 1 ? r.invoice_no : ""].filter(Boolean).join(", ")}</p>
                      <p>{C("done_p", vars(r))}</p>
                      <p className="chg-send">{C("send_h")}</p>
                      <div className="chg-ways">
                        <a className="btn viber" href={`viber://forward?text=${encodeURIComponent(text)}`}>Viber</a>
                        <a className="btn wapp" target="_blank" rel="noopener noreferrer" href={waLink(r.phone, text) || `https://wa.me/?text=${encodeURIComponent(text)}`}>WhatsApp</a>
                        {r.email && <a className="btn ghost" href={`mailto:${encodeURIComponent(r.email)}?subject=${encodeURIComponent(C("m_subject", vars(r)))}&body=${encodeURIComponent(text)}`}>{C("email")}</a>}
                        <button type="button" className="btn ghost" onClick={() => copy(r)}>{copied === r.id ? C("copied") : C("copy")}</button>
                      </div>
                      {!r.email && <p className="chg-warn">{C("no_email")}</p>}
                    </div>
                  );
                })}
              </div>
              <div className="modal-acts"><button type="button" className="btn ghost" data-safe onClick={shut}>{C("close")}</button></div>
            </>
          )}
          {(view.error || view.unsynced) && (
            <>
              <h4 id={`${id}-h`}>{C(view.unsynced ? "unsynced_h" : "e_h")}</h4>
              <div id={`${id}-p`} className="chg-lines"><p>{view.unsynced ? C("unsynced_p") : reason(view.error)}</p></div>
              <div className="modal-acts"><button type="button" className="btn ghost" data-safe onClick={shut}>{C("close")}</button></div>
            </>
          )}
          <style>{`
            .app .chg{max-width:460px;display:grid;grid-template-columns:minmax(0,1fr);gap:14px}
            .app .chg h4{margin:0;font-size:19px;line-height:1.3;text-wrap:balance}
            .app .chg-lines,.app .chg-list{display:grid;grid-template-columns:minmax(0,1fr);gap:7px;font-size:14.5px;line-height:1.5}
            .app .chg-list{gap:16px}
            .app .chg-inv{display:grid;grid-template-columns:minmax(0,1fr);gap:5px}
            .app .chg-inv + .chg-inv{padding-top:14px;border-top:1px solid var(--line)}
            .app .chg-name{font-weight:650;overflow-wrap:anywhere}
            .app .chg-send{margin-top:5px;font-size:13px;color:var(--muted)}
            .app .chg-ways{display:grid;grid-template-columns:repeat(auto-fit,minmax(118px,1fr));gap:8px}
            .app .chg-ways .btn,.app .chg .modal-acts .btn{min-height:44px;justify-content:center;text-align:center}
            .app .chg-warn{margin-top:4px;padding:9px 11px;background:var(--app-warn-tint);color:var(--app-warn-ink);font-size:13px;line-height:1.45}
            .app .chg-err{color:var(--app-bad);font-size:13.5px;font-weight:600}
            .app .chg .modal-acts .btn{flex:1 1 150px}
          `}</style>
        </div>
      </div>
    </AppPortal>
  );
}

const CT_MANY = { won: "bulk_won", lost: "bulk_lost" };
