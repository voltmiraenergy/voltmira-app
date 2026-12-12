// lib/newQuote.test.js: a new quote has no loan on it, and a client's offer shows the installer's monthly loan payment only while
// the financing section is switched on (Batch 14, 2026-12-07). Until then the database's 118 default reached every client's offer
// as "Rata lunară 118 €", with a monthly saving net of it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { NEW_QUOTE_DEFAULTS } from "./newQuote.js";
import { offerLoanMonthly } from "./offerSwitches.js";

const src = (f) => readFileSync(fileURLToPath(new URL(f, import.meta.url)), "utf8");

test("a new quote starts with a monthly loan of 0", () => {
  assert.equal(NEW_QUOTE_DEFAULTS.loan_monthly, 0);
  assert.ok(Object.isFrozen(NEW_QUOTE_DEFAULTS));
});

test("every way of making a quote starts it with no loan", () => {
  // New quote, the example projects, a lead's quote, a template (lib/actions.js); an offline draft and a Studio job, each with
  // the fallback insert for an older database; the demo's projects
  const uses = { "./actions.js": 4, "./draftActions.js": 2, "./studioLink.js": 2, "./demoSeed.js": 1 };
  for (const [f, n] of Object.entries(uses)) {
    const s = src(f);
    assert.equal((s.match(/\.\.\.NEW_QUOTE_DEFAULTS/g) || []).length, n, `${f}: each new project row takes the new-quote defaults`);
  }
  for (const f of ["./actions.js", "./demoSeed.js", "./proposalSnapshot.js", "./proposalPublic.js"]) {
    assert.ok(!/loanMonthly:\s*118|loan_monthly:\s*118/.test(src(f)), `${f}: no 118 placeholder loan is written`);
  }
});

test("the client's offer carries the installer's loan only while the financing section is on", () => {
  const snap = { loanMonthly: 118 };
  assert.equal(offerLoanMonthly(snap, {}), 0, "off by default: no loan on the offer");
  assert.equal(offerLoanMonthly(snap, { OFFER_FINANCING: "off" }), 0);
  assert.equal(offerLoanMonthly(snap, { OFFER_FINANCING: "on" }), 118);
  assert.equal(offerLoanMonthly({ loan: 95 }, { OFFER_FINANCING: "on" }), 95, "an older snapshot's field name");
  assert.equal(offerLoanMonthly({}, { OFFER_FINANCING: "on" }), 0);
  assert.equal(offerLoanMonthly({ loanMonthly: -5 }, { OFFER_FINANCING: "on" }), 0);
  assert.match(src("./proposalPublic.js"), /loan: offerLoanMonthly\(prop\.snapshot\)/, "the offer, its preview and its PDF read the loan through the switch");
});
