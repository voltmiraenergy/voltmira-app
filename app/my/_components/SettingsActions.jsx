"use client";
// app/my/_components/SettingsActions.jsx: the controls of the settings page that need the browser: the language, and the two ways to delete.
//   delete my saved data   empties properties, analyses and reports; the sign-in and language stay. One confirmation.
//   delete my account      removes the sign-in and everything under it. The person types their own e-mail address to confirm.
// Both are authorized on the server for the signed-in person alone (lib/my/api.js); the database function only ever acts on auth.uid().
import { useState } from "react";
import { useRouter } from "next/navigation";
import ConfirmDialog from "./ConfirmDialog.jsx";
import { api, errorKey } from "./api.js";

export function LangSetting({ copy: c, lang }) {
  const router = useRouter();
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  async function change(e) {
    const next = e.target.value;
    setBusy(true); setMsg("");
    const r = await api("PATCH", "/api/my/settings", { lang: next });
    setBusy(false);
    if (r.ok) { setMsg(c.st_lang_saved); router.refresh(); } else setMsg(c[errorKey(r)]);
  }
  return (
    <div className="field field-s">
      <label htmlFor="st-lang">{c.st_lang}</label>
      <select className="inp sel" id="st-lang" defaultValue={lang} onChange={change} disabled={busy}>
        <option value="ro">Română</option>
        <option value="en">English</option>
        <option value="ru">Русский</option>
      </select>
      <p className="msg msg-ok" role="status">{msg}</p>
    </div>
  );
}

export function DeleteData({ copy: c }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [done, setDone] = useState(false);
  async function go() {
    setBusy(true); setErr("");
    const r = await api("POST", "/api/my/account/delete-data", { confirm: true });
    setBusy(false);
    if (r.ok) { setOpen(false); setDone(true); router.refresh(); return; }
    setErr(c[errorKey(r)]);
  }
  return (
    <div className="stack">
      <h3 className="h3">{c.st_del_data_h}</h3>
      <p className="muted">{c.st_del_data_p}</p>
      <div className="row"><button type="button" className="btn btn-danger" onClick={() => { setOpen(true); setErr(""); }}>{c.st_del_data_btn}</button></div>
      <p className="msg msg-ok" role="status">{done ? c.st_del_data_done : ""}</p>
      <ConfirmDialog open={open} title={c.st_del_data_h} body={c.st_del_data_p} confirmLabel={c.st_del_data_confirm} cancelLabel={c.cancel} busy={busy} error={err} onConfirm={go} onCancel={() => setOpen(false)} />
    </div>
  );
}

export function DeleteAccount({ copy: c, email }) {
  const [typed, setTyped] = useState("");
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const matches = typed.trim().toLowerCase() === String(email).toLowerCase() && typed.trim() !== "";
  async function go() {
    setBusy(true); setErr("");
    const r = await api("POST", "/api/my/account/delete", { email: typed.trim() });
    // a full page load on purpose: nothing of the deleted account may stay in the router's cache
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    if (r.ok) { window.location.assign("/my/login"); return; }
    setBusy(false);
    setErr(r.status === 400 ? c.st_del_acc_bad : c[errorKey(r)]);
  }
  return (
    <div className="stack">
      <h3 className="h3">{c.st_del_acc_h}</h3>
      <p className="muted">{c.st_del_acc_p}</p>
      <label className="field field-m">
        <span>{c.st_del_acc_l}</span>
        <input className="inp" type="email" autoComplete="off" spellCheck="false" value={typed} onChange={(e) => setTyped(e.target.value)} />
      </label>
      <div className="row"><button type="button" className="btn btn-danger" disabled={!matches} onClick={() => { setOpen(true); setErr(""); }}>{c.st_del_acc_btn}</button></div>
      <ConfirmDialog open={open} title={c.st_del_acc_h} body={c.st_del_acc_p} confirmLabel={c.st_del_acc_btn} cancelLabel={c.cancel} busy={busy} error={err} onConfirm={go} onCancel={() => setOpen(false)} />
    </div>
  );
}
