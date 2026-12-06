"use client";
// app/p/[code]/tracker.jsx — sends REAL tracking events to the API.
// open (once) → heartbeat every 15s while visible → accept / request buttons.
// Also the accept-and-sign panel itself: Accept opens it, and the deal only
// closes once the client has typed their name AND drawn a signature.
//   listens  "voltmira:sign"      (AcceptLink.jsx: any other "Accept and sign" on the page)
//   sends    "voltmira:accepted"  (AcceptLink.jsx, StickyCta.jsx: the client has signed)
// Next to it, the qualified signature (MSign with MPass): a button that starts
// it at /api/proposal/[code]/qsign, and the outcome when the client comes back.
// Under the call request (which can carry a question or the change wanted), a
// quiet way to decline: a reason from a short list and an optional word. Each
// says "sent" only once the installer has it.
// Styles: proposal.css (.pp-act, .pp-sign, .pp-ref, .pp-qs, .pp-lvl).
import { useEffect, useId, useRef, useState } from "react";
import { PenLine } from "lucide-react";
import { t } from "../../../lib/i18n.js";
import { ppt } from "./text.js";
import SignaturePad from "./SignaturePad.jsx";
import { ft as feeT } from "../../../lib/feeText.js";

export default function Tracker({ code, accepted: initialAccepted, lang = "en", signedName = null, signedDate = null, signature = null, qsign = null, qsignOutcome = null, demo = false }) {
  const [accepted, setAccepted] = useState(initialAccepted);
  const [requested, setRequested] = useState(false);
  const [asking, setAsking] = useState(false);       // the call request's small form is open
  const [callPhone, setCallPhone] = useState("");
  const [callWhen, setCallWhen] = useState("any");
  const [calling, setCalling] = useState(false);
  const [callFailed, setCallFailed] = useState(false);
  const [callMsg, setCallMsg] = useState("");
  const [declining, setDeclining] = useState(false);   // the decline form is open
  const [decReason, setDecReason] = useState("");
  const [decNote, setDecNote] = useState("");
  const [decBusy, setDecBusy] = useState(false);
  const [decFailed, setDecFailed] = useState(false);
  const [declined, setDeclined] = useState(false);
  const [refDone, setRefDone] = useState(false);
  const [signing, setSigning] = useState(false);
  const [sig, setSig] = useState("");
  const [signer, setSigner] = useState("");
  const [sending, setSending] = useState(false);
  const [failed, setFailed] = useState(false);
  const [qsBusy, setQsBusy] = useState(false);
  const [qsFailed, setQsFailed] = useState(false);
  const secondsRef = useRef(0);
  const nameRef = useRef(null);
  const focusName = useRef(false);
  const id = useId();

  const send = (kind, extra = {}) =>
    fetch(`/api/proposal/${code}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kind, ...extra }),
      keepalive: true,
    }).catch(() => null);

  useEffect(() => {
    send("open");
    const tick = setInterval(() => {
      if (document.visibilityState === "visible") secondsRef.current += 5;
      if (secondsRef.current >= 15) {
        send("heartbeat", { seconds: secondsRef.current });
        secondsRef.current = 0;
      }
    }, 5000);
    const flush = () => {
      if (secondsRef.current > 0)
        navigator.sendBeacon?.(
          `/api/proposal/${code}`,
          new Blob([JSON.stringify({ kind: "heartbeat", seconds: secondsRef.current })],
            { type: "application/json" })
        );
    };
    window.addEventListener("beforeunload", flush);
    return () => { clearInterval(tick); window.removeEventListener("beforeunload", flush); flush(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code]);

  // Another "Accept and sign" on the page was used: open the panel here.
  useEffect(() => {
    const open = () => setSigning(true);
    window.addEventListener("voltmira:sign", open);
    return () => window.removeEventListener("voltmira:sign", open);
  }, []);

  // Opened with this section's own button: the name is the next thing to do.
  useEffect(() => {
    if (signing && focusName.current) { focusName.current = false; nameRef.current?.focus(); }
  }, [signing]);

  const [signedBy, setSignedBy] = useState("");
  const ready = Boolean(sig) && signer.trim().length >= 2 && !sending;

  async function confirm() {
    if (!ready) return;
    setSending(true); setFailed(false);
    const res = await send("accept", { signature: sig, signerName: signer.trim() });
    // someone else signed first: show their name, not the one typed here (that signature was not taken)
    const out = res && res.ok ? await res.clone().json().catch(() => null) : null;
    if (out?.already) setSignedBy(out.signedName || "");
    // Only a confirmed write closes the deal on screen; a dropped connection or a
    // rate limit used to read as "signed" while nothing reached the installer.
    if (!res || !res.ok) { setFailed(true); setSending(false); return; }
    setAccepted(true); setSigning(false); setSending(false);
    window.dispatchEvent(new CustomEvent("voltmira:accepted"));
  }

  // The qualified signature leaves this page for MSign (or the simulation)
  // and comes back to it with the outcome.
  async function startQualified() {
    if (qsBusy) return;
    setQsBusy(true); setQsFailed(false);
    const res = await fetch(`/api/proposal/${code}/qsign`, { method: "POST" }).catch(() => null);
    const out = res && res.ok ? await res.json().catch(() => null) : null;
    if (!out?.redirectUrl) { setQsFailed(true); setQsBusy(false); return; }
    window.location.assign(out.redirectUrl);
  }

  // A call request reports what really happened: "sent" only once the
  // installer has it (a lead, an Activity line, an email), else an error.
  async function requestCall() {
    if (calling) return;
    setCalling(true); setCallFailed(false);
    const res = await send("request", { phone: callPhone.trim(), when: callWhen, msg: callMsg.trim() });
    setCalling(false);
    if (!res || !res.ok) { setCallFailed(true); return; }
    setRequested(true); setAsking(false);
  }

  // Declining: recorded for the installer, the offer stays open (the client may still accept).
  async function decline() {
    if (decBusy || !decReason) return;
    setDecBusy(true); setDecFailed(false);
    const res = await send("decline", { reason: decReason, note: decNote.trim() });
    setDecBusy(false);
    if (!res || !res.ok) { setDecFailed(true); return; }
    setDeclined(true); setDeclining(false);
  }

  const REF = ["recommend", "google", "social", "installer", "other"];
  const who = signedBy || signedName || signer.trim();
  const signedLine = who
    ? (signedDate ? ppt("signed_by", lang, { name: who, date: signedDate }) : ppt("signed_by_nd", lang, { name: who }))
    : ppt("sig_done", lang);
  // the legal level of the signature, said plainly; a simulated qualified one says so
  const level = signature?.level === "qualified" ? (signature.simulated ? "lvl_simulated" : "lvl_qualified") : "lvl_simple";

  return (
    <div className="pp-act">
      {accepted ? (
        <div className="pp-done" role="status">
          <PenLine className="pp-ic" aria-hidden="true" />
          <span>{signedLine}<span className={"pp-lvl" + (level === "lvl_simulated" ? " is-sim" : "")}>{ppt(level, lang)}</span>{who ? <span style={{ display: "block", fontWeight: 500 }}>{ppt("sig_done", lang)}</span> : null}</span>
        </div>
      ) : demo ? (
        <p className="pp-demo-sign" role="note">{feeT("demo_offer_p", lang)}</p>
      ) : !signing ? (
        <>
          <button type="button" className="pp-btn pp-btn-accept pp-btn-block"
            onClick={() => { focusName.current = true; setSigning(true); }}>
            {ppt("cta_accept", lang)}
          </button>
          {qsign && (
            <div className="pp-qs">
              <p className="pp-qs-or">{ppt("qs_or", lang)}</p>
              <button type="button" className="pp-btn pp-btn-ghost pp-btn-block" disabled={qsBusy} onClick={startQualified}>
                {qsBusy ? ppt("qs_starting", lang) : ppt("qs_btn", lang)}
              </button>
              <p className="pp-qs-note">{ppt("qs_note", lang)}</p>
              {qsign === "mock" && <p className="pp-qs-test">{ppt("qs_test", lang)}</p>}
              {qsFailed && <p className="pp-err" role="alert">{ppt("qs_error", lang)}</p>}
              {!qsFailed && qsignOutcome && <p className="pp-err" role="status">{ppt("qs_" + qsignOutcome, lang)}</p>}
            </div>
          )}
        </>
      ) : (
        <div className="pp-sign" role="group" aria-labelledby={`${id}-sh`}>
          <h3 className="pp-h3" id={`${id}-sh`}>{ppt("sig_h", lang)}</h3>
          <p>{ppt("sig_p", lang)}</p>

          <label className="pp-field-l" htmlFor={`${id}-name`}>{ppt("sig_name", lang)}</label>
          <input id={`${id}-name`} ref={nameRef} className="pp-input"
            value={signer} onChange={(e) => setSigner(e.target.value)}
            placeholder={t("sig_name_ph", lang)} autoComplete="name" maxLength={120} />

          <div style={{ marginTop: 16 }}>
            <SignaturePad onChange={setSig} label={ppt("sig_draw", lang)} clearLabel={ppt("sig_clear", lang)} hint={ppt("sig_here", lang)} />
          </div>

          <div className="pp-sign-btns">
            <button type="button" className="pp-btn pp-btn-accept pp-btn-block" disabled={!ready} onClick={confirm}>
              {sending ? ppt("sig_sending", lang) : ppt("sig_confirm", lang)}
            </button>
            <button type="button" className="pp-btn pp-btn-text" onClick={() => { setSigning(false); setSig(""); setFailed(false); }}>
              {ppt("sig_cancel", lang)}
            </button>
          </div>
          {failed && <p className="pp-err" role="alert">{ppt("sig_error", lang)}</p>}
          <p className="pp-legal">{ppt("sig_legal", lang)}</p>
        </div>
      )}

      {/* asking for a call makes no sense once the offer is signed */}
      {accepted ? null : requested ? (
        <p className="pp-ok-msg" role="status">{ppt("requested", lang)}</p>
      ) : !asking ? (
        <button type="button" className="pp-btn pp-btn-ghost pp-btn-block" onClick={() => setAsking(true)}>
          {ppt("request", lang)}
        </button>
      ) : (
        <div className="pp-call-form" role="group" aria-labelledby={`${id}-ch`}>
          <h3 className="pp-h3" id={`${id}-ch`}>{ppt("call_h", lang)}</h3>
          <label className="pp-field-l" htmlFor={`${id}-cphone`}>{ppt("call_phone", lang)}</label>
          <input id={`${id}-cphone`} className="pp-input" type="tel" inputMode="tel" autoComplete="tel" maxLength={30}
            value={callPhone} onChange={(e) => setCallPhone(e.target.value)} placeholder={ppt("call_phone_ph", lang)} />
          <p className="pp-field-l" id={`${id}-cwhen`} style={{ marginTop: 12 }}>{ppt("call_when", lang)}</p>
          <div className="pp-ref-opts" role="group" aria-labelledby={`${id}-cwhen`}>
            {["any", "morning", "afternoon", "evening"].map((w) => (
              <button key={w} type="button" className={"pp-pill" + (callWhen === w ? " is-on" : "")} aria-pressed={callWhen === w} onClick={() => setCallWhen(w)}>
                {ppt("call_when_" + w, lang)}
              </button>
            ))}
          </div>
          <label className="pp-field-l" htmlFor={`${id}-cmsg`} style={{ marginTop: 12 }}>{ppt("call_msg", lang)}</label>
          <textarea id={`${id}-cmsg`} className="pp-input pp-textarea" rows={3} maxLength={500}
            value={callMsg} onChange={(e) => setCallMsg(e.target.value)} placeholder={ppt("call_msg_ph", lang)} />
          <div className="pp-sign-btns">
            <button type="button" className="pp-btn pp-btn-accept pp-btn-block" disabled={calling} onClick={requestCall}>
              {calling ? ppt("call_sending", lang) : ppt("call_send", lang)}
            </button>
            <button type="button" className="pp-btn pp-btn-text" onClick={() => { setAsking(false); setCallFailed(false); }}>
              {ppt("sig_cancel", lang)}
            </button>
          </div>
          {callFailed && <p className="pp-err" role="alert">{ppt("call_failed", lang)}</p>}
        </div>
      )}

      {/* Declining: quiet, after the ways to say yes or ask; never once signed, never on a demo offer */}
      {accepted || demo ? null : declined ? (
        <p className="pp-ok-msg" role="status">{ppt("dec_done", lang)}</p>
      ) : !declining ? (
        <button type="button" className="pp-btn pp-btn-text pp-dec-btn" onClick={() => setDeclining(true)}>
          {ppt("dec_btn", lang)}
        </button>
      ) : (
        <div className="pp-call-form pp-dec" role="group" aria-labelledby={`${id}-dh`}>
          <h3 className="pp-h3" id={`${id}-dh`}>{ppt("dec_h", lang)}</h3>
          <p className="pp-dec-p">{ppt("dec_p", lang)}</p>
          <div className="pp-ref-opts" role="radiogroup" aria-labelledby={`${id}-dh`}>
            {["price", "time", "other_offer", "other"].map((r) => (
              <button key={r} type="button" role="radio" className={"pp-pill" + (decReason === r ? " is-on" : "")} aria-checked={decReason === r} onClick={() => setDecReason(r)}>
                {ppt("dec_r_" + r, lang)}
              </button>
            ))}
          </div>
          <label className="pp-field-l" htmlFor={`${id}-dnote`} style={{ marginTop: 12 }}>{ppt("dec_note", lang)}</label>
          <textarea id={`${id}-dnote`} className="pp-input pp-textarea" rows={2} maxLength={300}
            value={decNote} onChange={(e) => setDecNote(e.target.value)} />
          <div className="pp-sign-btns">
            <button type="button" className="pp-btn pp-btn-ghost pp-btn-block" disabled={decBusy || !decReason} onClick={decline}>
              {decBusy ? ppt("dec_sending", lang) : ppt("dec_send", lang)}
            </button>
            <button type="button" className="pp-btn pp-btn-text" onClick={() => { setDeclining(false); setDecFailed(false); }}>
              {ppt("sig_cancel", lang)}
            </button>
          </div>
          {decFailed && <p className="pp-err" role="alert">{ppt("dec_failed", lang)}</p>}
        </div>
      )}

      {/* Referral source: word-of-mouth intelligence for the installer. */}
      <div className="pp-ref">
        <p id={`${id}-ref`}>{ppt("ref_q", lang)}</p>
        {refDone ? (
          <p className="pp-ok-msg" role="status">{ppt("ref_thanks", lang)}</p>
        ) : (
          <div className="pp-ref-opts" role="group" aria-labelledby={`${id}-ref`}>
            {REF.map((s) => (
              <button key={s} type="button" className="pp-pill" onClick={() => { send("referral", { source: s }); setRefDone(true); }}>
                {t("ref_opt_" + s, lang)}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
