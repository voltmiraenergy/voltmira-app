// engine/equipment.test.js: the equipment register holds only what its makers print, says where, and never guesses a match.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  EQUIPMENT, MODULES, INVERTERS, BATTERIES, SOURCES, SOURCE_ORDER, CAVEATS, EQUIPMENT_VERSION,
  normId, byId, value, unitOf, sourceOf, labelOf, exactIn, matchEquipment, compatibleList, listedCompatible,
} from "./equipment/index.js";

test("the register has a version and the kinds it promises", () => {
  assert.match(EQUIPMENT_VERSION, /^\d{4}-\d{2}-\d{2}\.\d+$/);
  // 2026-12-20: Phono Solar Draco N-TOPCon 96-16BB (GF 1000 V and GFH 1500 V, 440 to 460 W), Sungrow SH5.0 to SH10RT-20, and
  // Deye SUN-3.6/5/6K-SG04LP1-EU (the single-phase hybrid the starter equipment picks)
  assert.equal(MODULES.length, 21);
  assert.equal(INVERTERS.length, 22);
  assert.equal(BATTERIES.length, 3);
  assert.equal(EQUIPMENT.length, 46);
  assert.deepEqual(SOURCE_ORDER.slice(0, 2), ["official_datasheet", "official_page"]);
});

test("every entry names a complete official source, and every caveat it carries is explained", () => {
  for (const e of EQUIPMENT) {
    const s = sourceOf(e);
    assert.ok(s, `${e.id}: source ${e.source}`);
    assert.ok(["official_datasheet", "official_page"].includes(s.kind), `${e.id}: only the maker's own documents`);
    assert.match(s.url, /^https:\/\/[^\s]+$/, `${e.id}: url`);
    assert.match(s.sha256, /^[0-9a-f]{64}$/, `${e.id}: sha256 of the bytes read`);
    assert.match(s.retrieved, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(s.where && s.maker === e.maker, `${e.id}: where in it, and the same maker`);
    assert.equal(e.status, "verified");
    for (const c of e.caveats || []) assert.ok(CAVEATS[c], `${e.id}: caveat ${c} is explained`);
  }
  for (const [id, s] of Object.entries(SOURCES)) assert.ok(EQUIPMENT.some((e) => e.source === id), `${id} is used`);
});

test("every module's Vmp x Imp is its Pmax within 1%, and its values are physically ordered", () => {
  for (const m of MODULES) {
    const p = value(m, "pmax"), vmp = value(m, "vmp"), imp = value(m, "imp"), voc = value(m, "voc"), isc = value(m, "isc");
    assert.ok(Math.abs(vmp * imp - p) / p < 0.01, `${m.id}: ${vmp} x ${imp} = ${vmp * imp} vs ${p}`);
    assert.ok(voc > vmp && isc > imp, `${m.id}: Voc above Vmp, Isc above Imp`);
    assert.ok(value(m, "tcVoc") < 0 && value(m, "tcPmax") < 0 && value(m, "tcIsc") > 0, `${m.id}: coefficient signs`);
    assert.equal(unitOf(m, "tcVoc"), "%/°C");
    assert.equal(m.rating, p);
  }
});

test("the Jinko maximum system voltage is kept as the two printed versions, never one of them", () => {
  const j = byId("JKM435N-54HL4R");
  assert.equal(value(j, "maxSystemV"), null);
  assert.deepEqual(j.params.maxSystemV.options, [1000, 1500]);
  assert.ok(j.caveats.includes("max_system_v_two_versions"));
  assert.equal(value(byId("TSM-460NEG9R.28"), "maxSystemV"), 1500);
});

test("inverters keep their limits per tracker, and their DC power figures say what they are", () => {
  for (const i of INVERTERS) {
    assert.ok(Array.isArray(i.mppts) && i.mppts.length === value(i, "mpptCount"), `${i.id}: one entry per tracker`);
    for (const t of i.mppts) assert.ok(t.maxInputA.value > 0 && t.maxIscA.value >= t.maxInputA.value && t.strings >= 1, `${i.id}: tracker`);
    assert.ok(value(i, "maxDcV") > value(i, "mpptMaxV") && value(i, "mpptMaxV") > value(i, "mpptMinV"), `${i.id}: voltage window inside the maximum`);
    assert.equal(value(i, "acW"), i.rating * 1000);
    assert.ok([1, 3].includes(value(i, "phases")));
    if (value(i, "maxPvW") != null) assert.ok(["access", "generator", "recommended"].includes(i.params.maxPvKind), `${i.id}: maxPvKind`);
  }
  const deye10 = byId("SUN-10K-SG04LP3-EU");
  assert.deepEqual(deye10.mppts.map((t) => [t.maxInputA.value, t.maxIscA.value, t.strings]), [[26, 34, 2], [13, 17, 1]]);
  const fronius = byId("Symo GEN24 10.0 Plus");
  assert.deepEqual(fronius.mppts.map((t) => [t.maxInputA.value, t.maxIscA.value]), [[25, 40], [12.5, 20]]);
  assert.equal(value(fronius, "fullLoadMinV"), 278);
  for (const h of INVERTERS.filter((x) => x.maker === "Huawei")) assert.ok(h.caveats.includes("current_hardware_version"), h.id);
  assert.ok(byId("SUN-5K-SG03LP1-EU").caveats.includes("max_dc_v_from_range"));
  // three-phase AC currents at 230/400 V agree with P / (3 x 230)
  for (const i of INVERTERS.filter((x) => x.maker === "Deye" && value(x, "phases") === 3)) {
    assert.ok(Math.abs(value(i, "ratedAcA") - value(i, "acW") / (3 * 230)) < 0.15, `${i.id}: rated AC current`);
  }
});

test("batteries carry the maker's compatibility list, expanded into exact models", () => {
  const luna = byId("LUNA2000-10-S0");
  assert.equal(value(luna, "usableKwh"), 10);
  assert.equal(value(luna, "maxOutputKw"), 5);
  const list = compatibleList(luna);
  for (const id of ["SUN2000-3KTL-M1", "SUN2000-10KTL-M1", "SUN2000-3.68KTL-L1", "SUN5000-12K-MAP0", "SUN2000-8K-LC0"]) assert.ok(list.has(normId(id)), id);
  assert.equal(listedCompatible(luna, byId("SUN2000-8KTL-M1")), true);
  assert.equal(listedCompatible(luna, "SUN2000-100KTL-M1"), false);
  assert.equal(listedCompatible(luna, byId("SUN-6K-SG04LP3-EU")), false);
  assert.equal(listedCompatible(byId("JKM435N-54HL4R"), "SUN2000-8KTL-M1"), null, "no list: no answer");
  assert.ok(luna.caveats.includes("compatibility_ask_engineer"));
});

test("an exact identifier matches however it is written, and only in its own kind", () => {
  assert.equal(normId("SUN2000-10KTL-M1"), normId("sun2000 10ktl m1"));
  const m = (kind, model, extra = {}) => matchEquipment({ kind, model, ...extra });
  assert.equal(m("inverter", "SUN2000-10KTL-M1").entry.id, "SUN2000-10KTL-M1");
  assert.equal(m("inverter", "sun2000 10ktl m1").entry.id, "SUN2000-10KTL-M1");
  assert.equal(m("module", "JKM435N-54HL4R-(V)").entry.id, "JKM435N-54HL4R", "the V spelling of the same column");
  assert.equal(m("module", "JKM435N-54HL4R-V").status, "exact");
  assert.equal(m("module", "TSM-460NEG9R.28").entry.id, "TSM-460NEG9R.28");
  assert.equal(matchEquipment({ kind: "inverter", maker: "Fronius", model: "Symo GEN24 10.0 Plus" }).entry.id, "Symo GEN24 10.0 Plus");
  assert.equal(m("battery", "LUNA2000-10-S0").entry.id, "LUNA2000-10-S0");
  assert.equal(matchEquipment({ kind: "inverter", text: "Invertor hibrid Huawei SUN2000-8KTL-M1, 8 kW" }).entry.id, "SUN2000-8KTL-M1", "inside a description");
  assert.equal(m("battery", "SUN2000-8KTL-M1").status, "none", "an inverter is not a battery");
  assert.equal(exactIn("SUN2000-8KTL-M1 + LUNA2000-5-S0", "battery")[0].id, "LUNA2000-5-S0");
});

test("a close name is offered for confirmation, never picked", () => {
  // the starter catalog writes the Deye without its regional suffix: one candidate, not a match
  const deye = matchEquipment({ kind: "inverter", maker: "Deye", model: "SUN-6K-SG04LP3", rating: 6 });
  assert.equal(deye.status, "candidates");
  assert.equal(deye.entry, null);
  assert.deepEqual(deye.candidates.map((e) => e.id), ["SUN-6K-SG04LP3-EU"]);
  // a model the register does not hold, of a family it does: the stem narrows it
  const bdv = matchEquipment({ kind: "module", maker: "Jinko", model: "JKM435N-54HL4R-BDV" });
  assert.equal(bdv.status, "candidates");
  assert.deepEqual(bdv.candidates.map((e) => e.id), ["JKM435N-54HL4R"]);
  // the family without a rating: too many to ask about
  const fam = matchEquipment({ kind: "module", maker: "Jinko Solar", model: "54HL4R" });
  assert.equal(fam.status, "family");
  assert.equal(fam.candidates.length, 0);
  // with the line's rating: one
  assert.deepEqual(matchEquipment({ kind: "module", maker: "Jinko Solar", model: "54HL4R", rating: 440 }).candidates.map((e) => e.id), ["JKM440N-54HL4R"]);
  // a rating the family does not have in the register: nothing, with the family named
  const trina = matchEquipment({ kind: "module", maker: "Trina Solar", model: "Vertex S+ NEG9R.28 445W", rating: 445 });
  assert.equal(trina.status, "none");
  assert.equal(trina.why, "rating_not_in_register");
  assert.equal(trina.family, "Vertex S+ NEG9R.28");
  // two exact models named on one line: the person says which
  const two = matchEquipment({ kind: "inverter", text: "SUN-5K-SG04LP3-EU / SUN-6K-SG04LP3-EU" });
  assert.equal(two.status, "candidates");
  assert.equal(two.candidates.length, 2);
});

test("another maker's model is never offered, and a name outside the register is nothing", () => {
  assert.equal(matchEquipment({ kind: "inverter", maker: "Sofar", model: "KTL-M1 copy" }).why, "other_maker");
  assert.equal(matchEquipment({ kind: "module", maker: "LONGi", model: "Hi-MO 6 Explorer LR5-54HTH", rating: 435 }).status, "none");
  assert.equal(matchEquipment({ kind: "module", maker: "Jinko Solar", model: "Tiger Neo N-type 60HL4", rating: 440 }).status, "none", "Tiger Neo alone is not the 54HL4R family");
  assert.equal(matchEquipment({ kind: "inverter", maker: "Huawei", model: "SUN2000-100KTL-M1", rating: 100 }).status, "none");
  assert.equal(matchEquipment({ kind: "inverter", model: "" }).status, "none");
  assert.equal(matchEquipment({ kind: "cable", model: "SUN2000-8KTL-M1" }).status, "none");
});

test("labels read as maker and model", () => {
  assert.equal(labelOf(byId("SUN2000-8KTL-M1")), "Huawei SUN2000-8KTL-M1");
  assert.equal(labelOf(byId("Symo GEN24 10.0 Plus")), "Fronius Symo GEN24 10.0 Plus");
  assert.equal(labelOf(null), "");
});

test("Phono Solar: the catalog's old name gives the two official models to pick from; the official name matches exactly", () => {
  const old = matchEquipment({ kind: "module", maker: "Phono Solar", model: "PS460L8-16/QMH", rating: 460 });
  assert.equal(old.status, "candidates", "never guessed: a person says which");
  assert.deepEqual(old.candidates.map((e) => e.id).sort(), ["PS460L8GF-16/QNH", "PS460L8GFH-16/QNH"]);
  const gf = matchEquipment({ kind: "module", maker: "Phono Solar", model: "PS460L8GF-16/QNH", rating: 460 });
  assert.equal(gf.status, "exact");
  // the datasheet's own values (GL-EN-210R-DRACO-N-96-16BB, version 2025.05.10)
  assert.equal(value(gf.entry, "voc"), 36.4);
  assert.equal(value(gf.entry, "isc"), 15.7);
  assert.equal(value(gf.entry, "vmp"), 30.69);
  assert.equal(value(gf.entry, "maxSystemV"), 1000);
  assert.equal(value(byId("PS460L8GFH-16/QNH"), "maxSystemV"), 1500);
});

test("Sungrow SH10RT-20: its two trackers as the datasheet gives them, and the PV power it recommends", () => {
  const m = matchEquipment({ kind: "inverter", maker: "Sungrow", model: "SH10RT-20", rating: 10 });
  assert.equal(m.status, "exact");
  assert.deepEqual(m.entry.mppts.map((t) => [t.maxInputA.value, t.maxIscA.value, t.strings]), [[13.5, 18, 1], [27, 36, 2]]);
  assert.equal(value(m.entry, "maxDcV"), 1000);
  assert.equal(value(m.entry, "maxPvW"), 15000);
  assert.ok((m.entry.caveats || []).includes("full_load_mppt_in_manual"));
});
