"use client";
// app/my/_components/PasswordForm.jsx: the one field of /my/password. The password can be shown while it is typed, gets the same strength
// advice as on "Cont nou" (lib/my/passwordStrength.js), and is saved with one green button (/api/my/auth/password). After saving, the person
// goes on: to the workspace after the e-mailed link, back to the settings otherwise.
import { useRef, useState } from "react";
import { api, errorKey } from "./api.js";
import useHydrated, { useKeepEarlyTyping } from "./useHydrated.js";
import PwStrength from "./PwStrength.jsx";
import { PASSWORD_MIN, PASSWORD_MAX_BYTES, passwordLength, passwordBytes, passwordScore } from "../../../lib/my/passwordStrength.js";

export default function PasswordForm({ copy: c, done, back = null }) {
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  const [ok, setOk] = useState(false);
  const ref = useRef(null);
  const ready = useHydrated();
  // typed (or filled in by a password manager) while the page was still loading: kept, not wiped by the first redraw
  useKeepEarlyTyping(ref, setPassword);

  function fail(text) { setMsg(text); if (ref.current) ref.current.focus(); }

  async function save(e) {
    e.preventDefault();
    if (busy) return;
    setMsg("");
    if (passwordLength(password) < PASSWORD_MIN) return fail(c.login_pw_s0);
    if (passwordBytes(password) > PASSWORD_MAX_BYTES) return fail(c.pw_err_long);
    setBusy(true);
    const r = await api("POST", "/api/my/auth/password", { password });
    const err = r.body && r.body.error;
    if (r.ok) { setOk(true); setMsg(c.pw_saved); window.location.assign(done); return; }
    setBusy(false);
    if (err === "same_password") return fail(c.pw_err_same);
    if (err === "weak_password") return fail(c.pw_err_weak);
    if (err === "bad_password") return fail(c.login_pw_s0);
    if (err === "reauth") return fail(c.pw_err_reauth);
    return fail(c[errorKey(r)]);
  }

  const score = passwordScore(password);
  return (
    <form className="stack pw-form" onSubmit={save} noValidate>
      <div className="field">
        <label htmlFor="pw-new">{c.pw_l}</label>
        <div className="pw-in">
          <input ref={ref} id="pw-new" className="inp" type={show ? "text" : "password"} name="new-password" autoComplete="new-password" autoCapitalize="none" autoCorrect="off" spellCheck="false"
            minLength={PASSWORD_MIN} value={password} onChange={(e) => { setPassword(e.target.value); if (msg && !ok) setMsg(""); }} placeholder={c.login_pw_ph}
            aria-invalid={msg && !ok ? "true" : "false"} aria-describedby="pw-str pw-msg" required />
          <button className="pw-t" type="button" onClick={() => setShow((v) => !v)} aria-label={show ? c.login_pw_hide_l : c.login_pw_show_l} aria-pressed={show} aria-controls="pw-new">{show ? c.login_pw_hide : c.login_pw_show}</button>
        </div>
        <PwStrength id="pw-str" password={password} score={score} c={c} />
      </div>
      <p className={"msg" + (ok ? " msg-ok" : "")} id="pw-msg" role={ok ? "status" : "alert"}>{msg}</p>
      <div className="row-actions">
        <button className="btn btn-green" type="submit" disabled={busy || !ready}>{busy ? c.working : c.pw_save}</button>
        {back ? <a className="btn btn-ghost" href={back}>{c.pw_back}</a> : null}
      </div>
    </form>
  );
}
