"use client";
// components/NewOfferHost.jsx: "New offer" as a short window (2026-12-26, the user's choice): name, phone, address and
// the monthly bill, what a client says on the phone. It saves the contact and opens an offer already sized from the bill
// (lib/actions.js startOffer). "Start empty" keeps the old way. Under the form, the firm's saved templates: one press starts
// the offer with that system, for the client typed above when there is one. Mounted once in app/(app)/layout.jsx; any button
// opens it with openNewOffer(). With no signal the offer starts as a draft on the device, as before (lib/offlineDrafts.js).
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import AppPortal from "./AppPortal.jsx";
import AddressField from "./AddressField.jsx";
import { startOffer, createProject, createProjectFromTemplate, deleteQuoteTemplate } from "../lib/actions.js";
import { isNetworkError } from "../lib/offline.js";
import { startDraft } from "../lib/offlineDrafts.js";
import { nt, billUnit } from "../lib/newOfferText.js";
import { ct } from "../lib/changeText.js";
import { t } from "../lib/i18n.js";
import "./newOffer.css";

const EVENT = "vm:new-offer";
export const openNewOffer = () => window.dispatchEvent(new CustomEvent(EVENT));

const EMPTY = { name: "", phone: "", address: "", lat: null, lon: null, monthly_bill: "" };

/** A draft on the device, for a place with no signal; a full load, so the offline worker answers with its saved copy. */
export function offlineDraftGo(lang) {
  const id = startDraft(lang);
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign(`/projects/draft?id=${id}`);
}

const X = <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>;

/** The question about a template is longer than its row: it comes above the buttons at the bottom, once. */
const inSight = (el) => el?.scrollIntoView({ block: "nearest" });

/** @param {{ lang: string, market?: string, templates?: { id: string, name: string, sys: string }[] }} p  templates: the firm's saved ones */
export default function NewOfferHost({ lang, market = "MD", templates = [] }) {
  const N = (k, v) => nt(k, lang, v);
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState(EMPTY);
  const [busy, setBusy] = useState(null);   // "create" | "blank" | "drop" | the id of the template pressed
  const [drop, setDrop] = useState("");     // the template whose deletion waits for a yes
  const [gone, setGone] = useState([]);     // deleted just now, until the page brings the shorter list
  const [err, setErr] = useState(null);     // "name" | "contact" | "offer"
  const [lead, setLead] = useState("");     // the contact that was saved although the offer was not made
  const nameRef = useRef(null);
  const back = useRef(null);
  const box = useRef(null);

  useEffect(() => {
    const ask = () => {
      if (navigator.onLine === false) { offlineDraftGo(lang); return; }
      back.current = document.activeElement;
      setF(EMPTY); setErr(null); setBusy(null); setDrop(""); setOpen(true);
    };
    window.addEventListener(EVENT, ask);
    return () => window.removeEventListener(EVENT, ask);
  }, [lang]);

  const close = () => { setOpen(false); back.current?.focus?.(); };
  useEffect(() => {
    if (!open) return;
    const id = setTimeout(() => nameRef.current?.focus(), 30);
    const onKey = (e) => {
      if (e.key === "Escape") { setOpen(false); back.current?.focus?.(); return; }
      if (e.key !== "Tab" || !box.current) return;
      const all = [...box.current.querySelectorAll("button, input, a[href]")].filter((el) => !el.disabled && el.offsetParent);
      const first = all[0], last = all[all.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last?.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus(); }
    };
    window.addEventListener("keydown", onKey);
    return () => { clearTimeout(id); window.removeEventListener("keydown", onKey); };
  }, [open]);

  const set = (patch) => { setErr(null); setF((cur) => ({ ...cur, ...patch })); };

  /** The offer for the client typed in, sized from the bill or with a template's system. */
  async function create(template = "") {
    if (busy) return;
    if (!f.name.trim()) { setErr("name"); nameRef.current?.focus(); return; }
    setBusy(template || "create"); setErr(null);
    try {
      const r = await startOffer({ ...f, template });
      if (!r?.id) { setErr(r?.error || "contact"); setLead(r?.lead || ""); setBusy(null); return; }
      setOpen(false);
      // the first thing left to look at: the consumption when no bill was given, else the system sized from it
      router.push(`/projects/${r.id}#${String(f.monthly_bill).trim() ? "sistem" : "consum"}`);
    } catch { setErr("contact"); setBusy(null); }
  }
  /** With no client: empty, or with a template's system. What was typed without a name is not dropped: the name is asked for. */
  async function blank(template = "") {
    if (busy) return;
    if (template && Object.values(f).some((v) => String(v ?? "").trim())) { create(template); return; }
    setBusy(template || "blank"); setErr(null);
    try {
      const id = await (template ? createProjectFromTemplate(template) : createProject());
      setOpen(false);
      router.push(`/projects/${id}`);
    } catch (e) {
      if (isNetworkError(e)) { offlineDraftGo(lang); return; }
      setErr("contact"); setBusy(null);
    }
  }

  /** The question about a template is over: the keyboard goes back into the list, not into a field (a phone would open its own). */
  const answered = (sel) => { setDrop(""); requestAnimationFrame(() => requestAnimationFrame(() => (box.current?.querySelector(sel) || box.current?.querySelector(".no-foot .btn"))?.focus())); };
  async function remove(id) {
    if (busy) return;
    setBusy("drop"); setErr(null);
    try { await deleteQuoteTemplate(id); setGone((g) => [...g, id]); setBusy(null); answered(".no-t"); router.refresh(); } catch { setErr("contact"); setBusy(null); }
  }

  if (!open) return null;
  const saved = templates.filter((x) => !gone.includes(x.id));
  return (
    <AppPortal>
      <div className="overlay" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget && !busy) close(); }}>
        <form ref={box} className="modal no-win" role="dialog" aria-modal="true" aria-labelledby="no-h" onSubmit={(e) => { e.preventDefault(); create(); }} noValidate>
          <header className="no-head">
            <div><h3 id="no-h">{N("h")}</h3><p>{N("p")}</p></div>
            <button type="button" className="no-x" aria-label={N("close")} onClick={close}>{X}</button>
          </header>
          <div className="no-body">
            <div className="no-two">
              <div className="no-f"><label htmlFor="no-name">{N("name")}</label>
                <input id="no-name" ref={nameRef} className="input" value={f.name} maxLength={120} autoComplete="off" required
                  aria-invalid={err === "name"} aria-describedby={err === "name" ? "no-err" : undefined} onChange={(e) => set({ name: e.target.value })} /></div>
              <div className="no-f"><label htmlFor="no-phone">{N("phone")}</label>
                <input id="no-phone" className="input" type="tel" inputMode="tel" value={f.phone} maxLength={40} autoComplete="off"
                  onChange={(e) => set({ phone: e.target.value })} /></div>
            </div>
            <div className="no-f" role="group" aria-label={N("address")}><label>{N("address")}</label>
              <AddressField lang={lang} value={f.address} lat={f.lat} lng={f.lon} showMap={false}
                onText={(s) => set({ address: s, lat: null, lon: null })}
                onPick={(x) => set({ address: x.address, lat: x.lat ?? null, lon: x.lng ?? null })} /></div>
            <div className="no-f"><label htmlFor="no-bill">{N("bill", { u: billUnit(market, lang) })}</label>
              <input id="no-bill" className="input" inputMode="decimal" value={f.monthly_bill} maxLength={12} autoComplete="off"
                aria-describedby="no-bill-h" onChange={(e) => set({ monthly_bill: e.target.value })} />
              <p className="no-hint" id="no-bill-h">{N("bill_hint")}</p></div>
            {saved.length > 0 && (
              <section className="no-tpl" aria-labelledby="no-tpl-h">
                <h4 id="no-tpl-h">{t("tpl_from", lang)}</h4>
                <p className="no-hint">{N("tpl_p")}</p>
                <ul>
                  {saved.map((x) => (drop === x.id ? (
                    <li key={x.id} className="ask" ref={inSight}>
                      <p>{N("tpl_q", { name: x.name })}</p>
                      <button type="button" className="btn ghost sm" autoFocus onClick={() => answered(`[data-drop="${x.id}"]`)}>{ct("back", lang)}</button>
                      <button type="button" className="btn danger sm" disabled={!!busy} aria-busy={busy === "drop"} onClick={() => remove(x.id)}>{ct("del", lang)}</button>
                    </li>
                  ) : (
                    <li key={x.id}>
                      <button type="button" className="no-t" title={t("tpl_use_hint", lang)} disabled={!!busy} aria-busy={busy === x.id} onClick={() => blank(x.id)}><b>{x.name}</b><span>{x.sys}</span></button>
                      <button type="button" className="no-x" data-drop={x.id} aria-label={`${t("tpl_delete", lang)}: ${x.name}`} title={t("tpl_delete", lang)} disabled={!!busy} onClick={() => setDrop(x.id)}>{X}</button>
                    </li>
                  )))}
                </ul>
              </section>
            )}
            {err && <p className="no-err" id="no-err" role="alert">{N("e_" + err)}{err === "offer" && <>{" "}<a href={lead ? "/leads#" + lead : "/leads"} onClick={() => setOpen(false)}>{N("to_leads")}</a></>}</p>}
          </div>
          <footer className="no-foot">
            <button type="button" className="btn ghost" disabled={!!busy} aria-busy={busy === "blank"} onClick={() => blank()}>{N("blank")}</button>
            <button type="submit" className="btn amber" disabled={!!busy || err === "offer"} aria-busy={busy === "create"}>{busy === "create" ? N("busy") : N("create")}</button>
          </footer>
        </form>
      </div>
    </AppPortal>
  );
}
