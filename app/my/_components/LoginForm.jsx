"use client";
// app/my/_components/LoginForm.jsx: signing in to My VoltMira, or creating an account, with an e-mail address and a password. Laid out like the
// installers' sign-in (app/login/LoginForm.jsx) since 2026-12-24 (the user: "i dont like email page sign up, make it email with password,
// something easy to do, use the studio login as an example"):
//   "Intră în cont"  the address and the password -> /api/my/auth/signin, then the browser goes where the person was going.
//                    "Ai uitat parola?" e-mails a link to choose a new one (/api/my/auth/forgot), with the same answer for any address.
//   "Cont nou"       the address and a password (8 characters at least; PwStrength.jsx only advises) -> /api/my/auth/signup.
//                    The project confirms a new address once (the user's choice): the card then says to open the link in the e-mail,
//                    offers it again after a minute, and carries on by itself if the link is opened in this same browser.
// ?mode=signup opens on the second tab. Neither tab can tell anyone whether an address already has an account. `inbox` is set only in local
// test mode, where nothing is e-mailed: the card then says, in one small line, where the e-mail can be read. With a captcha key (MY_CAPTCHA=on)
// Cloudflare Turnstile runs as on the installers' sign-in, quietly unless it needs a click.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api, errorKey } from "./api.js";
import useHydrated, { useKeepEarlyTyping } from "./useHydrated.js";
import { suggestEmail, mailAppFor } from "../../../lib/my/emailHints.js";
import { AUTH_ROUTES } from "../../../lib/my/paths.js";
import { PASSWORD_MIN as MIN, PASSWORD_MAX_BYTES, passwordLength, passwordBytes, passwordScore } from "../../../lib/my/passwordStrength.js";

// the address the confirmation went to and when (sessionStorage, never the password); any signed-in page clears it (ForgetLoginWait)
import { remember, forget, recall } from "./loginKeep.js";
import PwStrength from "./PwStrength.jsx";

const COOLDOWN = 60;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const tooLong = (pw) => passwordBytes(pw) > PASSWORD_MAX_BYTES;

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

// Cloudflare Turnstile when a site key is given: `box` is a callback ref, so the widget is drawn into whichever step's box is on screen (the
// form, or "check your email") and taken out with it. `tokenNow()` is the latest token; a token is good once, so `reset()` follows each send.
const TS_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
function useTurnstile(siteKey, lang) {
  const [el, setEl] = useState(null);
  const widget = useRef(null);
  const token = useRef("");
  const box = useCallback((node) => setEl(node), []);
  useEffect(() => {
    if (!siteKey || !el) return undefined;
    let gone = false;
    function draw() {
      if (gone || widget.current !== null || !window.turnstile) return;
      widget.current = window.turnstile.render(el, {
        sitekey: siteKey, appearance: "interaction-only", theme: "light", language: lang,
        callback: (t) => { token.current = t; }, "expired-callback": () => { token.current = ""; }, "error-callback": () => { token.current = ""; },
      });
    }
    if (window.turnstile) draw();
    else {
      let s = document.querySelector(`script[src="${TS_SRC}"]`);
      if (!s) { s = document.createElement("script"); s.src = TS_SRC; s.async = true; document.head.appendChild(s); }
      s.addEventListener("load", draw);
    }
    return () => {
      gone = true;
      if (widget.current !== null && window.turnstile) { try { window.turnstile.remove(widget.current); } catch { /* already gone */ } }
      widget.current = null;
      token.current = "";
    };
  }, [siteKey, lang, el]);
  const api = useMemo(() => ({
    tokenNow: () => token.current,
    reset: () => {
      token.current = "";
      if (siteKey && window.turnstile && widget.current !== null) { try { window.turnstile.reset(widget.current); } catch { /* drawn anew next time */ } }
    },
  }), [siteKey]);
  return [box, api];
}

export default function LoginForm({ copy: c, next, initialError, inbox = null, google = false, lang = "ro", mode: start = "signin", terms = "/terms", privacy = "/privacy", captchaKey = null }) {
  const [step, setStep] = useState("form");   // form | check | done
  const [mode, setMode] = useState(start === "signup" ? "signup" : "signin");
  const tabInRef = useRef(null);
  const tabUpRef = useRef(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState(initialError === "expired" ? c.login_err_expired : initialError === "rate" ? c.err_rate : initialError === "google" ? c.login_err_google : "");
  const [note, setNote] = useState("");          // a calm answer ("we sent you a link"), not a problem
  const [hint, setHint] = useState(null);        // "Did you mean ...?", asked once per address
  const [asked, setAsked] = useState("");
  const [unconfirmed, setUnconfirmed] = useState(false);
  const [bad, setBad] = useState(null);          // the field the message is about: "email", "pw" or none
  const [wait, setWait] = useState(0);
  const emailRef = useRef(null);
  const pwRef = useRef(null);
  const [tsBox, ts] = useTurnstile(captchaKey, lang);
  // inert until the page is interactive: a submit before that would be the browser posting the form itself, with the password in the URL
  const ready = useHydrated();
  // what was typed (or filled in by a password manager) while the page was still loading stays, instead of being wiped by the first redraw
  useKeepEarlyTyping(emailRef, setEmail);
  useKeepEarlyTyping(pwRef, setPassword);

  // back from the mail app to a reloaded tab: the "check your email" step again, with what is left of the wait. Read once the page is in the
  // browser (sessionStorage does not exist on the server), in a callback so the first paint is the server's.
  useEffect(() => {
    if (initialError) { forget(); return undefined; }
    const id = setTimeout(() => {
      const kept = recall();
      if (!kept) return;
      setEmail(kept.e);
      setStep("check");
      setWait(Math.max(0, COOLDOWN - Math.floor((Date.now() - kept.t) / 1000)));
    }, 0);
    return () => clearTimeout(id);
  }, [initialError]);

  useEffect(() => { if (wait <= 0) return undefined; const id = setTimeout(() => setWait((w) => w - 1), 1000); return () => clearTimeout(id); }, [wait]);

  // the confirmation link opened in this very browser signs it in: notice it and continue
  useEffect(() => {
    if (step !== "check") return undefined;
    const id = setInterval(async () => {
      const r = await api("GET", "/api/my/session");
      if (r.ok && r.body && r.body.signedIn) { forget(); setStep("done"); window.location.assign(next); }
    }, 4000);
    return () => clearInterval(id);
  }, [step, next]);

  const isUp = mode === "signup";
  const captcha = () => ts.tokenNow() || undefined;
  const needsCaptcha = () => !!captchaKey && !ts.tokenNow();

  function fail(text, focus = null) {
    setNote("");
    setMsg(text);
    setBad(focus === emailRef ? "email" : focus === pwRef ? "pw" : null);
    if (focus && focus.current) focus.current.focus();
  }

  async function submit(e) {
    if (e) e.preventDefault();
    if (busy) return;
    setMsg(""); setNote(""); setBad(null);
    const addr = email.trim();
    if (!EMAIL.test(addr)) { setHint(null); return fail(c.login_err_email, emailRef); }
    if (isUp) {
      const guess = suggestEmail(addr);
      if (guess && asked !== addr) { setAsked(addr); setHint(guess); return; }   // pressing the button again goes ahead as typed
      if (passwordLength(password) < MIN) return fail(c.login_err_pw_short, pwRef);
    } else if (!password) return fail(c.login_err_pw_empty, pwRef);
    if (tooLong(password)) return fail(c.login_err_pw_long, pwRef);
    if (needsCaptcha()) return fail(c.login_err_captcha);
    setHint(null);
    setBusy(true);
    const r = await api("POST", isUp ? "/api/my/auth/signup" : "/api/my/auth/signin", { email: addr, password, next, captcha: captcha() });
    ts.reset();
    const err = r.body && r.body.error;
    if (r.ok && r.body && (r.body.signedIn || !isUp)) { forget(); setStep("done"); window.location.assign(r.body.next || next); return; }
    setBusy(false);
    if (r.ok) { setEmail(addr); setPassword(""); remember(addr); setWait(COOLDOWN); setStep("check"); return; }
    if (err === "invalid") { setPassword(""); return fail(c.login_err_invalid, pwRef); }
    if (err === "not_confirmed") { setUnconfirmed(true); return fail(c.login_err_not_confirmed); }
    if (err === "bad_password") return fail(c.login_err_pw_short, pwRef);
    if (err === "weak_password") return fail(c.login_err_weak, pwRef);
    if (err === "exists") return fail(c.login_err_exists);
    if (err === "bad_email") return fail(c.login_err_email, emailRef);
    if (err === "captcha") return fail(c.login_err_captcha);
    if (err === "rate_email") return fail(c.login_err_rate_email);
    if (err === "send_failed") return fail(c.login_err_send);
    return fail(c[errorKey(r)]);
  }

  // "Ai uitat parola?": the link goes to the address typed above, and the answer is the same whatever the address is
  async function forgot() {
    if (busy) return;
    setMsg(""); setNote("");
    const addr = email.trim();
    if (!EMAIL.test(addr)) return fail(c.login_forgot_need, emailRef);
    if (needsCaptcha()) return fail(c.login_err_captcha);
    setBusy(true);
    const r = await api("POST", "/api/my/auth/forgot", { email: addr, captcha: captcha() });
    ts.reset();
    setBusy(false);
    const err = r.body && r.body.error;
    if (r.ok) return setNote(c.login_forgot_sent.replace("{email}", addr));
    if (err === "captcha") return fail(c.login_err_captcha);
    if (err === "rate" || err === "rate_email") return fail(c.login_err_rate_email);
    return fail(c[errorKey(r)]);
  }

  // the confirmation e-mail again: from the "check your email" step, or from the sign-in tab when the address is not confirmed yet
  async function resend() {
    if (busy || wait > 0) return;
    setMsg(""); setNote("");
    const addr = email.trim();
    if (!EMAIL.test(addr)) return fail(c.login_err_email, emailRef);
    if (needsCaptcha()) return fail(c.login_err_captcha);
    setBusy(true);
    const r = await api("POST", "/api/my/auth/resend", { email: addr, next, captcha: captcha() });
    ts.reset();
    setBusy(false);
    const err = r.body && r.body.error;
    if (r.ok) { setWait(COOLDOWN); remember(addr); return setNote(c.login_check_resent); }
    if (err === "captcha") return fail(c.login_err_captcha);
    if (err === "rate" || err === "rate_email") return fail(c.login_err_rate_email);
    return fail(c[errorKey(r)]);
  }

  function onEmail(e) {
    setEmail(e.target.value);
    if (hint) setHint(null);
    if (msg) { setMsg(""); setBad(null); }
    if (unconfirmed) setUnconfirmed(false);
  }
  function onPassword(e) {
    setPassword(e.target.value);
    if (msg) { setMsg(""); setBad(null); }
  }
  function takeHint() {
    setEmail(hint);
    setAsked(hint);
    setHint(null);
    setTimeout(() => { if (pwRef.current) pwRef.current.focus(); }, 0);
  }

  // the tabs: a click, or the arrow keys (and Home, End) while one of them has the focus, as a tab list is expected to work
  function switchMode(to, focus = false) {
    if (to !== mode) { setMode(to); setMsg(""); setNote(""); setBad(null); setHint(null); setUnconfirmed(false); setShow(false); }
    if (focus) { const el = (to === "signup" ? tabUpRef : tabInRef).current; if (el) el.focus(); }
  }
  function onTabKey(e) {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    switchMode(e.key === "Home" ? "signin" : e.key === "End" ? "signup" : mode === "signup" ? "signin" : "signup", true);
  }

  function backToForm() {
    forget();
    setStep("form"); setMode("signin"); setMsg(""); setNote(""); setPassword("");
    setTimeout(() => { if (pwRef.current) pwRef.current.focus(); }, 0);
  }

  const testNote = inbox ? (
    <p className="si-test" role="note">
      <span className="si-tag">{c.login_test_h}</span>
      <span>{c.login_test_p}</span>
      <a href={inbox} target="_blank" rel="noopener noreferrer">{c.login_test_link}</a>
    </p>
  ) : null;

  if (step === "done") {
    return (
      <div className="si-step" key="done">
        <h2 className="si-h1">{c.login_h}</h2>
        <p className="si-sub" role="status">{c.login_done}</p>
      </div>
    );
  }

  if (step === "check") {
    const mail = email.trim();
    const [pre, post] = c.login_check_p.split("{email}");
    const at = mail.lastIndexOf("@");   // a long address wraps at the @, not in the middle of a word
    const app = mailAppFor(mail);
    return (
      <div className="si-step si-check" key="check">
        <div className="si-head">
          <h2 className="si-h1">{c.login_sent_h}</h2>
          <p className="si-sent" aria-live="polite">
            <span>{pre}</span>
            <b className="si-mail">{at > 0 ? <>{mail.slice(0, at)}<wbr />{mail.slice(at)}</> : mail}</b>
            {post ? <span>{post}</span> : null}
          </p>
        </div>
        {app ? <a className="btn btn-amber si-go" href={app.url} target="_blank" rel="noopener noreferrer">{c.login_open_mail.replace("{app}", app.name)}</a> : null}
        <p className="si-msg" role="alert">{msg}</p>
        {note ? <p className="si-ok" role="status">{note}</p> : null}
        <div className="si-more">
          {wait > 0 ? (
            <p className="si-wait">{c.login_check_wait.replace("{s}", String(wait))}</p>
          ) : (
            <button className="si-ghost" type="button" disabled={busy} onClick={resend}>{c.login_check_resend}</button>
          )}
          <button className="si-change" type="button" onClick={backToForm}>{c.login_check_back}</button>
        </div>
        {captchaKey ? <div className="si-ts" ref={tsBox} /> : null}
        <p className="si-fine">{c.login_spam}</p>
        {testNote}
      </div>
    );
  }

  // the line under a new account, with its two links where {terms} and {privacy} stand
  const upNote = String(c.login_up_note || "").split(/(\{terms\}|\{privacy\})/).map((part, i) => (
    part === "{terms}" ? <a key={i} href={terms}>{c.login_terms_a}</a> : part === "{privacy}" ? <a key={i} href={privacy}>{c.login_privacy_a}</a> : part
  ));
  const score = passwordScore(password);

  return (
    <form className="si-step" key="form" onSubmit={submit} noValidate>
      {/* the heading and its line are drawn anew (and rise in) when the tab changes */}
      <div className="si-head" key={mode}>
        <h2 className="si-h1">{isUp ? c.login_up_h : c.login_h}</h2>
        <p className="si-sub">{isUp ? c.login_up_lead : c.login_lead}</p>
      </div>
      <div className={"si-seg" + (isUp ? " up" : "")} role="tablist" aria-label={c.login_tabs} onKeyDown={onTabKey}>
        <span className="si-seg-thumb" aria-hidden="true" />
        <button ref={tabInRef} type="button" role="tab" id="si-tab-in" aria-selected={!isUp} aria-controls="si-panel" tabIndex={isUp ? -1 : 0} onClick={() => switchMode("signin")}>{c.login_tab_in}</button>
        <button ref={tabUpRef} type="button" role="tab" id="si-tab-up" aria-selected={isUp} aria-controls="si-panel" tabIndex={isUp ? 0 : -1} onClick={() => switchMode("signup")}>{c.login_tab_up}</button>
      </div>
      <div className="si-panel" id="si-panel" role="tabpanel" aria-labelledby={isUp ? "si-tab-up" : "si-tab-in"}>
        <div className="si-field">
          <label className="si-lab" htmlFor="si-email">{c.login_email_l}</label>
          <input ref={emailRef} id="si-email" className="si-inp" type="email" name="email" inputMode="email" autoComplete={isUp ? "email" : "username"} autoCapitalize="none" autoCorrect="off" spellCheck="false" enterKeyHint="next" value={email} onChange={onEmail} placeholder={c.login_email_ph} aria-invalid={bad === "email" ? "true" : "false"} aria-describedby="login-msg" required />
        </div>
        <div className="si-field">
          <label className="si-lab" htmlFor="si-pw">{c.login_pw_l}</label>
          <div className="si-pw">
            {/* autoComplete follows the tab, so a password manager offers to save a new password on "Cont nou" and fills the saved one on "Intră în cont" */}
            <input ref={pwRef} id="si-pw" className="si-inp" type={show ? "text" : "password"} name="password" autoComplete={isUp ? "new-password" : "current-password"} autoCapitalize="none" autoCorrect="off" spellCheck="false" enterKeyHint="go" minLength={isUp ? MIN : undefined} value={password} onChange={onPassword} placeholder={isUp ? c.login_pw_ph : "••••••••"} aria-invalid={bad === "pw" ? "true" : "false"} aria-describedby={isUp ? "si-pw-str login-msg" : "login-msg"} required />
            <button className="si-pw-t" type="button" onClick={() => setShow((v) => !v)} aria-label={show ? c.login_pw_hide_l : c.login_pw_show_l} aria-pressed={show} aria-controls="si-pw">{show ? c.login_pw_hide : c.login_pw_show}</button>
          </div>
          {isUp ? (
            <PwStrength id="si-pw-str" password={password} score={score} c={c} />
          ) : (
            <p className="si-pw-row"><button className="si-link" type="button" onClick={forgot} disabled={busy}>{c.login_forgot}</button></p>
          )}
        </div>
        {captchaKey ? <div className="si-ts" ref={tsBox} /> : null}
        <p className="si-msg" id="login-msg" role="alert">
          {msg}
          {hint ? <button className="si-hint" type="button" onClick={takeHint}>{c.login_typo.replace("{email}", hint)}</button> : null}
        </p>
        {unconfirmed && !isUp ? (
          <div className="si-more">
            {wait > 0 ? <p className="si-wait">{c.login_check_wait.replace("{s}", String(wait))}</p> : <button className="si-ghost" type="button" disabled={busy} onClick={resend}>{c.login_check_resend}</button>}
          </div>
        ) : null}
        {note ? <p className="si-ok" role="status">{note}</p> : null}
        <button className="btn btn-amber si-go" type="submit" disabled={busy || !ready}>{busy ? c.working : isUp ? c.login_up_send : c.login_in_btn}</button>
        {/* a plain link, not a form: the way to Google goes through the consumer project's sign-in service, which a form's own rules
            (form-action 'self') would stop; nothing is sent from this page, and only this browser can finish what it starts */}
        {google ? (
          <div className="si-alt">
            <p className="si-or"><span>{c.login_or}</span></p>
            <a className="si-google" href={`${AUTH_ROUTES.googleStart}?next=${encodeURIComponent(next)}`}><GoogleG />{c.login_google}</a>
          </div>
        ) : null}
        <p className="si-note">{isUp ? upNote : c.login_note}</p>
        {testNote}
      </div>
      {/* an installer who opened the homeowners' door: the installers' sign-in, in the same language */}
      <p className="si-pro">{c.login_pro} <a href={`/login?lang=${lang}`}>{c.login_pro_a}</a></p>
    </form>
  );
}
