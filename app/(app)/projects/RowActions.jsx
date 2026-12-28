"use client";
// app/(app)/projects/RowActions.jsx — one-tap row actions so installers can act
// straight from the pipeline table (they work from their phone between site
// visits — a trip into the editor kills follow-through). Open / Copy link /
// Mark won / Duplicate / Delete. Copy-link and Mark-won call server actions.
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { markProjectWon, duplicateProject, deleteProject } from "../../../lib/actions.js";
import { sendOffer } from "../../../lib/sendOffer.js";
import { offerState } from "../../../lib/offerStateActions.js";
import { useSafeAction } from "../../../components/useSafeAction.js";
import { st } from "./[id]/steps/text.js";
import { t } from "../../../lib/i18n.js";

const IC = {
  open: <><path d="M5 12h14" /><path d="m13 6 6 6-6 6" /></>,
  link: <><path d="M10 14a5 5 0 0 0 7.1 0l3-3a5 5 0 0 0-7.1-7.1L11.5 5.4" /><path d="M14 10a5 5 0 0 0-7.1 0l-3 3a5 5 0 0 0 7.1 7.1l1.5-1.5" /></>,
  check: <path d="M20 6 9 17l-5-5" />,
  dup: <><rect x="9" y="9" width="12" height="12" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></>,
  del: <><path d="M4 7h16" /><path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" /><path d="M6 7l1 13a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-13" /></>,
};
const Svg = ({ children, w = 15 }) => (
  <svg width={w} height={w} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);

export default function RowActions({ id, status, lang, title = "", canDelete = true }) {
  const router = useRouter();
  const { run, pending, error } = useSafeAction(lang);
  const [copied, setCopied] = useState(false);
  const [note, setNote] = useState("");

  // why an offer cannot go out, in the words the editor uses; a quote with no system or a wrong price used to fail without a word here
  const words = (c) => (c === "no_system" ? st("no_system_offer", lang) : c === "price_range" ? t("elec_price_offer", lang) : c === "owner_only" ? t("owner_only_del", lang) : undefined);
  const copyLink = () => {
    setNote("");
    run(async () => {
      const code = await sendOffer(id);           // idempotent: reuses existing link
      await navigator.clipboard?.writeText(`${location.origin}/p/${code}`);
      setCopied(true); setTimeout(() => setCopied(false), 1600);
      const s = await offerState(id).catch(() => null);
      if (s?.changes?.length) setNote(t("old_offer_row", lang));
      router.refresh();                                  // status may have flipped draft→sent
    }, words);
  };
  const markWon = () => {
    if (window.confirm(`${t("dx_won_q", lang)}\n\n${t("dx_won_p", lang)}`)) run(() => markProjectWon(id).then(() => router.refresh()));
  };
  // a quote went at one tap on the bin, a signed job with its invoice included; the list's own "delete selected" always asked
  const remove = () => {
    if (window.confirm(t(status === "won" ? "row_del_won_q" : "row_del_q", lang, { b: title || t("untitled", lang) }))) run(async () => { const r = await deleteProject(id); if (!r?.error) router.refresh(); return r; }, words);
  };

  return (
    <div className="row-acts">
      <Link className="btn icon" href={`/projects/${id}`} title={t("ttl_open", lang)} aria-label={t("ttl_open", lang)}><Svg>{IC.open}</Svg></Link>
      <button type="button" className={"btn icon" + (copied ? " ok" : "")} onClick={copyLink} disabled={pending}
        title={copied ? t("t_copied", lang) : t("act_resend", lang)} aria-label={t("act_resend", lang)}>
        {copied ? <Svg>{IC.check}</Svg> : <Svg>{IC.link}</Svg>}
      </button>
      {status !== "won" && (
        <button type="button" className="btn icon win" onClick={markWon}
          disabled={pending} title={t("act_mark_won", lang)} aria-label={t("act_mark_won", lang)}><Svg>{IC.check}</Svg></button>
      )}
      <button type="button" className="btn icon" onClick={() => run(() => duplicateProject(id).then(r => { if (r) router.push(`/projects/${r}`); else router.refresh(); }))}
        disabled={pending} title={t("ttl_dup", lang)} aria-label={t("ttl_dup", lang)}><Svg>{IC.dup}</Svg></button>
      {canDelete && <button type="button" className="btn icon del" onClick={remove}
        disabled={pending} title={t("tm_remove", lang)} aria-label={t("tm_remove", lang)}><Svg>{IC.del}</Svg></button>}
      {(error || note) && <span className="act-err" role="alert">{error || note}</span>}
    </div>
  );
}
