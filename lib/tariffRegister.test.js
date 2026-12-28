import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { registerFor, convertFromMdl, convertToMdl, SUPPORTED_MARKETS, OPERATORS, SOURCE_FACTS, STALE_MONTHS } from "./tariffRegister.js";
import { sourceFacts, isRegisterSource } from "../app/_verify/facts.js";
import { wordsFor } from "./verifyWords.js";
import { latestSeasonalMdl } from "./prosumerPrice.js";
import { TARIFF_SEED } from "./tariffSeed.js";

test("the register is a view over the in-code rules, with each price's source and its verification state", () => {
  assert.deepEqual([SUPPORTED_MARKETS, OPERATORS], [["MD"], ["premier", "rednord"]]);
  const p = registerFor({ market: "MD", operator: "premier", date: "2026-11-05" });
  assert.equal(p.ruleId, "seed-md-premier-1");
  assert.equal(p.currency, "MDL");
  assert.deepEqual([p.retail.dayPerKwh, p.retail.nightPerKwh, p.retail.flatPerKwh], [3.75, 2.94, null]);
  assert.deepEqual(p.export.monthlyPerKwh, [3.06, 2.74, 2.63, 2.30, 2.39, 2.72, 2.58, 2.23, 2.13, 2.65, 2.72, 2.66], "the operator's published monthly buy-back, month by month");
  // the regulated tariffs in force since 2026-11-27 and the months published since
  const now = registerFor({ market: "MD", operator: "premier", date: "2026-11-27" });
  assert.deepEqual([now.version, now.retail.dayPerKwh, now.retail.nightPerKwh, now.retail.flatPerKwh], [2, 4.77, 3.96, 4.58]);
  assert.deepEqual(now.export.monthlyPerKwh, latestSeasonalMdl());
  const nn = registerFor({ market: "MD", operator: "rednord", date: "2026-11-27" });
  assert.deepEqual([nn.retail.dayPerKwh, nn.retail.nightPerKwh, nn.retail.flatPerKwh], [5.15, 4.47, 4.99]);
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

test("each tariff source says who publishes it, for whom, when VoltMira last read it, its status and what is uncertain; unrecorded stays unrecorded", () => {
  for (const op of OPERATORS) {
    const r = registerFor({ market: "MD", operator: op, date: "2026-12-15" });
    assert.deepEqual(r.sources.map((s) => s.kind), ["export", "retail", "mechanism"]);
    for (const s of r.sources) {
      assert.ok(isRegisterSource(s));
      for (const f of ["issuer", "category", "checked", "uncertain", "validity", "stale"]) assert.ok(f in s, `${op} ${s.kind}: ${f}`);
      assert.equal(s.verification, "unverified", "nothing is verified until someone records it");
      assert.ok(s.uncertain, `${op} ${s.kind}: what is uncertain is always said`);
      assert.equal(s.stale, false, "read within the last six months of this check");
    }
    const [exp, ret, mech] = r.sources;
    assert.deepEqual([exp.issuer, exp.category, exp.checked, exp.validity], ["ts_iss_ped", "ts_cat_prosumers", "2026-12-28", { from: "2026-11-27", to: null }]);
    assert.equal(ret.category, null, "the retail rates' customer category was never recorded, so it is not guessed");
    assert.equal(ret.checked, "2026-12-28");
    assert.equal(registerFor({ market: "MD", operator: op, date: "2026-11-05" }).sources[1].checked, "2026-09", "the earlier version keeps its own reading date");
    assert.deepEqual([mech.key, mech.checked, mech.validity.from], ["src_mechanism", null, null]);
  }
  // RED Nord's export is Premier's table standing in, and the register says so
  assert.equal(registerFor({ market: "MD", operator: "rednord", date: "2026-12-15" }).sources[0].uncertain, "ts_unc_export_rednord");
  assert.equal(registerFor({ market: "MD", operator: "premier", date: "2026-12-15" }).sources[1].issuer, "ts_iss_premier");
  assert.equal(registerFor({ market: "MD", operator: "rednord", date: "2026-12-15" }).sources[1].issuer, "ts_iss_feenord");
});

test("a source read long before the check is flagged as possibly out of date, by VoltMira's own re-reading rule", () => {
  assert.equal(STALE_MONTHS, 6);
  const late = registerFor({ market: "MD", operator: "premier", date: "2027-07-01" });
  assert.deepEqual(late.sources.map((s) => s.stale), [true, true, false], "seven months after the export table and the retail rates were read; the mechanism has no reading date");
  const edge = registerFor({ market: "MD", operator: "premier", date: "2027-06-30" });
  assert.equal(edge.sources[0].stale, false, "six months is not yet stale");
});

test("Romania has the register's structure and no data: nothing Romanian is valued", () => {
  assert.deepEqual(SOURCE_FACTS.RO, { export: {}, retail: {}, mechanism: null });
  assert.equal(registerFor({ market: "RO", operator: "premier", date: "2026-12-15" }), null);
  assert.deepEqual(Object.keys(SOURCE_FACTS.MD).sort(), ["export", "mechanism", "retail"]);
});

test("a recorded verification shows as verified, with its own date, and only then", () => {
  const checked = { mechanism: { by: "counsel", date: "2027-01-10", source: "https://example.invalid/law" }, retail: { premier: { by: "owner", date: "2027-01-12", source: "https://example.invalid/rates", vat: "included" }, rednord: null } };
  const r = registerFor({ market: "MD", operator: "premier", date: "2027-01-20", checked });
  assert.deepEqual(r.sources.map((s) => s.verification), ["unverified", "verified", "verified"]);
  assert.deepEqual([r.sources[1].checked, r.sources[2].checked], ["2027-01-12", "2027-01-10"]);
  const t = wordsFor("en");
  assert.match(sourceFacts(r.sources[1], { t, lang: "en" }).rows[3][1], /Checked against the primary text/);
  assert.match(sourceFacts(r.sources[0], { t, lang: "en" }).rows[3][1], /Not yet checked/);
});

test("the facts read in words in every language: no key shown, unrecorded said plainly, nothing called verified", () => {
  const r = registerFor({ market: "MD", operator: "rednord", date: "2026-12-15" });
  for (const lang of ["ro", "en", "ru"]) {
    const t = wordsFor(lang);
    for (const s of r.sources) {
      const f = sourceFacts(s, { t, lang });
      const text = [...f.rows.flat(), f.uncertain].join(" | ");
      assert.ok(!/\b(ts|src)_[a-z_]+\b/.test(text), `${lang} ${s.kind}: a key shown: ${text}`);
      assert.ok(!text.includes(t("ts_vf_verified")) && !text.includes(t("ts_st_mech_verified")), `${lang} ${s.kind}: nothing is verified`);
      assert.ok(!/\{[a-z]+\}/.test(text), `${lang} ${s.kind}: a placeholder left: ${text}`);
    }
    assert.equal(sourceFacts(r.sources[1], { t, lang }).rows[1][1], t("ts_not_recorded"), `${lang}: the retail category reads "not recorded"`);
  }
  const en = sourceFacts(r.sources[0], { t: wordsFor("en"), lang: "en" });
  assert.deepEqual(en.rows.map((x) => x[1]), ["Premier Energy Distribution", "Prosumers, for the energy they deliver to the grid", "28 December 2026", "Applies from 27 November 2026, no end date recorded. Not yet checked against the primary text."]);
});
