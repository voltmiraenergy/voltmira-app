// scripts/funnel-counts.mjs: the offer check's daily totals (lib/funnelCount.js, docs/verify/funnel-counts.md), added up by week.
//
//   node --env-file=<a file with that environment's Upstash> scripts/funnel-counts.mjs [--from 2026-12-01] [--to 2026-12-31]
//
// Read-only: one MGET per day, nothing is written or deleted. The Upstash address and token come from UPSTASH_REDIS_REST_URL and
// UPSTASH_REDIS_REST_TOKEN and are never printed. Production and staging have separate Upstash databases: the file you pass decides
// which one is read. Without --from, the last four weeks. With tens of people, a difference between weeks is a direction, not proof.
import { pathToFileURL } from "node:url";
import { COUNTERS, COUNT_DAYS, countDay, dayKeys, daysBetween, weeklyTotals } from "../lib/funnelCount.js";

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

export function parseArgs(argv, today = countDay()) {
  const get = (name) => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined; };
  const to = get("--to") || today;
  const from = get("--from") || countDay(Date.parse(to + "T00:00:00Z") - 27 * 86_400_000);
  if (!DAY_RE.test(from) || !DAY_RE.test(to) || Number.isNaN(Date.parse(from)) || Number.isNaN(Date.parse(to))) return { error: "--from and --to are days: 2026-12-01" };
  if (from > to) return { error: "--from is after --to" };
  if (daysBetween(from, to).length > COUNT_DAYS) return { error: `at most ${COUNT_DAYS} days: older totals are gone` };
  return { from, to };
}

/** one week as plain lines: each step with its languages, then the share of checks that went on to a report or a save */
export function formatWeek(w) {
  const langs = (m) => Object.entries(m).filter(([, n]) => n > 0).sort(([a], [b]) => a.localeCompare(b)).map(([l, n]) => `${l} ${n}`).join(", ");
  const lines = [`Week of ${w.week}`];
  for (const s of COUNTERS) lines.push(`  ${s.padEnd(12)}${String(w.total[s]).padStart(6)}${w.total[s] ? `   (${langs(w.byLang[s])})` : ""}`);
  const checks = w.total.check_done;
  if (checks > 0) {
    const pct = (n) => `${Math.round((n / checks) * 100)}%`;
    lines.push(`  of ${checks} checks: report ${pct(w.total.report_done)}, saved ${pct(w.total.saved)}`);
  }
  const reads = w.total.read_ok + w.total.read_fail;
  if (reads > 0) lines.push(`  of ${reads} readings: ${Math.round((w.total.read_ok / reads) * 100)}% worked`);
  return lines.join("\n");
}

async function mget(base, token, keys) {
  const res = await fetch(base, { method: "POST", headers: { Authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify(["MGET", ...keys]), cache: "no-store", signal: AbortSignal.timeout(10_000) });
  if (!res.ok) throw new Error(`Upstash answered ${res.status}`);
  const out = await res.json();
  if (!Array.isArray(out.result)) throw new Error("Upstash answered without a result");
  return out.result;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.error) { console.error(args.error); process.exit(2); }
  const url = process.env.UPSTASH_REDIS_REST_URL, token = process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!url || !token) { console.error("UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN are not set. Pass the environment with --env-file."); process.exit(2); }
  const base = String(url).replace(/\/+$/, "");
  const rows = [];
  for (const day of daysBetween(args.from, args.to)) {
    const keys = dayKeys(day);
    let values;
    try { values = await mget(base, token, keys.map((k) => k.key)); } catch (e) { console.error(`${day}: ${e.message}`); process.exit(1); }
    keys.forEach((k, i) => { if (values[i] != null) rows.push({ day, step: k.step, lang: k.lang, n: Number(values[i]) }); });
  }
  const weeks = weeklyTotals(rows);
  console.log(`Offer check totals, ${args.from} to ${args.to} (UTC days, weeks from Monday)\n`);
  if (!weeks.length) { console.log("No totals in this range. Counting may be off (FUNNEL_COUNT, the privacy lock, or Upstash)."); return; }
  console.log(weeks.map(formatWeek).join("\n\n"));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
