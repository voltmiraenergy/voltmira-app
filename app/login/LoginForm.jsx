"use client";
// app/login/LoginForm.jsx — the interactive half of /login: email+password and
// Google sign-in via Supabase Auth, the language and theme controls, the toast.
// Strings arrive as `c` from the server page (app/login/copy.js), already in
// the visitor's language; switching language reloads the page in the new one.
//
// Bot protection: Cloudflare Turnstile, verified by Supabase Auth itself.
//   1. Cloudflare dashboard → Turnstile → add site → copy the SITE key into
//      NEXT_PUBLIC_TURNSTILE_SITE_KEY (Vercel env). The widget then appears
//      automatically; without the env var it is skipped (local dev just works).
//   2. Supabase dashboard → Authentication → Attack Protection → Enable
//      CAPTCHA → provider "Turnstile" → paste the SECRET key there.
//      Supabase then rejects any signup/sign-in without a valid token.
//
// Enumeration: every auth failure shows the same generic message per mode, so
// responses never reveal whether an email address has an account.

import { useCallback, useEffect, useRef, useState } from "react";
import { supabaseBrowser } from "../../lib/supabase-browser.js";
import { LOGIN_LANGS, SITE_PATH } from "./copy.js";
import { bootstrapWorkspace } from "../../lib/bootstrapWorkspace.js";
import PhoneField from "../../components/PhoneField.jsx";
import { useKeepEarlyTyping } from "../my/_components/useHydrated.js";

const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || "";

// Short notices read in 2.6 s; a sentence like the signup error needs longer.
const toastMs = (text) => Math.min(9000, Math.max(2600, text.length * 62));

// The language a visitor picked is remembered for the server (cookie, so the
// next /login renders in it straight away) and for the app (localStorage,
// which the error pages and Studio read).
function rememberLang(l) {
  try { localStorage.setItem("voltmira_lang", l); } catch {}
  document.cookie = `voltmira_lang=${l}; path=/; max-age=31536000; samesite=lax`;
}

// The three languages with their flags, as in the site's own language menu (app/_landing/partial-nav.html).
const FLAGS = {
  ro: <svg viewBox="0 0 21 15" className="lf" aria-hidden="true"><rect width="7" height="15" fill="#002B7F" /><rect x="7" width="7" height="15" fill="#FCD116" /><rect x="14" width="7" height="15" fill="#CE1126" /></svg>,
  en: <svg viewBox="0 0 21 15" className="lf" aria-hidden="true"><rect width="21" height="15" fill="#012169" /><path d="M0 0l21 15M21 0L0 15" stroke="#fff" strokeWidth="3" /><path d="M0 0l21 15M21 0L0 15" stroke="#C8102E" strokeWidth="1.6" /><path d="M10.5 0v15M0 7.5h21" stroke="#fff" strokeWidth="5" /><path d="M10.5 0v15M0 7.5h21" stroke="#C8102E" strokeWidth="3" /></svg>,
  ru: <svg viewBox="0 0 21 15" className="lf" aria-hidden="true"><rect width="21" height="5" fill="#fff" /><rect y="5" width="21" height="5" fill="#0039A6" /><rect y="10" width="21" height="5" fill="#D52B1E" /></svg>,
};
const LANG_NAME = { ro: "Română", en: "English", ru: "Русский" };

// The language menu: the flag and code of the page's language; open, the three languages, each a link to this page in it.
// Escape, a click outside or tabbing out closes it.
function LangMenu({ lang, label, dev, mode }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef(null);
  useEffect(() => {
    if (!open) return;
    const away = (e) => { if (!wrap.current?.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === "Escape") { setOpen(false); wrap.current?.querySelector("button")?.focus(); } };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", away); document.removeEventListener("keydown", esc); };
  }, [open]);
  return (
    <div className={"lng" + (open ? " open" : "")} ref={wrap}
      onBlur={(e) => { if (!wrap.current?.contains(e.relatedTarget)) setOpen(false); }}>
      <button type="button" className="lng-btn" aria-expanded={open} aria-controls="lngMenu" aria-label={`${label}: ${LANG_NAME[lang]}`}
        onClick={() => setOpen((o) => !o)}>
        {FLAGS[lang]}<span>{lang.toUpperCase()}</span>
        <svg className="lng-chev" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
      </button>
      <ul className="lng-menu" id="lngMenu" hidden={!open}>
        {LOGIN_LANGS.map((l) => (
          <li key={l}>
            <a href={`/login?lang=${l}${dev ? "&for=developer" : ""}${mode === "signup" && !dev ? "&mode=signup" : ""}`} hrefLang={l} lang={l} aria-current={l === lang ? "true" : undefined}
              onClick={() => rememberLang(l)}>{FLAGS[l]}<span>{LANG_NAME[l]}</span></a>
          </li>
        ))}
      </ul>
    </div>
  );
}

// dev: the "I'm developing a plant" path (/login?for=developer): it opens on
// "Create account" and lands on the guided start of a plant, not the dashboard
// Keep this device signed in for 30 days (app/api/auth/keep): the server
// re-sends the session cookies, which Safari then keeps for their full life.
async function keepSignedIn() {
  try {
    const r = await fetch("/api/auth/keep", { method: "POST", credentials: "same-origin" });
    if (r.ok) localStorage.setItem("voltmira_keep_at", String(Date.now()));
  } catch { /* the sign-in itself worked; the renewal tries again in the app */ }
}

export default function LoginForm({ lang, c, error = "", dev = false, start = "signin", leftDemo = false }) {
  // ?mode=signup (the homepage's "Create an account") opens on the second tab
  const [mode, setMode] = useState(dev || start === "signup" ? "signup" : "signin"); // signin | signup
  const dest = dev ? "/portfolios/start" : "/dashboard";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [company, setCompany] = useState("");
  // the phone as stored ("+37369123456"), "" when left empty (it is optional), null when it cannot be a phone
  const [phone, setPhone] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const [sb] = useState(() => supabaseBrowser());
  // letters typed while the page was still loading, or the browser's own autofill, stay in the fields
  const emailRef = useRef(null), passwordRef = useRef(null), companyRef = useRef(null);
  useKeepEarlyTyping(emailRef, setEmail);
  useKeepEarlyTyping(passwordRef, setPassword);
  useKeepEarlyTyping(companyRef, setCompany);
  const M = c.msg;

  // ---- toast ----
  const toastTimer = useRef(null);
  const toast = useCallback((text) => {
    if (!text) return;
    setMsg(text);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setMsg(""), toastMs(text));
  }, []);
  useEffect(() => () => clearTimeout(toastTimer.current), []);

  // Came here from inside the demo: end the demo's session in this browser, so the new account or the real sign-in is not taken back to it
  useEffect(() => {
    if (!leftDemo) return undefined;
    sb.auth.signOut().catch(() => { /* the session may already be gone */ });
    const id = setTimeout(() => toast(M.demo_left), 0);
    return () => clearTimeout(id);
  }, [leftDemo, sb, M, toast]);

  // Back from a Google round trip that didn't complete (/auth/callback sends ?error=auth).
  // (in a callback, after the first paint, so the notice slides in rather than being set during the effect)
  useEffect(() => {
    if (!error || !M[error]) return undefined;
    const id = setTimeout(() => toast(M[error]), 0);
    return () => clearTimeout(id);
  }, [error, M, toast]);

  // The root layout renders <html lang="en">; screen readers should hear this page's language.
  useEffect(() => { document.documentElement.lang = lang; }, [lang]);
  // Arriving from the Russian or Romanian homepage (?lang=ru) counts as a
  // choice: remember it, so a Google sign-up, which skips the form, still
  // creates the workspace in that language (lib/session.js reads the cookie).
  useEffect(() => {
    try { if (new URLSearchParams(location.search).get("lang")) rememberLang(lang); } catch {}
  }, [lang]);

  // ---- theme ---- (the root layout's no-flash script already stamped data-theme)
  function toggleTheme() {
    const next = document.documentElement.getAttribute("data-theme") === "dark" ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    try { localStorage.setItem("voltmira_theme", next); } catch {}
    // the robot check draws its colours once: drawn again in the new theme, so a light box never sits on a dark page
    // (the person ticks it again; a token from the old box is dropped, never sent)
    if (TURNSTILE_SITE_KEY && window.turnstile && tsWidget.current !== null) {
      try { window.turnstile.remove(tsWidget.current); } catch {}
      tsWidget.current = null;
      tsToken.current = "";
      tsDraw.current();
    }
  }

  // ---- Turnstile widget ----
  const tsRef = useRef(null);          // container div
  const tsWidget = useRef(null);       // widget id for reset()
  const tsToken = useRef("");          // latest token
  const tsDraw = useRef(() => {});     // draws the widget in the page's current theme

  useEffect(() => {
    if (!TURNSTILE_SITE_KEY) return;
    tsDraw.current = render;
    function render() {
      if (!tsRef.current || tsWidget.current !== null || !window.turnstile) return;
      tsWidget.current = window.turnstile.render(tsRef.current, {
        sitekey: TURNSTILE_SITE_KEY,
        callback: (token) => { tsToken.current = token; },
        "expired-callback": () => { tsToken.current = ""; },
        "error-callback": () => { tsToken.current = ""; },
        appearance: "always",
        theme: document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light",
        language: lang,
      });
    }
    if (window.turnstile) { render(); return; }
    const s = document.createElement("script");
    s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    s.async = true;
    s.onload = render;
    document.head.appendChild(s);
    return () => { tsWidget.current = null; };
  }, [lang]);

  function resetCaptcha() {
    tsToken.current = "";
    if (TURNSTILE_SITE_KEY && window.turnstile && tsWidget.current !== null) {
      try { window.turnstile.reset(tsWidget.current); } catch {}
    }
  }

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    setMsg("");

    if (TURNSTILE_SITE_KEY && !tsToken.current) return toast(M.captcha);
    const captchaToken = tsToken.current || undefined;
    setBusy(true);

    try {
      if (mode === "signup") {
        // optional: left empty it is simply not sent; typed, it must be a phone (components/PhoneField.jsx)
        if (phone === null) return toast(M.phone);
        const { error } = await sb.auth.signUp({
          email, password, options: { captchaToken, ...(phone ? { data: { phone } } : {}) },
        });
        if (error) { resetCaptcha(); return toast(M.signup); }
        // The workspace starts in the language this page is in.
        const { error: e2 } = await bootstrapWorkspace(sb, { company, lang });
        if (e2) return toast(M.setup);
        // the number also goes on the profile (offers print the installer's phone); a failure never stops sign-up
        if (phone) try { const { data: { user: me } } = await sb.auth.getUser(); if (me) await sb.from("profiles").update({ phone }).eq("id", me.id); } catch { /* the sign-up log has it */ }
        await keepSignedIn();
        location.href = dest;
      } else {
        const { error } = await sb.auth.signInWithPassword({
          email, password, options: { captchaToken },
        });
        if (error) { resetCaptcha(); return toast(M.signin); }
        await keepSignedIn();
        location.href = dest;
      }
    } finally {
      setBusy(false);
    }
  }

  async function forgotPassword() {
    if (busy) return;
    const addr = (email || "").trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(addr)) return toast(M.reset_need_email);
    // Supabase enforces the CAPTCHA on password recovery too (not just sign-in),
    // so once Turnstile is enabled the reset request must carry a token or it
    // silently fails with "captcha protection: request disallowed".
    if (TURNSTILE_SITE_KEY && !tsToken.current) return toast(M.captcha);
    setBusy(true);
    try {
      // We mint and send the reset email ourselves via /api/forgot-password so
      // it's branded and comes from "VoltMira Support" instead of Supabase's
      // bare default template. The server uses an admin recovery link, which
      // /reset-password adopts on any device.
      await fetch("/api/forgot-password", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: addr, token: tsToken.current || undefined }),
      });
    } catch { /* ignore: same message either way */ } finally {
      resetCaptcha();   // Turnstile tokens are single-use
      setBusy(false);
      // Always the same message: a different reply for unknown emails would
      // let anyone probe which addresses have accounts.
      toast(M.reset_sent);
    }
  }

  async function google() {
    // Land on /auth/callback so the PKCE code is exchanged for a session before
    // hitting /dashboard (otherwise the OAuth round trip bounces to /login).
    await sb.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: `${location.origin}/auth/callback?next=${dest}` },
    });
  }

  function switchMode(next) {
    if (next === mode) return;
    setMsg("");
    setMode(next);
  }

  // cosmetic only: 0-3 password strength, drawn in the three scenario colours
  const pwScore = !password ? 0
    : (password.length >= 8 ? 1 : 0)
    + (password.length >= 12 ? 1 : 0)
    + (/[A-Z]/.test(password) && /[0-9]/.test(password) ? 1 : 0);

  const isUp = mode === "signup";

  return (
    <>
      <section className="fp">
        <div className="fp-bar">
          <a className="fp-logo" href={SITE_PATH[lang]} aria-label={c.back}>
            <svg width="32" height="32" viewBox="0 0 34 34" fill="none" aria-hidden="true">
              <rect width="34" height="34" rx="8" fill="#142A21" />
              <path d="M8 25 L14 12" stroke="#C4543B" strokeWidth="2.6" strokeLinecap="round" />
              <path d="M14.5 25 L20.5 9" stroke="#E89B2D" strokeWidth="2.6" strokeLinecap="round" />
              <path d="M21 25 L27 6.5" stroke="#3FAE6A" strokeWidth="2.6" strokeLinecap="round" />
              <circle cx="20.5" cy="9" r="2.1" fill="#E89B2D" />
            </svg>
            <span><b>Volt</b><i>Mira</i></span>
            <span className="fp-sub">Studio</span>
          </a>
          <div className="fp-bar-r">
            <a className="fp-back" href={SITE_PATH[lang]}>{c.back}</a>
            <LangMenu lang={lang} label={c.lang} dev={dev} mode={mode} />
            <button className="icon-btn" type="button" onClick={toggleTheme} aria-label={c.theme} title={c.theme}>
              <svg className="ic-moon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401" />
              </svg>
              <svg className="ic-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="12" r="4" /><path d="M12 2v2" /><path d="M12 20v2" /><path d="m4.93 4.93 1.41 1.41" /><path d="m17.66 17.66 1.41 1.41" /><path d="M2 12h2" /><path d="M20 12h2" /><path d="m6.34 17.66-1.41 1.41" /><path d="m19.07 4.93-1.41 1.41" />
              </svg>
            </button>
          </div>
        </div>

        <div className="fp-main">
          <form className="form" onSubmit={submit}>
            {/* the product's name is on the photograph now; the heading and its line are drawn anew (and rise in) when the tab changes */}
            <div className="form-head" key={mode}>
              <h2 className="form-h">{isUp ? (dev ? c.dev_h : c.signup_h) : c.signin_h}</h2>
              <p className="form-sub">{isUp ? (dev ? c.dev_sub : c.signup_sub) : c.signin_sub}</p>
            </div>

            <div className={`seg ${isUp ? "up" : ""}`} role="tablist" aria-label={c.tabs_label}>
              <span className="seg-thumb" aria-hidden="true" />
              <button type="button" role="tab" aria-selected={!isUp} onClick={() => switchMode("signin")}>{c.tab_in}</button>
              <button type="button" role="tab" aria-selected={isUp} onClick={() => switchMode("signup")}>{c.tab_up}</button>
            </div>

            <div className={`company-slot ${isUp ? "open" : ""}`} aria-hidden={!isUp}>
              <div>
                <div className="field">
                  <label htmlFor="company">{c.company}</label>
                  <input ref={companyRef} id="company" placeholder={c.company_ph} value={company} autoComplete="organization"
                         onChange={e => setCompany(e.target.value)}
                         required={isUp} disabled={!isUp} tabIndex={isUp ? 0 : -1} />
                </div>
                <PhoneField lang={lang} label={c.phone} placeholder={c.phone_ph} onChange={setPhone}
                            disabled={!isUp} tabIndex={isUp ? 0 : -1} />
              </div>
            </div>

            <div className="field">
              <label htmlFor="email">{c.email}</label>
              <input ref={emailRef} id="email" type="email" placeholder={c.email_ph} value={email}
                     onChange={e => setEmail(e.target.value)} required autoComplete="email" inputMode="email" />
            </div>

            <div className="field">
              <label htmlFor="password">{c.password}</label>
              <div className="pw-wrap">
                {/* autoComplete follows the mode so password managers offer to save a
                    new credential on signup instead of autofilling the old one. */}
                <input ref={passwordRef} id="password" type={showPw ? "text" : "password"} placeholder="••••••••"
                       value={password} onChange={e => setPassword(e.target.value)} required minLength={8}
                       autoComplete={isUp ? "new-password" : "current-password"} />
                <button type="button" className="pw-toggle" onClick={() => setShowPw(v => !v)}
                        aria-label={showPw ? c.hide_label : c.show_label} aria-pressed={showPw}>
                  {showPw ? c.hide : c.show}
                </button>
              </div>
              {isUp && password && (
                <div className={`strength s${pwScore}`} aria-hidden="true"><i /><i /><i /></div>
              )}
              {!isUp && (
                <div className="pw-row">
                  <button type="button" className="link-btn" onClick={forgotPassword} disabled={busy}>{c.forgot}</button>
                </div>
              )}
            </div>

            {TURNSTILE_SITE_KEY && (
              <div ref={tsRef} style={{ marginBottom: 12, minHeight: 65 }} />
            )}

            <button className="btn btn-amber" type="submit" disabled={busy}>
              {busy ? c.busy : isUp ? c.submit_up : c.submit_in}
            </button>

            <div className="or-row">{c.or}</div>

            <button type="button" className="btn btn-line" onClick={google}>
              <svg viewBox="0 0 48 48" aria-hidden="true">
                <path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3c-1.6 4.7-6.1 8-11.3 8-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 13 4 4 13 4 24s9 20 20 20 20-9 20-20c0-1.3-.1-2.6-.4-3.9z"/>
                <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/>
                <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-7.9l-6.5 5C9.5 39.6 16.2 44 24 44z"/>
                <path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C41 35.4 44 30.2 44 24c0-1.3-.1-2.6-.4-3.9z"/>
              </svg>
              {c.google}
            </button>

            <p className="fine" dangerouslySetInnerHTML={{ __html: c.fine }} />
            {/* the other ways in, so nobody is stuck on the wrong door: a homeowner's account is My VoltMira, and the demo needs no account */}
            {!dev && (
              <div className="alt">
                <p>{c.alt_home} <a href={`/my/login?lang=${lang}`}>{c.alt_home_a}</a></p>
                <p>{c.alt_demo} <a href="/demo">{c.alt_demo_a}</a></p>
              </div>
            )}
          </form>
          <a className="fp-back-m" href={SITE_PATH[lang]}>{c.back}</a>
        </div>
      </section>

      {/* Announced as well as shown: the toast is the only place auth errors surface. */}
      <div className={`toast ${msg ? "show" : ""}`} role="alert" aria-live="assertive">{msg}</div>
    </>
  );
}
