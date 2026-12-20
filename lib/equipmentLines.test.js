// lib/equipmentLines.test.js: an offer's equipment against VoltMira's equipment register. Exact, or confirmed by the person among the
// close models the register offered; nothing else counts, and a confirmation that no longer fits the line is dropped.
import { test } from "node:test";
import assert from "node:assert/strict";
import { resolveLine, offerEquipment, equipmentManifest, lineRating, cleanPick, NONE_PICK } from "./equipmentLines.js";
import { normalizeOffer } from "./offerModel.js";
import { EQUIPMENT_VERSION } from "@voltmira/engine/equipment";

const ln = (category, maker, model, extra = {}) => ({ id: "L1", category, maker, model, description: "", unitRating: { value: null }, ratingUnit: "none", ...extra });

test("a line's rating is read in the register's unit for its kind", () => {
  assert.equal(lineRating({ unitRating: { value: 435 }, ratingUnit: "Wp" }, "module"), 435);
  assert.equal(lineRating({ unitRating: { value: 0.435 }, ratingUnit: "kWp" }, "module"), 435);
  assert.equal(lineRating({ unitRating: { value: 8000 }, ratingUnit: "W" }, "inverter"), 8);
  assert.equal(lineRating({ unitRating: { value: 10 }, ratingUnit: "kWh" }, "battery"), 10);
  assert.equal(lineRating({ unitRating: { value: 10 }, ratingUnit: "Ah" }, "battery"), null, "amp-hours are not kWh");
  assert.equal(lineRating({ unitRating: { value: null }, ratingUnit: "W" }, "module"), null);
});

test("an exact model is in the register; a line that is not equipment is not looked up", () => {
  const r = resolveLine(ln("inverter", "Huawei", "SUN2000-8KTL-M1"));
  assert.equal(r.how, "exact");
  assert.equal(r.entry.id, "SUN2000-8KTL-M1");
  assert.equal(resolveLine(ln("mounting", "K2", "SingleRail")), null);
  assert.equal(resolveLine(ln("panel", "LONGi", "Hi-MO 6")).entry, null);
});

test("a close model counts only once the person picks it, and only while it is still a candidate", () => {
  const line = ln("inverter", "Deye", "SUN-6K-SG04LP3", { unitRating: { value: 6 }, ratingUnit: "kW" });
  const before = resolveLine(line);
  assert.equal(before.status, "candidates");
  assert.equal(before.entry, null);
  const picked = resolveLine({ ...line, registerPick: "SUN-6K-SG04LP3-EU" });
  assert.equal(picked.how, "confirmed");
  assert.equal(picked.entry.id, "SUN-6K-SG04LP3-EU");
  // a pick that is not one of this line's candidates is ignored (another model, or the line changed since)
  assert.equal(resolveLine({ ...line, registerPick: "SUN-8K-SG04LP3-EU" }).entry, null);
  assert.equal(resolveLine({ ...line, model: "SUN-8K-SG04LP3", unitRating: { value: 8 }, registerPick: "SUN-6K-SG04LP3-EU" }).entry, null);
  // "none of these" is remembered, and is not a match
  const no = resolveLine({ ...line, registerPick: NONE_PICK });
  assert.equal(no.declined, true);
  assert.equal(no.entry, null);
  // an exact model needs no pick, and a stale "none" does not undo it
  assert.equal(resolveLine({ ...ln("inverter", "Deye", "SUN-6K-SG04LP3-EU"), registerPick: NONE_PICK }).how, "exact");
});

test("the offer keeps the person's pick only when it names a register model or none", () => {
  assert.equal(cleanPick("SUN-6K-SG04LP3-EU"), "SUN-6K-SG04LP3-EU");
  assert.equal(cleanPick("none"), NONE_PICK);
  assert.equal(cleanPick("<script>"), null);
  assert.equal(cleanPick(42), null);
  const o = normalizeOffer({ lines: [
    { category: "inverter", maker: "Deye", model: "SUN-6K-SG04LP3", registerPick: "SUN-6K-SG04LP3-EU" },
    { category: "panel", model: "x", registerPick: "nonsense" },
    { category: "panel", model: "y" },
  ] });
  assert.equal(o.lines[0].registerPick, "SUN-6K-SG04LP3-EU");
  assert.equal("registerPick" in o.lines[1], false);
  assert.equal("registerPick" in o.lines[2], false, "an offer without picks is exactly what it was");
});

test("the run manifest names the register version and each model used, with how it was matched", () => {
  const offer = normalizeOffer({ lines: [
    { category: "panel", maker: "Jinko Solar", model: "JKM435N-54HL4R-V", quantity: { value: 14 } },
    { category: "inverter", maker: "Deye", model: "SUN-6K-SG04LP3", unitRating: { value: 6 }, ratingUnit: "kW", registerPick: "SUN-6K-SG04LP3-EU" },
    { category: "battery", maker: "Pylontech", model: "US5000" },
  ] });
  assert.equal(offerEquipment(offer).length, 3);
  assert.deepEqual(equipmentManifest(offer), {
    version: EQUIPMENT_VERSION,
    used: [{ line: "L1", id: "JKM435N-54HL4R", how: "exact" }, { line: "L2", id: "SUN-6K-SG04LP3-EU", how: "confirmed" }],
  });
  assert.deepEqual(equipmentManifest(null), { version: EQUIPMENT_VERSION, used: [] });
});
