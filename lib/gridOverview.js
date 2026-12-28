// lib/gridOverview.js — the grid connections overview (/grid): every file sent to an operator, how many days it
// has been in its step against the operator's usual days (lib/gridRules.js), what is overdue, and the average days
// from a signed offer to a connected system. Pure: the page loads the rows, this reads them.
import { overdueOf, daysBetween } from "./gridRules.js";
import { dayKeyOf } from "./tz.js";
import { jobStepDates, operatorFor } from "./workflow.js";

const FINAL = ["connected", "rejected"];

// how far a status is on the way to a connected system; the job's own record wins when it is further along
const RANK = { to_send: 0, submitted: 1, docs_requested: 1, rejected: 1, approved: 2, meter_installed: 3, connected: 4 };

/**
 * Where a signed job's grid file stands by what is recorded on the job itself (lib/workflow.js jobStepDates and the grid
 * file's stages), in the same words as a file sent from here. Null for a job already handed over with nothing recorded.
 */
export function jobGridState(p, signedOn = null) {
  const gst = p?.install_progress?.gridFile?.stages || {};
  const at = jobStepDates(p);
  const day = (v) => dayKeyOf(v) || null;
  if (at.grid) return { status: "connected", since: day(at.grid) };
  if (gst.meter) return { status: "meter_installed", since: day(gst.meter) };
  if (at.permit) return { status: "approved", since: day(at.permit) };
  if (gst.applied) return { status: "submitted", since: day(gst.applied) };
  if (at.commission) return null;
  return { status: "to_send", since: day(signedOn) };
}

/**
 * @param {object} a
 * @param {object[]} a.subs      grid_submissions rows
 * @param {object[]} a.events    grid_submission_events rows of those submissions
 * @param {Map<string, {client_name?:string, title?:string}>} a.projects  by id
 * @param {Map<string, string>} a.signedAt  project id -> when its offer was signed (ISO)
 * @param {object[]} [a.jobs]    signed jobs (projects rows): each has a grid file to see through, sent from here or not
 * @param {Record<string, object>} a.rules  per operator (lib/gridRules.js latestGridRules)
 * @param {string} a.today       YYYY-MM-DD, Chișinău
 * @returns {{ open: object[], closed: object[], stats: { open: number, overdue: number, avgDays: number|null, avgN: number } }}
 */
export function gridOverview({ subs = [], events = [], projects = new Map(), signedAt = new Map(), jobs = [], rules = {}, today }) {
  // the day each submission entered each status (the latest time, as a file may come back to "submitted")
  const entered = new Map();
  for (const e of events) {
    const k = e.submission_id + "|" + e.to_status;
    const d = dayKeyOf(e.created_at);
    if (d && (!entered.has(k) || entered.get(k) < d)) entered.set(k, d);
  }
  const job = new Map(jobs.map((p) => [p.id, jobGridState(p, signedAt.get(p.id))]));
  const bySub = new Map(subs.map((s) => [s.project_id, s]));
  // one file per job: the one sent from here, or the one the job's own steps tell of
  const files = [...subs, ...jobs.filter((p) => !bySub.has(p.id) && job.get(p.id))
    .map((p) => ({ id: "job-" + p.id, project_id: p.id, operator: operatorFor(p)?.id || "", reference: "", status: "to_send" }))];
  const rows = files.map((s) => {
    const own = job.get(s.project_id);
    const ahead = own && (String(s.id).startsWith("job-") || RANK[own.status] > (RANK[s.status] ?? 0));
    const status = ahead ? own.status : s.status;
    const since = ahead ? own.since : entered.get(s.id + "|" + s.status) || dayKeyOf(s.updated_at || s.created_at);
    const o = overdueOf(status, since, today, rules[s.operator]);
    const p = projects.get(s.project_id) || {};
    return {
      id: s.id, projectId: s.project_id, client: p.client_name || p.title || "", operator: s.operator, reference: s.reference,
      status, since, days: o.days, expected: o.expected, overdue: o.overdue, late: o.overdue ? o.days - o.expected : 0,
      exception: Array.isArray(s.overrides) && s.overrides.length > 0,
    };
  });

  // open files: the overdue ones first, the longest wait first
  const open = rows.filter((r) => !FINAL.includes(r.status))
    .sort((a, b) => (b.overdue - a.overdue) || (b.late - a.late) || ((b.days ?? 0) - (a.days ?? 0)));
  const closed = rows.filter((r) => FINAL.includes(r.status) && r.days != null && r.days <= 90)
    .sort((a, b) => (a.days ?? 0) - (b.days ?? 0));

  // signed offer to connection: connected files whose connection fell in the last 12 months, with a signed offer
  const spans = [];
  for (const s of rows) {
    if (s.status !== "connected") continue;
    const on = s.since;
    const signed = dayKeyOf(signedAt.get(s.projectId));
    if (!on || !signed || daysBetween(on, today) > 365) continue;
    const d = daysBetween(signed, on);
    if (d != null) spans.push(d);
  }
  const avgDays = spans.length ? Math.round((spans.reduce((a, b) => a + b, 0) / spans.length) * 10) / 10 : null;
  return { open, closed, stats: { open: open.length, overdue: open.filter((r) => r.overdue).length, avgDays, avgN: spans.length } };
}
