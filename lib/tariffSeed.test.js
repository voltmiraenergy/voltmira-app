import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SOLAR_SEASON, FX } from "@voltmira/engine";
import { TARIFF_SEED } from "./tariffSeed.js";
import { SUBSIDY_SEED } from "./subsidySeed.js";
import { PROGRAMS } from "./greenData.js";
import { pickRule, ruleQuoteInputs, withNewerSeed, nextVersion } from "./tariffRules.js";
import { latestSeasonalMdl } from "./prosumerPrice.js";

const V1 = TARIFF_SEED.filter((r) => r.version === 1), V2 = TARIFF_SEED.filter((r) => r.version === 2);

const sql = readFileSync(new URL("../supabase/add-tariffs-subsidies.sql", import.meta.url), "utf8");

test("version 1 prices exports exactly as the app did before rules were versioned", () => {
  // the months published when rules were first versioned, weighted by the engine's season: 20.929 / 8.35 lei
  const months = [3.06, 2.74, 2.63, 2.30, 2.39, 2.72, 2.58, 2.23, 2.13, 2.65, 2.72, 2.66];
  const before = months.reduce((a, v, m) => a + v * SOLAR_SEASON[m], 0) / SOLAR_SEASON.reduce((a, b) => a + b, 0) / FX.MDL;
  for (const op of ["premier", "rednord"]) {
    const qi = ruleQuoteInputs(pickRule(TARIFF_SEED, { market: "MD", operator: op, date: "2026-10-17" }));
    assert.ok(Math.abs(qi.feedOverride - before) < 1e-12, `${op}: the same feed price`);
  }
});

test("the SQL seeds the same tariff rows as the code", () => {
  for (const r of V1) {
    assert.ok(sql.includes(`'${JSON.stringify(r.export_monthly).replace(/,/g, ",")}'`), `${r.operator}: export months`);
    assert.ok(sql.includes(`${r.retail_day_minor_per_mwh}, ${r.retail_night_minor_per_mwh}`), `${r.operator}: day/night`);
    assert.ok(sql.includes(`('MD', '${r.operator}', 1, '${r.effective_from}'`), `${r.operator}: version and date`);
  }
});

test("version 2 is the regulated tariff of 2026-11-27, with its source, and the buy-back months published since", () => {
  const [p, n] = [V2.find((r) => r.operator === "premier"), V2.find((r) => r.operator === "rednord")];
  assert.deepEqual([p.retail_flat_minor_per_mwh, p.retail_day_minor_per_mwh, p.retail_night_minor_per_mwh], [458000, 477000, 396000]);
  assert.deepEqual([n.retail_flat_minor_per_mwh, n.retail_day_minor_per_mwh, n.retail_night_minor_per_mwh], [499000, 515000, 447000]);
  for (const r of V2) {
    assert.match(r.source_url, /^https:\/\//); assert.match(r.note, /legis\.md/);
    assert.equal(r.effective_from, "2026-11-27");
    assert.ok(r.source_title.length <= 300 && r.source_url.length <= 500, "fits the table's own limits");
    const qi = ruleQuoteInputs(r);
    assert.equal(qi.feedMonthly.length, 12);
    qi.feedMonthly.forEach((v, m) => assert.ok(Math.abs(v * FX.MDL - latestSeasonalMdl()[m]) < 1e-9));
  }
  assert.equal(pickRule(TARIFF_SEED, { operator: "premier", date: "2026-11-26" }).version, 1);
  assert.equal(pickRule(TARIFF_SEED, { operator: "premier", date: "2026-11-27" }).version, 2);
});

test("a database that holds only version 1 still gets the newer tariff the code ships, until an admin publishes one as recent", () => {
  const db = V1.map((r) => ({ ...r, id: "db-" + r.operator }));
  const rows = withNewerSeed(db, TARIFF_SEED);
  assert.equal(rows.length, 4);
  assert.equal(pickRule(rows, { operator: "rednord", date: "2026-12-28" }).retail_day_minor_per_mwh, 515000);
  assert.equal(pickRule(rows, { operator: "rednord", date: "2026-10-01" }).id, "db-rednord", "the table's own row for the time before");
  // an admin who published version 2 in October and has not touched it since: the seed comes after it, numbered 3
  const oct = [...db, { ...db[0], id: "db-2", version: 2, effective_from: "2026-10-15" }];
  const merged = withNewerSeed(oct, TARIFF_SEED);
  assert.deepEqual(merged.filter((r) => r.operator === "premier").map((r) => r.version), [1, 2, 3]);
  assert.equal(nextVersion(merged, { operator: "premier" }), 4);
  // once they publish the same tariff themselves, theirs is the only one
  const dec = [...db, { ...db[0], id: "db-3", version: 2, effective_from: "2026-11-27", retail_flat_minor_per_mwh: 460000 }];
  assert.equal(pickRule(withNewerSeed(dec, TARIFF_SEED), { operator: "premier", date: "2026-12-28" }).id, "db-3");
  assert.equal(withNewerSeed([], TARIFF_SEED).length, 4);
});

test("the programmes are the four the support card showed, never Casa Verde", () => {
  assert.deepEqual(SUBSIDY_SEED.map((p) => p.code).sort(), PROGRAMS.map((p) => p.id).sort());
  assert.ok(!/casa.?verde/i.test(JSON.stringify(SUBSIDY_SEED)) && !/casa.?verde/i.test(sql));
  for (const p of SUBSIDY_SEED) {
    assert.ok(sql.includes(`('${p.code}', 1, 'MD', '${p.kind}'`), `${p.code} seeded in SQL`);
    assert.ok(sql.includes(JSON.stringify(p.eligibility)), `${p.code}: same eligibility in SQL`);
    for (const l of ["en", "ro", "ru", "uk"]) assert.ok(p.name[l], `${p.code} name ${l}`);
    for (const d of p.required_documents) for (const l of ["en", "ro", "ru", "uk"]) assert.ok(d.name[l], `${p.code} doc ${d.id} ${l}`);
  }
});
