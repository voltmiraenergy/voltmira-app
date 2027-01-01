// lib/editorSteps.test.js: the offer editor in five steps (Batch 14, 2026-12-07). Read from the files themselves, so it runs without a
// browser: every word a step prints exists in Romanian, English and Russian; every word defined is used; the figures the band
// on top holds (the price, the payback, the saving, the margin) are printed by no step; there is one amber button, at the foot of the
// steps, and one menu; and the workflow rail is drawn once.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { st, STEP_TEXT_KEYS } from "../app/(app)/projects/[id]/steps/text.js";

const DIR = fileURLToPath(new URL("../app/(app)/projects/[id]/", import.meta.url));
const read = (f) => readFileSync(DIR + f, "utf8");
const STEP_FILES = readdirSync(DIR + "steps").filter((f) => f.endsWith(".jsx")).map((f) => "steps/" + f);
const ALL = [...STEP_FILES, "editor.jsx"].map((f) => [f, read(f)]);

test("every word a step prints is defined, in three languages, and every word defined is used", () => {
  const used = new Set();
  for (const [, src] of ALL) for (const m of src.matchAll(/\bst\(\s*"([a-z0-9_]+)"|(?:label|short): "([a-z0-9_]+)"/g)) used.add(m[1] || m[2]);
  // a word chosen between two: st(x ? "a" : "b", lang)
  for (const [, src] of ALL) for (const m of src.matchAll(/\bst\([^()\n?]*\? "([a-z0-9_]+)" : "([a-z0-9_]+)"/g)) { used.add(m[1]); used.add(m[2]); }
  // or between three: st(x ? "a" : y ? "b" : "c", lang)
  for (const [, src] of ALL) for (const m of src.matchAll(/\bst\([^()\n]*\? "([a-z0-9_]+)" : [^()\n]*\? "([a-z0-9_]+)" : "([a-z0-9_]+)", lang\)/g)) for (const k of m.slice(1)) used.add(k);
  const missing = [...used].filter((k) => !STEP_TEXT_KEYS.includes(k));
  assert.deepEqual(missing, [], "used but not defined");
  const unused = STEP_TEXT_KEYS.filter((k) => !used.has(k));
  assert.deepEqual(unused, [], "defined but never used");
  for (const k of STEP_TEXT_KEYS) {
    const ro = st(k, "ro"), en = st(k, "en"), ru = st(k, "ru");
    assert.ok(ro && en && ru && ro !== k, k);
    // the same placeholders in every language
    const ph = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(",");
    assert.equal(ph(ro), ph(en), k + " ro/en");
    assert.equal(ph(ru), ph(en), k + " ru/en");
    // the house style: no em dashes or middle dots as separators (the Russian unit кВт·ч is spelled with one)
    for (const s of [ro, en, ru]) assert.ok(!/[—·]/.test(s.replace(/Вт·ч/g, "")), k + ": " + s);
  }
  // Ukrainian reads the English
  assert.equal(st("send", "uk"), st("send", "en"));
});

test("the band alone prints the offer's figures: no step shows the price, the payback, the first year's saving or the margin", () => {
  for (const f of STEP_FILES.filter((f) => !/SummaryPanel|OfferBand|shared|EditorSteps/.test(f))) {
    const src = read(f);
    assert.ok(!/fmt\(\s*q\.e\.cost\s*\)/.test(src), f + " prints the price");
    assert.ok(!/fmt\(\s*q\.e\.grossCost\s*\)/.test(src), f + " prints the price before grants");
    assert.ok(!/yrs\(\s*q\.[epo]\.payback\s*\)/.test(src), f + " prints a payback");
    assert.ok(!/fmt\(\s*q\.e\.year1\b/.test(src), f + " prints the first year's saving");
    assert.ok(!/fmt\(\s*margin\s*\)/.test(src), f + " prints the margin");
  }
  const sum = read("steps/OfferBand.jsx");
  for (const re of [/fmt\(q\.e\.cost\)/, /yrs\(q\.e\.payback\)/, /fmt\(q\.e\.year1\)/, /fmt\(margin\)/]) assert.match(sum, re);
  // and the editor itself prints none of them outside its modals (the invoice's deposit and the share card are documents)
  const ed = read("editor.jsx");
  const render = ed.slice(ed.indexOf("  return (\n    <div className=\"qb\">"), ed.indexOf("{/* site designer"));
  assert.ok(render.length > 1000, "the editor's render was found");
  assert.ok(!/fmt\(q\.e\.(cost|year1|grossCost)\)|yrs\(q\.|fmt\(margin\)|className="qb-bar"/.test(render), "the editor's page repeats a figure of the band");
});

test("one amber button, at the foot of the steps, and one menu; the rail is drawn once; the steps are the five, in order", () => {
  const ed = read("editor.jsx"), steps = read("steps/EditorSteps.jsx");
  assert.equal((ed.match(/<StepFoot /g) || []).length, 1, "one foot for the five steps");
  assert.equal((steps.match(/is-main/g) || []).length, 1, "one amber button in it");
  assert.equal((read("steps/OfferBand.jsx").match(/<MoreMenu /g) || []).length, 1);
  // sending is that button on the last step, and in the menu before it, so it never shows twice
  assert.match(ed, /p\.status !== "won" && step !== "oferta" && \{ label: stale \?/);
  // the windows over the page (the send window) have their own
  const page = ed.slice(ed.indexOf("  return (\n    <div className=\"qb\">"), ed.indexOf("{/* site designer"));
  assert.ok(page.length > 1000, "the editor's render was found");
  for (const [f, src] of [...STEP_FILES.map((f) => [f, read(f)]), ["editor.jsx", page]]) assert.doesNotMatch(src, /"btn amber|" : "amber"\)|dx-new/, f + ": a second amber button");
  assert.equal((ed.match(/<WorkflowRail /g) || []).length, 1, "one rail");
  assert.deepEqual([...steps.matchAll(/\{ id: "(\w+)", label:/g)].map((m) => m[1]), ["client", "consum", "sistem", "pret", "oferta"]);
  // the step bar never shows a tick: a filled step's number turns green
  assert.ok(!/✓|✔|"check"/.test(steps));
});
