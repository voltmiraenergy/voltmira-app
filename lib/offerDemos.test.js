import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { validateRecords } from "@voltmira/engine/evidence";
import { DEMOS, demoData } from "./offerDemos.js";
import { normalizeOffer } from "./offerModel.js";
import { assessOffer } from "./assessOffer.js";

const SUN = { yieldPerKwp: 1222, monthlyShape: Array(12).fill(1), angle: 35, aspect: 0, orientationGiven: true, place: "Chisinau", precision: "street", api: "5.2", variability: null, losses: { system: 14 } };
const committed = JSON.parse(fs.readFileSync(new URL("../app/_verify/demoData.json", import.meta.url), "utf8"));
const byId = Object.fromEntries(demoData().map((d) => [d.id, d]));

/** The offer as a person leaves it after the review: every value confirmed, and the reader's own suggestion taken where it made one. */
function confirmed(d) {
  const offer = JSON.parse(JSON.stringify(d.offer));
  for (const fl of d.flags) if (fl.code === "line_math" && fl.suggestion) { const l = offer.lines.find((x) => x.id === fl.line); l.lineTotal.value = fl.suggestion.lineTotal ?? fl.suggestion; }
  const walk = (o) => { if (o && typeof o === "object") { if ("value" in o && "confirmed" in o && o.value != null) o.confirmed = true; for (const v of Object.values(o)) walk(v); } };
  walk(offer);
  return offer;
}
function check(d) {
  const c = d.check;
  const r = assessOffer({ offer: confirmed(d), site: { market: "MD", operator: c.operator, kind: c.kind, profile: c.profile || null, address: c.address }, sun: SUN, use: { kwhYear: c.use }, today: "2026-11-05" });
  assert.equal(r.ok, true);
  assert.deepEqual(validateRecords(r.assessment.records), []);
  return { a: r.assessment, by: Object.fromEntries(r.assessment.records.map((x) => [x.id, x])) };
}

test("the page imports exactly what lib/offerDemos.js builds: run scripts/build-demos.mjs after editing one", () => {
  assert.deepEqual(committed, JSON.parse(JSON.stringify(demoData())));
});

test("the demonstration proposals are invented and say so: a demo origin, a demo file name, made-up companies, no confirmed value", () => {
  assert.deepEqual(DEMOS.map((d) => d.id), ["home", "business", "gaps"]);
  for (const d of committed) {
    assert.equal(d.offer.origin, "demo");
    assert.match(d.offer.fileName, /^demo-/);
    assert.equal(normalizeOffer(d.offer).origin, "demo", "the model keeps the origin");
    const fields = [];
    const walk = (o) => { if (o && typeof o === "object") { if ("value" in o && "confirmed" in o) fields.push(o); for (const v of Object.values(o)) walk(v); } };
    walk(d.offer);
    assert.ok(fields.length > 30 && fields.every((f) => f.confirmed === false), `${d.id}: nothing is confirmed in advance`);
  }
  for (const x of DEMOS) assert.match(x.text, /Exemplu|СолартехСервис/, `${x.id}: the company in the text is made up`);
});

test("each proposal is read by the reader's own checks, and the flags are the ones planted", () => {
  const codes = (id) => byId[id].flags.map((f) => f.code + (f.line ? ":" + f.line : ""));
  assert.deepEqual(codes("home"), ["line_math:L3"], "the battery's line total is misread on purpose");
  assert.deepEqual(codes("business"), []);
  assert.deepEqual(codes("gaps"), []);
  const verified = (id) => { let n = 0, total = 0; const walk = (o) => { if (o && typeof o === "object") { if (o.source && "check" in o.source && o.value != null) { total++; if (o.source.check === "verified") n++; } for (const v of Object.values(o)) walk(v); } }; walk(byId[id].offer); return [n, total]; };
  for (const id of ["business", "gaps"]) { const [n, total] = verified(id); assert.equal(n, total, `${id}: every value is in its quote, and the quote is in the document`); }
});

test("the workshop: a complete, consistent proposal, so the check has little to question and nothing red", () => {
  const { a, by } = check(byId.business);
  assert.equal(a.origin, "demo");
  assert.equal(a.kind, "business");
  assert.ok(a.records.every((r) => r.outcome !== "problem"), a.records.filter((r) => r.outcome === "problem").map((r) => r.id).join());
  assert.equal(by["doc.arith.lines"].code, "arith_lines_ok");
  assert.match(by["doc.arith.total"].code, /^arith_total_ok/);
  assert.equal(by["energy.production"].code, "prod_in_range");
  assert.equal(by["fin.claim"].code, "claim_within", "118,000 lei a year for a workshop that works in daylight is inside the scenarios for a business");
  assert.equal(by["fin.payback"].code, "payback_in_range");
  assert.equal(by["fin.flows"].result.kind, "business");
});

test("the house with gaps: the prices that do not add up are the only red, and the rest are requests", () => {
  const { a, by } = check(byId.gaps);
  const red = a.records.filter((r) => r.outcome === "problem").map((r) => r.id);
  assert.ok(red.includes("doc.arith.total"), "the lines come to 81,000 and the offer says 95,000: a contradiction in the document's own numbers");
  assert.deepEqual(red.filter((id) => id.startsWith("fin.") || id.startsWith("energy.")), [], "nothing about the money or the sun is red: those rest on assumptions and unverified rules");
  assert.deepEqual([by["energy.production"].code, by["energy.production"].outcome], ["prod_far_above", "attention"], "17,500 kWh for 10 kWp is far above the sun data, and that is a request");
  assert.deepEqual([by["fin.claim"].code, by["fin.claim"].outcome], ["claim_above_scenarios", "attention"]);
  assert.deepEqual([by["fin.payback"].code, by["fin.payback"].outcome], ["payback_faster", "attention"], "1.5 years is faster than our best case");
  assert.ok(by["evidence.terms"].result.paymentOff, "the payment plan adds up to 110 %");
  assert.equal(by["evidence.scope"].result.essentialGaps.length > 3, true);
});

test("the home with a battery: with the reader's suggestion taken it adds up, and the money is a range with its open questions", () => {
  const { a, by } = check(byId.home);
  assert.equal(by["doc.arith.lines"].code, "arith_lines_ok");
  assert.ok(!a.records.some((r) => r.outcome === "problem"), a.records.filter((r) => r.outcome === "problem").map((r) => r.id).join());
  assert.ok(by["fin.battery"]);
  assert.ok(a.questions.some((q) => q.code === "q_compat_statement"), "a battery always raises the question of compatibility");
  // without taking the suggestion the misread total is a contradiction in the document, which the review would have shown
  const raw = JSON.parse(JSON.stringify(byId.home.offer));
  const walk = (o) => { if (o && typeof o === "object") { if ("value" in o && "confirmed" in o && o.value != null) o.confirmed = true; for (const v of Object.values(o)) walk(v); } };
  walk(raw);
  const c = byId.home.check;
  const bad = assessOffer({ offer: raw, site: { market: "MD", operator: c.operator, kind: c.kind, profile: c.profile, address: c.address }, sun: SUN, use: { kwhYear: c.use }, today: "2026-11-05" });
  assert.notEqual(bad.assessment.records.find((r) => r.id === "doc.arith.lines").code, "arith_lines_ok");
});

test("the page words every demonstration in its three languages", () => {
  const html = fs.readFileSync(new URL("../app/_landing/verify.html", import.meta.url), "utf8");
  for (const d of DEMOS) assert.ok(html.includes(`data-demo="${d.id}"`), d.id);
  for (const lang of ["ro", "ru"]) {
    const dict = fs.readFileSync(new URL(`../app/_landing/i18n-verify-${lang}.mjs`, import.meta.url), "utf8");
    for (const d of DEMOS) for (const k of ["t", "d"]) assert.match(dict, new RegExp(`"vf_demo_${d.id}_${k}":`), `${lang} ${d.id} ${k}`);
    for (const k of ["vf_demo_h", "vf_demo_p", "vf_js_rv_demo", "vf_js_as_demo"]) assert.match(dict, new RegExp(`"${k}":`), `${lang} ${k}`);
  }
});
