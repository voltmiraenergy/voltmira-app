"use client";
// app/(app)/projects/[id]/steps/OfferStep.jsx: step 5, the offer (Batch 14, 2026-12-07). What the client receives and how it gets to
// them: preview it exactly as they will see it, send it (the link, then Viber, WhatsApp, Telegram or e-mail from the share window),
// the job's area from CNED's register where that is on, the versions sent and what the client did with them, and what comes after
// sending (the workflow rail, moved here from the top of the page; on a signed job it heads the Job tab instead).
import RaionCard from "../../../../../components/RaionCard.jsx";
import OfferHistory from "../OfferHistory.jsx";
import OfferInsights from "../OfferInsights.jsx";
import { ovt } from "../../../../../lib/offerVersionText.js";
import { Qi } from "./shared.jsx";
import { st } from "./text.js";

export default function OfferStep({ c }) {
  const {
    lang, tr, p, initial, isMD, cnedOn, validityDays, validUntilStr, quoteStale, proposalSentAt, openPreview, makeProposal, sendVia,
    sendingVia, makingOffer, histTick, rail, jobTab, jobCards, sent,
    behindText, refreshProposal, refreshing, refreshMsg,
  } = c;
  const noAddress = !String(p.address || "").trim() && p.lat == null;
  return (
    <div className="qs-cards">
      <section className="card qs-offer">
        <h3>{st("offer_h", lang)}</h3>
        <p className="qs-lead">{st("offer_p", lang)}</p>
        <p className="qs-hint">
          {proposalSentAt && p.status !== "won" && p.status !== "lost"
            ? <span className={"qb-valid" + (quoteStale ? " stale" : "")}>{tr("q_valid_until", { d: validUntilStr })}{quoteStale ? ", " + tr("q_stale").toLowerCase() : ""}</span>
            : st("offer_valid", lang, { d: validityDays })}
        </p>
        {/* a quote with no address shows the client no picture of their house from above */}
        {noAddress && <p className="warn-card" role="note">{tr("offer_site_hint")}</p>}
        {/* the quote changed after it was sent: what the client still reads, and the way to send the new version */}
        {behindText && (
          <div className="warn-card" role="status">
            <p style={{ margin: 0 }}>{behindText}</p>
            <button type="button" className="btn amber sm" style={{ marginTop: 8 }} disabled={refreshing} onClick={refreshProposal}>{refreshing ? tr("prop_refreshing") : ovt("upd_btn", lang)}</button>
          </div>
        )}
        {refreshMsg && <p className={"email-msg " + (refreshMsg.ok ? "ok" : "")} role="status">{refreshMsg.text}</p>}
        <div className="qs-offer-acts">
          <button type="button" className="btn ghost" onClick={openPreview} title={ovt("btn_preview_t", lang)}><Qi d="eye" />{ovt("btn_preview", lang)}</button>
          <button type="button" className="btn amber" onClick={makeProposal} disabled={makingOffer} aria-busy={makingOffer}><Qi d="link" w={2.2} />{st("send", lang)}</button>
          <button type="button" className="btn ghost qb-send-viber" disabled={!!sendingVia} onClick={() => sendVia("viber")} title={tr("send_viber_t")}>{sendingVia === "viber" ? "..." : "Viber"}</button>
          <button type="button" className="btn ghost qb-send-wa" disabled={!!sendingVia} onClick={() => sendVia("wa")} title={tr("send_wa_t")}>{sendingVia === "wa" ? "..." : "WhatsApp"}</button>
        </div>
      </section>

      {/* the job's area from CNED's register: a local preview while CNED_DATA is on, until CNED confirms its reuse (lib/cnedData.js) */}
      {isMD && cnedOn && <RaionCard projectId={initial.id} lang={lang} lat={p.lat} lon={p.lon} initialShow={!!initial.show_raion} />}

      {/* the versions sent, the reminders and what the client read */}
      <section className="card" id="offer-history">
        <h3>{st("offer_hist_h", lang)}</h3>
        {sent ? (
          <>
            <OfferInsights projectId={initial.id} lang={lang} />
            <OfferHistory projectId={initial.id} lang={lang} tick={histTick} />
          </>
        ) : <p className="qs-hint">{st("offer_hist_none", lang)}</p>}
      </section>

      {/* after sending: where the job is and the one next thing to do; on a signed job this heads the Job tab */}
      {!jobTab && (
        <div className="qs-after">
          <h3 className="qs-after-h">{st("offer_after_h", lang)}</h3>
          {rail}
          {jobCards}
        </div>
      )}
    </div>
  );
}
