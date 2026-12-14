// scripts/regression-update.mjs: record the regression offers' current results in lib/regression/expected.json (npm run regression:update).
//
// Run it only when a change to the results is intended. It prints which cases moved and in which parts; read the diff of expected.json before
// committing it, and say in the commit why the results moved. Nothing here reaches the network or a database.
import fs from "node:fs";
import { CASES, runCase, digestOf, EXPECTED_URL } from "../lib/regression/cases.js";

let before = {};
try { before = JSON.parse(fs.readFileSync(EXPECTED_URL, "utf8")); } catch { /* the first time */ }
const after = {};
for (const c of CASES) after[c.id] = digestOf(c, await runCase(c));

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const lines = [];
for (const id of Object.keys(after)) {
  if (!before[id]) { lines.push(`  new      ${id}`); continue; }
  const moved = Object.keys({ ...before[id], ...after[id] }).filter((k) => !same(before[id][k], after[id][k]));
  if (moved.length) lines.push(`  changed  ${id}: ${moved.join(", ")}`);
}
for (const id of Object.keys(before)) if (!after[id]) lines.push(`  removed  ${id}`);

fs.writeFileSync(EXPECTED_URL, JSON.stringify(after, null, 1) + "\n");
console.log(lines.length ? `Regression results recorded. What moved:\n${lines.join("\n")}` : "Regression results recorded. Nothing moved.");
