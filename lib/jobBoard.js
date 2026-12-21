// lib/jobBoard.js — the board of signed jobs (/jobs, "Lucrări"): its columns are the install steps a quote already
// ticks (install_progress, InstallChecklist.jsx). Since 2026-12-20 a step counts from the same evidence the dashboard,
// the grid files and the quote's rail read (lib/workflow.js jobStepDates): the checklist's ticks and the grid file
// together, so a grid step moves the card and no screen puts a job at another stage. A card stands in the column of the
// furthest step done; moving it ticks every step up to that column (keeping the dates already there, today for the
// rest) and clears the ones after it, the grid file's matching stages with them, so the move holds on every screen.
// A card that has waited past the working rule for its next step is flagged (lib/workflow.js STUCK_AFTER, the grid
// file's own chase days while the operator holds it). Pure, no I/O.
import { jobStepDates, STUCK_AFTER } from "./workflow.js";
import { gridFor } from "./gridFile.js";
import { gridFileStatus } from "./mdGrid.js";

export const JOB_STEPS = ["deposit", "permit", "order", "install", "grid", "commission"];
// "signed": won, nothing done yet; then one column per step, the last one being the system handed over and running
export const BOARD_COLUMNS = ["signed", ...JOB_STEPS];

// the grid file's stage that records the same thing as a board step, per market (lib/mdGrid.js, lib/uaGrid.js); for the
// connection, the last of the two stages (meter, contract) the file needs before it counts as connected
const GRID_TWIN = {
  MD: { permit: "approval", install: "installed", grid: "contract" },
  UA: { permit: "ua_notice", install: "ua_installed", grid: "ua_contract" },
};

// the board takes a project ({ install_progress, market, ... }) or, as before, a bare install_progress
const asProject = (x, market) =>
  x && typeof x === "object" && ("install_progress" in x || "market" in x) ? x : { install_progress: x || {}, market };

/** The column a job stands in: the furthest step done, in the steps' order, the grid file counted. */
export function columnOf(progOrProject, market) {
  const d = jobStepDates(asProject(progOrProject, market));
  let col = "signed";
  for (const s of JOB_STEPS) if (d[s]) col = s;
  return col;
}

/**
 * install_progress after moving a job to `column`: steps up to it done (dates kept), the ones after it cleared. The grid
 * file follows where it records the same step: moving back clears its matching stage (or the card would stay put), and
 * in Moldova moving past the permit while an application waits records the operator's approval today.
 */
export function moveTo(prog, column, today, market) {
  const at = BOARD_COLUMNS.indexOf(column);
  if (at < 0) return { ...(prog || {}) };
  const out = { ...(prog || {}) };
  const twin = GRID_TWIN[market] || null;
  const gf = out.gridFile && out.gridFile.stages ? { ...out.gridFile.stages } : null;
  JOB_STEPS.forEach((s, i) => {
    if (i < at) {
      if (!out[s]) out[s] = today;
      if (gf && market === "MD" && s === "permit" && gf.applied && !gf.approval) gf.approval = today;
    } else {
      delete out[s];
      if (gf && twin && twin[s]) delete gf[twin[s]];
    }
  });
  if (gf) out.gridFile = { ...out.gridFile, stages: gf };
  return out;
}

/** The day a job reached its column (the step's date, or when it was won), for "days in this column". */
export function sinceOf(progOrProject, wonDay, market) {
  const p = asProject(progOrProject, market);
  const col = columnOf(p);
  return col === "signed" ? wonDay || null : jobStepDates(p)[col];
}

// days a card may wait in a column before it is flagged: the working rule for the step that comes next
const STUCK_IN = {
  signed: STUCK_AFTER.deposit,
  deposit: STUCK_AFTER.apply,
  permit: STUCK_AFTER.build,
  order: STUCK_AFTER.build,
  install: STUCK_AFTER.connect,
  grid: STUCK_AFTER.commission,
};
const DAY = 864e5;
const dayNum = (v) => Math.floor(Date.parse(String(v || "").slice(0, 10) + "T00:00:00Z") / DAY);

/**
 * Is a card stuck? Days in its column against the rule for its next step; while the grid operator holds the file, the
 * file's own chase days decide (the same verdict the grid files page gives). null when it is not stuck or not known.
 * @returns {{ days: number, rule: number|null, column: string, grid: string|null } | null}
 */
export function stuckOf(project, today) {
  const p = asProject(project);
  const column = columnOf(p);
  if (column === "commission" || !today) return null;
  const grid = gridFor(p.market);
  const file = p.install_progress && p.install_progress.gridFile;
  if (grid && file && file.stages && Object.keys(file.stages).length) {
    const g = gridFileStatus(file, today, grid.stages);
    if (g.chase) return { days: g.waitingDays, rule: grid.stages.find((s) => s.id === g.next)?.chaseAfter ?? null, column, grid: g.next };
  }
  const since = sinceOf(p, p.wonDay);
  const rule = STUCK_IN[column];
  if (!since || !rule) return null;
  const days = dayNum(today) - dayNum(since);
  return Number.isFinite(days) && days >= rule ? { days, rule, column, grid: null } : null;
}

/**
 * The board: every won job in its column, the longest waiting first, with its next crew visit and, when it waits too
 * long, why.
 * @param {object[]} projects  won projects ({ id, title, client_name, kw, market, install_progress, wonDay })
 * @param {object[]} visits    crew visits still to come ({ project_id, starts_at, crew })
 * @param {string} [today]     "YYYY-MM-DD", for the stuck flags
 * @returns {Record<string, object[]>}
 */
export function boardOf(projects, visits = [], today = null) {
  const next = new Map();
  for (const v of [...visits].sort((a, b) => String(a.starts_at).localeCompare(String(b.starts_at)))) {
    if (!next.has(v.project_id)) next.set(v.project_id, v);
  }
  const cols = Object.fromEntries(BOARD_COLUMNS.map((c) => [c, []]));
  for (const p of projects) {
    const col = columnOf(p);
    cols[col].push({ ...p, column: col, since: sinceOf(p, p.wonDay), nextVisit: next.get(p.id) || null, stuck: stuckOf(p, today) });
  }
  for (const c of BOARD_COLUMNS) cols[c].sort((a, b) => String(a.since || "9999").localeCompare(String(b.since || "9999")));
  return cols;
}
