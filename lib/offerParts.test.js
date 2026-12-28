// lib/offerParts.test.js: the client's phone beside the offer editor's steps. Every part of the client's page named in lib/offerParts.js
// is still on that page, and the field it opens is still in the step it names, so a press never leads nowhere.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { OFFER_PARTS, STEP_VIEW, partOf } from "./offerParts.js";

const read = (f) => readFileSync(fileURLToPath(new URL("../" + f, import.meta.url)), "utf8");
const DIR = "app/(app)/projects/[id]/";
const PAGE = read("app/p/[code]/OfferView.jsx");
const STEP = { client: "ClientStep", consum: "ConsumptionStep", sistem: "SystemStep", pret: "PriceStep", oferta: "OfferStep" };
const names = (sel) => [...sel.matchAll(/([.#])([a-zA-Z][\w-]*)|"([\w-]+)"/g)].map((m) => ({ kind: m[1] || "=", name: m[2] || m[3] }));

test("every part named is on the client's page, and every step's part to roll to", () => {
  for (const sel of [...OFFER_PARTS.map((r) => r[0]), ...Object.values(STEP_VIEW).flat()]) {
    for (const { name } of names(sel)) assert.match(PAGE, new RegExp("[\"'` ]" + name + "[\"'` ]"), sel);
  }
});

test("every field named is in its step, or in the band over the steps", () => {
  const inside = {
    "#bom": ["components/BomCard.jsx", DIR + "steps/SystemStep.jsx"], "#battery": [DIR + "steps/SystemStep.jsx"], ".qb-photo": [DIR + "RoofPhoto.jsx"],
    "#offer-intro": [DIR + "steps/IntroCard.jsx"], "#q-title": [DIR + "steps/OfferBand.jsx"],
  };
  for (const [part, step, field] of OFFER_PARTS) {
    assert.ok(STEP[step], step);
    const where = (inside[field] || [DIR + "steps/" + STEP[step] + ".jsx"]).map(read).join("\n");
    // EditorGroup.jsx draws <button id={"qg-" + id}> over a folded group
    const name = field.replace(/^[.#](qg-)?/, "");
    assert.ok(where.includes(`id="${name}"`) || (field[0] === "." && where.includes(name)), `${part} opens ${field}`);
  }
  assert.match(read("components/EditorGroup.jsx"), /id=\{["'`]qg-/);
});

test("the narrower part comes before the one that holds it, and nothing is nothing", () => {
  const at = (sel) => OFFER_PARTS.findIndex((r) => r[0] === sel);
  assert.ok(at(".po-eq") < at('[aria-labelledby="pp-buy-h"]'));
  assert.ok(at(".po-scen") < at('[aria-labelledby="pp-money-h"]'));
  assert.ok(at(".po-pay") < at('[aria-labelledby="pp-terms-h"]'));
  assert.equal(partOf(null), null);
  assert.equal(partOf({ closest: () => null }), null);
  const eq = {};
  assert.deepEqual(partOf({ closest: (s) => (s === ".po-eq" || s === '[aria-labelledby="pp-buy-h"]' ? eq : null) }), { el: eq, step: "sistem", field: "#bom" });
});

test("the preview without its bar is served to the signed-in installer only, by the same check as the preview", () => {
  const page = read("app/offer-preview/[id]/page.jsx");
  const own = page.indexOf('sp.phone === "1") return');
  assert.ok(own > 0);
  assert.ok(page.lastIndexOf('"unauthorized") redirect("/login")', own) > 0 && page.lastIndexOf('"not_found") notFound()', own) > 0, "both checks stand before it");
});
