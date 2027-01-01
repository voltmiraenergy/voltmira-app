// What an offer for Romania freezes, and what one already sent keeps, across the rules of January 2027 (engine RO_RULE).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { quote, defaultEngineSettings, FX } from "@voltmira/engine";
import { snapshotEngine, engineBase } from "./engineSettings.js";
import { cleanEngine } from "./engineClean.js";
import { offerQuoteInput } from "./offerInput.js";
import { versionChanges } from "./proposalVersions.js";
import { marketKey } from "./roScheme.js";
import { kwhValue } from "./studioJob.js";
import { t } from "./i18n.js";

const HOME = { market: "RO", kw: 6, price: 0.2355, cons: 5000, batt: true, battKwh: 5, bom: [], costOverride: 0, yieldOverride: 1250, startYear: 2027 };
const fx = { RON: 5.35 };
// the settings the client's page receives (lib/proposalPublic.js PUBLIC_ASSUMPTIONS), read from the source: the file itself opens a database client
const PUBLIC = JSON.parse(/PUBLIC_ASSUMPTIONS = (\[[^\]]+\])/.exec(readFileSync(new URL("./proposalPublic.js", import.meta.url), "utf8"))[1]);
const publicAssumptions = (E) => Object.fromEntries(PUBLIC.filter((k) => E[k] !== undefined).map((k) => [k, E[k]]));
// the settings as an offer sent between 2026-12-28 and the new rules froze them: every setting of that day, nothing about Romania's rule
const DEC28 = Object.fromEntries(Object.entries({ ...defaultEngineSettings(), fx }).filter(([k]) => !/^ro[A-Z]/.test(k)));

test("a sent offer keeps the 1:1 credit: one from before 28 December, one from after it, and one with no settings at all", () => {
  for (const engine of [{ costPerKw: 900, fx }, DEC28, undefined]) {
    const E = snapshotEngine(engine, { engine: { costPerKw: 900 } });
    assert.ok(!(Number(E.roRule) >= 2));
    assert.equal(marketKey("RO", E), "market_ro_old");
    const e = quote(offerQuoteInput({ ...HOME, engine }), E).e;
    const sold = e.energy.exported, matched = Math.min(sold, e.energy.imported);
    // the old rule by hand: what is used and what is matched at the bill price, the rest at 0.036 euro
    assert.ok(Math.abs(e.parts.year1.bill + e.parts.year1.export - ((e.energy.self + matched) * HOME.price + (sold - matched) * 0.036)) < 1e-9);
  }
});

test("a new offer freezes the rule and its prices, and a later change of a default does not move it", () => {
  const frozen = { ...engineBase({ engine: {} }), fx };
  assert.deepEqual([frozen.roRule, frozen.roVatPct, frozen.roRegulatedRon, frozen.roSupplyRon, frozen.roExportRon, frozen.roAfterRon], [2, 21, 0.53, 0.12, 0, 0.4]);
  const E = snapshotEngine(frozen, null);
  assert.equal(marketKey("RO", E), "market_ro");
  const before = quote(offerQuoteInput({ ...HOME, engine: frozen }), E);
  // the client's page recomputes from the public assumptions alone and must land on the same figures
  const page = quote(offerQuoteInput({ ...HOME, costOverride: before.e.grossCost, priceIsTotal: true }), publicAssumptions(E));
  for (const k of ["p", "e", "o"]) assert.ok(Math.abs(page[k].payback - before[k].payback) < 1e-9, k);
  assert.ok(Math.abs(page.e.year1 - before.e.year1) < 1e-9);
});

test("a workspace cannot choose the rule, only the prices it knows; they are kept inside sane bounds", () => {
  const e = cleanEngine({ roRule: 1, roExportRon: 0.395, roAfterRon: 99, roVatPct: "x" });
  assert.deepEqual(e, { roExportRon: 0.395, roAfterRon: 10 });
  assert.equal(engineBase({ engine: { roRule: 1, roExportRon: 0.395 } }).roRule, 2);
});

test("the method itself is not told to the installer as a setting they changed", () => {
  const a = { ...HOME, engine: DEC28 }, b = { ...HOME, engine: { ...engineBase({ engine: {} }), fx } };
  assert.deepEqual(versionChanges(a, b), []);
});

test("the Workshop values an exported kWh as the quote does", () => {
  const job = { market: "RO", kw: 6, cons: 5000, price: 0.2355 };
  const now = kwhValue(job, { engine: { ...engineBase({ engine: {} }), fx } }), old = kwhValue(job, { engine: DEC28 });
  assert.ok(now < old && old === 0.2355, `${now} ${old}`);
  assert.ok(FX.RON > 0);
});

test("the scheme reads in the four languages, and the old name stays for old offers", () => {
  for (const lang of ["en", "ro", "ru", "uk"]) {
    assert.ok(!/1:1/.test(t("market_ro", lang)) && /1:1/.test(t("market_ro_old", lang)), lang);
  }
  assert.equal(marketKey("MD", {}), "market_md");
});
