// lib/sampleLabel.js — a real offer label for the INVENTED demonstration offer, drawn on the server for pages that show what VoltMira makes
// (the homepage's first screen, the offer check's first screen). The assessment was made by the real engine (scripts/build-sample-report.mjs
// writes app/_landing/sample-assessment.json); the label says it is an invented demonstration. The words are the offer check's own.
import fs from "node:fs";
import path from "node:path";
import { labelOf, labelTree } from "./offerLabel.js";
import { treeToHtml } from "./offerLabelHtml.js";
import { wordsFor } from "./verifyWords.js";
import { formats } from "../app/_verify/facts.js";
import { headlineOf } from "./offerHeadline.js";
import { verdictsOf } from "./offerVerdicts.js";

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

const escHtml = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const AREA_CLS = { verified: "v-green", consistent: "v-ink", clarify: "v-orange", inconsistent: "v-red", insufficient: "v-gray" };

/**
 * The example verdict on the offer check's first screen (since the redesign of 2026-12-22): the same invented demonstration offer as the
 * label, shown the way the check now opens its answer. Its plain sentence (lib/offerHeadline.js), four of its seven areas with the word
 * each got (lib/offerVerdicts.js), and how many findings the answer rests on, each kind as a part of one bar. Text only; "" when there is
 * no sample. The bar's parts are sized by classes (w0 to w20, in twentieths), because the page's policy allows no style attribute.
 */
export function sampleVerdictHtml(lang) {
  const s = sample();
  if (!s || !s.assessment) return "";
  const code = ["ro", "ru", "en"].includes(lang) ? lang : "en";
  const t = wordsFor(code);
  const { n0 } = formats(code);
  const a = s.assessment;
  const h = headlineOf(a);
  const v = verdictsOf(a);
  const counts = { ok: 0, attention: 0, problem: 0, incomplete: 0 };
  for (const r of a.records) counts[r.status === "incomplete" ? "incomplete" : r.outcome] = (counts[r.status === "incomplete" ? "incomplete" : r.outcome] || 0) + 1;
  const total = a.records.length || 1;
  const parts = [["ok", "ev-ok"], ["attention", "ev-att"], ["problem", "ev-bad"], ["incomplete", "ev-nd"]].filter(([k]) => counts[k] > 0);
  const tw = (n) => Math.max(1, Math.round((n / total) * 20));
  const rows = ["document", "production", "financial", "completeness"].map((id) => {
    const x = v.byArea[id];
    return `<div class="vx-row"><span class="vx-row-k">${escHtml(t("ar_" + id))}</span><span class="verdict ${AREA_CLS[x.label]}">${escHtml(t("lb_" + x.label))}</span></div>`;
  }).join("");
  return `<div class="vx-v" role="figure" aria-label="${escHtml(t("vx_peek_cap"))}">` +
    `<p class="vx-v-k">${escHtml(t("vx_peek_cap"))}</p>` +
    `<p class="vx-v-h">${escHtml(t(h.code, { problems: n0(h.problems), questions: n0(h.questions) }))}</p>` +
    `<div class="vx-rows">${rows}</div>` +
    `<div class="ev-bar" aria-hidden="true">${parts.map(([k, c]) => `<i class="${c} w${tw(counts[k])}"></i>`).join("")}</div>` +
    `<p class="vx-v-f">${escHtml(t("as_tally", { ok: n0(counts.ok), attention: n0(counts.attention), problem: n0(counts.problem), incomplete: n0(counts.incomplete) }))}</p>` +
    `<p class="vx-v-ex">${escHtml(t("vx_peek_ex"))}</p></div>`;
}
