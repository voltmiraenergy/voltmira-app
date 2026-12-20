"use client";
// app/my/_components/LoginForm.jsx: signing in with an e-mail address and a code. Two steps on one page, each with its own heading:
//   1. the address -> /api/my/auth/start e-mails a code and a link (the first sign-in also creates the account);
//   2. the code    -> /api/my/auth/verify signs the person in (cookies), then the browser goes where they were going.
// The link in the e-mail also works, on this device or another: if it is opened in this browser, this page notices the session (it asks
// /api/my/session every few seconds while it waits) and carries on by itself.
// States: sending, sent, checking, invalid or expired code, expired link (arrives as ?error=expired), rate limit, mail not sent, signed in.
// `inbox` is set only in local test mode (nothing is e-mailed there): the code step then says, in one small line, where the code can be read.
//
// Made for a phone (2026-12-15): the field and the button sit at the top of the screen, where the keyboard never covers them. A likely slip in
// the address ("gmial.com") is asked about once, never fixed silently. The code is one real field drawn as six boxes, so pasting it, or the
// phone filling it in from the e-mail, works, and a whole code arriving at once is sent straight away. Known mail providers get an "Open Gmail"
// button. A reload (a phone may drop the tab while the mail app is open) comes back to the code step: this tab only, for ten minutes.
import { useEffect, useRef, useState } from "react";
import { api, errorKey } from "./api.js";
import useHydrated from "./useHydrated.js";
import { suggestEmail, mailAppFor } from "../../../lib/my/emailHints.js";
import { AUTH_ROUTES } from "../../../lib/my/paths.js";

const COOLDOWN = 60;
const MAX_DIGITS = 10;
const BOXES = 6;
// sessionStorage, so it ends with the tab: the address the code went to and when, never the code
const KEEP = "vm_my_login";
const KEEP_MS = 10 * 60 * 1000;

function remember(email) { try { sessionStorage.setItem(KEEP, JSON.stringify({ e: email, t: Date.now() })); } catch { /* private mode: no reload help */ } }
function forget() { try { sessionStorage.removeItem(KEEP); } catch { /* nothing kept */ } }
function recall() {
  try {
    const v = JSON.parse(sessionStorage.getItem(KEEP) || "null");
    if (v && typeof v.e === "string" && typeof v.t === "number" && Date.now() - v.t < KEEP_MS) return v;
  } catch { /* unreadable: start over */ }
  return null;
}

// Google's own "G", as its sign-in guidelines ask a "Continue with Google" button to show it
function GoogleG() {
  return (
    <svg className="si-g" viewBox="0 0 48 48" aria-hidden="true" focusable="false">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

export default function LoginForm({ copy: c, next, initialError, inbox = null, google = false }) {
  const [step, setStep] = useState("email");   // email | code | done
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(initialError === "expired" ? c.login_err_expired : initialError === "rate" ? c.err_rate : initialError === "google" ? c.login_err_google : "");
  const [hint, setHint] = useState(null);     // "Did you mean ...?", asked once per address
  const [asked, setAsked] = useState("");
  const [wait, setWait] = useState(0);
  const codeRef = useRef(null);
  const emailRef = useRef(null);
  // inert until the page is interactive: a submit before that would be the browser posting the form itself, with the address in the URL
  const ready = useHydrated();

  // back from the mail app to a reloaded tab: the code step again, with what is left of the wait. Read once the page is in the browser
  // (sessionStorage does not exist on the server), in a callback so the first paint is the server's.
  useEffect(() => {
    if (initialError) { forget(); return undefined; }
    const id = setTimeout(() => {
      const kept = recall();
      if (!kept) return;
      setEmail(kept.e);
      setStep("code");
      setWait(Math.max(0, COOLDOWN - Math.floor((Date.now() - kept.t) / 1000)));
    }, 0);
    return () => clearTimeout(id);
  }, [initialError]);

  useEffect(() => { if (step === "code" && codeRef.current) codeRef.current.focus(); }, [step]);
  useEffect(() => { if (wait <= 0) return undefined; const id = setTimeout(() => setWait((w) => w - 1), 1000); return () => clearTimeout(id); }, [wait]);

  // the e-mailed link opened in this very browser signs it in: notice it and continue
  useEffect(() => {
    if (step !== "code") return undefined;
    const id = setInterval(async () => {
      const r = await api("GET", "/api/my/session");
      if (r.ok && r.body && r.body.signedIn) { forget(); setStep("done"); window.location.assign(next); }
    }, 4000);
    return () => clearInterval(id);
  }, [step, next]);

  // `again` is the address to send to without asking about it: a resend, or the suggestion the person just chose
  async function send(e, again = null) {
    if (e) e.preventDefault();
    if (busy) return;
    setMsg("");
    const addr = (again ?? email).trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(addr)) { setHint(null); setMsg(c.login_err_email); if (emailRef.current) emailRef.current.focus(); return; }
    const guess = again ? null : suggestEmail(addr);
    if (guess && asked !== addr) { setAsked(addr); setHint(guess); return; }   // pressing Send again sends it as typed
    setHint(null);
    setBusy(true);
    const r = await api("POST", "/api/my/auth/start", { email: addr, next });
    setBusy(false);
    if (r.ok) { setEmail(addr); remember(addr); setStep("code"); setCode(""); setWait(COOLDOWN); return; }
    const err = r.body && r.body.error;
    setMsg(err === "bad_email" ? c.login_err_email : err === "rate_email" ? c.login_err_rate_email : err === "send_failed" ? c.login_err_send : c[errorKey(r)]);
  }

  async function verify(e, typed = null) {
    if (e) e.preventDefault();
    if (busy) return;
    setMsg("");
    const digits = (typed ?? code).replace(/\D/g, "");
    if (!/^\d{6,10}$/.test(digits)) { setMsg(c.login_err_code_format); if (codeRef.current) codeRef.current.focus(); return; }
    setBusy(true);
    const r = await api("POST", "/api/my/auth/verify", { email: email.trim(), code: digits, next });
    if (r.ok) { forget(); setStep("done"); window.location.assign((r.body && r.body.next) || next); return; }
    setBusy(false);
    const err = r.body && r.body.error;
    setMsg(err === "invalid_code" ? c.login_err_code : err === "bad_code" ? c.login_err_code_format : c[errorKey(r)]);
    if (err === "invalid_code" || err === "bad_code") { setCode(""); if (codeRef.current) codeRef.current.focus(); }
  }

  function onEmail(e) {
    setEmail(e.target.value);
    if (hint) setHint(null);
    if (msg) setMsg("");
  }

  function onCode(e) {
    const digits = e.target.value.replace(/\D/g, "").slice(0, MAX_DIGITS);
    const jump = digits.length - code.length;
    setCode(digits);
    if (msg) setMsg("");
    // a whole code at once (pasted, or filled in by the phone from the e-mail) goes straight away; typed digit by digit, the button sends it
    if (jump >= 4 && digits.length >= 6 && ready) verify(null, digits);
  }

  function takeHint() {
    const fixed = hint;
    setEmail(fixed);
    send(null, fixed);
  }

  function changeAddress() {
    forget();
    setStep("email"); setMsg(""); setCode(""); setHint(null);
    // back on the address, with the cursor in it
    setTimeout(() => { if (emailRef.current) emailRef.current.focus(); }, 0);
  }

  if (step === "done") {
    return (
      <div className="si-step" key="done">
        <h1 className="si-h1">{c.login_h}</h1>
        <p className="si-sub" role="status">{c.login_done}</p>
      </div>
    );
  }

  if (step === "code") {
    const [pre, post] = c.login_sent_p.split("{email}");
    const mail = email.trim();
    const at = mail.lastIndexOf("@");   // a long address wraps at the @, not in the middle of a word
    const app = mailAppFor(mail);
    const boxes = Math.max(BOXES, code.length);
    return (
      <form className="si-step si-code" key="code" onSubmit={verify} noValidate>
        <h1 className="si-h1">{c.login_sent_h}</h1>
        <p className="si-sent" aria-live="polite">
          <span>{pre}</span>
          <b className="si-mail">{at > 0 ? <>{mail.slice(0, at)}<wbr />{mail.slice(at)}</> : mail}</b>
          {post ? <span>{post}</span> : null}
          <button className="si-change" type="button" onClick={changeAddress}>{c.login_other}</button>
        </p>
        <div className="si-otp">
          <label className="sr" htmlFor="si-code">{c.login_code_l}</label>
          <input ref={codeRef} id="si-code" className="si-otp-inp" name="code" inputMode="numeric" pattern="[0-9]*" autoComplete="one-time-code" enterKeyHint="go" value={code} onChange={onCode} aria-invalid={msg ? "true" : "false"} aria-describedby="login-msg" />
          <div className="si-boxes" aria-hidden="true">
            {Array.from({ length: boxes }, (_, i) => (
              <span key={i} className={"si-box" + (code[i] ? " on" : "") + (i === Math.min(code.length, boxes - 1) ? " cur" : "")}>{code[i] || ""}</span>
            ))}
          </div>
        </div>
        <p className="si-msg" id="login-msg" role="alert">{msg}</p>
        <button className="btn btn-amber si-go" type="submit" disabled={busy || !ready}>{busy ? c.working : c.login_verify}</button>
        <div className="si-more">
          {app ? <a className="si-ghost" href={app.url} target="_blank" rel="noopener noreferrer">{c.login_open_mail.replace("{app}", app.name)}</a> : null}
          {wait > 0 ? (
            <p className="si-wait">{c.login_resend_wait.replace("{s}", String(wait))}</p>
          ) : (
            <button className="si-ghost" type="button" disabled={busy} onClick={() => send(null, mail)}>{c.login_resend}</button>
          )}
        </div>
        <p className="si-fine">{c.login_link_hint} {c.login_spam}</p>
        {inbox ? (
          <p className="si-test" role="note">
            <span className="si-tag">{c.login_test_h}</span>
            <span>{c.login_test_p}</span>
            <a href={inbox} target="_blank" rel="noopener noreferrer">{c.login_test_link}</a>
          </p>
        ) : null}
      </form>
    );
  }

  return (
    <form className="si-step" key="email" onSubmit={send} noValidate>
      <h1 className="si-h1">{c.login_h}</h1>
      <p className="si-sub">{c.login_lead}</p>
      <div className="si-row">
        <label className="sr" htmlFor="si-email">{c.login_email_l}</label>
        <input ref={emailRef} id="si-email" className="si-inp" type="email" name="email" inputMode="email" autoComplete="email" autoCapitalize="none" autoCorrect="off" spellCheck="false" enterKeyHint="send" value={email} onChange={onEmail} placeholder={c.login_email_ph} aria-invalid={msg ? "true" : "false"} aria-describedby="login-msg" required />
        <button className="btn btn-amber si-go" type="submit" disabled={busy || !ready}>{busy ? c.working : c.login_send}</button>
      </div>
      <p className="si-msg" id="login-msg" role="alert">
        {msg}
        {hint ? <button className="si-hint" type="button" onClick={takeHint}>{c.login_typo.replace("{email}", hint)}</button> : null}
      </p>
      {/* a plain link, not a form: the way to Google goes through the consumer project's sign-in service, which a form's own rules
          (form-action 'self') would stop; nothing is sent from this page, and only this browser can finish what it starts */}
      {google ? (
        <div className="si-alt">
          <p className="si-or"><span>{c.login_or}</span></p>
          <a className="si-google" href={`${AUTH_ROUTES.googleStart}?next=${encodeURIComponent(next)}`}><GoogleG />{c.login_google}</a>
        </div>
      ) : null}
      <p className="si-note">{c.login_note}</p>
    </form>
  );
}
