"use client";
// app/my/_components/HomeFile.jsx: 5c. The home energy file: each piece of equipment with its serial number, install date, warranty, next
// service and installer, typed by the person or taken from the checked offer's equipment lines. Only what is typed is kept, never a document.
// What is coming up (a warranty ending, a service due) shows on the entry and on the dashboard (lib/my/home.js reminders).
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ITEM_KINDS, reminders, reminderKey } from "../../../lib/my/home.js";
import { fmtNum, fmtDay } from "../../../lib/my/views.js";
import { api, errorKey } from "./api.js";
import ConfirmDialog from "./ConfirmDialog.jsx";
import useHydrated from "./useHydrated.js";
import { fill, useHomeCall } from "./homeCommon.js";

const FIELDS = [
  ["maker", "hf_maker", 80], ["model", "hf_model", 120], ["serial", "hf_serial", 120], ["qty", "hf_qty", null],
  ["installedOn", "hf_installed", "date"], ["warrantyUntil", "hf_warranty", "date"], ["nextService", "hf_service", "date"],
  ["installer", "hf_installer", 120], ["installerContact", "hf_contact", 160],
];
const COL = { installerContact: "installer_contact", installedOn: "installed_on", warrantyUntil: "warranty_until", nextService: "next_service" };
const day = (v) => (v ? String(v).slice(0, 10) : "");

/** The words for a reminder (lib/my/home.js reminders). */
const reminderText = (r, c, lang) => fill(c[reminderKey(r)], { date: fmtDay(r.date, lang) });

function ItemForm({ c, item, busy, ready, fieldError, errors, onSubmit, onCancel, idp }) {
  const v = (k) => (item ? (k === "qty" ? (item.qty == null ? "" : String(item.qty)) : FIELDS.find((f) => f[0] === k)[2] === "date" ? day(item[COL[k] || k]) : item[COL[k] || k] || "") : "");
  return (
    <form className="home-item-form" onSubmit={onSubmit} noValidate>
      <div className="form-grid">
        <label className="field">
          <span>{c.hf_kind}</span>
          <select className="inp sel" name="kind" id={`${idp}-kind`} defaultValue={item ? item.kind : "panels"}>
            {ITEM_KINDS.map((k) => <option key={k} value={k}>{c["hf_kind_" + k]}</option>)}
          </select>
        </label>
        {FIELDS.map(([k, label, kind]) => (
          <label className="field" key={k}>
            <span>{c[label]}</span>
            <input className="inp" name={k} id={`${idp}-${k}`} type={kind === "date" ? "date" : "text"} inputMode={k === "qty" ? "numeric" : undefined} maxLength={typeof kind === "number" ? kind : undefined} defaultValue={v(k)} aria-invalid={errors[k] ? "true" : "false"} aria-describedby={`${idp}-${k}-e`} />
            <span className="ferr" id={`${idp}-${k}-e`}>{fieldError(k)}</span>
          </label>
        ))}
        <label className="field wide">
          <span>{c.hf_note}</span>
          <textarea className="inp home-ta" name="note" id={`${idp}-note`} maxLength={500} rows={2} defaultValue={item ? item.note || "" : ""} aria-invalid={errors.note ? "true" : "false"} aria-describedby={`${idp}-note-e`} />
          <span className="ferr" id={`${idp}-note-e`}>{fieldError("note")}</span>
        </label>
      </div>
      <div className="form-bar">
        <button className="btn btn-green" type="submit" disabled={!ready || busy}>{busy ? c.working : c.save}</button>
        <button className="btn btn-ghost" type="button" onClick={onCancel} disabled={busy}>{c.cancel}</button>
      </div>
    </form>
  );
}

const bodyOf = (form) => {
  const f = new FormData(form);
  const out = { kind: String(f.get("kind") || "") };
  for (const [k] of FIELDS) out[k] = String(f.get(k) || "").trim();
  out.note = String(f.get("note") || "").trim();
  return out;
};

export default function HomeFile({ copy: c, lang, propertyId, items, offerItems, today }) {
  const ready = useHydrated();
  const router = useRouter();
  const { busy, msg, setMsg, run, fieldError, errors } = useHomeCall(c);
  const [editing, setEditing] = useState(null);   // an item id, "new", or null
  const [del, setDel] = useState(null);
  const [taking, setTaking] = useState(false);
  const due = new Map();
  for (const r of reminders(items, today)) { if (!due.has(r.itemId)) due.set(r.itemId, []); due.get(r.itemId).push(r); }
  // the offer's lines not in the file yet (same kind, maker and model)
  const have = new Set(items.map((i) => `${i.kind}|${(i.maker || "").toLowerCase()}|${(i.model || "").toLowerCase()}`));
  const toTake = (offerItems || []).filter((o) => !have.has(`${o.kind}|${(o.maker || "").toLowerCase()}|${(o.model || "").toLowerCase()}`));

  async function save(e, item) {
    e.preventDefault();
    const r = item
      ? await run("PATCH", `/api/my/items/${item.id}`, bodyOf(e.currentTarget), c.saved_ok)
      : await run("POST", `/api/my/properties/${propertyId}/items`, bodyOf(e.currentTarget), c.saved_ok);
    if (r && r.ok) setEditing(null);
  }
  async function takeFromOffer() {
    if (taking || busy) return;
    setTaking(true); setMsg({ text: "", ok: false });
    for (const o of toTake) {
      const r = await api("POST", `/api/my/properties/${propertyId}/items`, { kind: o.kind, maker: o.maker || "", model: o.model || "", qty: o.qty == null ? "" : String(o.qty) });
      if (!r.ok) { setTaking(false); setMsg({ text: c[errorKey(r)] || c.err_generic, ok: false }); router.refresh(); return; }
    }
    setTaking(false);
    setMsg({ text: c.hf_from_offer_done, ok: true });
    router.refresh();
  }

  return (
    <section className="card stack home-sec" aria-labelledby="hf-h">
      <h2 className="h3" id="hf-h">{c.hf_h}</h2>
      <p className="muted home-lead">{c.hf_lead}</p>

      {items.length ? (
        <ul className="home-items">
          {items.map((it) => (
            <li key={it.id} className="home-item">
              {editing === it.id ? (
                <ItemForm c={c} item={it} busy={busy} ready={ready} fieldError={fieldError} errors={errors} idp={`hf-${it.id.slice(0, 8)}`} onSubmit={(e) => save(e, it)} onCancel={() => setEditing(null)} />
              ) : (
                <>
                  <div className="home-item-h">
                    <span className="chip">{c["hf_kind_" + it.kind]}</span>
                    <span className="home-item-t">{[it.maker, it.model].filter(Boolean).join(" ") || c["hf_kind_" + it.kind]}{it.qty ? ` × ${fmtNum(it.qty, lang, 0)}` : ""}</span>
                    <span className="row-end row">
                      <button type="button" className="btn btn-ghost btn-sm" disabled={!ready || busy} onClick={() => setEditing(it.id)}>{c.edit}</button>
                      <button type="button" className="btn btn-ghost btn-sm" disabled={!ready || busy} onClick={() => setDel(it)}>{c.delete}</button>
                    </span>
                  </div>
                  {due.has(it.id) ? (
                    <ul className="home-due">{due.get(it.id).map((r) => <li key={r.what} className={r.days < 0 ? "is-past" : ""}>{reminderText(r, c, lang)}</li>)}</ul>
                  ) : null}
                  <dl className="facts home-facts">
                    {[["hf_serial", it.serial], ["hf_installed", it.installed_on && fmtDay(it.installed_on, lang)], ["hf_warranty", it.warranty_until && fmtDay(it.warranty_until, lang)], ["hf_service", it.next_service && fmtDay(it.next_service, lang)], ["hf_installer", it.installer], ["hf_contact", it.installer_contact], ["hf_note", it.note]]
                      .filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{c[k]}</dt><dd>{v}</dd></div>)}
                  </dl>
                </>
              )}
            </li>
          ))}
        </ul>
      ) : <p className="muted">{c.hf_none}</p>}

      {editing === "new" ? (
        <ItemForm c={c} item={null} busy={busy} ready={ready} fieldError={fieldError} errors={errors} idp="hf-new" onSubmit={(e) => save(e, null)} onCancel={() => setEditing(null)} />
      ) : (
        <div className="row">
          <button type="button" className="btn btn-ghost" disabled={!ready || busy || taking} onClick={() => setEditing("new")}>{c.hf_add}</button>
          {toTake.length ? <button type="button" className="btn btn-ghost" disabled={!ready || busy || taking} onClick={takeFromOffer}>{taking ? c.working : c.hf_from_offer}</button> : null}
        </div>
      )}
      <p className={`msg${msg.ok ? " msg-ok" : ""}`} role="status">{msg.text}</p>
      <p className="fine">{c.hf_no_mail}</p>

      <ConfirmDialog
        open={!!del} title={c.hf_del_q} body={del ? [c["hf_kind_" + del.kind], del.maker, del.model].filter(Boolean).join(", ") : ""} confirmLabel={c.delete} cancelLabel={c.cancel} busy={busy}
        onCancel={() => setDel(null)}
        onConfirm={async () => { const r = await run("DELETE", `/api/my/items/${del.id}`, undefined, c.deleted_ok); if (r) setDel(null); }}
      />
    </section>
  );
}
