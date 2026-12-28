"use client";
// app/(app)/settings/MetaLeads.jsx — Settings, Notifications, "Facebook and Instagram lead forms": the workspace's
// connected Facebook pages, whose lead forms (and those of the Instagram account linked to each page) come straight
// into Leads with the channel set (lib/metaLeads.js, lib/metaServer.js, app/api/meta/*). Connecting goes through
// Facebook's own sign-in and comes back here with ?meta=<result>; when the sign-in granted several pages, they are
// listed to choose from. Says plainly when the server, the database or the person's role does not allow it yet,
// instead of offering a button that cannot work.
import { useEffect, useRef, useState } from "react";
import { ot } from "../../../lib/opsText.js";
import { t } from "../../../lib/i18n.js";
import { metaLeadsState, metaConnectPage, metaCancelPick, metaDisconnect } from "../../../lib/metaActions.js";

const LOCALE = { en: "en-GB", ro: "ro-RO", ru: "ru-RU" };
const CONNECT = "/api/meta/connect";
// what came back from Facebook (app/api/meta/callback) or from connecting a page, in words
const RESULT = {
  done: "meta_done", denied: "meta_denied", no_pages: "meta_no_pages", taken: "meta_taken", needs_db: "meta_needs_db",
  not_allowed: "meta_manage", unavailable: "meta_unavailable", expired: "meta_expired",
};
const noteFor = (result, lang) => (!result || result === "pick" ? null : { ok: result === "done", text: ot(RESULT[result] || "meta_failed", lang) });

export default function MetaLeads({ lang }) {
  const [data, setData] = useState(null);
  const [note, setNote] = useState(null);
  const [busy, setBusy] = useState("");
  const root = useRef(null);

  async function load() {
    let d;
    try { d = await metaLeadsState(); } catch { d = { ok: false }; }
    setData(d);
    return d;
  }

  useEffect(() => {
    // back from Facebook: say what happened once, then take the result out of the address so a reload does not repeat it
    // (and from the dashboard's "Open in Settings", #meta-leads): the card appears after the page, so it brings itself into view
    let result = null, here = false;
    try {
      const u = new URL(location.href);
      result = u.searchParams.get("meta");
      here = !!result || u.hash === "#meta-leads";
      if (result) {
        u.searchParams.delete("meta");
        history.replaceState(null, "", u.pathname + u.search + u.hash);
      }
    } catch {}
    setNote(noteFor(result, lang));
    load().then(() => { if (here) root.current?.scrollIntoView({ block: "center", behavior: "smooth" }); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function connect(id) {
    setBusy(id); setNote(null);
    let r;
    try { r = await metaConnectPage(id); } catch { r = { ok: false, error: "failed" }; }
    setBusy("");
    setNote(noteFor(r?.ok ? "done" : r?.error || "failed", lang));
    await load();
  }
  async function closePick() {
    setBusy("pick");
    try { await metaCancelPick(); } catch {}
    setBusy("");
    await load();
  }
  async function disconnect(id) {
    setBusy(id); setNote(null);
    let r;
    try { r = await metaDisconnect(id); } catch { r = { ok: false }; }
    setBusy("");
    if (!r?.ok) setNote({ ok: false, text: r?.error === "not_allowed" ? ot("meta_manage", lang) : t("la_err_generic", lang) });
    await load();
  }

  return <MetaLeadsView d={data} note={note} busy={busy} lang={lang} rootRef={root} onConnect={connect} onClosePick={closePick} onDisconnect={disconnect} />;
}

/** The card itself, from the server's answer (lib/metaActions.js metaLeadsState); no fetching of its own. */
export function MetaLeadsView({ d: data, note = null, busy = "", lang, rootRef = null, onConnect, onClosePick, onDisconnect }) {
  if (!data) return <p className="set-note">{t("loading", lang)}</p>;
  if (!data.ok) return <p className="set-note">{t("la_err_generic", lang)}</p>;
  if (data.needsDb) return <p className="set-note">{ot("meta_needs_db", lang)}</p>;

  const day = (iso) => (iso
    ? new Date(iso).toLocaleDateString(LOCALE[lang] || "ro-RO", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Chisinau" })
    : "");
  const any = data.pages.length > 0;

  return (
    <div className="st-tg st-meta" id="meta-leads" ref={rootRef}>
      {note && <p className={"st-test-msg " + (note.ok ? "ok" : "bad")} role="status">{note.text}</p>}
      {!data.on && <p className="set-note">{ot("meta_unavailable", lang)}</p>}

      {any && (
        <ul className="st-meta-list">
          {data.pages.map((p) => (
            <li key={p.id} className="st-meta-row">
              <div className="st-meta-main">
                <span className="st-meta-name">{p.name}</span>
                <span className="st-meta-sub">{ot("meta_on", lang, { date: day(p.since) })}</span>
                <span className="st-meta-sub">{p.last ? ot("meta_last", lang, { date: day(p.last) }) : ot("meta_none_yet", lang)}</span>
                {p.broken && <span className="st-meta-warn">{ot("meta_broken", lang)}</span>}
              </div>
              {data.canManage && (
                <div className="st-test">
                  {p.broken && data.on && <a className="btn amber sm" href={CONNECT}>{ot("meta_again", lang)}</a>}
                  <button type="button" className="btn ghost sm" onClick={() => onDisconnect?.(p.id)} disabled={!!busy}>{ot("meta_off", lang)}</button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {data.pick && (
        <div className="st-meta-pick">
          <p className="st-meta-pick-h">{ot("meta_pick", lang)}</p>
          <ul className="st-meta-list">
            {data.pick.map((p) => (
              <li key={p.id} className="st-meta-row">
                <span className="st-meta-name">{p.name}</span>
                {p.connected
                  ? <span className="st-meta-sub">{ot("meta_is_on", lang)}</span>
                  : <button type="button" className="btn ghost sm" onClick={() => onConnect?.(p.id)} disabled={!!busy}>{ot("meta_use", lang)}</button>}
              </li>
            ))}
          </ul>
          <div className="st-test">
            <button type="button" className="btn ghost sm" onClick={() => onClosePick?.()} disabled={!!busy}>{ot("meta_close", lang)}</button>
          </div>
        </div>
      )}

      {data.on && data.canManage && !data.pick && (
        <div className="st-test">
          <a className={"btn sm " + (any ? "ghost" : "amber")} href={CONNECT}>{ot(any ? "meta_another" : "meta_connect", lang)}</a>
        </div>
      )}
      {data.on && !data.canManage && <p className="set-note">{ot("meta_manage", lang)}</p>}
      {data.on && <p className="set-note">{ot("meta_ig", lang)}</p>}
    </div>
  );
}
