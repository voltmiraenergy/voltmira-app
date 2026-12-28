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

/** The demonstration roof's production check as the engine recorded it (energy.production): our range for the roof, the two limits its
 *  verdict uses, and the demonstration offer's own promise. The homepage's line of three offers is drawn from it. null without a sample.
 *  lib/landingV20.test.js holds the limits to lib/assessEnergy.js. */
export function sampleProductionRule() {
  const r = sample()?.assessment?.records?.find((x) => x.id === "energy.production");
  const range = r?.result?.range, p = r?.rule?.parameters;
  if (!Array.isArray(range) || range.length !== 2 || !p) return null;
  return { low: range[0], high: range[1], claimSlack: p.claimSlack, lowSlack: p.lowSlack, claimed: Number.isFinite(r?.result?.claimedKwh) ? r.result.claimedKwh : null };
}

/** The example label as HTML in a language (the report's languages: Romanian, Russian, English; any other gets English). "" when there is no sample. */
export function sampleLabelHtml(lang, { mini = false } = {}) {
  const s = sample();
  if (!s || !s.assessment) return "";
  const code = ["ro", "ru", "en"].includes(lang) ? lang : "en";
  const { n0, n1 } = formats(code);
  return treeToHtml(labelTree(labelOf(s.assessment), { t: wordsFor(code), n0, n1, lang: code, example: true, mini }));
}
