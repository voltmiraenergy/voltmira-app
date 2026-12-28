"use client";
// app/(app)/projects/StatusChip.jsx: a quote's status, changed by picking the new one. It used to move to the next status at a tap
// (draft, sent, signed, lost, draft), so one tap on "Sent" marked the job signed, issued its fee and its client's payment, and the next one
// marked it lost, without a question (2026-12-28). It is a native list, so it works the same on a phone, inside the bulk form (no name, so
// it submits nothing) and with a keyboard. Marking signed, and taking a signed job back, are asked about first.
import { useRouter } from "next/navigation";
import { bulkUpdateStatus, markProjectWon } from "../../../lib/actions.js";
import { useSafeAction } from "../../../components/useSafeAction.js";
import { t } from "../../../lib/i18n.js";

const ALL = ["draft", "sent", "won", "lost"];

export default function StatusChip({ id, status, lang }) {
  const router = useRouter();
  const { run, pending, error } = useSafeAction(lang);
  const pick = (next) => {
    if (next === status) return;
    if (next === "won" && !window.confirm(`${t("dx_won_q", lang)}\n\n${t("dx_won_p", lang)}`)) return;
    if (status === "won" && !window.confirm(t("st_unwon_q", lang, { s: t("st_" + next, lang) }))) return;
    run(async () => {
      if (next === "won") await markProjectWon(id); else await bulkUpdateStatus([id], next);
      router.refresh();
    });
  };
  return (
    <>
      <select className={`chip st-pick ${status}`} value={status} disabled={pending} aria-label={t("col_status", lang)} onChange={(e) => pick(e.target.value)}>
        {ALL.map((s) => <option key={s} value={s}>{t("st_" + s, lang)}</option>)}
      </select>
      {error && <span className="act-err" role="alert">{error}</span>}
    </>
  );
}
