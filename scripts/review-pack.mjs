// scripts/review-pack.mjs: the engineering review pack (npm run review:pack). For every regression offer (lib/regression/cases.js) it writes
// what the check concluded and how: the full assessment as JSON (every finding with its rule, inputs, sources, assumptions and limits, and the
// run's versions), and the report in English and Romanian as HTML, plus PDF with --pdf (drawn by the same renderer as the site, with a local
// Chrome or Edge). With them: the methods (docs/engineering/methods.md), the reviewer's guide (docs/engineering/review-pack.md) and an index.
//
//   node scripts/review-pack.mjs [--out out/review-pack] [--pdf]
//
// Every offer and home in it is invented and the sun is recorded, so the pack holds no one's data and can be sent as it is. Run from the
// repository's root. Nothing is fetched and nothing is stored anywhere but the output folder (out/ is not committed).
import fs from "node:fs";
import path from "node:path";
import { CASES, runCase, digestOf, REGRESSION_TODAY } from "../lib/regression/cases.js";
import { renderReportHtml } from "../lib/offerReport.js";
import { wordsFor } from "../lib/verifyWords.js";
import { normalizeOffer } from "../lib/offerModel.js";

const args = process.argv.slice(2);
const at = args.indexOf("--out");
const OUT = path.resolve(at >= 0 && args[at + 1] ? args[at + 1] : "out/review-pack");
const PDF = args.includes("--pdf");
const LANGS = ["en", "ro"];

fs.mkdirSync(OUT, { recursive: true });
const pdfLib = PDF ? await import("../lib/renderProposalPdf.js") : null;
const render = pdfLib ? pdfLib.renderHtmlPdf : null;
const rows = [];
let n = 0;
for (const c of CASES) {
  n++;
  const dir = path.join(OUT, `${String(n).padStart(2, "0")}-${c.id}`);
  fs.mkdirSync(dir, { recursive: true });
  const r = await runCase(c);
  const d = digestOf(c, r);
  fs.writeFileSync(path.join(dir, "assessment.json"), JSON.stringify(r.json.assessment, null, 1) + "\n");
  fs.writeFileSync(path.join(dir, "request.json"), JSON.stringify({ ...c.body, use: c.body.use && c.body.use.hourly ? { ...c.body.use, hourly: `[${c.body.use.hourly.length} hourly values, invented]` } : c.body.use }, null, 1) + "\n");
  fs.writeFileSync(path.join(dir, "summary.json"), JSON.stringify(d, null, 1) + "\n");
  const files = ["request.json", "assessment.json", "summary.json"];
  for (const lang of LANGS) {
    const html = renderReportHtml({ assessment: r.json.assessment, notices: r.json.notices, offer: normalizeOffer(c.body.offer), site: c.body.site, id: `review${String(n).padStart(2, "0")}0000000000`, lang, t: wordsFor(lang), madeOn: REGRESSION_TODAY });
    fs.writeFileSync(path.join(dir, `report-${lang}.html`), html);
    files.push(`report-${lang}.html`);
    if (render) {
      fs.writeFileSync(path.join(dir, `report-${lang}.pdf`), await render(html));
      files.push(`report-${lang}.pdf`);
    }
  }
  rows.push({ n, c, d, dir: path.basename(dir), files });
  console.log(`${String(n).padStart(2, " ")} ${c.id}: ${d.headline.code}`);
}

const areas = Object.keys(rows[0].d.areas);
const index = [
  "# VoltMira Verify: review pack",
  "",
  `Made on ${REGRESSION_TODAY} from the regression offers in \`lib/regression/cases.js\`. Every offer, address and use in it is invented; the sun is a recorded PVGIS answer for Chisinau.`,
  "Start with `review-pack.md` (what to judge), then `methods.md` (how each figure is computed). Each folder holds the request the page sent, the full assessment and the report.",
  "",
  "| # | Case | Headline | " + areas.join(" | ") + " |",
  "|---|---|---|" + areas.map(() => "---").join("|") + "|",
  ...rows.map(({ n: i, c, d, dir }) => `| ${i} | [${c.id}](${dir}/) ${c.about} | ${d.headline.code} | ${areas.map((a) => d.areas[a]).join(" | ")} |`),
  "",
  "Labels: verified = verified with the data available; consistent = generally consistent; clarify = requires clarification; inconsistent = significant inconsistencies; insufficient = insufficient information.",
  "",
].join("\n");
fs.writeFileSync(path.join(OUT, "index.md"), index);
for (const f of ["methods.md", "review-pack.md"]) fs.copyFileSync(path.join("docs", "engineering", f), path.join(OUT, f));
if (pdfLib) await pdfLib.closeBrowser();
console.log(`\nReview pack written to ${OUT}${PDF ? "" : " (HTML reports only; add --pdf for PDFs)"}`);
