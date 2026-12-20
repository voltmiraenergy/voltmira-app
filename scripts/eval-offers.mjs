// scripts/eval-offers.mjs: measures the proposal reader on real, anonymised proposals. This is the release gate for automatic reading:
// until docs/features/offer-reading-eval.md says "Gate: PASSED", the reader is experimental, production reads offers only in a labelled
// pilot, and no page may say it has been tested. No accuracy may be stated until the same report says "Accuracy claim gate: PASSED".
// (docs/verify/reader-evaluation.md)
//
//   node scripts/eval-offers.mjs --check                       validate the samples and truth files and show the mix; no model call, no cost
//   node scripts/eval-offers.mjs --yes [--model <id>]          read every sample with the model and write the report
//   options: --dir eval/samples   --lang ro   --limit 3 (a trial: writes eval/results/partial-*.md, never the gate report)
//            --price-in 5 --price-out 25 (per million tokens, to report a cost per proposal)
//
// A sample is <name>.pdf, <name>.xlsx or <name>.csv with <name>.truth.json beside it, or a folder <name>/ with truth.json inside for a
// photo, a scan or a set of documents (eval/truth.template.json, eval/README.md). Every document goes through exactly what the browser
// does: text rows from positions, the same masking, the same page choice, or page images at the size the page sends them; then readOffer,
// the code the route runs, once per document with the document's id (D1, D2, ...), and the readings put together by mergeReadings, as
// the page does. The key is read from ANTHROPIC_API_KEY by the SDK and is never printed. Samples and per-value results stay in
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
import { normalizeOffer } from "../lib/offerModel.js";
import { mergeReadings } from "../lib/docMerge.js";
import { readOffer, OFFER_MODEL } from "../lib/offerReader.js";
import { compareSample, summarize, mixOf, evaluateGate, renderReport, checkTruth, CLAIM_GATE } from "../lib/evalOffers.js";
import { samplesIn, pageImages, isImageName, IMAGE_PROBLEMS } from "../lib/evalSamples.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const flag = (n) => args.includes("--" + n);
const opt = (n, d) => { const i = args.indexOf("--" + n); return i >= 0 && args[i + 1] && !args[i + 1].startsWith("--") ? args[i + 1] : d; };

const dir = path.resolve(root, opt("dir", "eval/samples"));
const model = opt("model", OFFER_MODEL());
const lang = opt("lang", "ro");
const limit = Number(opt("limit", "0")) || 0;
const prices = opt("price-in") && opt("price-out") ? { in: Number(opt("price-in")), out: Number(opt("price-out")) } : null;

/** Every sample in the folder: where its truth file is, and the folder its documents are in. */
function discover() {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true }).map((e) => ({ name: e.name, dir: e.isDirectory() }));
  return samplesIn(entries).map((s) => s.kind === "file"
    ? { file: s.name, folder: dir, truthFile: path.join(dir, s.name.replace(/\.[^.]+$/, "") + ".truth.json") }
    : { file: null, folder: path.join(dir, s.name), truthFile: path.join(dir, s.name, "truth.json") });
}

/** The documents of a sample: the text file itself, or the ones its truth file lists. */
const documentsOf = (s, truth) => (s.file ? [{ files: [s.file] }] : truth.documents);

/** Problems a run would hit that cost nothing to find: a sample of the wrong shape, a file that is not there, a picture the page would not send. */
function fileProblems(s, truth) {
  const out = [];
  if (s.file && ["photo", "scan", "set"].includes(truth.format)) out.push(`a ${truth.format} sample must be a folder with truth.json inside`);
  if (!s.file && ["pdf", "xlsx", "csv"].includes(truth.format)) out.push("a folder sample must be a photo, a scan or a set");
  if (out.length) return out;
  for (const [i, d] of documentsOf(s, truth).entries()) {
    const missing = d.files.filter((f) => !fs.existsSync(path.join(s.folder, f)));
    if (missing.length) { out.push(`document ${i + 1}: ${missing.length} listed file(s) not in the folder`); continue; }
    if (d.files.every(isImageName)) {
      const p = pageImages(d.files.map((f) => ({ name: f, bytes: new Uint8Array(fs.readFileSync(path.join(s.folder, f))) })));
      if (!p.ok) out.push(`document ${i + 1}${p.page ? `, page ${p.page}` : ""}: ${IMAGE_PROBLEMS[p.code]}`);
    }
  }
  return out;
}

function loadTruths(list) {
  const out = [], problems = [];
  list.forEach((s, i) => {
    if (!fs.existsSync(s.truthFile)) { problems.push(`sample ${i + 1}: no truth file`); return; }
    let truth;
    try { truth = JSON.parse(fs.readFileSync(s.truthFile, "utf8")); } catch { problems.push(`sample ${i + 1}: the truth file is not valid JSON`); return; }
    const p = checkTruth(truth);
    if (!p.length) p.push(...fileProblems(s, truth));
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
      // a PDF without text is a scan: the page draws its pages as pictures, which this script cannot do; export them into a scan folder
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

const describe = (t) => ({ format: t.format, language: t.language, hasBattery: t.hasBattery, topology: t.topology });
const list = discover();
const { samples, problems } = loadTruths(list);
const mix = mixOf(samples.map((s) => describe(s.truth)));
console.log(`Samples in ${path.relative(root, dir)}: ${list.length}, ${samples.length} ready.`);
console.log(`Mix: ${mix.pdf} PDF, ${mix.xlsx} Excel, ${mix.csv} CSV, ${mix.photo} photo, ${mix.scan} scan, ${mix.sets} document sets; ${mix.ro} Romanian, ${mix.ru} Russian, ${mix.en} English; ${mix.withBattery} with a battery, ${mix.hybrid} hybrid.`);
for (const p of problems) console.log("  problem: " + p);

if (flag("check")) process.exit(problems.length || !samples.length ? 1 : 0);
if (!samples.length || problems.length) { console.log("Nothing was run: fix the samples first (see eval/README.md)."); process.exit(2); }
if (!process.env.ANTHROPIC_API_KEY) { console.log("ANTHROPIC_API_KEY is not set in this environment, so nothing was run. The reader stays unverified."); process.exit(2); }
const todo = limit ? samples.slice(0, limit) : samples;
if (!flag("yes")) { console.log(`This would send ${todo.length} proposals to ${model} (text after the same masking as the page, page images exactly as they are in the folder) and spend API credit. Run again with --yes to do it.`); process.exit(2); }

const { default: Anthropic } = await import("@anthropic-ai/sdk");
const client = new Anthropic({ timeout: 120_000, maxRetries: 2 });

/** One document read the way the page reads it. */
async function readDocument(folder, d, id) {
  if (d.files.every(isImageName)) {
    const p = pageImages(d.files.map((f) => ({ name: f, bytes: new Uint8Array(fs.readFileSync(path.join(folder, f))) })));
    if (!p.ok) return { ok: false, code: p.code };
    const r = await readOffer(client, { images: p.images, origin: "scan", lang, fileName: "", doc: id, model });
    return { ...r, meta: { id, role: "offer", name: "", kind: "image", mode: "image", pages: p.images.length, read: !!r.ok } };
  }
  const name = d.files[0];
  const doc = await pagesOf(new Uint8Array(fs.readFileSync(path.join(folder, name))), name);
  if (!doc.ok) return { ok: false, code: doc.code };
  const chosen = new Set(pickOfferPages(doc.pages));
  const send = doc.pages.filter((p) => chosen.has(p.n)).map((p) => ({ n: p.n, label: p.label || "", text: redact(p.text).text }));
  const r = await readOffer(client, { pages: send, origin: doc.kind, lang, fileName: "", doc: id, model });
  return { ...r, meta: { id, role: "offer", name: "", kind: doc.kind, mode: "text", pages: doc.pages.length, read: !!r.ok } };
}

const results = [], runs = [];
for (const s of todo) {
  const t0 = Date.now();
  const docs = documentsOf(s, s.truth);
  const offers = [], metas = [], codes = [];
  let tokensIn = 0, tokensOut = 0;
  for (const [i, d] of docs.entries()) {
    const id = "D" + (i + 1);
    let r;
    try { r = await readDocument(s.folder, d, id); } catch { r = { ok: false, code: "error" }; }
    if (r.usage) { tokensIn += r.usage.input || 0; tokensOut += r.usage.output || 0; }
    if (r.ok) { offers.push({ doc: id, offer: normalizeOffer(r.offer), flags: r.flags || [] }); metas.push(r.meta); }
    else codes.push(`${id} ${r.code}`);
  }
  // like the page: whatever was read is put together; a sample with nothing read counts every stated value as missing
  const merged = offers.length ? mergeReadings({ documents: metas, offers }) : null;
  const rows = merged
    ? compareSample(s.truth, merged.offer, merged.flags)
    : compareSample(s.truth, { stated: {}, claims: {}, terms: { payment: [] }, lines: [] }, []);
  const run = { ok: !!merged, ms: Date.now() - t0, tokensIn, tokensOut, code: codes.join(", ") || null, documents: docs.length, documentsRead: offers.length };
  runs.push(run);
  results.push({ id: s.id, format: s.truth.format, run, rows });
  console.log(`  sample ${s.id}: ${run.ok ? `read (${offers.length} of ${docs.length} documents)` : "not read"}${run.code ? " [" + run.code + "]" : ""} in ${run.ms} ms, ${rows.filter((r) => r.status !== "correct").length} wrong or missing of ${rows.length}`);
}

const summary = summarize(results);
const ranMix = mixOf(todo.map((s) => describe(s.truth)));
const gate = evaluateGate(summary, ranMix);
const claim = evaluateGate(summary, ranMix, CLAIM_GATE);
const md = renderReport({ date: new Date().toISOString().slice(0, 10), model, mix: ranMix, summary, gate, claim, runs, prices });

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
console.log(`Overall ${summary.overall == null ? "n/a" : (summary.overall * 100).toFixed(1) + " %"} of ${summary.cases} cases; silent errors: ${summary.silent.length}; Gate: ${gate.passed ? "PASSED" : "NOT PASSED"}; Accuracy claim gate: ${claim.passed ? "PASSED" : "NOT PASSED"}`);
if (gate.passed) console.log("To let production read offers without the pilot label, set validated and report in lib/readerStatus.js in the same commit as this report (lib/verifyPage.test.js checks they agree).");
if (claim.passed) console.log("To allow a statement of accuracy, also set accuracyClaim in lib/readerStatus.js in that commit.");
process.exit(gate.passed ? 0 : 1);
