"use client";
// app/(app)/projects/RowActions.jsx — a row's one button, "Copy the link", and a menu in words for the rest: mark
// signed, mark lost, reopen, make a copy, delete (the owner's). Until 2026-12-26 these were five icons that acted at
// once; signing, losing and deleting now ask first, with what happens to the invoices (lib/changeClient.js).
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { duplicateProject } from "../../../lib/actions.js";
import { sendOffer } from "../../../lib/sendOffer.js";
import { requestChange } from "../../../lib/changeClient.js";
import { ct } from "../../../lib/changeText.js";
import MoreMenu from "../../../components/MoreMenu.jsx";

export default function RowActions({ id, status, lang, canDelete = false, signedOnline = false }) {
  const router = useRouter();
  const C = (k) => ct(k, lang);
  const [pending, start] = useTransition();
  const [copied, setCopied] = useState(false);
  const [failed, setFailed] = useState(null);
  const [busy, setBusy] = useState(false);

  async function copyLink() {
    if (busy) return;
    setBusy(true); setFailed(null);
    try {
      const code = await sendOffer(id);           // the one link; copying it counts as sending
      const url = `${location.origin}/p/${code}`;
      try { await navigator.clipboard.writeText(url); } catch { window.prompt(C("copy"), url); }
      setCopied(true); setTimeout(() => setCopied(false), 1600);
      router.refresh();                                  // status may have flipped draft to sent
    } catch { setFailed(C("e_other")); } finally { setBusy(false); }
  }
  const change = (kind) => start(async () => {
    setFailed(null);
    try { if ((await requestChange({ kind, ids: [id] })).ok) router.refresh(); } catch { setFailed(C("e_offline")); }
  });
  const copyOffer = () => start(async () => {
    setFailed(null);
    try { const r = await duplicateProject(id); if (r) router.push(`/projects/${r}`); else router.refresh(); } catch { setFailed(C("e_other")); }
  });

  return (
    <div className="row-acts">
      {failed && <span className="q-act-err" role="alert">{failed}</span>}
      <button type="button" className="dx-btn" onClick={copyLink} disabled={busy} aria-busy={busy}>
        <span aria-live="polite">{copied ? C("copied") : C("copy")}</span>
      </button>
      <MoreMenu label={C("menu")} disabled={pending} items={[
        status !== "won" && { label: C("won_yes"), onClick: () => change("won") },
        status !== "lost" && { label: C("lost_yes"), onClick: () => change("lost") },
        (status === "lost" || (status === "won" && !signedOnline)) && { label: C("reopen"), onClick: () => change("reopen") },
        { label: C("dup"), onClick: copyOffer },
        canDelete && { label: C("del"), danger: true, onClick: () => change("delete") },
      ]} />
    </div>
  );
}
