import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { queueNear, queueAt, pointKey, atPoint, QUEUE_MAX } from "./gridQueue.js";
import { queueEnabled, queueSnapshot } from "./gridQueueData.js";
import { MD_GRID_QUEUE } from "./data/mdGridQueue.js";

const row = (no, x = {}) => ({ no, ref: "r" + no, issued: "2026-01-01", until: "2027-06-01", tech: ["pv"], mw: 5, kv: 10, pt: "Olanesti", ptKind: "sub", flex: false, place: "X", raion: "x", lat: 46.5, lon: 29.9, ...x });
const SNAP = {
  register: { asOf: "2026-12-30", url: "u1" }, waitlist: { asOf: "2026-12-11", url: "u2" },
  approved: [row(1), row(2, { until: "2026-12-31", mw: 7 }), row(3, { lat: 47.9, mw: 9 }), row(4, { lat: null, lon: null, pt: "Cimislia - Olanesti", ptKind: "line" })],
  waiting: [{ no: 1, asked: "2026-08-01", place: "Y", tech: ["wind"], mw: 20, prio: "", pt: "Olanesti", ptKind: "sub", kv: 110, why: ["LEA 110 kV A - B"], lat: 46.55, lon: 29.9 }],
};
const AT = { lat: 46.5, lon: 29.9, today: "2027-01-01" };

test("the queue near a site counts approved, past their date and waiting apart", () => {
  const q = queueNear(SNAP, { ...AT, km: 25 });
  assert.deepEqual(q.approved, { n: 1, mw: 5 });
  assert.deepEqual(q.lapsed, { n: 1, mw: 7 });
  assert.deepEqual(q.waiting, { n: 1, mw: 20 });
  assert.deepEqual(q.overloaded, ["LEA 110 kV A - B"]);
  assert.deepEqual(q.rows.map((r) => r.state), ["lapsed", "approved", "waiting"]);
  assert.equal(q.old, null);
  // all Moldova: the one with no place on the map still counts in the total
  assert.deepEqual(q.total.approved, { n: 3, mw: 19 });
});

test("an approval still holds on the day printed, and an old copy of the lists says how old it is", () => {
  assert.equal(queueNear(SNAP, { ...AT, today: "2026-12-31" }).lapsed.n, 0);
  assert.equal(queueNear(SNAP, { ...AT, today: "2027-04-01" }).old, 92);
});

test("no site, no answer; a long list is cut and says by how much", () => {
  assert.equal(queueNear(SNAP, { lat: NaN, lon: 29, today: "2027-01-01" }), null);
  const many = { ...SNAP, approved: Array.from({ length: QUEUE_MAX + 5 }, (_, i) => row(i + 1)), waiting: [] };
  const q = queueNear(many, { ...AT, km: 15 });
  assert.equal(q.rows.length, QUEUE_MAX); assert.equal(q.more, 5); assert.equal(q.approved.n, QUEUE_MAX + 5);
});

test("a substation is found under the names the map and the lists give it; a line is never one", () => {
  for (const n of ["PDC-191 „Olănești”", "Stația electrică Olănești 110/35/10 kV", "Olanesti", "ПС Olanesti"]) assert.equal(pointKey(n), "olanesti", n);
  assert.equal(atPoint(SNAP.approved[3], "Olănești"), false);
  assert.equal(atPoint(SNAP.approved[0], ""), false);
  const at = queueAt(SNAP, "Olănești", "2027-01-01");
  assert.deepEqual([at.approved, at.waiting], [{ n: 2, mw: 14 }, { n: 1, mw: 20 }]);
  assert.equal(queueAt(SNAP, "Nowhere", "2027-01-01"), null);
});

test("the switch: off on the live site until set, on in a preview and on a laptop", () => {
  assert.equal(queueEnabled({ VERCEL_ENV: "production", NODE_ENV: "production" }), false);
  assert.equal(queueEnabled({ NODE_ENV: "production" }), false);
  assert.equal(queueEnabled({ VERCEL_ENV: "production", GRID_QUEUE: "On" }), true);
  assert.equal(queueEnabled({ VERCEL_ENV: "preview", NODE_ENV: "production" }), true);
  assert.equal(queueEnabled({ VERCEL_ENV: "preview", GRID_QUEUE: "off" }), false);
  assert.equal(queueEnabled({ NODE_ENV: "development" }), true);
  assert.equal(queueSnapshot({ GRID_QUEUE: "off" }), null);
  assert.equal(queueSnapshot({ GRID_QUEUE: "on" }), MD_GRID_QUEUE);
});

test("the data holds no applicant: only the fields known, and no company form in any text", () => {
  const A = ["no", "ref", "issued", "until", "tech", "mw", "kv", "pt", "ptKind", "flex", "place", "raion", "lat", "lon"];
  const W = ["no", "asked", "tech", "mw", "prio", "pt", "ptKind", "kv", "why", "place", "raion", "lat", "lon"];
  for (const r of MD_GRID_QUEUE.approved) for (const k of Object.keys(r)) assert.ok(A.includes(k), k);
  for (const r of MD_GRID_QUEUE.waiting) for (const k of Object.keys(r)) assert.ok(W.includes(k), k);
  assert.ok(!/S\.?R\.?L|\bS\.A\b|Î\.?C\.?S|solicitant/i.test(JSON.stringify([MD_GRID_QUEUE.approved, MD_GRID_QUEUE.waiting])));
});

test("every project in the data stands in Moldova, with a power and a date", () => {
  assert.ok(MD_GRID_QUEUE.approved.length >= 20);
  for (const r of [...MD_GRID_QUEUE.approved, ...MD_GRID_QUEUE.waiting]) {
    assert.ok(r.lat > 45.4 && r.lat < 48.55 && r.lon > 26.5 && r.lon < 30.3, `${r.no} ${r.place}`);
    assert.ok(r.mw >= 0 && r.mw < 500 && r.tech.length, `${r.no}`);
    assert.match(r.until || r.asked, /^20\d\d-\d\d-\d\d$/);
  }
});

test("no client component imports the whole list (it would ship to every visitor)", () => {
  const offenders = [];
  const walk = (dir) => {
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
      const p = path.join(dir, e.name);
      if (e.isDirectory()) { if (e.name !== "node_modules" && !e.name.startsWith(".")) walk(p); continue; }
      if (!/\.(jsx?|mjs)$/.test(e.name)) continue;
      const src = fs.readFileSync(p, "utf8");
      if (/^\s*["']use client["']/.test(src) && /(from|import\()\s*["'][^"']*(mdGridQueue|gridQueueData|gridQueueSnapshot)(\.js)?["']/.test(src)) offenders.push(p);
    }
  };
  for (const r of ["app", "components"]) walk(r);
  assert.deepEqual(offenders, []);
});
