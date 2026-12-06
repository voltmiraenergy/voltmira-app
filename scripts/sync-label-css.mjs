// scripts/sync-label-css.mjs: the offer label's styles for the PDF report. The source is public/verify/label.css (served to the pages); the
// report is one self-contained document printed on the server, so it carries the same styles inline from lib/labelCss.js, written here.
// lib/offerLabel.test.js fails when the two differ: run this after editing label.css.
//
//   node scripts/sync-label-css.mjs
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const css = fs.readFileSync(path.join(root, "public", "verify", "label.css"), "utf8").replace(/\r\n?/g, "\n");
const out = `// lib/labelCss.js: WRITTEN BY scripts/sync-label-css.mjs from public/verify/label.css. Do not edit; edit label.css and run the script.\n// The offer label's styles, inlined into the PDF report (lib/offerReport.js).\nexport const LABEL_CSS = ${JSON.stringify(css)};\n`;
fs.writeFileSync(path.join(root, "lib", "labelCss.js"), out);
console.log("lib/labelCss.js written,", css.length, "characters");
