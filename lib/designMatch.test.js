// lib/designMatch.test.js: the design checks recognise the equipment installers actually stock (Batch 14, 2026-12-07; since Verify
// Phase 3, 2026-12-12, only by its exact model in the equipment register, engine/equipment). The lines
// are read from the starter catalog every new workspace gets (lib/actions.js STARTER_CATALOG), so these tests follow it. Before,
// only a brand and model typed exactly as in the supplier list counted: Canadian Solar, Fronius and Huawei from the starter
// catalog always read "No equipment in the bill of materials yet", and the voltage checks ran on a 435 W panel times the
// installer's own module count.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { designCheck, designCheckLead, matchSpec, stringInputs } from "./designCheck.js";
import { PANELS, INVERTERS, DATASHEET_INVERTERS } from "./supplierCatalog.js";

const src = readFileSync(fileURLToPath(new URL("./actions.js", import.meta.url)), "utf8");
const block = src.slice(src.indexOf("const STARTER_CATALOG = ["), src.indexOf("];", src.indexOf("const STARTER_CATALOG = [")));
const STARTER = [...block.matchAll(/\{ kind: "(\w+)",\s*brand: "([^"]+)",\s*model: "([^"]+)",\s*spec: "([^"]+)"/g)]
  .map(([, kind, brand, model, spec]) => ({ kind, brand, model, spec }));
const line = (kind, brand, model, qty = 1) => ({ ...STARTER.find((l) => l.kind === kind && l.brand === brand && l.model === model), qty });

test("the starter catalog is read", () => {
  assert.ok(STARTER.length >= 10);
  assert.ok(STARTER.some((l) => l.brand === "Canadian Solar" && l.model === "TOPHiKu6"));
});

test("the starter catalog's equipment in the equipment register is recognised; the rest is named, never replaced (Verify Phase 3)", () => {
  // Huawei and Fronius are written exactly as their makers name them: their values come from the register
  const fronius = designCheck({ bom: [line("panel", "LONGi", "Hi-MO 6 Explorer", 26), line("inverter", "Fronius", "Symo GEN24 10.0 Plus")], kw: 11.3 });
  assert.equal(fronius.inverter.id, "Symo GEN24 10.0 Plus");
  assert.equal(fronius.acKw, 10);
  assert.deepEqual(fronius.inverter.trackers.map((t) => t.maxIscA), [40, 20], "Fronius's own limit per tracker");
  const huawei = designCheck({ bom: [line("inverter", "Huawei", "SUN2000-8KTL-M1")], kw: 8 });
  assert.equal(huawei.inverter.id, "SUN2000-8KTL-M1");
  assert.equal(huawei.inverter.maxDcV, 1100);
  assert.equal(huawei.inverter.currentCaveat, true, "the High Current Version's figures, and it says so");
  // LONGi is not in the register: it is named, with its own rating, and its voltages are not checked
  assert.equal(fronius.fromBom.panel, false);
  assert.equal(fronius.voltChecked, false);
  assert.equal(fronius.moduleWatt, 435);
  // the starter Deye is written without the "-EU" its datasheet prints: a close model, named, not used
  const deye = designCheck({ bom: [line("panel", "Jinko Solar", "Tiger Neo N-type 60HL4", 14), line("inverter", "Deye", "SUN-6K-SG04LP3")], kw: 6.2 });
  assert.equal(deye.fromBom.inverter, false);
  assert.equal(deye.match.inverter.status, "candidates");
  assert.match(designCheckLead(deye, "en"), /Closest in the register: Deye SUN-6K-SG04LP3-EU; write the exact model if it is this one/);
  assert.match(designCheckLead(deye, "en"), /Jinko Solar Tiger Neo N-type 60HL4: its exact model is not in VoltMira's equipment register/);
});

test("a line we hold no data for is named, keeps its own rating and count, and no reference stands in", () => {
  const bom = [line("panel", "Canadian Solar", "TOPHiKu6", 44), line("inverter", "Fronius", "Symo GEN24 10.0 Plus", 2)];
  const d = designCheck({ bom, kw: 19.8 });
  assert.equal(d.fromBom.panel, false);
  assert.equal(d.unmatched.panel.model, "TOPHiKu6");
  assert.equal(d.modules, 44, "the installer's own panels");
  assert.equal(d.moduleWatt, 450, "at the line's own 450 W");
  assert.equal(Math.round(d.dcKw * 10) / 10, 19.8, "44 x 450 W, not 44 x 435 W");
  assert.equal(d.panel.voc, null, "no reference panel's values");
  assert.equal(stringInputs(d).reduce((s, r) => s + r.peakKw, 0) >= 19.8, true);
  for (const lang of ["ro", "en", "ru"]) {
    const lead = designCheckLead(d, lang);
    assert.match(lead, /Canadian Solar TOPHiKu6/, `${lang}: the panel is named`);
    assert.doesNotMatch(lead, /435/, `${lang}: no reference panel`);
    assert.match(lead, /Fronius Symo GEN24 10\.0 Plus/, `${lang}: the recognised inverter is named too`);
    assert.doesNotMatch(lead, /No equipment|Încă nu ai echipament|пока нет оборудования/, `${lang}: never "no equipment" when there is some`);
  }
  // an inverter line we hold no data for still sets the AC side from its own rating
  const odd = designCheck({ bom: [line("panel", "LONGi", "Hi-MO 6 Explorer", 14), { kind: "inverter", brand: "Victron", model: "MultiPlus-II 5000", spec: "5 kW hybrid", qty: 1 }], kw: 6 });
  assert.equal(odd.unmatched.inverter.brand, "Victron");
  assert.equal(odd.acKw, 5);
  assert.equal(odd.acChecked, true);
  assert.equal(odd.maxDcV, null, "no typical inverter's DC maximum");
  assert.match(designCheckLead(odd, "en"), /Victron MultiPlus-II 5000: its exact model is not in VoltMira's equipment register/);
});

test("matching never guesses: a loose name must agree with the line's rating, and two candidates are no match", () => {
  // Jinko's 60HL4 at 440 W is not the 425 W or 615 W Tiger Neo we hold data for
  assert.equal(designCheck({ bom: [line("panel", "Jinko Solar", "Tiger Neo N-type 60HL4", 16)], kw: 7 }).fromBom.panel, false);
  const tn = { kind: "panel", brand: "Jinko Solar", model: "Tiger Neo" };
  assert.equal(matchSpec(PANELS, tn), null, "two Tiger Neo panels fit the name: no match");
  assert.equal(matchSpec(PANELS, { ...tn, spec: "425 W" })?.id, "jinko-tigerneo-425", "the rating settles it");
  assert.equal(matchSpec(PANELS, { ...tn, spec: "440 W" }), null);
  // case, spaces, hyphens and the maker's "Solar"
  assert.equal(matchSpec(PANELS, { kind: "panel", brand: "trina", model: "vertex s+ neg9r28 445w" })?.id, "trina-vertexs-445");
  assert.equal(matchSpec(INVERTERS, { kind: "inverter", brand: "DEYE", model: "sun 6k sg04lp3" })?.id, "deye-sun6k-sg04lp3");
  assert.equal(matchSpec(INVERTERS, { kind: "inverter", brand: "Huawei", model: "SUN" }), null, "too short to mean one model");
  assert.equal(matchSpec(PANELS, { kind: "panel", brand: "LONGi", model: "" }), null);
  // another maker's model is never taken
  assert.equal(matchSpec(PANELS, { kind: "panel", brand: "Canadian Solar", model: "Hi-MO 6 Explorer" }), null);
});

test("the datasheet-only inverters carry their maker's page as the source", () => {
  for (const inv of DATASHEET_INVERTERS) {
    assert.match(inv.source, /^https:\/\/(www\.fronius\.com|solar\.huawei\.com)\//, `${inv.model}: the maker's own page`);
    for (const k of ["kw", "mppt", "phases", "maxDcV", "minMpptV", "maxInputCurrentA"]) assert.ok(Number(inv[k]) > 0, `${inv.model}: ${k}`);
  }
});

test("the panels' short-circuit current is held against the inverter's short-circuit limit where its datasheet gives one", async () => {
  const { stringCurrentOk } = await import("./stringDesign.js");
  const longi = PANELS.find((p) => p.id === "longi-hi-mo6-435"); // Isc 13.9 A
  const huawei = DATASHEET_INVERTERS.find((i) => i.id === "ds-huawei-sun2000-8ktl-m1"); // 13.5 A operating, 19.5 A short-circuit
  // one string: above the 13.5 A the inverter uses (it clips), well inside the 19.5 A it withstands: no warning
  assert.equal(stringCurrentOk(longi, huawei, 1), true);
  // two strings on one input: 27.8 A, past the short-circuit limit
  assert.equal(stringCurrentOk(longi, huawei, 2), false);
  // a catalog entry without a short-circuit figure keeps the old comparison
  assert.equal(stringCurrentOk({ isc: 14 }, { maxInputCurrentA: 13.5 }, 1), false);
  // the per-input numbers show the limit the check used (register panel: Isc 13.80 A; Huawei: 19.5 A per tracker)
  const bom = [{ kind: "panel", brand: "Jinko Solar", model: "JKM435N-54HL4R", spec: "435 W", qty: 14 }, { kind: "inverter", brand: "Huawei", model: "SUN2000-8KTL-M1", spec: "8 kW hybrid", qty: 1 }];
  const inputs = stringInputs(designCheck({ bom, kw: 6.09, market: "MD" }));
  assert.ok(inputs.every((r) => r.maxInputCurrentA === 19.5 && r.currentOk && r.iscTotalA === 13.8), JSON.stringify(inputs));
});
