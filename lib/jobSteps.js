// lib/jobSteps.js — a signed job as one list of seven steps: the contract, the advance, the grid file, the equipment, the
// installation, the meter with the supplier's contract, and the handover (Studio rework, 2026-12-26). The job's page
// (app/(app)/projects/[id]/JobSteps.jsx) and the board (lib/jobBoard.js) both read it, so a job stands at the same step
// everywhere. Nothing new is stored: a step is done when the checklist or the grid file says so (lib/workflow.js
// jobStepDates). Pure, no I/O.
import { jobStepDates, STUCK_AFTER } from "./workflow.js";
import { gridFor, GRID_TWIN } from "./gridFile.js";
import { gridFileStatus } from "./mdGrid.js";

/** The recorded steps, by the names install_progress keeps them under. "contract" is the signature itself. */
export const JOB_STEPS = ["deposit", "permit", "order", "install", "grid", "commission"];

/** The steps in the order a market runs them: a Ukrainian household installs before it hands in the notice. */
export function stepOrder(market) {
  return market === "UA" ? ["deposit", "order", "install", "permit", "grid", "commission"] : [...JOB_STEPS];
}

/** The grid file's stages each step holds, per market. The installation's own stage is recorded with the installation. */
const STEP_STAGES = {
  MD: { permit: ["applied", "approval"], grid: ["meter", "contract"] },
  UA: { permit: ["ua_notice"], grid: ["ua_meter", "ua_contract", "ua_paid"] },
};
export const stagesOfStep = (market, step) => STEP_STAGES[market]?.[step] || [];

const DAY = 864e5;
const dayNum = (v) => Math.floor(Date.parse(String(v || "").slice(0, 10) + "T00:00:00Z") / DAY);
const newest = (list) => list.filter(Boolean).map((v) => String(v).slice(0, 10)).sort().pop() || null;

/**
 * install_progress with one step recorded on `day`, or taken back (day null). The grid file follows where it records the
 * same thing, once it is in use: so the two can never disagree about one event.
 */
export function markStep(prog, step, day, market) {
  const out = { ...(prog || {}) };
  if (day) out[step] = day; else delete out[step];
  const stages = out.gridFile?.stages;
  const twins = GRID_TWIN[market]?.[step] || [];
  if (!stages || !twins.length || !Object.keys(stages).length) return out;
  const gf = { ...stages };
  const last = twins[twins.length - 1];
  if (day) for (const k of twins) { if (k === last || !gf[k]) gf[k] = day; }
  else delete gf[last];
  out.gridFile = { ...out.gridFile, stages: gf };
  return out;
}

// what the working rule for a wait is called in STUCK_AFTER, per step
const RULE = { deposit: "deposit", permit: "apply", order: "build", install: "build", grid: "connect", commission: "commission" };

/**
 * The seven steps of a job.
 *
 * The step being worked on is the first one not done that later work has not already passed: an advance still unpaid
 * does not hold a system that is up on the roof, but equipment ordered early does not replace the operator's approval.
 * A step passed that way is "missed": it still asks to be recorded.
 *
 * @param {object} p        a projects row ({ status, market, install_progress, invoice_no, pay }); without a status, signed
 * @param {object} [o]
 * @param {string} [o.today]    "YYYY-MM-DD", for the days waited
 * @param {string} [o.wonDay]   the day it was signed
 * `current` is a step's id, "done" when the job is finished, null when the offer was lost.
 * @returns {{ steps: { id, state: "done"|"current"|"missed"|"todo", at: string|null }[], current: string|null, who: "you"|"client"|"operator"|null,
 *             since: string|null, days: number|null, stuck: { days, rule, column, grid }|null, done: number, total: number }}
 */
export function jobSteps(p, { today = null, wonDay = null } = {}) {
  const market = p?.market;
  const won = p?.status === undefined || p?.status === "won";
  const prog = p?.install_progress || {};
  const order = stepOrder(market);
  const at = jobStepDates({ ...p, install_progress: prog });
  const passed = (s) => order.slice(order.indexOf(s) + 1).some((x) => at[x] && !(s === "permit" && x === "order"));
  const lost = p?.status === "lost";
  const current = lost ? null : !won ? "contract" : order.find((s) => !at[s] && !passed(s)) || "done";
  const steps = [
    { id: "contract", state: won ? "done" : lost ? "todo" : "current", at: won ? wonDay : null },
    ...order.map((s) => ({ id: s, state: at[s] ? "done" : s === current ? "current" : won && passed(s) ? "missed" : "todo", at: at[s] ? String(at[s]).slice(0, 10) : null })),
  ];

  const file = prog.gridFile || {};
  const gst = file.stages || {};
  const grid = gridFor(market);
  const mine = stagesOfStep(market, current);
  const who = current === "done" || lost ? null
    : current === "contract" ? "client"
    : current === "deposit" ? (p.pay?.first?.status === "issued" || p.invoice_no ? "client" : "you")
    : current === "permit" ? (market === "MD" && gst.applied ? "operator" : "you")
    : current === "grid" ? "operator" : "you";

  // waiting since the last thing that happened, the grid file's own stages counted
  const since = current === "done" ? newest([at.commission]) : won ? newest([...order.map((s) => at[s]), ...mine.map((k) => gst[k])]) || wonDay : null;
  const n = today && since ? dayNum(today) - dayNum(since) : null;
  const days = Number.isFinite(n) ? Math.max(0, n) : null;

  let stuck = null;
  if (won && today && current !== "done") {
    const g = grid && Object.keys(gst).length ? gridFileStatus(file, today, grid.stages) : null;
    // the operator holds the file: its own days to wait before calling decide
    if (g && mine.includes(g.next) && who === "operator") {
      if (g.chase) stuck = { days: g.waitingDays, rule: grid.stages.find((s) => s.id === g.next)?.chaseAfter ?? null, column: current, grid: g.next };
    } else if (days != null && days >= STUCK_AFTER[RULE[current]]) stuck = { days, rule: STUCK_AFTER[RULE[current]], column: current, grid: null };
  }
  return { steps, current, who, since, days, stuck, done: steps.filter((s) => s.state === "done").length, total: steps.length };
}
