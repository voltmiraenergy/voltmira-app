// The editor's saves: one at a time, the newest last, nothing lost on leaving (lib/saveQueue.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { createSaveQueue } from "./saveQueue.js";

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

test("typing quickly writes once, with the last state", async () => {
  const got = [];
  const q = createSaveQueue({ delay: 10, write: async (s) => { got.push(s); return true; } });
  q.push(1); q.push(2); q.push(3);
  assert.ok(q.dirty());
  await wait(30);
  assert.deepEqual(got, [3]);
  assert.ok(!q.dirty());
});

test("a slow older save never lands after a newer one", async () => {
  let db = null, under = 0, most = 0;
  const q = createSaveQueue({ delay: 1, write: async (s) => { under++; most = Math.max(most, under); await wait(s === "old" ? 40 : 1); db = s; under--; return true; } });
  q.push("old"); await wait(5);
  q.push("new");
  assert.equal(await q.flush(), true);
  assert.equal(db, "new");
  assert.equal(most, 1, "never two writes at once");
});

test("flush saves right away and says whether it was saved", async () => {
  let up = false; const got = [];
  const q = createSaveQueue({ delay: 5000, write: async (s) => { if (up) got.push(s); return up; } });
  q.push("a");
  assert.equal(await q.flush(), false, "not saved: the caller must not send the offer");
  assert.ok(q.dirty());
  up = true;
  assert.equal(await q.flush(), true, "the failed state is tried again");
  assert.deepEqual(got, ["a"]);
  assert.equal(await q.flush(), true);
  assert.deepEqual(got, ["a"], "nothing left: nothing written");
});

test("a write that throws counts as not saved", async () => {
  const q = createSaveQueue({ delay: 1, write: async () => { throw new Error("offline"); } });
  q.push(1);
  assert.equal(await q.flush(), false);
});
