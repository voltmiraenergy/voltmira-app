import { test } from "node:test";
import assert from "node:assert/strict";
import { OT, ot } from "./opsText.js";

const LANGS4 = ["en", "ro", "ru", "uk"];
const ph = (s) => (String(s).match(/\{[a-zA-Z0-9_]+\}/g) || []).sort().join("|");
const bolds = (s) => String(s).split("**").length - 1;

test("every Studio feature string has all four languages, the same placeholders and the same bold marks", () => {
  const bad = [];
  for (const [k, row] of Object.entries(OT)) {
    for (const l of LANGS4) if (typeof row[l] !== "string" || !row[l].trim()) bad.push(`${k}.${l}: missing`);
    for (const l of LANGS4.slice(1)) {
      if (row[l] == null) continue;
      if (ph(row[l]) !== ph(row.en)) bad.push(`${k}.${l}: placeholders differ`);
      if (bolds(row[l]) !== bolds(row.en)) bad.push(`${k}.${l}: bold marks differ`);
    }
    for (const l of LANGS4) if (bolds(row[l] || "") % 2) bad.push(`${k}.${l}: an unclosed bold mark`);
  }
  assert.deepEqual(bad, []);
});

test("the house rules: no dashes, middle dots or check marks, and no Russian letters in Ukrainian", () => {
  const bad = [];
  for (const [k, row] of Object.entries(OT)) {
    for (const l of LANGS4) if (/[\u2013\u2014\u00b7\u2022\u2713\u2714]/.test(row[l] || "")) bad.push(`${k}.${l}`);
    if (/[ыэъёЫЭЪЁ]/.test(row.uk || "")) bad.push(`${k}.uk: Russian letter`);
  }
  assert.deepEqual(bad, []);
});

test("the installer's Romanian says tu, never the formal dumneavoastră", () => {
  const formal = Object.entries(OT).filter(([, row]) => /dumneavoastr|\bdvs\b|\bvă\b|\bsunați\b|\bapăsați\b/i.test(row.ro || "")).map(([k]) => k);
  assert.deepEqual(formal, []);
});

test("ot fills placeholders, falls back to English, and returns an unknown key as it is", () => {
  assert.equal(ot("ml_subject", "ro", { client: "Ion" }), "Contact nou: Ion");
  assert.equal(ot("cb_late", "ru", { date: "22.12" }), "22.12, просрочено");
  assert.equal(ot("cb_done", "de"), "Mark called");
  assert.equal(ot("no_such_key", "ro"), "no_such_key");
  assert.equal(ot("tgm_new", "en", { name: null }), "New lead: ");
});
