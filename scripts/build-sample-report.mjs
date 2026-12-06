// scripts/build-sample-report.mjs — the sample offer report shown on the homepage ("Ce primești"), made by the real check and the real report.
//
//   node scripts/build-sample-report.mjs            (needs the app running at BASE, default http://localhost:3000)
//
// The offer is the INVENTED "home" demonstration (app/_verify/demoData.json), with its one deliberately misread line corrected the way a person
// would correct it in the review. It is assessed by the running app's own /api/offer-assess (real sun data for its public demo address), then
// drawn by lib/offerReport.js exactly as a customer's report would be, with the report code "EXEMPLU". The report says it is an invented
// demonstration. Out: public/landing/v16/sample/report-<lang>.{avif,webp} (the first page, for the homepage) and sample-<lang>.pdf.
// Run it again after changing the engine, the report or its wording, so the sample stays what the product really makes.
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { renderReportHtml } from "../lib/offerReport.js";
import { wordsFor } from "../lib/verifyWords.js";
import { renderHtmlPdf } from "../lib/renderProposalPdf.js";
import { INTER_EMBED_CSS } from "../lib/interEmbed.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const require = createRequire(path.join(ROOT, "package.json"));
const sharp = require("sharp");
const puppeteer = require("puppeteer-core");
const BASE = process.env.BASE || "http://localhost:3000";
const OUT = path.join(ROOT, "public", "landing", "v16", "sample");
fs.mkdirSync(OUT, { recursive: true });

const demos = JSON.parse(fs.readFileSync(path.join(ROOT, "app", "_verify", "demoData.json"), "utf8"));
const home = demos.find((d) => d.id === "home");
const offer = JSON.parse(JSON.stringify(home.offer));
for (const f of home.flags) if (f.code === "line_math" && f.suggestion) {
  const l = offer.lines.find((x) => x.id === f.line);
  for (const [k, v] of Object.entries(f.suggestion)) { l[k].value = v; l[k].source = { kind: "user", page: null, label: "", quote: "", check: null }; }
}
const c = home.check;
const body = { offer, site: { market: "MD", operator: c.operator, kind: c.kind, profile: c.profile || null, address: c.address, aspect: Number(c.dir), angle: Number(c.tilt) }, use: { kwhYear: c.use }, lang: "ro" };
const res = await fetch(BASE + "/api/offer-assess", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
const json = await res.json();
if (!res.ok || !json.ok) throw new Error("the check failed: " + JSON.stringify(json).slice(0, 200));
// the same assessment draws the example offer label on the homepage and on the offer check's first screen (lib/sampleLabel.js)
fs.writeFileSync(path.join(ROOT, "app", "_landing", "sample-assessment.json"), JSON.stringify({ note: "INVENTED demonstration offer (app/_verify/demoData.json 'home'), assessed by the real engine. Made by scripts/build-sample-report.mjs.", madeOn: new Date().toISOString().slice(0, 10), assessment: json.assessment }) + "\n");
const today = new Date().toISOString().slice(0, 10);

const exe = process.env.CHROME_PATH || ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "/usr/bin/google-chrome"].find((p) => fs.existsSync(p));
const browser = await puppeteer.launch({ executablePath: exe, headless: true });
for (const lang of ["ro", "en", "ru"]) {
  const html = renderReportHtml({ assessment: json.assessment, notices: json.notices || {}, offer, site: { address: c.address }, id: "EXEMPLU", lang, t: wordsFor(lang), madeOn: today });
  // the first page as an image: the same document at A4 width, its margins drawn as padding
  const page = await browser.newPage();
  await page.setViewport({ width: 794, height: 1123, deviceScaleFactor: 2 });
  await page.emulateMediaFeatures([{ name: "prefers-color-scheme", value: "light" }]);
  await page.setContent(html, { waitUntil: "domcontentloaded" });
  await page.addStyleTag({ content: INTER_EMBED_CSS + "\nbody{padding:60px 57px}" });
  await page.evaluate(async () => { await document.fonts.ready; });
  const png = await page.screenshot({ clip: { x: 0, y: 0, width: 794, height: 1123 } });
  await page.close();
  for (const w of [700, 1100]) {
    const img = sharp(png).resize({ width: w });
    await img.clone().avif({ quality: 60 }).toFile(path.join(OUT, `report-${lang}-${w}.avif`));
    await img.clone().webp({ quality: 84 }).toFile(path.join(OUT, `report-${lang}-${w}.webp`));
  }
  const pdf = await renderHtmlPdf(html);
  fs.writeFileSync(path.join(OUT, `sample-${lang}.pdf`), pdf);
  console.log(lang, "image and", Math.round(pdf.length / 1024), "KB PDF");
}
await browser.close();
// the Ukrainian homepage shows the English sample (the report is made in Romanian, Russian and English)
for (const f of fs.readdirSync(OUT)) if (/-en[-.]/.test(f)) fs.copyFileSync(path.join(OUT, f), path.join(OUT, f.replace("-en", "-uk")));
console.log("sample report written to", path.relative(ROOT, OUT));
process.exit(0);
