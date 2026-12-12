// lib/runManifest.test.js: a Verify check records what it ran on, and the same engine run again from that record gives the same result.
// The route is run for real (lib/assessRoute.js) with the outside data given as plain answers: no network.
import { test } from "node:test";
import assert from "node:assert/strict";
import { handleOfferAssess } from "./assessRoute.js";
import { buildManifest, rerunFromManifest, compareToNow, sameAssessment, inputHash, currentVersions, MANIFEST_VERSION } from "./runManifest.js";
import { ASSESSMENT_VERSION } from "./assessOffer.js";
import { ECON_VERSION } from "@voltmira/engine/economics";
import { ELEC_VERSION } from "@voltmira/engine/electrical";
import { EQUIPMENT_VERSION } from "@voltmira/engine/equipment";
import { OFFER_PROMPT_VERSION } from "./offerReader.js";
import { mockOffer } from "./offerMock.js";
import { verifyAttestation } from "./my/attest.js";
import { buildAnalysisRow, assessmentOf } from "./my/snapshots.js";
import { rawGoodOffer, SUN } from "./assessFixtures.testutil.js";

const SECRET = "k".repeat(40);
const ON = { CONSUMER_SUPABASE_URL: "https://abcdefghij0123456789.supabase.co", CONSUMER_SUPABASE_ANON_KEY: "k", ANALYSIS_SIGNING_SECRET: SECRET, NODE_ENV: "production" };
const TECH = {
  module: { voc: 49.5, vmp: 41.5, isc: 13.9, imp: 13.25, pmax: 550, tcVocPct: -0.27, tcVmpPct: -0.34 },
  inverter: { maxDcV: 600, mpptMinV: 125, mpptMaxV: 550, maxInputA: 16, maxIscA: 20, maxDcKw: 9.6 },
  layout: { modulesPerString: 6, stringsPerMppt: 1, mpptsUsed: 2 },
};
const sunAnswer = { g: { lat: 47.01, lon: 28.86, display: "Chisinau", kind: "house" }, ori: { angle: 35, aspect: 0, given: true }, precision: "house", yieldPerKwp: SUN.yieldPerKwp, monthlyShape: SUN.monthlyShape, variability: null, losses: { system: 14 } };
const deps = (over = {}) => ({
  env: ON, ip: "1.2.3.4", limited: async () => false, today: "2026-11-05", now: () => new Date("2026-11-05T10:00:00Z"),
  sunFor: async () => sunAnswer, climateFor: async () => ({ tMinC: -24, tMaxC: 38, period: "2001-2020", db: "NASA POWER (MERRA-2)" }), clippingFor: async () => ({ ratios: [0.6, 0.8, 1], lostPct: [8, 2, 0] }), ...over,
});
const body = (o = {}) => ({ offer: rawGoodOffer(), site: { market: "MD", operator: "premier", address: "Strada Exemplu 1" }, use: { kwhYear: 7000 }, tech: TECH, ...o });
const post = (b) => new Request("http://x/api/offer-assess", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(b) });
const check = async (b = body(), d = deps()) => (await handleOfferAssess(post(b), d)).json();

test("every check carries its manifest: the inputs' fingerprint, the method's versions, the outside data with when it was used", async () => {
  const j = await check();
  assert.equal(j.ok, true);
  const m = j.assessment.manifest;
  assert.equal(m.v, MANIFEST_VERSION); assert.equal(m.asOf, "2026-11-05"); assert.equal(m.createdAt, "2026-11-05T10:00:00.000Z");
  assert.match(m.inputHash, /^sha256:[0-9a-f]{64}$/);
  assert.equal(m.versions.assess, ASSESSMENT_VERSION); assert.equal(m.versions.econ, ECON_VERSION); assert.equal(m.versions.elec, ELEC_VERSION);
  assert.equal(m.versions.equipment, EQUIPMENT_VERSION, "the equipment register's version");
  assert.equal(m.equipment.version, EQUIPMENT_VERSION);
  assert.ok(Array.isArray(m.equipment.used));
  assert.equal(m.versions.reader, null, "typed by hand: nothing was read by a model");
  assert.equal(m.versions.tariff.operator, "premier");
  assert.equal(m.versions.tariff.rules.length, 1, "the supplier was given: its rule alone");
  assert.equal(m.versions.tariff.rules[0].mechanism, "unverified", "what of the tariff rule is verified is recorded with it");
  assert.equal(m.external.sun.data.yieldPerKwp, SUN.yieldPerKwp); assert.equal(m.external.sun.usedAt, m.createdAt);
  assert.equal(m.external.climate.data.tMinC, -24); assert.deepEqual(m.external.clipping.data.lostPct, [8, 2, 0]);
  assert.deepEqual(m.notices, j.notices);
  assert.ok(!JSON.stringify(m).includes("Strada Exemplu"), "the address typed is only in the fingerprint");
  assert.deepEqual(j.assessment.calc, { economics: ECON_VERSION, electrical: ELEC_VERSION });
});

test("the same engine run again from the manifest, with no network, gives the same assessment", async () => {
  const j = await check();
  const inputs = j.attest.inputs;
  assert.equal(inputHash(inputs), j.assessment.manifest.inputHash, "the signed inputs are the ones the fingerprint names");
  const again = rerunFromManifest(j.assessment.manifest, inputs);
  assert.equal(again.ok, true);
  assert.ok(sameAssessment(again.assessment, j.assessment), "same records, same figures, same verdicts");
  assert.deepEqual(compareToNow(j.assessment.manifest, inputs), { sameInputs: true, changed: [] });
  // and without any outside data at all: the rerun uses none either
  const bare = await check(body(), deps({ sunFor: async () => { throw Object.assign(new Error("x"), { code: "not_found" }); } }));
  assert.equal(bare.assessment.manifest.external.sun, null);
  assert.ok(sameAssessment(rerunFromManifest(bare.assessment.manifest, bare.attest.inputs).assessment, bare.assessment));
});

test("a saved check keeps its manifest, and reruns from what was saved", async () => {
  const j = await check();
  assert.equal(verifyAttestation({ attest: j.attest, result: { assessment: j.assessment, notices: j.notices } }, { secret: SECRET }).ok, true, "the manifest is signed with the result");
  const built = buildAnalysisRow({ kind: "verify", inputs: j.attest.inputs, result: { assessment: j.assessment, notices: j.notices }, method: j.attest.method, attestId: "x" });
  assert.equal(built.ok, true, built.error);
  const row = JSON.parse(JSON.stringify(built.row));   // as the database gives it back
  assert.deepEqual(row.results.assessment.manifest, j.assessment.manifest);
  const saved = assessmentOf(row).assessment;
  assert.ok(sameAssessment(rerunFromManifest(saved.manifest, row.inputs).assessment, saved));
  assert.ok(JSON.stringify(row).length < 120_000, "the manifest keeps a saved check small");
});

test("changed inputs or a changed method are named, never passed off as a reproduction", async () => {
  const j = await check();
  const m = j.assessment.manifest, inputs = j.attest.inputs;
  const reordered = Object.fromEntries(Object.entries(inputs).reverse());
  assert.equal(inputHash(reordered), m.inputHash, "the fingerprint does not depend on key order");
  const edited = structuredClone(inputs); edited.use.kwhYear = 7001;
  assert.notEqual(inputHash(edited), m.inputHash);
  assert.equal(compareToNow(m, edited).sameInputs, false);
  const old = { ...m, versions: { ...m.versions, econ: "2026-01-01.1", elec: "2026-01-01.1" } };
  assert.deepEqual(compareToNow(old, inputs).changed, ["econ", "elec"]);
  const tariffMoved = structuredClone(m); tariffMoved.versions.tariff.rules[0].mechanism = "verified";
  assert.deepEqual(compareToNow(tariffMoved, inputs).changed, ["tariff"], "a tariff rule that has since been verified is a change of method");
});

test("an offer read by a model names the model and the prompt version in the manifest", async () => {
  const { offer } = mockOffer();
  assert.deepEqual(offer.reader, { model: "development-mock", prompt: OFFER_PROMPT_VERSION });
  const j = await check(body({ offer }));
  assert.deepEqual(j.assessment.manifest.versions.reader, { model: "development-mock", prompt: OFFER_PROMPT_VERSION });
  assert.deepEqual(currentVersions({ site: { market: "MD" }, today: "2026-11-05" }).reader, null);
});

test("buildManifest copies the notices and keeps no reference to the caller's objects", () => {
  const notices = { sun: "ok" };
  const m = buildManifest({ inputs: { offer: {}, site: { market: "MD" }, use: {}, tech: null, assumptions: {} }, notices, today: "2026-11-05", now: new Date("2026-11-05T00:00:00Z") });
  notices.sun = "changed";
  assert.equal(m.notices.sun, "ok");
  assert.deepEqual(m.external, { sun: null, climate: null, clipping: null });
});

test("with no supplier given, every supplier's tariff rule is recorded, since the money model uses them all", async () => {
  const j = await check(body({ site: { market: "MD", address: "Strada Exemplu 1" } }));
  const t = j.assessment.manifest.versions.tariff;
  assert.equal(t.operator, null);
  assert.ok(t.rules.length >= 2, JSON.stringify(t));
  assert.ok(t.rules.every((r) => r.ruleId && r.version != null && ["verified", "unverified"].includes(r.mechanism)));
});

test("the geocoder's place name is kept as the engine used it, and no more than the assessment itself shows", async () => {
  const placed = { ...sunAnswer, g: { ...sunAnswer.g, display: "Strada Exemplu 1, Chisinau" } };
  const j = await check(body(), deps({ sunFor: async () => placed }));
  const m = j.assessment.manifest;
  assert.equal(m.external.sun.data.place, "Strada Exemplu 1, Chisinau", "needed to run the check again exactly");
  assert.equal(j.assessment.site.place, m.external.sun.data.place, "the result already shows it");
  const { place: _p, ...rest } = m.external.sun.data;
  assert.ok(!JSON.stringify({ ...m, external: { ...m.external, sun: { ...m.external.sun, data: rest } } }).includes("Strada Exemplu"), "nowhere else in the manifest");
});
