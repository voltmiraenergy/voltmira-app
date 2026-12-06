// scripts/eval-offers.mjs: measures the proposal reader on real, anonymised proposals. This is the release gate for automatic reading:
// until docs/features/offer-reading-eval.md says "Gate: PASSED", the reader is experimental and no page may say it has been tested.
//
//   node scripts/eval-offers.mjs --check                       validate the truth files and show the sample mix; no model call, no cost
//   node scripts/eval-offers.mjs --yes [--model <id>]          read every sample with the model and write the report
//   options: --dir eval/samples   --lang ro   --limit 3 (a trial: writes eval/results/partial-*.md, never the gate report)
//            --price-in 5 --price-out 25 (per million tokens, to report a cost per proposal)
//
// Each sample is <name>.pdf, <name>.xlsx or <name>.csv with <name>.truth.json beside it (eval/truth.template.json). The file goes through
// exactly what the browser does (text rows from positions, the same masking, the same page choice) and then through readOffer, the code
// the route runs. The key is read from ANTHROPIC_API_KEY by the SDK and is never printed. Samples and per-value results stay in
// eval/samples and eval/results, which git ignores; the report in docs holds counts and field names only.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { unzipSync } from "fflate";
import { getDocumentProxy, extractTextItems } from "unpdf";
import { classifyFile, DOC_LIMITS, cleanText } from "../lib/docLimits.js";
import { rowsFromItems } from "../lib/pdfRows.js";
import { readWorkbook } from "../lib/sheetRows.js";
import { readCsv } from "../lib/csvRead.js";
import { hasTextLayer } from "../lib/studyPages.js";
import { pickOfferPages } from "../lib/docPages.js";
import { redact } from "../lib/redact.js";
import { readOffer, OFFER_MODEL } from "../lib/offerReader.js";
import { compareSample, summarize, mixOf, evaluateGate, renderReport, checkTruth } from "../lib/evalOffers.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const flag = (n) => args.includes("--" + n);
const opt = (n, d) => { const i = args.indexOf("--" + n); return i >= 0 && args[i + 1] && !args[i + 1].startsWith("--") ? args[i + 1] : d; };

const dir = path.resolve(root, opt("dir", "eval/samples"));
const model = opt("model", OFFER_MODEL());
const lang = opt("lang", "ro");
const limit = Number(opt("limit", "0")) || 0;
const prices = opt("price-in") && opt("price-out") ? { in: Number(opt("price-in")), out: Number(opt("price-out")) } : null;

function discover() {
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir).filter((f) => /\.(pdf|xlsx|csv)$/i.test(f)).sort().map((f) => {
    const base = f.replace(/\.[^.]+$/, "");
    return { file: path.join(dir, f), truthFile: path.join(dir, base + ".truth.json") };
  });
}

function loadTruths(list) {
  const out = [], problems = [];
  list.forEach((s, i) => {
    if (!fs.existsSync(s.truthFile)) { problems.push(`sample ${i + 1}: no truth file`); return; }
    let truth;
    try { truth = JSON.parse(fs.readFileSync(s.truthFile, "utf8")); } catch { problems.push(`sample ${i + 1}: the truth file is not valid JSON`); return; }
    const p = checkTruth(truth);
    if (p.length) { problems.push(...p.map((x) => `sample ${i + 1}: ${x}`)); return; }
    out.push({ ...s, id: i + 1, truth });
  });
  return { samples: out, problems };
}

/** The text pages of a file, the way the browser's Worker reads it. */
async function pagesOf(bytes, name) {
  const c = classifyFile({ name, size: bytes.length, bytes });
  if (!c.ok) return { ok: false, code: c.code };
  if (c.kind === "pdf") {
    const pdf = await getDocumentProxy(bytes, { isEvalSupported: false, verbosity: 0 });
    try {
      const { items, totalPages } = await extractTextItems(pdf);
      const pages = items.slice(0, DOC_LIMITS.pdfPagesRead).map((it, i) => ({ n: i + 1, label: "", text: cleanText(rowsFromItems(it).join("\n"), DOC_LIMITS.charsPerPage) }));
      if (!hasTextLayer(pages.map((p) => p.text))) return { ok: false, code: "scan_pdf" };
      return { ok: true, kind: "pdf", pages, totalPages };
    } finally { try { await pdf.destroy(); } catch { /* nothing to release */ } }
  }
  if (c.kind === "xlsx") {
    const mod = await import("read-excel-file/universal");
    const r = await readWorkbook(bytes, { readXlsx: mod.default, unzipSync });
    return r.ok ? { ...r, kind: "xlsx" } : r;
  }
  const r = readCsv(bytes);
  return r.ok ? { ...r, kind: "csv" } : r;
}

const list = discover();
const { samples, problems } = loadTruths(list);
const mix = mixOf(samples.map((s) => ({ format: s.truth.format, language: s.truth.language, hasBattery: s.truth.hasBattery, topology: s.truth.topology })));
console.log(`Samples in ${path.relative(root, dir)}: ${list.length} files, ${samples.length} with a valid truth file.`);
console.log(`Mix: ${mix.pdf} PDF, ${mix.xlsx} Excel, ${mix.csv} CSV; ${mix.ro} Romanian, ${mix.ru} Russian, ${mix.en} English; ${mix.withBattery} with a battery, ${mix.hybrid} hybrid.`);
for (const p of problems) console.log("  problem: " + p);

if (flag("check")) process.exit(problems.length || !samples.length ? 1 : 0);
if (!samples.length || problems.length) { console.log("Nothing was run: fix the samples first (see eval/README.md)."); process.exit(2); }
if (!process.env.ANTHROPIC_API_KEY) { console.log("ANTHROPIC_API_KEY is not set in this environment, so nothing was run. The reader stays unverified."); process.exit(2); }
if (!flag("yes")) { console.log(`This would send the masked text of ${limit ? Math.min(limit, samples.length) : samples.length} proposals to ${model} and spend API credit. Run again with --yes to do it.`); process.exit(2); }

const { default: Anthropic } = await import("@anthropic-ai/sdk");
const client = new Anthropic({ timeout: 120_000, maxRetries: 2 });
const todo = limit ? samples.slice(0, limit) : samples;
const results = [], runs = [];

for (const s of todo) {
  const bytes = new Uint8Array(fs.readFileSync(s.file));
  const t0 = Date.now();
  let run = { ok: false, ms: 0 }, rows = [];
  try {
    const doc = await pagesOf(bytes, path.basename(s.file));
    if (doc.ok) {
      const chosen = new Set(pickOfferPages(doc.pages));
      const send = doc.pages.filter((p) => chosen.has(p.n)).map((p) => ({ n: p.n, label: p.label || "", text: redact(p.text).text }));
      const r = await readOffer(client, { pages: send, origin: doc.kind, lang, fileName: "", model });
      run = { ok: !!r.ok, ms: Date.now() - t0, tokensIn: r.usage ? r.usage.input : 0, tokensOut: r.usage ? r.usage.output : 0, code: r.ok ? null : r.code };
      if (r.ok) rows = compareSample(s.truth, r.offer, r.flags);
    } else run = { ok: false, ms: Date.now() - t0, code: doc.code };
  } catch (e) { run = { ok: false, ms: Date.now() - t0, code: "error" }; }
  if (!run.ok) {
    // a proposal that could not be read counts every stated field as missing
    rows = compareSample(s.truth, { stated: {}, claims: {}, terms: { payment: [] }, lines: [] }, []);
  }
  runs.push(run);
  results.push({ id: s.id, format: s.truth.format, run, rows });
  console.log(`  sample ${s.id}: ${run.ok ? "read" : "not read (" + run.code + ")"} in ${run.ms} ms, ${rows.filter((r) => r.status !== "correct").length} wrong or missing of ${rows.length}`);
}

const summary = summarize(results);
const gate = evaluateGate(summary, mixOf(todo.map((s) => ({ format: s.truth.format, language: s.truth.language, hasBattery: s.truth.hasBattery, topology: s.truth.topology }))));
const md = renderReport({ date: new Date().toISOString().slice(0, 10), model, mix: mixOf(todo.map((s) => ({ format: s.truth.format, language: s.truth.language, hasBattery: s.truth.hasBattery, topology: s.truth.topology }))), summary, gate, runs, prices });

const stamp = new Date().toISOString().replace(/[:.]/g, "-");
fs.mkdirSync(path.join(root, "eval", "results"), { recursive: true });
fs.writeFileSync(path.join(root, "eval", "results", stamp + ".json"), JSON.stringify({ model, lang, summary, results }, null, 2)); // values included: local only
if (limit && limit < samples.length) {
  const partial = path.join(root, "eval", "results", "partial-" + stamp + ".md");
  fs.writeFileSync(partial, md);
  console.log(`A trial run of ${todo.length}: report written to ${path.relative(root, partial)}. Only a full run writes the gate report.`);
} else {
  fs.writeFileSync(path.join(root, "docs", "features", "offer-reading-eval.md"), md);
  console.log("Report written to docs/features/offer-reading-eval.md");
}
console.log(`Overall ${(summary.overall * 100).toFixed(1)} % of ${summary.cases} cases; silent errors: ${summary.silent.length}; Gate: ${gate.passed ? "PASSED" : "NOT PASSED"}`);
if (gate.passed) console.log("To mark the reader validated, set validated and report in lib/readerStatus.js in the same commit as this report (lib/verifyPage.test.js checks they agree).");
process.exit(gate.passed ? 0 : 1);
