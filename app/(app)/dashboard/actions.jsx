"use client";
// app/(app)/dashboard/actions.jsx — the buttons of the dashboard: the to-do list (NextMoves.jsx), the jobs by phase
// (Phases.jsx), the installations (InstallBoard.jsx) and the client map (map/ClientMap.jsx). One set of rules for all of
// them: what runs through runAction.js (recording a step, sending a link, starting an offer), what opens something (a
// call, a message, a page, the client's proof of payment), and the ones that ask first: which part to invoice, which
// calendar, and how much came in. What was copied or refused is kept in `said` with the key of its row, so the row can
// say it, and the card can say it when that row has left.
import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { CalendarPlus, FileImage, Link2, MessageCircle, Phone, ReceiptText } from "lucide-react";
import MoreMenu from "../../../components/MoreMenu.jsx";
import ReceivedDialog from "../../../components/ReceivedDialog.jsx";
import { waLink, googleCalUrl } from "../../../lib/contactLinks.js";
import { visitIcs } from "../../../lib/ics.js";
import { proofLink } from "../../../lib/cashActions.js";
import { dt } from "../../../lib/dashText.js";
import { t } from "../../../lib/i18n.js";
import { runAction, RUNNABLE } from "./runAction.js";

const ICON = { tel: Phone, wa: MessageCircle, send: Link2, copy_link: Link2, pay_link: Link2, invoice: ReceiptText, proof: FileImage, cal: CalendarPlus };
const OWN = new Set(["received", "proof", "pay_link"]);
const DEPOSITS = [30, 50, 0];

const telHref = (phone) => `tel:${String(phone).replace(/\s+/g, "")}`;

/**
 * @param {{ lang: string, todayKey: string, refresh?: () => unknown }} p  `refresh`: reads the page's rows again after a
 *   recorded step; through the router, unless the page has its own way (map/ClientMap.jsx)
 * @returns {{ run: (a: object, m: { key: string, title: string }) => void, busy: string,
 *   said: { ok: boolean, key: string, name?: string, url?: string }|null, hush: () => void, dialog: import("react").ReactNode }}
 */
export function useActions({ lang, todayKey, refresh }) {
  const router = useRouter(), again = refresh || (() => router.refresh());
  const [pending, start] = useTransition();
  const [busy, setBusy] = useState("");
  const [said, setSaid] = useState(null);
  const [paying, setPaying] = useState(null);

  async function copy(url, m) {
    try { await navigator.clipboard?.writeText(url); } catch { /* the link is shown either way */ }
    setSaid({ ok: true, key: m.key, name: m.title, url });
  }

  function run(a, m) {
    setSaid(null);
    if (a.type === "received") { setPaying(a.row); return; }
    setBusy(m.key + a.label);
    start(async () => {
      try {
        if (a.type === "pay_link") { await copy(`${window.location.origin}/pay/${a.token}`, m); return; }
        if (a.type === "proof") {
          const x = await proofLink(a.id);
          if (!x?.ok) throw new Error("no proof to open");
          window.open(x.url, "_blank", "noopener");
          return;
        }
        const r = await runAction(a);
        if (r.stay) return;
        if (r.go) { router.push(r.go); return; }
        if (r.copied) setSaid({ ok: true, key: m.key, name: m.title, url: r.copied, old: r.old });
        await again();
      } catch {
        setSaid({ ok: false, key: m.key });
      } finally { setBusy(""); }
    });
  }

  return {
    run, busy: pending ? busy : "", said, hush: () => setSaid(null),
    dialog: paying && <ReceivedDialog row={paying} today={todayKey} lang={lang} onClose={() => setPaying(null)}
      onSaved={() => { setPaying(null); again(); }} />,
  };
}

const deposits = (a, labels) => DEPOSITS.map((pct) => ({
  label: pct ? `${pct}%` : labels.invFull, blank: true, href: `/projects/${a.projectId}/invoice${pct ? `?deposit=${pct}` : ""}`,
}));

/** A visit as a file every calendar opens. */
function saveIcs(a) {
  const ics = visitIcs({ uid: a.uid, start: a.start, minutes: a.minutes || 60, title: a.title, location: a.location || "", description: a.details || "" });
  const el = document.createElement("a");
  el.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar;charset=utf-8" }));
  el.download = (a.title || "vizita").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-|-$/g, "") + ".ics";
  el.click();
  setTimeout(() => URL.revokeObjectURL(el.href), 2000);
}
export const calendars = (a, labels) => {
  const google = googleCalUrl(a);
  return [google && { label: labels.calGoogle, href: google, blank: true }, { label: labels.calFile, onClick: () => saveIcs(a) }].filter(Boolean);
};

/** One action as a button of its own; `primary`: the filled one, `quiet`: the dashed one (it closes something for good and asks
 *  first). `base` and `size`: its class and its icon, for a card with buttons of its own (map/ClientCard.jsx). */
export function ActionButton({ a, m, acts, labels, primary = false, quiet = false, base = "dx-btn", size = 14 }) {
  const Icon = ICON[a.type];
  const cls = base + (primary ? " primary" : "") + (quiet ? " quiet" : "");
  const body = <>{Icon && <Icon size={size} strokeWidth={2.2} aria-hidden="true" />}{a.label}</>;
  if (a.type === "link") return <Link href={a.href} className={cls}>{body}</Link>;
  if (a.type === "tel") return <a href={telHref(a.phone)} className={cls}>{body}</a>;
  if (a.type === "wa") {
    const href = waLink(a.phone);
    return href ? <a href={href} target="_blank" rel="noopener noreferrer" className={cls}>{body}</a> : null;
  }
  if (a.type === "invoice") return <MoreMenu label={labels.invPick} items={deposits(a, labels)} trigger={{ className: cls, children: body }} />;
  if (a.type === "cal") return <MoreMenu label={a.label} items={calendars(a, labels)} trigger={{ className: cls, children: body }} />;
  if (!RUNNABLE.has(a.type) && !OWN.has(a.type)) return null;
  return <button type="button" className={cls} disabled={!!acts.busy} aria-busy={acts.busy === m.key + a.label} onClick={() => acts.run(a, m)}>{body}</button>;
}

/**
 * The buttons of one row: the first one, filled, is the one that moves it on; recording a signature is never that one, so
 * it is dashed wherever it stands. Under them, what the last press did.
 * @param {{ m: { key: string, title: string, actions?: object[] }, acts: ReturnType<typeof useActions>, labels: object, lang: string }} p
 */
export default function ActionRow({ m, acts, labels, lang }) {
  const list = (m.actions || []).filter((a) => a?.label);
  if (!list.length) return null;
  const said = acts.said?.key === m.key ? acts.said : null;
  return (
    <div className="dx-acts">
      <div className="dx-acts-row">
        {list.map((a, i) => (
          <ActionButton key={a.type + a.label} a={i && a.short ? { ...a, label: a.short } : a} m={m} acts={acts} labels={labels}
            primary={i === 0 && a.type !== "won"} quiet={a.type === "won"} />
        ))}
      </div>
      {said && <Said said={said} labels={labels} lang={lang} />}
    </div>
  );
}

const saidText = (said, labels, lang) => (!said.ok ? labels.failed : said.old ? t("old_offer_row", lang) : dt("copied", lang, { name: said.name }));

/** "Link copied for Casa Rusu. Send it to the client in a message." and the link itself, or that nothing was saved. */
export function Said({ said, labels, lang }) {
  return (
    <p className={"dx-acts-msg " + (said.ok ? "ok" : "bad")}>
      {saidText(said, labels, lang)}{said.url && <span>{said.url}</span>}
    </p>
  );
}

/** The same words for a screen reader: a region that is already on the page when they arrive. */
export const SaidAloud = ({ said, labels, lang }) => (
  <p className="sr" role="status">{said ? saidText(said, labels, lang) : ""}</p>
);

/** The same actions as entries of a row's menu. */
export function menuItems(actions, m, acts, labels) {
  return actions.flatMap((a) => {
    if (a.type === "link") return [{ label: a.label, href: a.href }];
    if (a.type === "tel") return [{ label: a.label, href: telHref(a.phone) }];
    if (a.type === "wa") {
      const href = waLink(a.phone);
      return href ? [{ label: a.label, href, blank: true }] : [];
    }
    if (a.type === "invoice") return deposits(a, labels).map((d) => ({ ...d, label: `${a.label}: ${d.label}` }));
    if (a.type === "cal") return calendars(a, labels);
    if (!RUNNABLE.has(a.type) && !OWN.has(a.type)) return [];
    return [{ label: a.label, disabled: !!acts.busy, onClick: () => acts.run(a, m) }];
  });
}
