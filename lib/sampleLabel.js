// lib/sampleLabel.js — a real offer label for the INVENTED demonstration offer, drawn on the server for pages that show what VoltMira makes
// (the homepage's first screen, the offer check's first screen). The assessment was made by the real engine (scripts/build-sample-report.mjs
// writes app/_landing/sample-assessment.json); the label says it is an invented demonstration. The words are the offer check's own.
import fs from "node:fs";
import path from "node:path";
import { labelOf, labelTree } from "./offerLabel.js";
import { treeToHtml } from "./offerLabelHtml.js";
import { wordsFor } from "./verifyWords.js";
import { formats } from "../app/_verify/facts.js";

let cache = null;
function sample() {
  if (cache && process.env.NODE_ENV === "production") return cache;
  try { cache = JSON.parse(fs.readFileSync(path.join(process.cwd(), "app", "_landing", "sample-assessment.json"), "utf8")); } catch { cache = null; }
  return cache;
}

/** The example label as HTML in a language (the report's languages: Romanian, Russian, English; any other gets English). "" when there is no sample. */
export function sampleLabelHtml(lang, { mini = false } = {}) {
  const s = sample();
  if (!s || !s.assessment) return "";
  const code = ["ro", "ru", "en"].includes(lang) ? lang : "en";
  const { n0, n1 } = formats(code);
  return treeToHtml(labelTree(labelOf(s.assessment), { t: wordsFor(code), n0, n1, lang: code, example: true, mini }));
}
