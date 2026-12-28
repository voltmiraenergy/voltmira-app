// lib/studioRework.test.js: the rules of the Studio rework's last round (2026-12-26): the menu follows the work, every page
// tells the same state of a job, and no installer reads a file name, a key or a test mode.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { menuGroups } from "./studioMenu.js";
import { workflowsFor } from "./workflow.js";
import { gridOverview, jobGridState } from "./gridOverview.js";
import { paperworkFor } from "./paperwork.js";

const src = (p) => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const hrefs = (a) => menuGroups({ lang: "ro", ...a }).map((g) => g.items.map((i) => i.href));

test("the menu is in the order of the work, and portfolios show only once there is one", () => {
  assert.deepEqual(hrefs({}), [["/dashboard"], ["/leads", "/projects"], ["/jobs", "/grid", "/service"],
    ["/catalog", "/documents", "/activity", "/team", "/settings", "/guide"]]);
  assert.ok(hrefs({ portfolios: true })[2].includes("/portfolios"));
  assert.ok(!hrefs({ market: "RO" })[2].includes("/grid"), "grid connections are Moldova's");
});

test("a finished home is not told to join a portfolio while the workspace has none", () => {
  const day = "2026-08-01";
  const p = { id: "p1", client_name: "Ion", market: "MD", status: "won", created_at: day, updated_at: day,
    install_progress: Object.fromEntries(["deposit", "permit", "order", "install", "grid", "commission"].map((k) => [k, day])) };
  const run = (portfolios) => workflowsFor({ projects: [p], portfolios, now: Date.parse("2026-10-02T09:00:00Z"), todayKey: "2026-10-02" });
  assert.doesNotMatch(JSON.stringify(run([])), /"portfolio"/);
});

test("Racordări reads the job's own steps: to hand in, handed in, approved, metered, connected", () => {
  const J = (ip) => ({ id: "p", status: "won", market: "MD", install_progress: ip });
  assert.equal(jobGridState(J({})).status, "to_send");
  assert.equal(jobGridState(J({ gridFile: { stages: { applied: "2026-10-01" } } })).status, "submitted");
  assert.deepEqual(jobGridState(J({ permit: "2026-10-05" })), { status: "approved", since: "2026-10-05" });
  assert.deepEqual(jobGridState(J({ permit: "2026-10-05", grid: "2026-10-20" })), { status: "connected", since: "2026-10-20" });
  assert.equal(jobGridState(J({ commission: "2026-10-20" })), null, "handed over with no grid step recorded: nothing to chase");
});

test("a file sent from here never stays behind the job, nor pulls it back", () => {
  const projects = new Map([["p", { client_name: "Ion" }]]);
  const sub = (status) => [{ id: "S", project_id: "p", operator: "premier", status, created_at: "2026-10-01T09:00:00Z" }];
  const job = (ip) => [{ id: "p", status: "won", market: "MD", install_progress: ip }];
  const see = (status, ip) => gridOverview({ subs: sub(status), projects, jobs: job(ip), today: "2026-10-24" });
  assert.deepEqual(see("submitted", { permit: "2026-10-10" }).open.map((r) => [r.status, r.since]), [["approved", "2026-10-10"]]);
  assert.deepEqual(see("approved", {}).open.map((r) => r.status), ["approved"]);
  assert.equal(see("rejected", {}).open.length, 0, "a refusal stays a refusal");
  const own = gridOverview({ subs: [], projects, jobs: job({}), signedAt: new Map([["p", "2026-10-20T09:00:00Z"]]), today: "2026-10-24" });
  assert.deepEqual(own.open.map((r) => [r.projectId, r.status, r.days]), [["p", "to_send", 4]], "one row, for a job with no file sent from here");
});

test("Documente reads the grid file's stages too, and an offer signed on paper is signed", () => {
  const { docs: d } = paperworkFor({ id: "p", status: "won", market: "MD", install_progress: { gridFile: { stages: { permit: "2026-10-05" } } } }, null);
  assert.equal(d.signed.state, "done");
  assert.equal(d.signed.at, null, "and no day is made up for it");
});

test("no installer text names an SQL file, a server key or a test mode", () => {
  const files = ["feeText", "payText", "quoteFastText", "serviceText", "integrationText", "jobText", "offerVersionText", "opsText",
    "portfolioText", "workflowText", "plantText", "energyText", "dealText", "cnedText"].map((f) => `lib/${f}.js`);
  for (const f of files) {
    const text = src(f).split("\n").filter((l) => !/^\s*(\/\/|\*|\/\*)/.test(l)).join("\n");
    assert.doesNotMatch(text, /\.sql\b|SUPABASE_|_KEY\b|mod de test|test mode|тестов(ый|ом) режим/i, f);
  }
});

test("Settings: prices right after the company, and the reminder days under their switch", () => {
  const s = src("app/(app)/settings/page.jsx");
  const at = (id) => s.indexOf(`{ id: "${id}"`);
  assert.ok(at("company") < at("calculations") && at("calculations") < at("documents"));
  assert.ok(s.includes("<NudgeDays"));
  assert.ok(!src("app/(app)/settings/EstimateSettings.jsx").includes("nudgeDays"));
});

test("Studio's sign-in keeps what is typed while the page loads", () => {
  const s = src("app/login/LoginForm.jsx");
  for (const f of ["setEmail", "setPassword", "setCompany"]) assert.match(s, new RegExp(`useKeepEarlyTyping\\(\\w+, ${f}\\)`));
});
