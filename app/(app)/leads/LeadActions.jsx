"use client";
// app/(app)/leads/LeadActions.jsx — per-lead action buttons. "Create quote" runs
// the whole funnel step (new project pre-filled from the lead) and opens the
// editor; the rest (edit, visit, contacted, archive, delete) sit in a "more" menu
// and just re-triage the lead. Used on /leads and on the
// dashboard's Incoming leads card; styled by the shared .dx-btn (app/(app)/dx.css).
import { useSafeAction } from "../../../components/useSafeAction.js";
import { useRouter } from "next/navigation";
import { setLeadStatus, deleteLead, createProjectFromLead, setLeadCallback } from "../../../lib/actions.js";
import { t } from "../../../lib/i18n.js";
import { ot } from "../../../lib/opsText.js";
import { addDays } from "../../../lib/leadCallback.js";
import { mdDayKey } from "../../../lib/tz.js";
import { qft } from "../../../lib/quoteFastText.js";
import MoreMenu from "../../../components/MoreMenu.jsx";

export default function LeadActions({ id, status, projectId, lang, onEdit, onVisit, editing = false, fromEstimate = false, moreFirst = false, canCallback = false, onCallbackNote = null }) {
  const router = useRouter();
  const { run, pending, error } = useSafeAction(lang);

  const set = (s) => run(() => setLeadStatus(id, s));
  // "call back tomorrow" in one tap; before add-lead-callback.sql the card says the date needs it
  const callbackTomorrow = () => run(() => setLeadCallback(id, addDays(mdDayKey(Date.now()), 1))
    .then((r) => { if (onCallbackNote) onCallbackNote(r?.needsDb ? ot("cb_needs_db", lang) : ""); }));
  const convert = () =>
    run(() => createProjectFromLead(id).then((pid) => pid && router.push(`/projects/${pid}`)));
  const remove = () => {
    if (!confirm(t("lead_delete_confirm", lang))) return;
    run(() => deleteLead(id));
  };

  // One clear main button (make or open the quote); everything else in the "more" menu (components/MoreMenu.jsx).
  const more = [
    onEdit && { label: t(editing ? "lead_edit_close" : "lead_edit", lang), onClick: onEdit },
    onVisit && { label: t("lead_visit_book", lang), onClick: onVisit },
    canCallback && { label: ot("cb_set_tomorrow", lang), onClick: callbackTomorrow },
    status !== "contacted" && status !== "converted" && { label: t("lead_mark_contacted", lang), onClick: () => set("contacted") },
    status !== "archived"
      ? { label: t("lead_archive", lang), onClick: () => set("archived") }
      : { label: t("lead_restore", lang), onClick: () => set("new") },
    { label: t("lead_delete", lang), onClick: remove, danger: true },
  ];

  const menu = <MoreMenu items={more} label={t("more_actions", lang)} disabled={pending} />;
  return (
    <div className="lead-acts" aria-busy={pending}>
      {/* the lead card puts "more" before the main button, so the main button closes the row (the Leads design, 2026-12-20) */}
      {moreFirst && menu}
      {status === "converted" && projectId ? (
        <button type="button" className="dx-btn primary" disabled={pending} onClick={() => router.push(`/projects/${projectId}`)}>
          {t("lead_open_quote", lang)}
        </button>
      ) : (
        // a lead from the estimate page becomes a quote with its options already filled in
        <button type="button" className="dx-btn primary" disabled={pending} onClick={convert}>{fromEstimate ? qft("from_estimate", lang) : t("lead_make_quote", lang)}</button>
      )}
      {!moreFirst && menu}
      {error && <span className="act-err" role="alert">{error}</span>}
    </div>
  );
}
