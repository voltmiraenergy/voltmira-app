// lib/offers.js — the rules of the Oferte page (app/(app)/projects): which offers wait for the installer and in what order,
// until when an offer is valid, which ones an older link still asks for, and what happened to one, day by day. Whose turn it is
// comes from the dashboard's own rules (lib/dashboardMoves.js), so the two pages never disagree about which offer comes first.
// Pure: no I/O, no clock, no words.
import { mdDayKey } from "./tz.js";

const DAY = 864e5;
const ms = (v) => { const t = Date.parse(v || ""); return Number.isFinite(t) ? t : null; };

/** The four stages the page counts and narrows by, in the order an offer goes through them. */
export const STAGES = ["draft", "sent", "won", "lost"];
export const stageOf = (p) => (STAGES.includes(p.status) ? p.status : "draft");

// a row of the to-do list, by the name its card carries here
const BY_MOVE = { live: "live", hot: "hot", followup: "call", unopened: "unread", quiet: "quiet", draft: "draft" };

/**
 * What a client answered on the offer's own page: "asked" for a call (it reached Contacte as a contact nobody has answered yet),
 * or "no", declined it. Only until the installer does something about it: a day planned, a newer version, a signature.
 * @param {object} p  @param {object|null} st
 * @param {{ request?: { created_at: string }|null, decline?: { created_at: string }|null }} [from]  the latest of each
 */
export function answered(p, st, { request = null, decline = null } = {}) {
  if (stageOf(p) !== "sent") return null;
  const no = ms(decline?.created_at), ask = ms(request?.created_at);
  if (no != null && no > (ms(st?.sentAt) ?? 0) && no > (ask ?? 0)) return "no";
  return ask != null ? "asked" : null;
}

/**
 * Where an offer stands, and whether it waits for the installer.
 * @param {object} p      a `projects` row
 * @param {object} [st]   what the client did with it (lib/proposalStats.js)
 * @param {{ kind: string }|null} [move]  its row on the dashboard's to-do list, if it has one
 * @param {string} todayKey
 * @param {"asked"|"no"|null} [said]  what the client answered on the offer's page
 * @returns {{ kind: "live"|"asked"|"no"|"hot"|"call"|"unread"|"quiet"|"draft"|"again"|"wait"|"fresh"|"won"|"lost", now: boolean }}
 *   "again" waits for the day the installer set, "wait" was read and needs nothing today, "fresh" has just been sent
 */
export function offerKind(p, st, move, todayKey, said = null) {
  const stage = stageOf(p);
  if (stage === "won" || stage === "lost") return { kind: stage, now: false };
  const kind = BY_MOVE[move?.kind], later = !!p.next_follow_up && p.next_follow_up > todayKey;
  if (said && !later && kind !== "live" && kind !== "call") return { kind: said, now: true };
  if (kind) return { kind, now: true };
  const now = !!move;   // another of the dashboard's rows, such as a step nobody recorded
  if (later) return { kind: "again", now };
  if (stage === "draft") return { kind: "draft", now };
  return { kind: st?.opens > 0 ? "wait" : "fresh", now };
}

const CALM = ["draft", "again", "wait", "fresh", "won", "lost"];

/**
 * Every offer once, those who wait first: [{ p, st, kind, now }].
 * @param {object[]} projects
 * @param {object[]} moves  buildMoves() run on the drafts and the sent offers, most urgent first
 * @param {{ stats: Map<string, object>, todayKey: string, said?: Map<string, "asked"|"no"> }} at  `said`: answered(), by offer
 */
export function orderOffers(projects, moves, { stats, todayKey, said = new Map() }) {
  const moveOf = new Map(), place = new Map();
  moves.forEach((m, i) => { if (m.client && !moveOf.has(m.client)) { moveOf.set(m.client, m); place.set(m.client, i); } });
  const signed = (x) => ms(x.st?.acceptedAt || x.p.won_at || x.p.updated_at) ?? 0;
  const touched = (x) => ms(x.p.updated_at || x.p.created_at) ?? 0;
  const within = {
    draft: (a, b) => touched(a) - touched(b),
    again: (a, b) => a.p.next_follow_up.localeCompare(b.p.next_follow_up) || touched(b) - touched(a),
    wait: (a, b) => (ms(a.st?.lastOpen) ?? 0) - (ms(b.st?.lastOpen) ?? 0),
    fresh: (a, b) => (ms(a.st?.sentAt) ?? touched(a)) - (ms(b.st?.sentAt) ?? touched(b)),
    won: (a, b) => signed(b) - signed(a),
    lost: (a, b) => touched(b) - touched(a),
  };
  // whoever is reading right now, then those who wrote an answer, then the dashboard's order
  const turn = (x) => (x.kind === "live" ? -3 : x.kind === "asked" ? -2 : x.kind === "no" ? -1 : place.get("p:" + x.p.id) ?? moves.length);
  return projects.map((p) => { const st = stats.get(p.id) || null; return { p, st, ...offerKind(p, st, moveOf.get("p:" + p.id), todayKey, said.get(p.id)) }; })
    .sort((a, b) => {
      if (a.now !== b.now) return a.now ? -1 : 1;
      if (a.now) return turn(a) - turn(b) || (ms(b.st?.lastOpen) ?? 0) - (ms(a.st?.lastOpen) ?? 0);
      return a.kind === b.kind ? within[a.kind](a, b) : CALM.indexOf(a.kind) - CALM.indexOf(b.kind);
    });
}

/** Until when a sent offer is valid, exactly as the client's own page counts it: { until, over }; null before it is sent. */
export function validity(sentAt, days, now) {
  const from = ms(sentAt);
  if (from == null) return null;
  const end = from + (Number(days) || 30) * DAY;
  return { until: new Date(end).toISOString(), over: now > end };
}

/* ---------------------------------------------------------------- what an older link asks for */
/** ?view= as the page took it until 2026-12-28; the dashboard and the e-mails still use some of them. */
export const VIEWS = ["hot", "unopened", "stale", "followup", "stuck", "unbilled", "unconnected", "unmonitored", "ready"];
/** Those that ask where a job stands on the line (lib/workflow.js), which the page reads only then. */
export const LINE_VIEWS = new Set(["stuck", "unbilled", "unconnected", "unmonitored", "ready"]);

/** @param {{ p: object, st: object|null, over: boolean, w?: object }} x  @param {string} todayKey */
export function inView(view, { p, st, over, w }, todayKey) {
  const sent = p.status === "sent";
  switch (view) {
    case "hot": return sent && (st?.opens || 0) >= 3;
    case "unopened": return sent && !!st?.sentAt && !(st.opens > 0);
    case "stale": return sent && over;
    case "followup": return (sent || p.status === "draft") && !!p.next_follow_up && p.next_follow_up <= todayKey;
    case "stuck": return !!w?.stuck;
    case "unbilled": case "unconnected": case "unmonitored": return w?.money === view;
    case "ready": return !!w?.packable;
    default: return true;
  }
}

/* ---------------------------------------------------------------- what happened to it */
/** In the story, `by` of what the reader did themselves; anybody else goes by name. */
export const ME = "*";
/**
 * The events of one offer as its page tells them, newest first. The same thing done twice by the same person on one day is
 * one line with its count, and however long the list gets, the beginning of the story stays on it.
 * @param {{ at: string, key: string, by?: string, v?: string }[]} events
 * @returns {{ at: string, day: string, key: string, n: number, by?: string, v?: string }[]}
 */
export function storyOf(events, keep = 8) {
  const rows = new Map();
  for (const e of events.filter((x) => ms(x.at) != null).sort((a, b) => ms(b.at) - ms(a.at) || (a.key === "made") - (b.key === "made"))) {
    const day = mdDayKey(e.at), k = [day, e.key, e.by || "", e.v || ""].join("|");
    if (rows.has(k)) rows.get(k).n++; else rows.set(k, { ...e, day, n: 1 });
  }
  const list = [...rows.values()];
  if (list.length <= keep) return list;
  const start = list.filter((x) => x.key === "sent" || x.key === "made").slice(-2);
  const newest = list.filter((x) => !start.includes(x)).slice(0, keep - start.length);
  return list.filter((x) => newest.includes(x) || start.includes(x));
}
