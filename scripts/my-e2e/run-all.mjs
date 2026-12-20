// scripts/my-e2e/run-all.mjs: runs the seven My VoltMira browser journeys one after another and prints one summary.
//   node scripts/my-e2e/run-all.mjs            all seven
//   node scripts/my-e2e/run-all.mjs 1 3        only journeys 1 and 3
// The app and the sign-in look-alike must already be running (scripts/my-e2e/README.md). Exit code 0 only if every check passed.
import { spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const wanted = process.argv.slice(2).filter((a) => /^[1-7]$/.test(a));
const list = wanted.length ? wanted : ["1", "2", "3", "4", "5", "6", "7"];
const TITLES = {
  1: "sign-in (code, wrong code, link), properties, sign-out, link sign-in keeps its destination, Continue with Google (where switched on)",
  2: "Discover with a property prefilled, saved from the result page",
  3: "Verify saved, shown by the shared renderer, signed-out path saves after sign-in",
  4: "every page at 320 to 1920 px in English, Romanian and Russian: no overflow, no CSP violation, no console error",
  5: "settings: language, delete saved data, delete account",
  6: "the homepage: the first screen shows the whole job, both tools work from it, navigation and language, no layout shift, no overflow at six widths in three languages",
  7: "the sun on the homepage: the real sun for the Moldovan clock, drag and keyboard, the instrument's real numbers, an estimate switches to the visitor's roof, night, reduced motion, no JavaScript, phone",
};

function run(n) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [path.join(HERE, `journey${n}.mjs`)], { env: process.env, stdio: ["ignore", "pipe", "pipe"] });
    let out = "";
    child.stdout.on("data", (d) => { out += d; });
    child.stderr.on("data", (d) => { out += d; });
    child.on("close", (code) => resolve({ n, code, out }));
  });
}

let pass = 0, fail = 0, crashed = 0;
for (const n of list) {
  console.log(`\n=== Journey ${n}: ${TITLES[n]}`);
  const r = await run(n);
  const lines = r.out.split("\n");
  const p = lines.filter((l) => l.startsWith("PASS ")).length;
  const f = lines.filter((l) => l.startsWith("FAIL ")).length;
  const err = lines.filter((l) => l.startsWith("ERROR "));
  for (const l of lines.filter((x) => x.startsWith("FAIL ") || x.startsWith("ERROR "))) console.log(l.slice(0, 400));
  console.log(`    ${p} passed, ${f} failed${err.length ? `, stopped early: ${err[0].slice(0, 200)}` : ""}`);
  pass += p; fail += f; if (err.length || (r.code !== 0 && !f)) crashed += 1;
}
console.log(`\nTOTAL: ${pass} checks passed, ${fail} failed, ${crashed} journey(s) stopped early`);
process.exitCode = fail || crashed ? 1 : 0;
