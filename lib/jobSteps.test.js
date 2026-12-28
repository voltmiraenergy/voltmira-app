// lib/jobSteps.test.js: a job as one list of seven steps (lib/jobSteps.js), read by its own page and by the board.
import { test } from "node:test";
import assert from "node:assert/strict";
import { jobSteps, stepOrder, stagesOfStep, JOB_STEPS } from "./jobSteps.js";
import { gridFor } from "./gridFile.js";
import { jt } from "./jobText.js";

const P = (prog = {}, o = {}) => ({ status: "won", market: "MD", install_progress: prog, ...o });
const states = (j) => Object.fromEntries(j.steps.map((s) => [s.id, s.state]));

test("seven steps in the market's order; a job just signed waits for its advance", () => {
  const j = jobSteps(P(), { wonDay: "2026-12-20", today: "2026-12-26" });
  assert.deepEqual(j.steps.map((s) => s.id), ["contract", ...JOB_STEPS]);
  assert.deepEqual([j.current, j.steps[0].at, j.days, j.stuck, j.done, j.total], ["deposit", "2026-12-20", 6, null, 1, 7]);
  assert.deepEqual(jobSteps(P({}, { market: "UA" })).steps.map((s) => s.id), ["contract", "deposit", "order", "install", "permit", "grid", "commission"]);
});

test("an advance not received does not hold the work: it reads as missed, and the job stands where the work is", () => {
  const j = jobSteps(P({ permit: "2026-12-10", order: "2026-12-12" }));
  assert.equal(j.current, "install");
  assert.deepEqual([states(j).deposit, states(j).install, states(j).grid], ["missed", "current", "todo"]);
});

test("who has it: the client owes an issued advance, the operator an application handed in", () => {
  assert.equal(jobSteps(P()).who, "you");
  assert.equal(jobSteps(P({}, { pay: { first: { status: "issued" } } })).who, "client");
  assert.equal(jobSteps(P({ deposit: "2026-12-01" })).who, "you");
  assert.equal(jobSteps(P({ deposit: "2026-12-01", gridFile: { stages: { applied: "2026-12-02" } } })).who, "operator");
  assert.equal(jobSteps(P({ install: "2026-12-05", permit: "2026-12-01" })).who, "operator");
  assert.equal(jobSteps(P({ grid: "2026-12-05" })).who, "you");
});

test("before the signature the contract is the step, a lost offer has none, a finished job is done", () => {
  assert.deepEqual([jobSteps(P({}, { status: "sent" })).current, jobSteps(P({}, { status: "sent" })).who], ["contract", "client"]);
  const lost = jobSteps(P({}, { status: "lost" }));
  assert.deepEqual([lost.current, lost.who, states(lost).contract], [null, null, "todo"]);
  const d = jobSteps(P({ commission: "2026-12-20" }), { today: "2026-12-26" });
  assert.deepEqual([d.current, d.who, d.since], ["done", null, "2026-12-20"]);
});

test("every grid stage has one step, and every step its words", () => {
  for (const m of ["MD", "UA"]) {
    const held = stepOrder(m).flatMap((s) => stagesOfStep(m, s));
    const rest = gridFor(m).stages.map((s) => s.id).filter((id) => !held.includes(id));
    assert.deepEqual(rest, [m === "MD" ? "installed" : "ua_installed"], "the installation is recorded with the installation");
  }
  for (const l of ["ro", "en", "ru"]) for (const s of ["contract", ...JOB_STEPS]) {
    assert.notEqual(jt("col_" + s, l), "col_" + s);
    assert.notEqual(jt("js_do_" + s, l), "js_do_" + s);
  }
});
