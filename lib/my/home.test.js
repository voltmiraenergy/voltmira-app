// lib/my/home.test.js: the home after the check (bills, production against the promise, the home file, the installer's questions), with
// figures worked out by hand.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  cleanMonth, cleanDay, cleanBill, cleanReading, cleanItem, cleanQuestionState,
  estimateOf, offerPromiseOf, itemsFromOffer, billYear, promiseMonths, reminders, questionList, questionTally, NEAR_PCT,
} from "./home.js";
import { splitQuestions } from "../offerHeadline.js";
import { questionText } from "../../app/_verify/facts.js";
import { verifyStrings } from "./verifyStrings.js";
import { fillWords } from "../plural.js";
import { SOLAR_SEASON } from "../../engine/engine.js";

const TODAY = new Date("2026-12-20T10:00:00Z");
const near = (a, b, eps = 1e-6) => Math.abs(a - b) < eps;

test("a month is a real one, from 2000 up to next month, stored as its first day", () => {
  assert.equal(cleanMonth("2026-05", TODAY), "2026-05-01");
  assert.equal(cleanMonth("2026-05-01", TODAY), "2026-05-01");
  assert.equal(cleanMonth(" 2026-12 ", TODAY), "2026-12-01");
  assert.equal(cleanMonth("2027-01", TODAY), "2027-01-01");      // a bill for January can arrive in late December
  assert.equal(cleanMonth("2027-02", TODAY), null);
  assert.equal(cleanMonth("2026-13", TODAY), null);
  assert.equal(cleanMonth("2026-00", TODAY), null);
  assert.equal(cleanMonth("1999-12", TODAY), null);
  assert.equal(cleanMonth("2026-05-17", TODAY), null);           // a day is not a month
  assert.equal(cleanMonth("", TODAY), null);
  assert.equal(cleanMonth(null, TODAY), null);
});

test("a day is a real calendar day", () => {
  assert.equal(cleanDay("2026-02-28"), "2026-02-28");
  assert.equal(cleanDay("2026-02-30"), null);
  assert.equal(cleanDay("2026-2-3"), null);
  assert.equal(cleanDay("1980-01-01"), null);
});

test("a bill needs a month, the kWh and the amount; a comma is a decimal point; the currency defaults to the property's", () => {
  assert.deepEqual(cleanBill({ month: "2026-11", kwh: "412,5", amount: "1 077,13" }, { today: TODAY }),
    { ok: true, row: { month: "2026-11-01", kwh: 412.5, amount: 1077.13, currency: "MDL" } });
  assert.deepEqual(cleanBill({ month: "2026-11", kwh: 300, amount: 90, currency: "eur" }, { today: TODAY }).row.currency, "EUR");
  const bad = cleanBill({ month: "2026-11-15", kwh: -1, amount: "lots", currency: "USD" }, { today: TODAY });
  assert.equal(bad.ok, false);
  assert.deepEqual(bad.errors, { month: "invalid", kwh: "out_of_range", amount: "invalid", currency: "invalid" });
  assert.deepEqual(cleanBill({}, { today: TODAY }).errors, { month: "required", kwh: "required", amount: "required" });
});

test("a production reading needs a month and the kWh", () => {
  assert.deepEqual(cleanReading({ month: "2026-07", kwh: "903.26" }, { today: TODAY }), { ok: true, row: { month: "2026-07-01", kwh: 903.3 } });
  assert.deepEqual(cleanReading({ month: "2026-07", kwh: "" }, { today: TODAY }).errors, { kwh: "required" });
});

test("a home-file entry: the kind is required, the rest optional and bounded; dates are real; the warranty cannot end before the install", () => {
  const ok = cleanItem({ kind: "inverter", maker: " Deye ", model: "SUN-6K-SG04LP3", serial: "2306141234", qty: "1", installedOn: "2026-04-10", warrantyUntil: "2036-04-10", nextService: "2027-04-10", installer: "Solar Nord", installerContact: "+373 69 000 000", note: "" });
  assert.equal(ok.ok, true);
  assert.deepEqual(ok.row, { kind: "inverter", maker: "Deye", model: "SUN-6K-SG04LP3", serial: "2306141234", installer: "Solar Nord", installer_contact: "+373 69 000 000", note: null, qty: 1, installed_on: "2026-04-10", warranty_until: "2036-04-10", next_service: "2027-04-10" });
  assert.deepEqual(cleanItem({ kind: "spaceship" }).errors, { kind: "invalid" });
  assert.deepEqual(cleanItem({ kind: "panels", qty: "2.5" }).errors, { qty: "invalid" });
  assert.deepEqual(cleanItem({ kind: "panels", qty: 0 }).errors, { qty: "out_of_range" });
  assert.deepEqual(cleanItem({ kind: "panels", maker: "x".repeat(81) }).errors, { maker: "too_long" });
  assert.deepEqual(cleanItem({ kind: "panels", installedOn: "2026-04-10", warrantyUntil: "2026-01-01" }).errors, { warrantyUntil: "before_install" });
  assert.deepEqual(cleanItem({ kind: "panels", nextService: "2026-02-30" }).errors, { nextService: "invalid" });
});

test("a question's state: a known shape of code, one of three states, an answer of at most 1000 characters", () => {
  assert.deepEqual(cleanQuestionState({ code: "q_warranty", status: "answered", answer: "  10 years on the inverter " }), { ok: true, row: { code: "q_warranty", status: "answered", answer: "10 years on the inverter" } });
  assert.deepEqual(cleanQuestionState({ code: "q_warranty", status: "asked" }).row.answer, null);
  assert.deepEqual(cleanQuestionState({ code: "warranty", status: "done", answer: "x".repeat(1001) }).errors, { code: "invalid", status: "invalid", answer: "too_long" });
});

const SHAPE = [150, 220, 380, 520, 640, 690, 720, 650, 480, 330, 170, 120];          // a Discover monthlyKwh, 5070 kWh
const discover = { id: "d1", kind: "discover", created_at: "2026-10-01T09:00:00Z", results: { monthlyKwh: SHAPE, prodKwh: 5070, recommendedKw: 4.2, lat: 47.02, lon: 28.83, evidence: { selfUse: { pct: 40 } } } };

test("the saved estimate gives its months, its share used at home, the size and the place; anything else is not an estimate", () => {
  const e = estimateOf(discover);
  assert.deepEqual(e, { id: "d1", savedAt: "2026-10-01T09:00:00Z", monthlyKwh: SHAPE, selfPct: 40, kwp: 4.2, lat: 47.02, lon: 28.83 });
  assert.equal(estimateOf({ ...discover, results: { ...discover.results, monthlyKwh: [1, 2, 3] } }), null);
  assert.equal(estimateOf({ ...discover, kind: "verify" }), null);
  assert.equal(estimateOf(null), null);
  assert.equal(estimateOf({ ...discover, results: { ...discover.results, evidence: {} } }).selfPct, null);
});

const verify = {
  id: "v1", kind: "verify", created_at: "2026-11-02T09:00:00Z",
  inputs: { offer: {
    claims: { annualKwh: { value: 7260, unit: "kWh" } },
    lines: [
      { id: "l1", category: "panel", maker: "Jinko", model: "Tiger Neo 440", quantity: { value: 15 } },
      { id: "l2", category: "inverter", maker: "Deye", model: "SUN-6K-SG04LP3", quantity: 1 },
      { id: "l3", category: "labour", maker: "", model: "Montaj", quantity: 1 },
      { id: "l4", category: "battery", maker: "", model: "", quantity: 1 },
      { id: "l5", category: "mounting", maker: "K2", model: "SingleRail", quantity: 2.5 },
      { id: "l6", category: "battery", maker: "", model: "", description: "Baterie  LiFePO4 10 kWh", quantity: { value: 1 } },
    ],
  } },
};

test("the offer's promise is its stated yearly kWh; with none, there is no promise", () => {
  assert.deepEqual(offerPromiseOf(verify), { id: "v1", savedAt: "2026-11-02T09:00:00Z", annualKwh: 7260 });
  assert.equal(offerPromiseOf({ ...verify, inputs: { offer: { claims: {} } } }), null);
  assert.equal(offerPromiseOf(discover), null);
});

test("the home file can start from the checked offer's equipment: panels, inverter, battery and mounting with a name, never labour", () => {
  assert.deepEqual(itemsFromOffer(verify), [
    { kind: "panels", maker: "Jinko", model: "Tiger Neo 440", qty: 15 },
    { kind: "inverter", maker: "Deye", model: "SUN-6K-SG04LP3", qty: 1 },
    { kind: "mounting", maker: "K2", model: "SingleRail", qty: null },      // 2.5 is not a count
    { kind: "battery", maker: null, model: "Baterie LiFePO4 10 kWh", qty: 1 },  // no maker or model: the line's description names it
  ]);
  assert.deepEqual(itemsFromOffer(discover), []);
});

test("5a. each bill's own price, and what the saved estimate's system would have covered at that price", () => {
  const y = billYear([
    { month: "2026-07-01", kwh: 400, amount: 1080, currency: "MDL" },     // 2.70 lei/kWh; solar: min(400, 720 x 40%) = 288 kWh, 777.60 lei
    { month: "2026-01-01", kwh: 500, amount: 1350, currency: "MDL" },     // 2.70; solar: min(500, 150 x 40%) = 60 kWh, 162.00 lei
    { month: "2026-06-01", kwh: 200, amount: 560, currency: "MDL" },      // 2.80; solar: min(200, 690 x 40% = 276) = 200 kWh, 560.00 lei
  ], estimateOf(discover));
  assert.deepEqual(y.rows.map((r) => r.month), ["2026-01", "2026-06", "2026-07"]);
  assert.ok(near(y.rows[0].price, 2.7) && near(y.rows[1].price, 2.8));
  assert.ok(near(y.rows[0].solarKwh, 60) && near(y.rows[1].solarKwh, 200) && near(y.rows[2].solarKwh, 288));
  assert.ok(near(y.rows[0].solarSaving, 162) && near(y.rows[1].solarSaving, 560) && near(y.rows[2].solarSaving, 777.6));
  assert.equal(y.kwh, 1100);
  assert.equal(y.amount, 2990);
  assert.ok(near(y.price, 2990 / 1100));
  assert.ok(near(y.solarKwh, 548) && near(y.solarSaving, 1499.6));
  assert.equal(y.currency, "MDL");
  assert.equal(y.mixed, false);
});

test("5a. with no saved estimate there is no solar line; two currencies are never added up; only the last twelve bills count", () => {
  const none = billYear([{ month: "2026-07-01", kwh: 400, amount: 1080, currency: "MDL" }], null);
  assert.equal(none.solarKwh, null);
  assert.equal(none.rows[0].solarSaving, null);
  const mixed = billYear([{ month: "2026-07-01", kwh: 400, amount: 1080, currency: "MDL" }, { month: "2026-08-01", kwh: 400, amount: 60, currency: "EUR" }], estimateOf(discover));
  assert.equal(mixed.mixed, true);
  assert.equal(mixed.currency, null);
  assert.equal(mixed.solarSaving, null);
  const many = Array.from({ length: 15 }, (_, i) => ({ month: `${2025 + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, "0")}-01`, kwh: 100, amount: 270, currency: "MDL" }));
  const last = billYear(many, null);
  assert.equal(last.months, 12);
  assert.equal(last.rows[0].month, "2025-04");
  // a zero-kWh bill (a standing charge only) has no price, and saves nothing
  const zero = billYear([{ month: "2026-07-01", kwh: 0, amount: 35, currency: "MDL" }], estimateOf(discover));
  assert.equal(zero.rows[0].price, null);
  assert.equal(zero.rows[0].solarSaving, null);
});

test("5b. a month's reading against the offer's promised month, and against what that month's sun could give", () => {
  // the offer promises 7260 kWh a year; the roof's shape (the Discover months) puts July at 720 / 5070 of it = 1031.006 kWh
  const promise = { annualKwh: 7260, shape: SHAPE };
  const julyPromised = 7260 * 720 / 5070;
  const sun = { 2026: [null, null, null, null, null, 0.9, 1.05, null, null, null, null, null] };
  const p = promiseMonths([{ month: "2026-07-01", kwh: 1000 }, { month: "2026-06-01", kwh: 900 }, { month: "2026-08-01", kwh: 950 }], promise, sun);
  const [jun, jul, aug] = p.rows;
  assert.ok(near(jul.promised, julyPromised));
  assert.equal(jul.sunFactor, 1.05);
  assert.ok(near(jul.expected, julyPromised * 1.05));
  // 1000 against 1082.56: 7.6% under what July's sun could give
  assert.ok(near(jul.gapPct, (1000 / (julyPromised * 1.05) - 1) * 100));
  assert.equal(jul.state, "under");
  // June: promised 988.04, a dull June (0.9) could give 889.23; 900 is 1.2% over: on the promise
  assert.ok(near(jun.expected, 7260 * 690 / 5070 * 0.9));
  assert.equal(jun.state, "on");
  // August's sun is not in yet: compared with the promise itself (930.77), 2.1% over
  assert.equal(aug.sunFactor, null);
  assert.ok(near(aug.expected, 7260 * 650 / 5070));
  assert.equal(aug.state, "on");
  assert.equal(p.totals.kwh, 2850);
  assert.equal(p.totals.sunKnown, 2);
  assert.ok(near(p.totals.expected, jun.expected + jul.expected + aug.expected));
  assert.ok(Math.abs(p.totals.gapPct) > 0);
});

test("5b. the engine's own season shape works the same way; with no promise the readings stand alone; the near band is the stated one", () => {
  const p = promiseMonths([{ month: "2026-05-01", kwh: 800 }], { annualKwh: 7260, shape: SOLAR_SEASON });
  const may = 7260 * SOLAR_SEASON[4] / SOLAR_SEASON.reduce((a, b) => a + b, 0);
  assert.ok(near(p.rows[0].promised, may));
  const alone = promiseMonths([{ month: "2026-05-01", kwh: 800 }], null);
  assert.equal(alone.rows[0].promised, null);
  assert.equal(alone.totals, null);
  assert.equal(NEAR_PCT, 5);
  const edge = promiseMonths([{ month: "2026-05-01", kwh: may * 1.05 }], { annualKwh: 7260, shape: SOLAR_SEASON });
  assert.equal(edge.rows[0].state, "on");
  const over = promiseMonths([{ month: "2026-05-01", kwh: may * 1.06 }], { annualKwh: 7260, shape: SOLAR_SEASON });
  assert.equal(over.rows[0].state, "over");
});

test("5c. reminders: warranties ending within 90 days (or ended within 30), services due within 30 days or overdue, soonest first", () => {
  const items = [
    { id: "a", property_id: "p", kind: "inverter", maker: "Deye", warranty_until: "2027-02-10", next_service: null },     // 52 days
    { id: "b", property_id: "p", kind: "panels", warranty_until: "2051-04-10", next_service: "2026-12-30" },               // service in 10 days
    { id: "c", property_id: "p", kind: "battery", warranty_until: "2026-12-01", next_service: "2026-11-01" },              // ended 19 days ago; service 49 days overdue
    { id: "d", property_id: "p", kind: "meter", warranty_until: "2026-10-01", next_service: "2027-06-01" },                // ended 80 days ago: no longer shown
  ];
  const r = reminders(items, "2026-12-20");
  assert.deepEqual(r.map((x) => [x.itemId, x.what, x.days]), [["c", "service", -49], ["c", "warranty", -19], ["b", "service", 10], ["a", "warranty", 52]]);
  assert.deepEqual(reminders([], "2026-12-20"), []);
});

test("5d. the questions in the check's own order, each once, worded as on the check, with where each stands", () => {
  const a = {
    records: [
      { id: "doc.arith.lines", status: "complete", outcome: "problem", dimension: "document" },
      { id: "x.warranty", status: "complete", outcome: "attention", dimension: "technical" },
    ],
    questions: [
      { code: "q_warranty", from: ["x.warranty"] },
      { code: "q_arith_lines", params: { lines: "2, 3" }, from: ["doc.arith.lines"] },
      { code: "q_arith_lines", params: { lines: "2, 3" }, from: ["doc.arith.lines"] },
      { code: "q_documents", from: [] },
    ],
  };
  const T = verifyStrings("en");
  const t = (k, p) => fillWords(T[k] != null ? T[k] : k, p, "en");
  const list = questionList(a, [{ code: "q_warranty", status: "answered", answer: "12 years" }], splitQuestions, (q) => questionText(q, { lang: "en", t }));
  assert.deepEqual(list.map((q) => q.code), ["q_arith_lines", "q_warranty", "q_documents"]);
  assert.match(list[0].text, /2, 3/);
  assert.ok(!/qs_/.test(list.map((q) => q.text).join(" ")), "every question has its words");
  assert.equal(list[1].status, "answered");
  assert.equal(list[1].answer, "12 years");
  assert.equal(list[0].status, null);
  assert.deepEqual(questionTally(list), { open: 2, asked: 0, answered: 1, settled: 0 });
  // in Romanian the same question reads in Romanian
  const Tro = verifyStrings("ro");
  const tro = (k, p) => fillWords(Tro[k] != null ? Tro[k] : k, p, "ro");
  const ro = questionList(a, [], splitQuestions, (q) => questionText(q, { lang: "ro", t: tro }));
  assert.match(ro[0].text, /Liniile 2, 3/);
});
