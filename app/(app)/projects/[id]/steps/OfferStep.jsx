"use client";
// app/(app)/projects/[id]/steps/OfferStep.jsx: step 5, sending (Batch 14, 2026-12-07). What the client receives and how it gets to
// them: the installer's own lines to them, a preview, Viber and WhatsApp in one tap; the amber button that sends (the link, then Viber, WhatsApp,
// Telegram or e-mail from the share window) is the one at the foot of the steps. Then the rest of what the offer says,
// the job's area from CNED's register where that is on, the versions sent and what the client did with them, and what comes after
// sending (the workflow rail, until the client signs).
import RaionCard from "../../../../../components/RaionCard.jsx";
import OfferHistory from "../OfferHistory.jsx";
import OfferInsights from "../OfferInsights.jsx";
import Link from "next/link";
import IntroCard from "./IntroCard.jsx";
import { ovt } from "../../../../../lib/offerVersionText.js";
import { Qi } from "./shared.jsx";
import { st } from "./text.js";

export default function OfferStep({ c }) {
  const {
    lang, tr, p, initial, isMD, cnedOn, validityDays, validUntilStr, quoteStale, sentAt, openPreview, sendVia,
    sendingVia, histTick, rail, sent, consDefault, onIntro,
  } = c;
  const noAddress = !String(p.address || "").trim() && p.lat == null;
  return (
    <div className="qs-cards">
      <IntroCard id={initial.id} saved={initial.offer_intro} signed={p.status === "won"} lang={lang} onSaved={onIntro} />

      <section className="card qs-offer" id="q-send">
        <h3>{st("offer_h", lang)}</h3>
        <p className="qs-lead">{st("offer_p", lang)}</p>
        <p className="qs-hint">
          {sentAt && p.status !== "won" && p.status !== "lost"
            ? <span className={"qb-valid" + (quoteStale ? " stale" : "")}>{tr("q_valid_until", { d: validUntilStr })}{quoteStale ? ", " + tr("q_stale").toLowerCase() : ""}</span>
            : st("offer_valid", lang, { d: validityDays })}
        </p>
        {/* a quote with no address shows the client no picture of their house from above */}
        {noAddress && <p className="warn-card" role="note">{tr("offer_site_hint")}</p>}
        {consDefault && !sent && <p className="warn-card" role="note">{st("send_guess", lang)}</p>}
        <div className="qs-offer-acts">
          <button type="button" className="btn ghost" onClick={openPreview} title={ovt("btn_preview_t", lang)}><Qi d="eye" />{ovt("btn_preview", lang)}</button>
          <button type="button" className="btn ghost qb-send-viber" disabled={!!sendingVia} onClick={() => sendVia("viber")} title={tr("send_viber_t")}>{sendingVia === "viber" ? "..." : "Viber"}</button>
          <button type="button" className="btn ghost qb-send-wa" disabled={!!sendingVia} onClick={() => sendVia("wa")} title={tr("send_wa_t")}>{sendingVia === "wa" ? "..." : "WhatsApp"}</button>
        </div>
      </section>

      {/* what is the same on every offer, and where it is changed */}
      <section className="card" id="q-terms">
        <h3>{st("terms_h", lang)}</h3>
        <p className="qs-lead">{st("terms_p", lang)}</p>
        <Link className="btn ghost sm" href="/settings?tab=documents">{st("terms_a", lang)}</Link>
      </section>

      {/* the job's area from CNED's register: a local preview while CNED_DATA is on, until CNED confirms its reuse (lib/cnedData.js) */}
      {isMD && cnedOn && <RaionCard projectId={initial.id} lang={lang} lat={p.lat} lon={p.lon} initialShow={!!initial.show_raion} />}

      {/* the versions sent, the reminders and what the client read: only once there is something to read */}
      <section className="card" id="offer-history">
        <h3>{st("offer_hist_h", lang)}</h3>
        {sent ? (
          <>
            <OfferInsights projectId={initial.id} lang={lang} reminders={p.status === "sent"} />
            <OfferHistory projectId={initial.id} lang={lang} tick={histTick} />
          </>
        ) : <p className="qs-hint">{st("offer_hist_none", lang)}</p>}
      </section>

      {/* after sending: where the offer is and the one next thing to do; once signed, the job's steps have their own tab */}
      {sent && p.status !== "won" && (
        <div className="qs-after">
          <h3 className="qs-after-h">{st("offer_after_h", lang)}</h3>
          {rail}
        </div>
      )}
    </div>
  );
}
