"use client";
// app/(app)/projects/BulkBar.jsx — the "act on selected quotes" bar. It is hidden
// by CSS until at least one row is ticked (`.bulk-form:has(input.bulk-id:checked)`),
// so it reads as a bulk editor, never as a filter that does nothing. This component
// tracks the selection to show a live count and drive the header select-all; its
// buttons go through requestChange, which asks once for all of them.
import { useEffect, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { t } from "../../../lib/i18n.js";
import { ct } from "../../../lib/changeText.js";
import { requestChange } from "../../../lib/changeClient.js";

export default function BulkBar({ lang, canDelete = false }) {
  const router = useRouter();
  const [count, setCount] = useState(0);
  const [failed, setFailed] = useState(false);
  const [pending, start] = useTransition();

  useEffect(() => {
    const rows = () => document.querySelectorAll("input.bulk-id");
    function sync() {
      const n = document.querySelectorAll("input.bulk-id:checked").length;
      setCount(n);
      const sa = document.querySelector("input.sel-all");
      if (sa) { const total = rows().length; sa.checked = n > 0 && n === total; sa.indeterminate = n > 0 && n < total; }
    }
    function onChange(e) {
      const el = e.target;
      if (!el || !el.matches) return;
      if (el.matches("input.sel-all")) rows().forEach(b => { b.checked = el.checked; });
      if (el.matches("input.bulk-id") || el.matches("input.sel-all")) sync();
    }
    // Delegated on document so it survives the table's soft-navigation DOM swaps
    // (filter / sort / page changes re-render the rows).
    document.addEventListener("change", onChange);
    sync();
    return () => document.removeEventListener("change", onChange);
  }, []);

  function clear() {
    document.querySelectorAll("input.bulk-id, input.sel-all").forEach(b => { b.checked = false; b.indeterminate = false; });
    setCount(0);
  }
  const change = (kind) => start(async () => {
    setFailed(false);
    const ids = [...document.querySelectorAll("input.bulk-id:checked")].map((b) => b.value);
    if (!ids.length) return;
    try { if ((await requestChange({ kind, ids })).ok) { clear(); router.refresh(); } } catch { setFailed(true); }
  });

  return (
    <div className="bulkbar" aria-live="polite">
      <span className="bb-lbl">{t("bulk_selected", lang, { n: count })}</span>
      <button type="button" className="dx-btn" disabled={pending} onClick={() => change("won")}>{ct("bulk_won", lang)}</button>
      <button type="button" className="dx-btn" disabled={pending} onClick={() => change("lost")}>{ct("bulk_lost", lang)}</button>
      <button type="button" className="bb-clear" onClick={clear}>{t("bulk_clear", lang)}</button>
      <span className="spacer" />
      {failed && <span className="q-act-err" role="alert">{ct("e_offline", lang)}</span>}
      {canDelete && <button type="button" className="btn sm danger" disabled={pending} onClick={() => change("delete")}>{ct("del", lang)}</button>}
    </div>
  );
}
