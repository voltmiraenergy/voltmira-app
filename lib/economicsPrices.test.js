import { test } from "node:test";
import assert from "node:assert/strict";
import { moneyPrices as pricesOn, VAT_STANDARD_PCT, DEFAULT_OPERATOR } from "./economicsPrices.js";
import { registerFor as registerOn, VERIFICATION } from "./tariffRegister.js";
import { TARIFF_SEED } from "./tariffSeed.js";
import { fromMinorPerMwh } from "./tariffRules.js";

// the figures below are worked by hand on version 1 of the tariff rules, in force until 2026-11-26
const DAY = "2026-11-05";
const moneyPrices = (o) => pricesOn({ date: DAY, ...o });
const registerFor = (o) => registerOn({ date: DAY, ...o });
const latestSeasonalMdl = () => TARIFF_SEED[0].export_monthly.map(fromMinorPerMwh);

const near = (a, b, tol = 1e-9) => Math.abs(a - b) <= tol * Math.max(1, Math.abs(a), Math.abs(b));
const CHECKED = (vatPremier = "included", vatRed = "included") => ({ mechanism: { by: "counsel", date: "2026-12-01", source: "Law and ANRE regulation" }, retail: { premier: { by: "owner", date: "2026-12-01", source: "premierenergy.md", vat: vatPremier }, rednord: { by: "owner", date: "2026-12-01", source: "fee-nord.md", vat: vatRed } } });
const VERIFIED_ROWS = TARIFF_SEED.map((r) => ({ ...r, source_url: "https://example.invalid/table", verified_by: "owner" }));

test("the base prices are the supplier's register entry: the day rate, the night rate for the battery, the operator's monthly price for the surplus", () => {
  const p = moneyPrices({ operator: "premier" });
  assert.equal(p.operatorKnown, true);
  assert.deepEqual([p.base.retailDirect, p.base.retailBattery, p.base.retailIsOwn], [3.75, 2.94, false]);
  assert.deepEqual(p.base.exportMonthly, latestSeasonalMdl());
  const n = moneyPrices({ operator: "rednord" });
  assert.deepEqual([n.base.retailDirect, n.base.retailBattery], [4.89, 3.91]);
  // no supplier given: Premier Energy's entry stands in for the base, and the answer says the supplier was not known
  const none = moneyPrices({});
  assert.equal(DEFAULT_OPERATOR, "premier");
  assert.deepEqual([none.operatorKnown, none.base.retailDirect], [false, 3.75]);
  assert.equal(moneyPrices({ operator: "nobody" }).operatorKnown, false);
  assert.equal(moneyPrices({ register: registerFor({ market: "MD", operator: "rednord" }) }).operatorKnown, true, "a register entry that was chosen is a supplier that is known");
});

test("a person's own price per kWh replaces the retail rates and is the bound on what a kWh is worth to them", () => {
  const p = moneyPrices({ operator: "premier", ownRetail: 3.4 });
  assert.deepEqual([p.base.retailDirect, p.base.retailBattery, p.base.retailIsOwn], [3.4, 3.4, true]);
  assert.deepEqual([p.ceilingPerKwh, p.ceiling.own, p.ceiling.vatPct], [3.4, true, 0], "their price is theirs, VAT and all");
  assert.equal(moneyPrices({ operator: "premier", ownRetail: 0 }).base.retailIsOwn, false, "zero is not a price");
});

test("the highest retail price in play: the supplier's rate, the dearest one when it is not known, and VAT for a home while the register does not record it", () => {
  const c = (o) => moneyPrices(o).ceilingPerKwh;
  assert.ok(near(c({ operator: "premier" }), 3.75 * 1.2), "a home with Premier: 3.75 plus 20 % VAT");
  assert.ok(near(c({}), 4.89 * 1.2), "no supplier: the dearest operator's rate, plus VAT");
  assert.equal(c({ operator: "premier", kind: "business" }), 3.75, "a business recovers VAT: nothing added");
  assert.equal(c({ kind: "farm" }), 4.89);
  assert.ok(near(c({ operator: "premier", vatRatePct: 12 }), 3.75 * 1.12), "the VAT rate the offer states is the one used");
  assert.deepEqual(VAT_STANDARD_PCT, { MD: 20 });
  assert.equal(moneyPrices({ operator: "premier" }).ceiling.vatPct, 20, "and the reading is reported");
  // the base prices never get the VAT reading: only the bound does
  assert.equal(moneyPrices({ operator: "premier" }).base.retailDirect, 3.75);
});

test("an offer in euros or another currency is valued in it, at the engine's static rate; one the engine does not know is refused", () => {
  const e = moneyPrices({ operator: "premier", currency: "EUR" });
  assert.ok(near(e.base.retailDirect, 3.75 / 19.8) && near(e.ceilingPerKwh, (3.75 * 1.2) / 19.8) && near(e.base.exportMonthly[0], latestSeasonalMdl()[0] / 19.8));
  assert.equal(moneyPrices({ operator: "premier", currency: "XXX" }), null);
  assert.equal(moneyPrices({ market: "RO", operator: "premier" }), null, "only Moldova is in the register");
});

test("a month the operator has not published is filled with the average of the months it has, and a register with none gives no prices", () => {
  const rules = TARIFF_SEED.map((r) => ({ ...r, export_monthly: r.export_monthly.map((v, i) => (i === 7 ? null : v)) }));
  const p = moneyPrices({ operator: "premier", rules });
  const known = latestSeasonalMdl().filter((_, i) => i !== 7);
  assert.ok(near(p.base.exportMonthly[7], known.reduce((a, b) => a + b, 0) / known.length));
  const empty = TARIFF_SEED.map((r) => ({ ...r, export_monthly: Array(12).fill(null) }));
  assert.equal(moneyPrices({ operator: "premier", rules: empty }), null);
});

test("once the register records the VAT of its rates, a home pays it or does not, and a business never does", () => {
  const home = (vat, kind = "residential") => moneyPrices({ operator: "premier", kind, verification: CHECKED(vat) });
  // the rates INCLUDE VAT: a home pays them as they are, nothing is added to its bound; a business recovers the VAT, so its price is the rate without it
  assert.deepEqual([home("included").base.retailDirect, home("included").ceilingPerKwh, home("included").ceiling.vatPct], [3.75, 3.75, 0]);
  assert.ok(near(home("included", "business").base.retailDirect, 3.75 / 1.2) && near(home("included", "business").base.retailBattery, 2.94 / 1.2));
  // the rates EXCLUDE VAT: a home pays 20 % more on every kWh; a business pays the rate
  assert.ok(near(home("excluded").base.retailDirect, 4.5) && near(home("excluded").base.retailBattery, 2.94 * 1.2) && near(home("excluded").ceilingPerKwh, 4.5));
  assert.equal(home("excluded", "business").base.retailDirect, 3.75);
  // not recorded: as before, a reading for the bound only
  assert.equal(moneyPrices({ operator: "premier" }).base.retailDirect, 3.75);
});

test("the rules count as verified only when the table, the retail rates with their VAT and the crediting mechanism all are", () => {
  assert.equal(moneyPrices({ operator: "premier" }).rulesVerified, false, "today none is");
  assert.deepEqual(VERIFICATION, { mechanism: null, retail: { premier: null, rednord: null } }, "nothing is recorded as verified in the code");
  const all = { operator: "premier", rules: VERIFIED_ROWS, verification: CHECKED() };
  assert.equal(moneyPrices(all).rulesVerified, true);
  assert.equal(moneyPrices({ ...all, rules: TARIFF_SEED }).rulesVerified, false, "the table without a source and a person who verified it");
  assert.equal(moneyPrices({ ...all, verification: { ...CHECKED(), mechanism: null } }).rulesVerified, false, "the mechanism not confirmed");
  assert.equal(moneyPrices({ ...all, verification: { ...CHECKED(), retail: { premier: null, rednord: CHECKED().retail.rednord } } }).rulesVerified, false, "this supplier's retail rates not confirmed");
  assert.equal(moneyPrices({ ...all, verification: { ...CHECKED(), retail: { premier: { by: "owner", vat: "maybe" }, rednord: null } } }).register.retail.vat, "unrecorded", "a VAT treatment that is not one of the two is not recorded");
  // the register itself reports it
  const r = registerFor({ market: "MD", operator: "premier", rules: VERIFIED_ROWS, checked: CHECKED("excluded") });
  assert.deepEqual([r.verified, r.retail.verification, r.retail.vat, r.mechanism.verification], [true, "verified", "excluded", "verified"]);
  assert.equal(r.sources[1].verification, "verified");
  assert.equal(r.sources[1].url, "premierenergy.md");
});

test("since 2026-11-27 the base prices are the new regulated rates and the months published since", () => {
  const p = pricesOn({ operator: "premier", date: "2026-11-27" }), n = pricesOn({ operator: "rednord", date: "2026-12-28" });
  assert.deepEqual([p.base.retailDirect, p.base.retailBattery], [4.77, 3.96]);
  assert.deepEqual([n.base.retailDirect, n.base.retailBattery], [5.15, 4.47]);
  assert.deepEqual(p.base.exportMonthly.slice(6, 11), [2.58, 3.00, 3.13, 4.11, 4.55]);
  assert.equal(pricesOn({ operator: "premier", date: "2026-11-26" }).base.retailDirect, 3.75, "the day before");
});
