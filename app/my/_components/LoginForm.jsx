"use client";
// app/my/_components/LoginForm.jsx: signing in with an e-mail address and a code. Two steps on one page:
//   1. the address -> /api/my/auth/start e-mails a code and a link;
//   2. the code    -> /api/my/auth/verify signs the person in (cookies), then the browser goes where they were going.
// The link in the e-mail also works, on this device or another: if it is opened in this browser, this page notices the session (it asks
// /api/my/session every few seconds while it waits) and carries on by itself.
// States: sending, sent, checking, invalid or expired code, expired link (arrives as ?error=expired), rate limit, mail not sent, signed in.
import { useEffect, useRef, useState } from "react";
import { api, errorKey } from "./api.js";
import useHydrated from "./useHydrated.js";

const COOLDOWN = 60;

export default function LoginForm({ copy: c, next, initialError }) {
  const [step, setStep] = useState("email");   // email | code | done
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(initialError === "expired" ? c.login_err_expired : initialError === "rate" ? c.err_rate : "");
  const [wait, setWait] = useState(0);
  const codeRef = useRef(null);
  const emailRef = useRef(null);
  const sent = useRef(false);
  // inert until the page is interactive: a submit before that would be the browser posting the form itself, with the address in the URL
  const ready = useHydrated();

  useEffect(() => { if (step === "code" && codeRef.current) codeRef.current.focus(); }, [step]);
  useEffect(() => { if (wait <= 0) return undefined; const id = setTimeout(() => setWait((w) => w - 1), 1000); return () => clearTimeout(id); }, [wait]);

  // the e-mailed link opened in this very browser signs it in: notice it and continue
  useEffect(() => {
    if (step !== "code") return undefined;
    const id = setInterval(async () => {
      const r = await api("GET", "/api/my/session");
      if (r.ok && r.body && r.body.signedIn) { setStep("done"); window.location.assign(next); }
    }, 4000);
    return () => clearInterval(id);
  }, [step, next]);

  async function send(e) {
    if (e) e.preventDefault();
    if (busy) return;
    setMsg("");
    const addr = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(addr)) { setMsg(c.login_err_email); if (emailRef.current) emailRef.current.focus(); return; }
    setBusy(true);
    const r = await api("POST", "/api/my/auth/start", { email: addr, next });
    setBusy(false);
    if (r.ok) { sent.current = true; setStep("code"); setCode(""); setWait(COOLDOWN); return; }
    const err = r.body && r.body.error;
    setMsg(err === "bad_email" ? c.login_err_email : err === "rate_email" ? c.login_err_rate_email : err === "send_failed" ? c.login_err_send : c[errorKey(r)]);
  }

  async function verify(e) {
    e.preventDefault();
    if (busy) return;
    setMsg("");
    const digits = code.replace(/[\s-]/g, "");
    if (!/^\d{6,10}$/.test(digits)) { setMsg(c.login_err_code_format); if (codeRef.current) codeRef.current.focus(); return; }
    setBusy(true);
    const r = await api("POST", "/api/my/auth/verify", { email: email.trim(), code: digits, next });
    if (r.ok) { setStep("done"); window.location.assign((r.body && r.body.next) || next); return; }
    setBusy(false);
    const err = r.body && r.body.error;
    setMsg(err === "invalid_code" ? c.login_err_code : err === "bad_code" ? c.login_err_code_format : c[errorKey(r)]);
  }

  if (step === "done") return <p className="note" role="status">{c.login_done}</p>;

  if (step === "code") {
    return (
      <form className="stack" onSubmit={verify} noValidate>
        <div className="stack" aria-live="polite">
          <h2 className="h2">{c.login_sent_h}</h2>
          <p className="muted">{c.login_sent_p.replace("{email}", email.trim())}</p>
        </div>
        <label className="field">
          <span>{c.login_code_l}</span>
          <input ref={codeRef} className="inp code-inp" name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={14} value={code} onChange={(e) => setCode(e.target.value)} aria-invalid={msg ? "true" : "false"} aria-describedby="login-msg" placeholder="000000" />
        </label>
        <p className="msg" id="login-msg" role="alert">{msg}</p>
        <button className="btn btn-amber btn-lg" type="submit" disabled={busy || !ready}>{busy ? c.working : c.login_verify}</button>
        <div className="row">
          <button className="link" type="button" style={{ background: "none", border: 0, padding: 0, cursor: wait > 0 ? "default" : "pointer", opacity: wait > 0 ? 0.6 : 1 }} disabled={busy || wait > 0} onClick={() => send()}>
            {wait > 0 ? `${c.login_resend} (${wait})` : c.login_resend}
          </button>
          <button className="link" type="button" style={{ background: "none", border: 0, padding: 0, cursor: "pointer" }} onClick={() => { setStep("email"); setMsg(""); setCode(""); }}>{c.login_other}</button>
        </div>
      </form>
    );
  }

  return (
    <form className="stack" onSubmit={send} noValidate>
      <label className="field">
        <span>{c.login_email_l}</span>
        <input ref={emailRef} className="inp" type="email" name="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck="false" value={email} onChange={(e) => setEmail(e.target.value)} placeholder={c.login_email_ph} aria-invalid={msg ? "true" : "false"} aria-describedby="login-msg" required />
      </label>
      <p className="msg" id="login-msg" role="alert">{msg}</p>
      <button className="btn btn-amber btn-lg" type="submit" disabled={busy || !ready}>{busy ? c.working : c.login_send}</button>
      <p className="fine">{c.login_how}</p>
    </form>
  );
}
