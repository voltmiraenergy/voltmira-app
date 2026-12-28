// lib/jobBoard.js — the board of signed jobs (/jobs, "Lucrări"). A card stands in the step being worked on
// (lib/jobSteps.js, the same list the job's own page shows), so "Montaj" means the crew is due, not that it has been
// (Studio rework, 2026-12-26; before, a column meant the last step finished). Moving a card records every step before
// its new column (keeping the dates already there, today for the rest) and takes back that step and the ones after it,
// the grid file with them. A finished job stays in the last column for 30 days. Pure, no I/O.
import { jobStepDates } from "./workflow.js";
import { JOB_STEPS, stepOrder, jobSteps, markStep } from "./jobSteps.js";

export { JOB_STEPS };
export const BOARD_COLUMNS = [...JOB_STEPS, "done"];
/** How long a finished job stays on the board, in days. */
export const DONE_DAYS = 30;

// the board takes a project ({ install_progress, market, ... }) or, as before, a bare install_progress
const asProject = (x, market) =>
  x && typeof x === "object" && ("install_progress" in x || "market" in x) ? { ...x, status: "won" } : { install_progress: x || {}, market, status: "won" };

/** The column a job stands in: the step being worked on, or "done". */
export function columnOf(progOrProject, market) {
  return jobSteps(asProject(progOrProject, market)).current;
}

/** install_progress after moving a job to `column`: the steps before it recorded, that one and the later ones taken back. */
export function moveTo(prog, column, today, market) {
  if (!BOARD_COLUMNS.includes(column)) return { ...(prog || {}) };
  const order = stepOrder(market);
  const at = column === "done" ? order.length : order.indexOf(column);
  let out = { ...(prog || {}) };
  order.forEach((s, i) => {
    if (i >= at) out = markStep(out, s, null, market);
    else if (!jobStepDates({ install_progress: out, market })[s]) out = markStep(out, s, today, market);
  });
  return out;
}

/** Is a card stuck, and since when (lib/jobSteps.js)? null when it is not, or not known. */
export function stuckOf(project, today) {
  const p = asProject(project);
  return jobSteps(p, { today, wonDay: p.wonDay || null }).stuck;
}

const DAY = 864e5;

/**
 * The board: every won job in its column, the longest waiting first, with its next crew visit and, when it waits too
 * long, why. The last column holds the jobs finished in the last 30 days, newest first; `older` counts the rest.
 * @param {object[]} projects  won projects ({ id, title, client_name, kw, market, install_progress, wonDay })
 * @param {object[]} visits    crew visits still to come ({ project_id, starts_at, crew })
 * @param {string} [today]     "YYYY-MM-DD", for the stuck flags and the 30 days
 * @returns {Record<string, object[]> & { older: number }}
 */
export function boardOf(projects, visits = [], today = null) {
  const next = new Map();
  for (const v of [...visits].sort((a, b) => String(a.starts_at).localeCompare(String(b.starts_at)))) {
    if (!next.has(v.project_id)) next.set(v.project_id, v);
  }
  const cols = Object.fromEntries(BOARD_COLUMNS.map((c) => [c, []]));
  const from = today ? new Date(Date.parse(today + "T00:00:00Z") - DONE_DAYS * DAY).toISOString().slice(0, 10) : "";
  let older = 0;
  for (const p of projects) {
    const j = jobSteps(asProject(p), { today, wonDay: p.wonDay || null });
    if (j.current === "done" && j.since && j.since < from) { older++; continue; }
    cols[j.current].push({ ...p, column: j.current, since: j.since, who: j.who, nextVisit: next.get(p.id) || null, stuck: j.stuck });
  }
  for (const c of BOARD_COLUMNS) cols[c].sort((a, b) => String(a.since || "9999").localeCompare(String(b.since || "9999")));
  cols.done.reverse();
  return { ...cols, older };
}
