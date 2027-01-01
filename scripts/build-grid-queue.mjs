// scripts/build-grid-queue.mjs: brings the grid queue up to date. Reads
// Moldelectrica's register of connection approvals and its waiting list,
// checks them and writes lib/data/mdGridQueue.js.
//
//   npm run grid-queue                      finds the two newest lists on the operator's page and downloads them
//   npm run grid-queue -- --register a.pdf --waiting b.pdf    reads two files you downloaded yourself
//   add --dry to see what would change and write nothing
//
// The lists come out about once a month (https://moldelectrica.md/ro/network/access).
// Nothing is written when a list cannot be read with confidence: the file in
// the app then stays as it is. Applicants' names are dropped while reading.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { getDocumentProxy, extractTextItems } from "unpdf";
import { readTable, readApproval, readWaiting, latestDate, REGISTER_COLS, WAITING_COLS } from "../lib/gridQueueParse.js";
import { buildSnapshot, snapshotProblems, snapshotDiff, snapshotFile } from "../lib/gridQueueSnapshot.js";
import { MD_GRID_QUEUE } from "../lib/data/mdGridQueue.js";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const PAGE = "https://moldelectrica.md/ro/network/access";
const arg = (k) => { const i = process.argv.indexOf(k); return i > 0 ? process.argv[i + 1] : null; };
const DRY = process.argv.includes("--dry");

async function get(url) {
  const res = await fetch(url, { headers: { "user-agent": "VoltMira/1.0 (grid queue update)" }, signal: AbortSignal.timeout(60000) });
  if (!res.ok) throw new Error(`${url} answered ${res.status}`);
  return res;
}

/** The newest list of a kind linked on the operator's page, by the date in its address (only files on the operator's own site). */
function newest(html, folder) {
  const links = [...html.matchAll(/href\s*=\s*["']([^"']+\.pdf)["']/gi)].map((m) => { try { return new URL(m[1].replace(/&amp;/g, "&"), PAGE); } catch { return null; } })
    .filter((u) => u && u.hostname === "moldelectrica.md" && u.pathname.startsWith(`/files/docs/${folder}/`))
    .map((u) => ({ url: u.href, day: latestDate(decodeURIComponent(u.pathname)) })).filter((x) => x.day);
  return links.sort((a, b) => (a.day < b.day ? 1 : -1))[0] || null;
}

async function pagesOf(bytes) {
  const doc = await getDocumentProxy(new Uint8Array(bytes));
  return (await extractTextItems(doc)).items;
}

async function main() {
  const files = { register: arg("--register"), waiting: arg("--waiting") };
  let reg, wait;
  if (files.register && files.waiting) {
    reg = { bytes: fs.readFileSync(files.register), url: PAGE };
    wait = { bytes: fs.readFileSync(files.waiting), url: PAGE };
  } else {
    const html = await (await get(PAGE)).text();
    const r = newest(html, 14), w = newest(html, 15);
    if (!r || !w) throw new Error("the operator's page no longer links the two lists where they used to be");
    console.log(`Register: ${r.url}\nWaiting list: ${w.url}`);
    reg = { bytes: await (await get(r.url)).arrayBuffer(), url: r.url };
    wait = { bytes: await (await get(w.url)).arrayBuffer(), url: w.url };
  }
  const R = readTable(await pagesOf(reg.bytes), REGISTER_COLS), W = readTable(await pagesOf(wait.bytes), WAITING_COLS);
  // the date printed in each list's own title, not the file's name: one of them has been named with the wrong month before
  const { snapshot, unplaced, unsure, bad } = buildSnapshot({
    register: { asOf: latestDate(R.title), url: reg.url }, waitlist: { asOf: latestDate(W.title), url: wait.url },
    approvals: R.rows.map(readApproval), waiting: W.rows.map(readWaiting),
  });
  const problems = [...snapshotProblems(snapshot, MD_GRID_QUEUE), ...bad.map((b) => `could not read ${b}`)];
  const d = snapshotDiff(snapshot, MD_GRID_QUEUE);
  const say = (t, rows) => { if (rows.length) console.log(`${t}:\n${rows.map((r) => `  ${r.ref || r.asked}, ${r.place}, ${r.mw} MW, ${r.pt}`).join("\n")}`); };
  console.log(`\nRegister as of ${snapshot.register.asOf}: ${snapshot.approved.length} approvals. Waiting list as of ${snapshot.waitlist.asOf}: ${snapshot.waiting.length} projects.`);
  say("New approvals", d.added); say("No longer in the register", d.gone); say("New on the waiting list", d.waitAdded); say("Left the waiting list", d.waitGone);
  if (unsure.length) console.log(`Placed by a guess, worth a look:\n  ${unsure.join("\n  ")}`);
  if (unplaced.length) console.log(`Not placed on the map:\n  ${unplaced.join("\n  ")}`);
  if (problems.length) { console.error(`\nNothing was written:\n  ${problems.join("\n  ")}`); process.exit(1); }
  if (DRY) { console.log("\nDry run: nothing written."); return; }
  fs.writeFileSync(path.join(ROOT, "lib/data/mdGridQueue.js"), snapshotFile(snapshot));
  console.log("\nWrote lib/data/mdGridQueue.js. Run npm test, then publish as usual.");
}

main().catch((e) => { console.error(`Nothing was written: ${e.message}`); process.exit(1); });
