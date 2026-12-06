"use client";
// app/my/_components/ConfirmDialog.jsx: a confirmation in the browser's own <dialog> (focus is trapped and returned by the browser, Esc closes
// it, the page behind is inert). Used before anything that deletes.
import { useEffect, useRef } from "react";

export default function ConfirmDialog({ open, title, body, confirmLabel, cancelLabel, danger = true, busy = false, disabled = false, error = "", onConfirm, onCancel, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog ref={ref} className="dlg" aria-labelledby="dlg-t" onCancel={(e) => { e.preventDefault(); if (!busy) onCancel(); }} onClick={(e) => { if (e.target === ref.current && !busy) onCancel(); }}>
      <div className="dlg-in">
        <h2 className="h2" id="dlg-t">{title}</h2>
        {body ? <p className="muted">{body}</p> : null}
        {children}
        <p className="msg" role="alert">{error}</p>
        <div className="dlg-actions">
          <button type="button" className="btn btn-ghost" onClick={onCancel} disabled={busy}>{cancelLabel}</button>
          <button type="button" className={`btn ${danger ? "btn-danger-solid" : "btn-green"}`} onClick={onConfirm} disabled={busy || disabled}>{confirmLabel}</button>
        </div>
      </div>
    </dialog>
  );
}
