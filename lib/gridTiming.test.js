import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gridTiming, cleanGridTiming, MIN_JOBS } from "./gridTiming.js";

const TODAY = "2026-12-20";
// a connected job: signed on `signed`, connected on `on`, at `address`, with operator `op`
function book(jobs) {
  const subs = [], events = [], signedAt = new Map(), addresses = new Map();
  jobs.forEach(([signed, on, address, op = "premier"], i) => {
    const id = "s" + i, pid = "p" + i;
    subs.push({ id, project_id: pid, operator: op, status: "connected", updated_at: on + "T12:00:00Z" });
    events.push({ submission_id: id, to_status: "connected", created_at: on + "T09:00:00Z" });
    signedAt.set(pid, signed + "T10:00:00Z");
    addresses.set(pid, address);
  });
  return { subs, events, signedAt, addresses, today: TODAY };
}

test("the client's own raion, from three connected jobs there, as the median of signing to connection", () => {
  const b = book([
    ["2026-05-01", "2026-06-10", "s. Horești, r-nul Ialoveni"], // 40 days
    ["2026-06-01", "2026-07-21", "s. Costești, Ialoveni"], // 50 days
    ["2026-08-01", "2026-11-28", "or. Ialoveni, str. Mihai Viteazul 4"], // 119 days: one slow file does not move the median
    ["2026-04-01", "2026-04-20", "Chișinău, str. Ismail 10"], // another raion
  ]);
  assert.deepEqual(gridTiming({ ...b, target: { address: "s. Bardar, r-nul Ialoveni" } }), { days: 50, n: 3, area: "raion", id: "ialoveni" });
});

test("too few jobs in the raion: the operator's area; too few there too: nothing at all", () => {
  const b = book([
    ["2026-05-01", "2026-06-10", "Chișinău, str. Ismail 10"],
    ["2026-06-01", "2026-07-01", "s. Costești, Ialoveni"],
    ["2026-07-01", "2026-08-15", "or. Orhei"],
    ["2026-07-01", "2026-09-01", "Bălți", "rednord"],
  ]);
  // Ialoveni has one job; Premier Energy's area has three (40, 30, 45 days)
  assert.deepEqual(gridTiming({ ...b, target: { address: "s. Bardar, r-nul Ialoveni" } }), { days: 40, n: 3, area: "operator", id: "premier" });
  // RED Nord's area has one: no figure from one job
  assert.equal(gridTiming({ ...b, target: { address: "mun. Bălți, str. Independenței 1" } }), null);
  assert.equal(MIN_JOBS, 3);
});

test("only the last 12 months, only real timings, never the offer's own job, one span per job", () => {
  const b = book([
    ["2025-01-10", "2025-03-01", "Ialoveni"], // connected more than a year ago
    ["2026-06-01", "2026-06-01", "Ialoveni"], // connected the day it was signed: a record kept after the fact
    ["2026-06-01", "2026-05-01", "Ialoveni"], // connected before it was signed
    ["2026-06-01", "2026-07-01", "Ialoveni"],
    ["2026-06-01", "2026-07-11", "Ialoveni"],
  ]);
  assert.equal(gridTiming({ ...b, target: { address: "Ialoveni" } }), null);
  // a job without an online signature has no start day and is left out
  b.signedAt.delete("p3");
  b.subs.push({ id: "s9", project_id: "p4", operator: "premier", status: "connected", updated_at: "2026-01-01T00:00:00Z" });
  assert.equal(gridTiming({ ...b, target: { address: "Ialoveni" } }), null);
  const c = book([["2026-05-01", "2026-06-10", "Ialoveni"], ["2026-05-01", "2026-06-20", "Ialoveni"], ["2026-05-01", "2026-06-30", "Ialoveni"]]);
  assert.equal(gridTiming({ ...c, target: { address: "Ialoveni", projectId: "p0" } }), null);
  assert.deepEqual(gridTiming({ ...c, target: { address: "Ialoveni" } }), { days: 50, n: 3, area: "raion", id: "ialoveni" });
});

test("a stored figure is shown only when it is whole and plausible", () => {
  assert.deepEqual(cleanGridTiming({ days: 47, n: 5, area: "raion", id: "ialoveni" }), { days: 47, n: 5, area: "raion", id: "ialoveni" });
  assert.deepEqual(cleanGridTiming({ days: 47, n: 5, area: "operator", id: "rednord" }), { days: 47, n: 5, area: "operator", id: "rednord" });
  assert.equal(cleanGridTiming({ days: 47, n: 2, area: "raion", id: "ialoveni" }), null);
  assert.equal(cleanGridTiming({ days: 47, n: 5, area: "raion", id: "atlantis" }), null);
  assert.equal(cleanGridTiming({ days: "47<b>", n: 5, area: "raion", id: "ialoveni" }), null);
  assert.equal(cleanGridTiming(undefined), null);
});

test("frozen when the offer is made, then shown under the stages of work on the web offer and in the PDF", () => {
  const snap = readFileSync(new URL("./proposalSnapshot.js", import.meta.url), "utf8");
  assert.match(snap, /gridTiming = await loadGridTiming\(sb, p\)/);
  const pub = readFileSync(new URL("./proposalPublic.js", import.meta.url), "utf8");
  assert.match(pub, /gridTiming: cleanGridTiming\(prop\.snapshot\.gridTiming\)/);
  for (const f of ["OfferView.jsx", "PrintSheet.jsx"]) {
    const src = readFileSync(new URL(`../app/p/[code]/${f}`, import.meta.url), "utf8");
    assert.match(src, /q4_grid_typical/, f);
  }
  const text = readFileSync(new URL("../app/p/[code]/text.js", import.meta.url), "utf8");
  const line = text.split("\n").find((l) => l.includes("q4_grid_typical:"));
  // said as experience, never as a promise, in every language
  assert.match(line, /Not a promised date/);
  assert.match(line, /Nu este un termen garantat/);
  assert.match(line, /Это не гарантированный срок/);
});
