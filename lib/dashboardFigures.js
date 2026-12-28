// lib/dashboardFigures.js — what the dashboard works out from the workspace's own rows, besides its to-do list
// (lib/dashboardMoves.js): the day each job was signed and the contracts by month, what clients owe on issued invoices,
// the next seven days (site visits, crew visits, invoices falling due, promised calls), and the four columns of clients
// (contacts, offers, jobs, service). Nothing is guessed: a job with no signing day on record is left out of the months and
// counted apart. Pure: no I/O, no clock, no words; the page (app/(app)/dashboard/page.jsx) puts the words on.
import { mdDayKey, dayKeyOf } from "./tz.js";
import { addDays, callbackOf } from "./leadCallback.js";
import { stateOf } from "./milestones.js";
import { jobSteps } from "./jobSteps.js";
import { liveOn } from "./service.js";

const HOUR = 36e5;
const isDay = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v || "");

/**
 * The day a job was signed, from the record that knows it best: the client's own signature on the offer, the invoice
 * issued at signing, the day the job turned signed (projects.won_at, stamped by the database), else the line the
 * activity log wrote then. null when none of them has it: updated_at moves with every edit, so it never stands in.
 * @param {object} p  a projects row
 * @param {{ acceptedAt?: string|null, stages?: object[], loggedAt?: string|null }} [o]
 */
export function signedDay(p, { acceptedAt = null, stages = [], loggedAt = null } = {}) {
  if (p?.status !== "won") return null;
  const first = stages.find((m) => m.trigger === "signed" && m.issued_at && m.status !== "void");
  for (const v of [acceptedAt, first?.issued_at, p.won_at, loggedAt]) {
    const k = dayKeyOf(v);
    if (isDay(k)) return k;
  }
  return null;
}

/** project id → when the activity log says it was signed (its "won" lines link to the job); the latest line wins. */
export function signedLog(rows) {
  const out = new Map();
  for (const r of rows || []) {
    const id = /^\/projects\/([0-9a-f-]{36})/i.exec(r?.link || "")?.[1];
    if (id && r.created_at && (!out.has(id) || r.created_at > out.get(id))) out.set(id, r.created_at);
  }
  return out;
}

/**
 * Contracts by the month they were signed, the last `n` months up to today's, oldest first.
 * @param {{ day: string|null, eur: number }[]} jobs  one per signed job
 * @returns {{ months: { month: string, n: number, eur: number }[], any: boolean, undated: number }}
 */
export function signedMonths(jobs, todayKey, n = 6) {
  const [y, m] = todayKey.slice(0, 7).split("-").map(Number);
  const keys = Array.from({ length: n }, (_, i) => new Date(Date.UTC(y, m - n + i, 15)).toISOString().slice(0, 7));
  const by = new Map(keys.map((k) => [k, { month: k, n: 0, eur: 0 }]));
  let undated = 0;
  for (const j of jobs || []) {
    if (!isDay(j.day)) { undated++; continue; }
    const row = by.get(j.day.slice(0, 7));
    if (row) { row.n++; row.eur += Number(j.eur) || 0; }
  }
  const months = keys.map((k) => by.get(k));
  return { months, any: months.some((x) => x.n > 0), undated };
}

const owedMinor = (m) => Math.max(0, (Number(m.amount_minor) || 0) - (Number(m.paid_minor) || 0));

/**
 * What clients owe now on invoices already issued, and the part of it past its due day.
 * @param {object[]} stages                 pay_milestones rows
 * @param {(minor: number, currency: string) => number} toEur
 */
export function owedNow(stages, todayKey, toEur) {
  const out = { n: 0, eur: 0, late: 0 };
  for (const m of stages || []) {
    const st = stateOf(m, todayKey);
    if (st !== "overdue" && st !== "due_soon" && st !== "open") continue;
    const left = owedMinor(m);
    if (!left) continue;
    out.n++;
    out.eur += toEur(left, m.currency);
    if (st === "overdue") out.late++;
  }
  return out;
}

/** The earliest invoice past its due day, or with a proof of payment waiting to be checked, for each job. */
export function invoicesToChase(stages, todayKey) {
  const out = new Map();
  for (const m of stages || []) {
    const st = stateOf(m, todayKey);
    if (st !== "overdue" && st !== "due_soon" && st !== "open") continue;
    const left = owedMinor(m);
    const proof = !!m.proof_at;
    if (!left || (st !== "overdue" && !proof)) continue;
    const row = { id: m.id, no: m.invoice_no || "", due: m.due_on, late: st === "overdue" ? dayDiff(m.due_on, todayKey) : 0, proof, token: m.pay_token || "",
      owed: left, currency: m.currency, amount_minor: Number(m.amount_minor) || 0, paid_minor: Number(m.paid_minor) || 0 };
    const cur = out.get(m.project_id);
    // a proof waits for a yes; else the one that has been late the longest
    if (!cur || (proof && !cur.proof) || (proof === cur.proof && row.due < cur.due)) out.set(m.project_id, row);
  }
  return out;
}
const dayDiff = (a, b) => Math.max(0, Math.round((Date.parse(b + "T12:00:00Z") - Date.parse(a + "T12:00:00Z")) / 864e5));

/**
 * The next days on one line: what has an hour or a day of its own. The to-do list never repeats these; what is late or
 * due today by the installer's own promise (a call, a follow-up) is a to-do and is left out here.
 * @param {object} a
 * @param {object[]} a.leads      open leads: visit_at, callback_on
 * @param {object[]} a.visits     crew_visits rows
 * @param {object[]} a.stages     pay_milestones rows
 * @param {object[]} a.projects   the jobs and offers the person sees
 * @param {string} a.todayKey     today in the app's timezone
 * @param {number} a.now
 * @param {number} [a.days]
 * @returns {{ days: { key: string, items: object[] }[], n: number }}  an item: { kind, day, at, ref, ... }, its day's hours first
 */
export function weekAhead({ leads = [], visits = [], stages = [], projects = [], todayKey, now, days = 7 }) {
  const keys = Array.from({ length: days }, (_, i) => addDays(todayKey, i));
  const by = new Map(keys.map((k) => [k, []]));
  const add = (day, item) => { if (by.has(day)) by.get(day).push({ day, ...item }); };
  const jobs = new Map(projects.map((p) => [p.id, p]));

  for (const l of leads) {
    if (l.status === "converted" || l.status === "archived") continue;
    const at = Date.parse(l.visit_at);
    // a visit under way still counts until three hours after its hour (lib/dashboardMoves.js asks for the offer then)
    if (Number.isFinite(at) && at >= now - 3 * HOUR) add(mdDayKey(at), { kind: "visit", at: l.visit_at, lead: l });
    const cb = callbackOf(l);
    if (cb && cb > todayKey) add(cb, { kind: "call", at: null, lead: l });
  }
  for (const v of visits) {
    const p = jobs.get(v.project_id);
    const start = Date.parse(v.starts_at), end = Date.parse(v.ends_at || v.starts_at);
    if (!p || !Number.isFinite(start) || Math.max(start, end) < now) continue;
    add(mdDayKey(start), { kind: "crew", at: v.starts_at, project: p, visit: v });
  }
  for (const m of stages) {
    const p = jobs.get(m.project_id);
    const st = stateOf(m, todayKey);
    if (!p || (st !== "due_soon" && st !== "open") || !m.due_on || !owedMinor(m)) continue;
    add(String(m.due_on).slice(0, 10), { kind: "due", at: null, project: p, owed: owedMinor(m), currency: m.currency, no: m.invoice_no || "" });
  }
  for (const p of projects) {
    if ((p.status === "sent" || p.status === "draft") && isDay(p.next_follow_up) && p.next_follow_up > todayKey) add(p.next_follow_up, { kind: "follow", at: null, project: p });
  }

  // the day's hours first, then what has only a day
  const hour = (x) => (x.at ? Date.parse(x.at) : Number.MAX_SAFE_INTEGER);
  const list = keys.map((key) => ({ key, items: by.get(key).sort((a, b) => hour(a) - hour(b)) }));
  return { days: list, n: list.reduce((t, d) => t + d.items.length, 0) };
}

/** The jobs with an installation on a crew's calendar still to come: nothing to nag about until that day has passed. */
export function installBooked(visits, now) {
  return new Set((visits || []).filter((v) => v.kind === "install" && Math.max(Date.parse(v.starts_at), Date.parse(v.ends_at || v.starts_at)) >= now).map((v) => v.project_id));
}

export const COLUMNS = ["leads", "offers", "jobs", "service"];

/** Which column of the board a client stands in: a contact, an offer, a signed job, or a system handed over. */
export function columnOf(w, project = null) {
  if (!w || w.lost) return null;
  if (w.kind === "lead") return "leads";
  if (w.status !== "won") return "offers";
  return project && liveOn(project) ? "service" : "jobs";
}

/**
 * The board: every open contact, offer, job and running system once, in the column it has reached, the ones that have
 * waited too long first.
 * @param {object} a
 * @param {Map} a.wf          workflowsFor(): id → workflow, leads and projects
 * @param {Map} a.projects    id → projects row
 * @param {Map} a.leads       id → leads row
 * @param {Map} [a.health]    id → { ratio, attention } for systems with readings
 * @param {Set} [a.requests]  ids with an open service request
 * @param {string} a.todayKey
 * @param {number} a.now
 * @returns {{ id: string, rows: object[], n: number, stuck: number, parts: object }[]}
 */
export function clientBoard({ wf, projects, leads, health = new Map(), requests = new Set(), todayKey, now }) {
  const cols = new Map(COLUMNS.map((id) => [id, { id, rows: [], n: 0, stuck: 0, parts: {} }]));
  const count = (c, k) => { c.parts[k] = (c.parts[k] || 0) + 1; };
  for (const w of wf.values()) {
    const p = w.kind === "project" ? projects.get(w.id) : null;
    const l = w.kind === "lead" ? leads.get(w.id) : null;
    const col = cols.get(columnOf(w, p));
    if (!col || (!p && !l)) continue;
    const row = { id: w.id, w, project: p, lead: l, stuck: !!w.stuck };
    if (col.id === "leads") {
      const at = Date.parse(l.visit_at);
      row.visit = Number.isFinite(at) ? (at > now ? "booked" : "done") : null;
      count(col, row.visit === "booked" ? "visit" : (l.status || "new") === "new" ? "fresh" : "contacted");
    } else if (col.id === "offers") {
      count(col, p.status === "draft" ? "draft" : "sent");
    } else if (col.id === "jobs") {
      const s = jobSteps(p, { today: todayKey });
      row.step = s.current; row.who = s.who;
      count(col, s.who || "you");
    } else {
      const h = health.get(w.id);
      row.ratio = h?.ratio ?? null; row.request = requests.has(w.id);
      row.look = !!h?.attention || row.request;
      // a finished system is not "stuck": it is looked at when its production or its owner asks for it
      row.stuck = row.look;
      count(col, row.look ? "look" : row.ratio == null ? "noread" : "fine");
    }
    col.rows.push(row);
    col.n++;
    if (row.stuck && col.id !== "service") col.stuck++;
  }
  for (const c of cols.values()) c.rows.sort((a, b) => Number(b.stuck) - Number(a.stuck) || (b.w.idle ?? -1) - (a.w.idle ?? -1));
  return [...cols.values()];
}
