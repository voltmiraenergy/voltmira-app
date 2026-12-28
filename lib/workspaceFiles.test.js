import { test } from "node:test";
import assert from "node:assert/strict";
import { removeWorkspaceFiles, removeProjectFiles } from "./workspaceFiles.js";

const CO = "11111111-1111-4111-8111-111111111111", OTHER = "22222222-2222-4222-8222-222222222222";
const P1 = "33333333-3333-4333-8333-333333333333", P2 = "44444444-4444-4444-8444-444444444444";

/** storage as Supabase answers it: one level at a time, folders with a null id */
function fake(files) {
  return { files, from: (b) => ({
    async list(folder, { limit, offset }) {
      const names = new Map();
      for (const f of files[b] || []) {
        if (!f.startsWith(folder + "/")) continue;
        const [head, ...rest] = f.slice(folder.length + 1).split("/");
        names.set(head, rest.length ? null : f);
      }
      return { data: [...names].map(([name, id]) => ({ name, id })).slice(offset, offset + limit), error: null };
    },
    async remove(paths) { files[b] = files[b].filter((f) => !paths.includes(f)); return { error: null }; },
  }) };
}

test("a deleted workspace takes its files with it, and nobody else's", async () => {
  const many = Array.from({ length: 230 }, (_, i) => `${CO}/${P1}/${i}.jpg`);
  const s = fake({
    "public-media": [`logos/${CO}/logo.png`, `roofs/${CO}/${P1}-1.jpg`, `avatars/${P2}/avatar.png`, `logos/${OTHER}/logo.png`],
    "job-photos": [...many, `${OTHER}/x/1.jpg`], "pay-proofs": [`${CO}/m/1.pdf`], "service-photos": [], "deal-docs": [`${CO}/p/pl/item/a.pdf`],
  });
  const r = await removeWorkspaceFiles(s, CO, [P2]);
  assert.deepEqual(r.failed, []);
  assert.deepEqual(s.files, { "public-media": [`logos/${OTHER}/logo.png`], "job-photos": [`${OTHER}/x/1.jpg`], "pay-proofs": [], "service-photos": [], "deal-docs": [] });
});

test("no workspace id removes nothing", async () => {
  const s = fake({ "job-photos": [`${CO}/a/1.jpg`] });
  assert.equal((await removeWorkspaceFiles(s, "")).removed, 0);
  assert.equal(s.files["job-photos"].length, 1);
});

test("a deleted quote takes only its own photos", async () => {
  const s = fake({ "job-photos": [`${CO}/${P1}/1.jpg`, `${CO}/${P2}/1.jpg`], "public-media": [`roofs/${CO}/${P1}-9.jpg`, `roofs/${CO}/${P2}-9.jpg`] });
  await removeProjectFiles(s, CO, P1);
  assert.deepEqual(s.files, { "job-photos": [`${CO}/${P2}/1.jpg`], "public-media": [`roofs/${CO}/${P2}-9.jpg`] });
});
