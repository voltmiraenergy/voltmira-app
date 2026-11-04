import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { registerFor, convertFromMdl, convertToMdl, SUPPORTED_MARKETS, OPERATORS } from "./tariffRegister.js";
import { latestSeasonalMdl } from "./prosumerPrice.js";
import { TARIFF_SEED } from "./tariffSeed.js";

test("the register is a view over the in-code rules, with each price's source and its verification state", () => {
  assert.deepEqual([SUPPORTED_MARKETS, OPERATORS], [["MD"], ["premier", "rednord"]]);
  const p = registerFor({ market: "MD", operator: "premier", date: "2026-11-05" });
  assert.equal(p.ruleId, "seed-md-premier-1");
  assert.equal(p.currency, "MDL");
  assert.deepEqual([p.retail.dayPerKwh, p.retail.nightPerKwh, p.retail.flatPerKwh], [3.75, 2.94, null]);
  assert.deepEqual(p.export.monthlyPerKwh, latestSeasonalMdl(), "the operator's published monthly buy-back, month by month");
  assert.equal(p.export.monthlyPerKwh.length, 12);
  assert.ok(p.export.monthlyPerKwh.every((v) => Number.isFinite(v)));
  const n = registerFor({ market: "MD", operator: "rednord", date: "2026-11-05" });
  assert.deepEqual([n.retail.dayPerKwh, n.retail.nightPerKwh], [4.89, 3.91]);
  assert.equal(n.effectiveFrom, "2024-01-01");
});

test("nothing in the register is called verified, and the crediting mechanism is plainly unverified", () => {
  for (const op of OPERATORS) {
    const r = registerFor({ market: "MD", operator: op, date: "2026-11-05" });
    assert.equal(r.verified, false);
    assert.equal(r.export.verification, "unverified", "no source link and nobody has verified it");
    assert.equal(r.retail.verification, "unverified");
    assert.equal(r.retail.vat, "unrecorded", "the rule does not record the VAT treatment of the retail rates");
    assert.deepEqual(r.mechanism, { code: "net_billing_assumed", verification: "unverified" });
    assert.ok(r.sources.length >= 2 && r.sources.every((s) => s.name && s.verification === "unverified"));
  }
});

test("a rule becomes verified when it carries a source link and someone who verified it, with no code change", () => {
  const rules = TARIFF_SEED.map((r) => (r.operator === "premier" ? { ...r, source_url: "https://example.invalid/table", verified_by: "owner" } : r));
  assert.equal(registerFor({ market: "MD", operator: "premier", date: "2026-11-05", rules }).verified, true);
  assert.equal(registerFor({ market: "MD", operator: "rednord", date: "2026-11-05", rules }).verified, false);
  const half = TARIFF_SEED.map((r) => ({ ...r, source_url: "https://example.invalid/table" }));
  assert.equal(registerFor({ market: "MD", operator: "premier", date: "2026-11-05", rules: half }).verified, false, "a link alone is not verification");
});

test("a market, an operator or a date the register does not cover answers null, never a guess", () => {
  assert.equal(registerFor({ market: "RO", operator: "premier", date: "2026-11-05" }), null);
  assert.equal(registerFor({ market: "UA", operator: "premier", date: "2026-11-05" }), null);
  assert.equal(registerFor({ market: "MD", operator: "unknown", date: "2026-11-05" }), null);
  assert.equal(registerFor({ market: "MD", operator: null, date: "2026-11-05" }), null);
  assert.equal(registerFor({ market: "MD", operator: "premier", date: "2023-06-01" }), null, "before the first rule took effect");
  assert.equal(registerFor(), null);
});

test("amounts convert between the register's currency and the offer's at the engine's static rates", () => {
  assert.equal(convertFromMdl(100, "MDL"), 100);
  assert.ok(Math.abs(convertFromMdl(19.8, "EUR") - 1) < 1e-9);
  assert.ok(Math.abs(convertToMdl(1, "EUR") - 19.8) < 1e-9);
  assert.equal(convertFromMdl(100, "XYZ"), null);
  assert.equal(convertToMdl(100, null), null);
});

test("the register reads no database", () => {
  const src = fs.readFileSync(new URL("./tariffRegister.js", import.meta.url), "utf8").replace(/\/\/.*$/gm, "");
  assert.ok(!/supabase|createClient|fetch\(/i.test(src));
});
