"use client";
// app/my/_components/PropertyActions.jsx: deleting a property, after a confirmation that says what happens to the analyses made for it: they stay,
// unlinked, unless the person ticks the box to delete them too.
import { useState } from "react";
import { useRouter } from "next/navigation";
import ConfirmDialog from "./ConfirmDialog.jsx";
import { api, errorKey } from "./api.js";

export default function PropertyActions({ copy: c, id, analysesCount }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [also, setAlso] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");

  async function remove() {
    setBusy(true); setErr("");
    const r = await api("DELETE", `/api/my/properties/${id}${also ? "?analyses=1" : ""}`);
    if (r.ok) { router.push("/my/properties"); router.refresh(); return; }
    setBusy(false);
    setErr(c[errorKey(r)]);
  }
  return (
    <>
      <button type="button" className="btn btn-danger" onClick={() => { setOpen(true); setErr(""); }}>{c.delete}</button>
      <ConfirmDialog open={open} title={c.pd_del_h} body={c.pd_del_p} confirmLabel={c.delete} cancelLabel={c.cancel} busy={busy} error={err} onConfirm={remove} onCancel={() => setOpen(false)}>
        {analysesCount > 0 ? <label className="chk"><input type="checkbox" checked={also} onChange={(e) => setAlso(e.target.checked)} /><span>{c.pd_del_also}</span></label> : null}
      </ConfirmDialog>
    </>
  );
}
