// lib/atelierFold.test.js: what moved out of the Atelier into the offer, the job and Service (Studio rework, phase 4, 2026-12-26):
// the measurements and the survey in the on-site record, the technical annex, the year's report, and no link to the old pages.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { cleanRecord, emptyRecord, mergeRecord, measureText, MEASURES, MEASURE_OK, SURVEY_ROOFS, SURVEY_SHADES, SURVEY_PHOTOS } from "./siteRecord.js";
import { performanceYear } from "./performanceDoc.js";
import { systemHealth, yearMonths } from "./service.js";
import { protectionRows } from "./gridProtection.js";
import { ANNEX_TEXT, at } from "./annexText.js";
import { JT } from "./jobText.js";

const read = (f) => readFileSync(new URL("../" + f, import.meta.url), "utf8");

test("the measurements and the survey are cleaned, and an old record without them still reads", () => {
  const old = cleanRecord({ checklist: { arrive: { at: "2026-12-01T08:00:00Z", by: "Ion" } } });
  assert.deepEqual([old.measures, old.survey], [{}, {}]);
  const r = cleanRecord({ measures: { riso: "  52 ", voc: "", rcd: "x".repeat(90), polarity: true, lom: "yes", other: "1" }, survey: { roof: "tile", shade: "odd", board: " 3 faze ", notes: "scara\r\nlarga", x: 1 } });
  assert.deepEqual(r.measures, { riso: "52", rcd: "x".repeat(40), polarity: true });
  assert.deepEqual(r.survey, { roof: "tile", board: "3 faze", notes: "scara\nlarga" });
});

test("two phones: each one's own values are kept, and the same value changed twice is said", () => {
  const base = emptyRecord();
  const server = { ...base, measures: { riso: "50" }, survey: { roof: "metal" } };
  const mine = { ...base, measures: { earth: "3", riso: "60" }, survey: { notes: "umbră" } };
  const { record, conflicts } = mergeRecord(server, base, mine);
  assert.deepEqual(record.measures, { riso: "60", earth: "3" });
  assert.deepEqual(record.survey, { roof: "metal", notes: "umbră" });
  assert.deepEqual(conflicts, ["measures.riso"]);
  // cleared here, untouched there: it stays cleared
  assert.deepEqual(mergeRecord({ ...base, measures: { riso: "50" } }, { ...base, measures: { riso: "50" } }, base).record.measures, {});
});

test("a measurement carries its unit once", () => {
  assert.equal(measureText("riso", "52", "ro"), "52\u00a0MΩ");
  assert.equal(measureText("rcd", "24", "ru"), "24\u00a0мс");
  assert.equal(measureText("earth", "3,2 Ω", "ro"), "3,2 Ω");
});

test("every field has its words, and the survey uses only photo places the database knows", () => {
  for (const k of [...MEASURES, ...MEASURE_OK]) assert.ok(JT["m_" + k], k);
  for (const k of MEASURES) assert.ok(JT["m_" + k + "_ref"], k);
  for (const k of SURVEY_ROOFS) assert.ok(JT["roof_" + k], k);
  for (const k of SURVEY_SHADES) assert.ok(JT["shade_" + k], k);
  for (const k of ["roof", "shade", "board", "notes"]) assert.ok(JT["sv_" + k], k);
  for (const k of SURVEY_PHOTOS) assert.ok(JT["p_" + k], k);
});

const P = { kw: 10, yield_per_kwp: 1200, monthly_yield_shape: null, market: "MD", install_progress: { commission: "2026-03-10" } };
test("the year's report: from the first whole month, missing months in neither total, the same figures as Service", () => {
  const rd = [{ month: "2026-04-01", kwh: 1100 }, { month: "2026-06-01", kwh: 1300 }];
  const y = performanceYear(P, rd, "2026-08-05"), src = yearMonths(P, rd, "2026-08-05");
  assert.equal(y.year, 2026);
  assert.deepEqual(y.rows.map((x) => x.month), [3, 4, 5, 6]);
  assert.deepEqual(y.missing, [4, 6]);
  assert.equal(y.actual, 2400);
  assert.equal(y.expected, Math.round(src.p50[3]) + Math.round(src.p50[5]));
  assert.equal(y.rows[1].pct, null);
  assert.equal(performanceYear(P, [], "2026-08-05"), null, "no reading, no report");
  assert.equal(performanceYear({ ...P, install_progress: {} }, rd, "2026-08-05"), null, "not live");
  assert.equal(performanceYear(P, rd, "2026-04-05"), null, "no whole month yet");
  assert.ok(systemHealth(P, rd, "2026-08-05").months > 0);
});

test("the annex: both languages where it is used, no dash or check mark, ranges written in words", () => {
  for (const [k, v] of Object.entries(ANNEX_TEXT)) {
    assert.ok(v.ro, k); assert.equal(typeof v.uk, "string", k);
    assert.doesNotMatch(v.ro + v.uk, /[—–·✓]/, k);
  }
  assert.equal(at("to", "ro", { op: "RED Nord" }), "Către RED Nord");
  for (const r of protectionRows("ro")) { assert.ok(r.fn && r.set && r.time); assert.doesNotMatch(r.set + r.time, /[—–]/); }
  const modal = read("app/(app)/projects/[id]/LegalDocsModal.jsx");
  assert.match(modal, /\\\.annex-/, "the PDF carries the annex's own styles");
  assert.match(read("lib/feeActions.js"), /"annex"\]\.includes\(kind\)/);
});

test("nothing in the app's menus, offline list or next steps leads to the Atelier; Settings does", () => {
  assert.doesNotMatch(read("app/(app)/layout.jsx"), /href: "\/studio"/);
  assert.doesNotMatch(read("lib/offline.js").match(/OFFLINE_PAGES = \[[^\]]*\]/)[0], /\/studio/);
  for (const f of ["lib/workflow.js", "lib/dashboardMoves.js"]) assert.doesNotMatch(read(f), /"\/studio\//, f);
  assert.match(read("app/(app)/settings/page.jsx"), /href="\/studio"/);
});

test("the widget page with example contacts is linked nowhere", () => {
  const walk = (d) => readdirSync(new URL("../" + d + "/", import.meta.url), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(d + "/" + e.name) : /\.jsx?$/.test(e.name) ? [d + "/" + e.name] : []));
  for (const f of [...walk("app/(app)"), ...walk("components")]) assert.doesNotMatch(read(f), /href=.{0,3}\/studio\/lead-widget/, f);
  assert.match(read("app/(app)/studio/features.js"), /filter\(\(f\) => f\.slug !== "lead-widget"\)/);
  assert.doesNotMatch(read("app/(app)/studio/page.jsx"), /lead-widget/);
});
