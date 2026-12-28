"use client";
// app/my/_components/AnalysisMeta.jsx: the two things a person may change about a saved analysis, its name and which of their properties it
// belongs to, and the one thing they may do to it, delete it. The result itself cannot be changed: the database does not allow it.
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import ConfirmDialog from "./ConfirmDialog.jsx";
import { api, errorKey } from "./api.js";
import useHydrated, { useKeepEarlyTyping } from "./useHydrated.js";

export default function AnalysisMeta({ copy: c, id, title, titlePlaceholder, propertyId, properties }) {
  const router = useRouter();
  const [name, setName] = useState(title || "");
  const [prop, setProp] = useState(propertyId || "");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState({ text: "", ok: false });
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState("");
  const ready = useHydrated();   // inert until the page is interactive (a native submit would put the name in the address)
  const nameRef = useRef(null);
  useKeepEarlyTyping(nameRef, setName);   // a name typed while the page loaded stays

  async function save(e) {
    e.preventDefault();
    if (busy) return;
    setBusy(true); setMsg({ text: "", ok: false });
    const r = await api("PATCH", `/api/my/analyses/${id}`, { title: name.trim() === "" ? null : name.trim(), propertyId: prop === "" ? null : prop });
    setBusy(false);
    if (r.ok) { setMsg({ text: c.ad_renamed, ok: true }); router.refresh(); return; }
    setMsg({ text: r.status === 400 ? c.fe_invalid : c[errorKey(r)], ok: false });
  }
  async function remove() {
    setBusy(true); setErr("");
    const r = await api("DELETE", `/api/my/analyses/${id}`);
    if (r.ok) { router.push("/my/analyses"); router.refresh(); return; }
    setBusy(false);
    setErr(c[errorKey(r)]);
  }

  return (
    <>
      <form className="ad-edit no-print" onSubmit={save} noValidate>
        <label className="field">
          <span>{c.ad_title_l}</span>
          <input ref={nameRef} className="inp" name="title" value={name} onChange={(e) => setName(e.target.value)} placeholder={titlePlaceholder} maxLength={120} />
        </label>
        <label className="field">
          <span>{c.ad_property_l}</span>
          <select className="inp sel" name="propertyId" value={prop} onChange={(e) => setProp(e.target.value)}>
            <option value="">{c.an_no_property}</option>
            {properties.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </label>
        <button className="btn btn-green" type="submit" disabled={busy || !ready}>{busy ? c.working : c.save}</button>
        <p className={`msg${msg.ok ? " msg-ok" : ""}`} role="status" style={{ gridColumn: "1 / -1" }}>{msg.text}</p>
      </form>
      <div className="ad-bar no-print">
        <button type="button" className="btn btn-danger btn-sm" onClick={() => { setOpen(true); setErr(""); }}>{c.delete}</button>
      </div>
      <ConfirmDialog open={open} title={c.ad_del_h} body={c.ad_del_p} confirmLabel={c.delete} cancelLabel={c.cancel} busy={busy} error={err} onConfirm={remove} onCancel={() => setOpen(false)} />
    </>
  );
}
