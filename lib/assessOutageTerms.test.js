// The checks added in the December 2026 redesign: what the system does in a power cut, the commercial terms (first instalment, validity, the
// installer in CNED's register), the price of each part, the one-sentence headline and what changed between two checks of one offer.
import { test } from "node:test";
import assert from "node:assert/strict";
import { validateRecords } from "@voltmira/engine/evidence";
import { assessOutage } from "./assessOutage.js";
import { assessTerms, ADVANCE_ATTENTION_PCT, VALIDITY_SHORT_DAYS, INSTALLER_REGISTER_URL } from "./assessTerms.js";
import { assessScope } from "./assessScope.js";
import { assessOffer } from "./assessOffer.js";
import { headlineOf } from "./offerHeadline.js";
import { diffChecks } from "./offerDiff.js";
import { goodOffer, ctxOf, F, SUN, SITE, USE } from "./assessFixtures.testutil.js";

const one = (recs, id) => recs.find((r) => r.id === id);

test("a power cut: grid-connected without a battery stops, a hybrid or a battery is asked about, off-grid carries on, unknown is incomplete", () => {
  const run = (mutate) => assessOutage(ctxOf(goodOffer(mutate)));
  const noBattery = (o) => { o.lines = o.lines.filter((l) => l.category !== "battery"); o.stated.batteryKwhUsable = F(null); o.stated.batteryKwhNominal = F(null); };

  const onGrid = run((o) => { o.topology = "on_grid"; noBattery(o); });
  assert.deepEqual(validateRecords(onGrid), []);
  assert.deepEqual([onGrid[0].code, onGrid[0].outcome, onGrid[0].dimension], ["outage_on_grid", "attention", "outage"]);
  assert.deepEqual(onGrid[0].questions.map((q) => q.code), ["q_outage_backup"]);
  assert.ok(onGrid[0].limitations.some((n) => n.code === "outage_general_rule"), "the general rule travels with the finding");

  const hybrid = run((o) => { o.topology = "hybrid"; });
  assert.deepEqual([hybrid[0].code, hybrid[0].outcome], ["outage_hybrid_ask", "attention"]);
  const batteryOnGrid = run((o) => { o.topology = "on_grid"; });
  assert.equal(batteryOnGrid[0].code, "outage_hybrid_ask", "a battery in an offer called on-grid is asked about, not assumed to stop");

  const off = run((o) => { o.topology = "off_grid"; });
  assert.deepEqual([off[0].code, off[0].outcome], ["outage_off_grid", "ok"]);

  const unknown = run((o) => { o.topology = "unknown"; noBattery(o); });
  assert.deepEqual([unknown[0].code, unknown[0].status], ["outage_unknown", "incomplete"]);
  assert.equal(unknown[0].missing[0].item, "system_type");

  for (const r of [onGrid, hybrid, off, unknown]) assert.notEqual(r[0].outcome, "problem", "a power-cut finding is never a red verdict");
  assert.equal(onGrid[0].status, "estimated", "typed by hand, the set-up is the person's word, not the document's");
  assert.equal(run((o) => { o.origin = "pdf"; o.topology = "on_grid"; noBattery(o); })[0].status, "stated", "read from a document and confirmed, it is what the offer states");
});

test("the first instalment: up to the rule of caution it is a fact, above it a question; no payment schedule adds no record", () => {
  const run = (payment) => assessTerms(ctxOf(goodOffer((o) => { o.terms.payment = payment.map((pct) => ({ pct, when: "", source: { kind: "proposal", page: 1, label: "", quote: `${pct}%`, check: "verified" } })); })));
  const ok = one(run([ADVANCE_ATTENTION_PCT, 40, 10]), "terms.advance");
  assert.deepEqual([ok.code, ok.outcome, ok.status], ["advance_ok", "ok", "stated"]);
  const high = one(run([70, 30]), "terms.advance");
  assert.deepEqual([high.code, high.outcome], ["advance_high", "attention"]);
  assert.deepEqual(high.questions, [{ code: "q_advance", params: { pct: 70 } }]);
  assert.equal(high.result.firstPct, 70);
  assert.equal(one(run([]), "terms.advance"), undefined);
  assert.deepEqual(validateRecords(run([70, 30])), []);
});

test("the offer's validity: a short one is a question, a missing one is left to the terms check that already asks for it", () => {
  const run = (days) => assessTerms(ctxOf(goodOffer((o) => { o.terms.validityDays = F(days); })));
  assert.deepEqual([one(run(30), "terms.validity").code, one(run(30), "terms.validity").outcome], ["validity_ok", "ok"]);
  const short = one(run(VALIDITY_SHORT_DAYS - 4), "terms.validity");
  assert.deepEqual([short.code, short.outcome], ["validity_short", "attention"]);
  assert.deepEqual(short.questions.map((q) => q.code), ["q_validity_short"]);
  assert.equal(one(run(null), "terms.validity"), undefined);
});

test("the installer in CNED's register: always a look to take, with the register's address and the name the offer gives", () => {
  const named = one(assessTerms(ctxOf(goodOffer((o) => { o.seller = F("Exemplu Solar SRL"); }))), "evidence.installer");
  assert.deepEqual([named.code, named.status, named.outcome], ["installer_register", "incomplete", "attention"]);
  assert.equal(named.result.name, "Exemplu Solar SRL");
  assert.equal(named.result.registerUrl, INSTALLER_REGISTER_URL);
  assert.ok(/^https:\/\/dataset\.gov\.md\//.test(INSTALLER_REGISTER_URL));
  assert.deepEqual(named.questions.map((q) => q.code), ["q_installer_register"]);
  const unnamed = one(assessTerms(ctxOf(goodOffer())), "evidence.installer");
  assert.equal(unnamed.result.name, null);
  assert.deepEqual(validateRecords([named]), []);
  assert.deepEqual(validateRecords([unnamed]), []);
});

test("the price of each part is plain division, never a verdict", () => {
  const price = one(assessScope(ctxOf(goodOffer())), "price.reference");
  assert.equal(price.status, "incomplete", "the price is never judged");
  const pu = price.result.perUnit;
  assert.ok(pu && typeof pu === "object");
  for (const v of Object.values(pu)) assert.ok(v == null || (Number.isFinite(v) && v > 0));
});

test("the headline is one sentence, never a score: a red finding first, then whether the numbers hold together", () => {
  const assess = (mutate) => assessOffer({ offer: goodOffer(mutate), site: SITE, sun: SUN, use: USE, today: "2026-12-03" }).assessment;
  const good = headlineOf(assess());
  assert.ok(["hl_clarify", "hl_all_clear"].includes(good.code), good.code);
  assert.equal(good.problems, 0);
  const wrong = headlineOf(assess((o) => { o.stated.priceTotal = F(999999); }));
  assert.ok(["hl_problem", "hl_clarify"].includes(wrong.code), wrong.code);
  assert.ok(headlineOf({ records: [], questions: [] }).code === "hl_thin");
  assert.equal(headlineOf({ records: [{ dimension: "document", status: "validated", outcome: "problem" }], questions: [] }).code, "hl_problem");
});

test("what changed between two checks: the numbers that matter, each finding's state, the questions cleared and the new ones", () => {
  const offer1 = goodOffer((o) => { o.claims.annualKwh = F(12000); o.terms.validityDays = F(3); });
  const offer2 = goodOffer((o) => { o.claims.annualKwh = F(8000); o.terms.validityDays = F(30); });
  const a = (offer) => assessOffer({ offer, site: SITE, sun: SUN, use: USE, today: "2026-12-03" }).assessment;
  const d = diffChecks({ offer: offer1, assessment: a(offer1) }, { offer: offer2, assessment: a(offer2) });
  assert.ok(d.any);
  assert.deepEqual(d.numbers.find((x) => x.key === "claims.annualKwh"), { key: "claims.annualKwh", before: 12000, after: 8000 });
  assert.deepEqual(d.numbers.find((x) => x.key === "terms.validityDays"), { key: "terms.validityDays", before: 3, after: 30 });
  assert.ok(d.cleared.includes("q_validity_short"), "the short validity question is cleared");
  assert.ok(d.findings.some((f) => f.id === "terms.validity" && f.before === "attention" && f.after === "ok"));
  const same = diffChecks({ offer: offer2, assessment: a(offer2) }, { offer: offer2, assessment: a(offer2) });
  assert.equal(same.any, false);
});
