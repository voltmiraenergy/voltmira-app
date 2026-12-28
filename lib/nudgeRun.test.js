import { test } from "node:test";
import assert from "node:assert/strict";
import { fakeDb } from "./fakeDb.testutil.js";
import { dueNudges, sendNudge, notToNudge } from "./nudgeRun.js";

const old = new Date(Date.now() - 4 * 864e5).toISOString();
const ago = (d) => new Date(Date.now() - d * 864e5).toISOString();
const db0 = () => fakeDb({
  companies: [{ id: "C1", nudge_enabled: true, nudge_days: null }],
  projects: ["sent", "lost", "won", "draft", "sent", "sent"].map((status, i) => ({ id: `P${i + 1}`, status })),
  proposals: [1, 2, 3, 4, 5, 6].map((i) => ({ code: `c${i}`, project_id: `P${i}`, company_id: "C1", accepted_at: null, created_at: old, nudge_count: 0 })),
  proposal_events: [{ code: "c5", kind: "decline", created_at: ago(2) }, { code: "c6", kind: "decline", created_at: ago(3) }, { code: "c1", kind: "open", created_at: ago(1) }],
  proposal_versions: [{ code: "c5", version: 1, created_at: old }, { code: "c6", version: 2, created_at: ago(1) }],
});

test("follow-ups go only for offers still out: not lost, signed on paper, back in work, or declined", async () => {
  assert.deepEqual((await dueNudges(db0())).map((d) => d.code), ["c1", "c6"], "c6 got a new version after its decline");
});

test("checked again when sending, and nothing is sent when it cannot be checked", async () => {
  const db = db0();
  assert.deepEqual(await sendNudge(db, { code: "c2", tier: 0 }), { ok: true, skipped: true, reason: "not_out" });
  assert.deepEqual(await sendNudge(db, { code: "c5", tier: 0 }), { ok: true, skipped: true, reason: "declined" });
  delete db.T.proposal_events;
  assert.equal((await notToNudge(db, [{ code: "c1", project_id: "P1" }])).get("c1"), "unreadable");
  const noVersions = db0();
  delete noVersions.T.proposal_versions;
  assert.equal((await notToNudge(noVersions, [{ code: "c6", project_id: "P6" }])).get("c6"), "declined");
});
