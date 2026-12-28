"use client";
// app/(app)/settings/TelegramAlerts.jsx — Settings, Notifications, "New leads in Telegram": the signed-in person
// connects their own Telegram to VoltMira's alerts bot (app/api/telegram/alerts/link), then every new lead also
// arrives there as a message. The page opens the bot with a signed one-time code and watches for the connection for
// two minutes, so nobody has to come back and press anything. Says plainly when the server or the database is not
// ready instead of offering a button that cannot work.
import { useEffect, useRef, useState } from "react";
import { ot } from "../../../lib/opsText.js";
import { t } from "../../../lib/i18n.js";

const LOCALE = { en: "en-GB", ro: "ro-RO", ru: "ru-RU" };

async function call(url, init) {
  try {
    const r = await fetch(url, { cache: "no-store", ...init });
    return { ok: r.ok, status: r.status, body: await r.json().catch(() => ({})) };
  } catch {
    return { ok: false, status: 0, body: { error: "network" } };
  }
}

export default function TelegramAlerts({ lang }) {
  const [data, setData] = useState(null);
  const [waiting, setWaiting] = useState(false);
  const [note, setNote] = useState(null);
  const [busy, setBusy] = useState(false);
  const timer = useRef(null);

  async function load() {
    const r = await call("/api/telegram/alerts/link");
    const d = r.ok ? r.body : { failed: true };
    setData(d);
    return d;
  }
  useEffect(() => { load(); return () => clearInterval(timer.current); }, []);

  // after the bot opens: look every 3 seconds, for two minutes, until the connection shows
  function watch() {
    clearInterval(timer.current);
    setWaiting(true); setNote(null);
    let n = 0;
    timer.current = setInterval(async () => {
      n++;
      const d = await load();
      if (d?.linked || n >= 40) { clearInterval(timer.current); setWaiting(false); }
    }, 3000);
  }

  async function check() {
    const d = await load();
    if (!d?.linked) setNote({ ok: false, text: ot("tg_not_yet", lang) });
  }
  async function test() {
    setBusy(true); setNote(null);
    const r = await call("/api/telegram/alerts/test", { method: "POST" });
    setBusy(false);
    if (r.ok) { setNote({ ok: true, text: ot("tg_test_ok", lang) }); return; }
    if (r.body?.error === "not_linked") { await load(); setNote({ ok: false, text: ot("tg_not_yet", lang) }); return; }
    setNote({ ok: false, text: ot("tg_failed", lang) });
  }
  async function disconnect() {
    setBusy(true); setNote(null);
    const r = await call("/api/telegram/alerts/link", { method: "DELETE" });
    setBusy(false);
    if (!r.ok) { setNote({ ok: false, text: ot("tg_failed", lang) }); return; }
    await load();
  }

  if (!data) return <p className="set-note">{t("loading", lang)}</p>;
  if (data.failed) return <p className="set-note">{ot("tg_failed", lang)}</p>;
  if (!data.available) {
    return <p className="set-note">{data.missing?.length === 1 && data.missing[0] === "https" ? ot("tg_needs_https", lang) : ot("tg_unavailable", lang)}</p>;
  }
  if (!data.migrated) return <p className="set-note">{ot("tg_needs_db", lang)}</p>;

  const since = data.linked?.since
    ? new Date(data.linked.since).toLocaleDateString(LOCALE[lang] || "ro-RO", { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Chisinau" })
    : "";

  return (
    <div className="st-tg">
      {data.linked ? (
        <>
          <p className="st-tg-on">
            {ot("tg_on", lang, { date: since })}
            {data.linked.username ? <span className="st-tg-user">@{data.linked.username}</span> : null}
          </p>
          <div className="st-test">
            <button type="button" className="btn ghost sm" onClick={test} disabled={busy}>{ot("tg_test", lang)}</button>
            <button type="button" className="btn ghost sm" onClick={disconnect} disabled={busy}>{ot("tg_off", lang)}</button>
          </div>
        </>
      ) : (
        <>
          <div className="st-test">
            {data.startUrl ? (
              <a className="btn amber sm" href={data.startUrl} target="_blank" rel="noopener noreferrer" onClick={watch}>{ot("tg_connect", lang)}</a>
            ) : (
              <span className="set-note">{ot("tg_failed", lang)}</span>
            )}
            {waiting && <button type="button" className="btn ghost sm" onClick={check}>{ot("tg_check", lang)}</button>}
          </div>
          {waiting && <p className="set-note st-tg-wait" role="status">{ot("tg_wait", lang)}</p>}
        </>
      )}
      {note && <p className={"st-test-msg " + (note.ok ? "ok" : "bad")} role="status">{note.text}</p>}
    </div>
  );
}
