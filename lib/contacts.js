// lib/contacts.js — the rules of the Contacte page (app/(app)/leads): who waits for the installer and in what order, how long
// they have waited, which visit times and call-back days to offer, and what the site form wrote into a note. The order is the
// dashboard's own (lib/dashboardMoves.js), so the two pages never disagree about who comes first. Pure: no I/O, no clock, no words.
import { addDays, callbackOf, callbackState, cleanCallbackDay } from "./leadCallback.js";
import { atLocal, mdDayKey } from "./tz.js";

const HOUR = 36e5, DAY = 864e5;
const ms = (v) => { const t = Date.parse(v || ""); return Number.isFinite(t) ? t : null; };

/** The kinds that wait for the installer; the rest are "everyone else". */
export const WAITING = new Set(["today", "visited", "call", "new", "asked"]);

/**
 * Where a contact stands.
 * @param {object} l  a `leads` row
 * @param {{ kind: string }|null} move  its row on the dashboard's to-do list, if it has one
 * @param {{ now: number, todayKey: string }} at
 * @returns {"today"|"visited"|"call"|"new"|"asked"|"visit"|"again"|"done"|"offer"|"archived"}
 */
export function kindOf(l, move, { now, todayKey }) {
  const status = l.status || "new";
  if (status === "archived") return "archived";
  // a request sent from the offer's own page is linked to that offer from the start, and still wants an answer
  if (l.project_id) return l.source === "proposal" && status === "new" ? "asked" : "offer";
  if (status === "converted") return "done";
  const visit = ms(l.visit_at);
  if (move?.kind === "visit") return mdDayKey(visit) === todayKey ? "today" : "visit";
  if (move?.kind === "visit_done") return "visited";
  if (move?.kind === "callback") return "call";
  if (move?.kind === "lead") return "new";
  if (visit != null && visit >= now - 3 * HOUR) return "visit";
  if (callbackState(callbackOf(l), todayKey) === "planned") return "again";
  return "done";
}

/** Everyone, those who wait first: [{ lead, kind }]. `moves`: buildMoves() run on the contacts without an offer. */
export function orderContacts(leads, moves, { now, todayKey }) {
  const moveOf = new Map(), place = new Map();
  moves.forEach((m, i) => { if (m.client && !moveOf.has(m.client)) { moveOf.set(m.client, m); place.set(m.client.slice(2), i); } });
  const calm = ["visit", "again", "done", "offer", "archived"];
  const rank = (x) => {
    if (x.kind === "asked") return 70 + (x.lead.hot ? 12 : 0) - Math.min(Math.floor((now - (ms(x.lead.created_at) ?? now)) / DAY), 20) * 0.5;
    return moveOf.get("l:" + x.lead.id)?.score ?? 0;
  };
  const made = (x) => ms(x.lead.created_at) ?? 0;
  return leads.map((lead) => ({ lead, kind: kindOf(lead, moveOf.get("l:" + lead.id) || null, { now, todayKey }) })).sort((a, b) => {
    const wa = WAITING.has(a.kind), wb = WAITING.has(b.kind);
    if (wa !== wb) return wa ? -1 : 1;
    if (wa) return rank(b) - rank(a) || (place.get(a.lead.id) ?? 0) - (place.get(b.lead.id) ?? 0) || made(b) - made(a);
    if (a.kind !== b.kind) return calm.indexOf(a.kind) - calm.indexOf(b.kind);
    if (a.kind === "visit") return ms(a.lead.visit_at) - ms(b.lead.visit_at);
    if (a.kind === "again") return callbackOf(a.lead).localeCompare(callbackOf(b.lead)) || made(b) - made(a);
    return made(b) - made(a);
  });
}

/** How long since: { n, unit, tier }. A day without an answer is a warning, three are late. */
export function waited(iso, now) {
  const h = Math.max(0, (now - (ms(iso) ?? now)) / HOUR);
  const [n, unit] = h < 1 ? [Math.max(1, Math.floor(h * 60)), "minute"] : h < 24 ? [Math.floor(h), "hour"] : [Math.floor(h / 24), "day"];
  return { n, unit, tier: h >= 72 ? "late" : h >= 24 ? "warn" : "" };
}

const sunday = (key) => new Date(key + "T12:00:00Z").getUTCDay() === 0;
const HOURS = ["10:00", "14:00", "16:00"];

/** Three visit times to offer: on each of the next days but Sunday, the first hour with no other visit within two hours. */
export function visitSlots(taken, todayKey) {
  const busy = taken.map(ms).filter((t) => t != null), out = [];
  for (let i = 1; i <= 14 && out.length < 3; i++) {
    const day = addDays(todayKey, i);
    if (sunday(day)) continue;
    const at = HOURS.map((h) => atLocal(day, h).getTime()).find((t) => busy.every((b) => Math.abs(b - t) >= 2 * HOUR));
    if (at) out.push(new Date(at).toISOString());
  }
  return out;
}

/** Three days to call back on: the next two but Sunday, then the Monday after them. */
export function callbackDays(todayKey) {
  const out = [];
  for (let i = 1; out.length < 2; i++) { const d = addDays(todayKey, i); if (!sunday(d)) out.push(d); }
  for (let d = addDays(out[1], 1); ; d = addDays(d, 1)) if (new Date(d + "T12:00:00Z").getUTCDay() === 1) return [...out, d];
}

/* ---------------------------------------------------------------- the search */
/** Without diacritics or capitals, so "rosca" finds Roșca. */
export const plain = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\s+/g, " ").trim();
const digits = (s) => String(s || "").replace(/\D/g, "");

/** What a contact is found by, worked out once: { text, tel }. */
export const searchKey = ({ name, phone, mail, note, addr }) => ({ text: plain([name, phone, mail, note, addr].filter(Boolean).join(" ")), tel: digits(phone) });

/** Every word is somewhere in it, or the digits are in the phone number, typed with or without the country's code. */
export function finds(key, q) {
  const want = plain(q);
  if (!want) return true;
  if (/^[\d\s()+.-]+$/.test(want)) {
    const d = digits(want).replace(/^(00)?373|^0/, "") || digits(want);
    if (d && key.tel.includes(d)) return true;
  }
  return want.split(" ").every((w) => key.text.includes(w));
}

/** The next one waiting after this one, round the list; null when nobody else waits. */
export function following(list, id) {
  const i = list.findIndex((c) => c.id === id);
  if (i < 0) return list[0] || null;
  return list.length > 1 ? list[(i + 1) % list.length] : null;
}

/* ---------------------------------------------------------------- what the site form wrote */
/**
 * The site form's answers reach the note as one line for a machine (lib/leadCapture.js): "Phone: +373…, ~900/mo bill,
 * Estimate shown: 5 kW, 99,500, ~7.4y payback, <their words>, <address>". Their own words, and what has no field of its own.
 * A note edited by hand no longer begins like that and comes back as it is.
 * `head` is what was read out of it, so that a note edited by hand can be put back behind it and nothing is lost.
 * @returns {{ note: string, head: string, bill: string, estimate: { kw: number, cost: number|null, years: number|null }|null }}
 */
export function readNote(note, { source = "", address = "" } = {}) {
  let s = String(note || "").trim(), bill = "", estimate = null;
  if (source !== "widget") return { note: s, head: "", bill, estimate };
  const all = s, take = (re) => { const m = re.exec(s); if (m) s = s.slice(m[0].length); return m; };
  take(/^Phone: [^,]*(?:, |$)/);
  bill = take(/^~([^,]*(?:,\d+)*)\/mo bill(?:, |$)/)?.[1]?.trim() || "";
  const e = take(/^Estimate shown: ([\d.,]+) ?kW(?:, (\d[\d,]*))?(?:, ~([\d.]+)y payback)?(?:, |$)/);
  if (e) estimate = { kw: Number(e[1]), cost: Number((e[2] || "").replace(/,/g, "")) || null, years: Number(e[3]) || null };
  take(/^Requested an estimate(?:, |$)/);
  const head = all.slice(0, all.length - s.length), a = String(address || "").trim();
  if (a && (s === a || s.endsWith(", " + a))) s = s.slice(0, -a.length).replace(/, $/, "");
  return { note: s.trim(), head, bill, estimate };
}

/** The bill as a visitor typed it, as a number: 1400 for "1400", "1 400", "1.400" or "1,400 lei". 0 when it is not one number ("1000-1200"): it is then shown as typed. */
export function billOf(text) {
  const m = /^\D*(\d[\d\s.,]*)\D*$/.exec(String(text ?? ""));
  if (!m) return 0;
  // a dot or a comma in front of three digits only groups them; the one left is the decimal sign
  return Number(m[1].replace(/\s/g, "").replace(/[.,]+$/, "").replace(/[.,](?=\d{3}(?!\d))/g, "").replace(",", ".")) || 0;
}

/* ---------------------------------------------------------------- one recorded step */
const STATUS = new Set(["new", "contacted", "converted", "archived"]);
/** The step as the database takes it: only a status, a visit and a call-back day, each only when it is a real one. */
export function cleanStep(patch, todayKey) {
  const out = {};
  if (STATUS.has(patch?.status)) out.status = patch.status;
  if (patch && "visit_at" in patch) {
    if (patch.visit_at === null) out.visit_at = null;
    else { const t = ms(patch.visit_at); if (t != null) out.visit_at = new Date(t).toISOString(); }
  }
  if (patch && "callback_on" in patch) {
    const d = cleanCallbackDay(patch.callback_on, todayKey);
    if (d !== undefined) out.callback_on = d;
  }
  return out;
}
