// lib/my/attestRoutes.test.js: what the two engine routes add so that a result can be saved exactly as computed, and that they add nothing where saving
// is not possible. The Verify route is run for real here (lib/assessRoute.js, no network: no address, so no sun data is asked for).
import { test } from "node:test";
import assert from "node:assert/strict";
import { attestDiscover, attestVerify } from "./attestRoutes.js";
import { verifyAttestation } from "./attest.js";
import { handleOfferAssess } from "../assessRoute.js";
import DEMOS from "../../app/_verify/demoData.json" with { type: "json" };

const SECRET = "k".repeat(40);
const ON = { CONSUMER_SUPABASE_URL: "https://abcdefghij0123456789.supabase.co", CONSUMER_SUPABASE_ANON_KEY: "k", ANALYSIS_SIGNING_SECRET: SECRET, NODE_ENV: "production" };
const estimate = () => ({ location: "Chisinau", payback: { pess: 7, expc: 6, opti: 5 }, evidence: { asOf: "2026-11-05", model: { name: "flows", calc: "2026-11-05.1" } }, confidence: { level: "low" } });

test("Discover: where saving works the answer is signed with its inputs (clipped to what the form allows) and the versions of the method", () => {
  const est = estimate();
  const query = { address: "Strada Exemplu 1, Chisinau", bill: "900", country: "MD", angle: "35", aspect: "0", unrelated: "x", kwh: "", periods: "p".repeat(2000) };
  const env = attestDiscover({ env: ON, query, result: est });
  assert.equal(env.kind, "discover");
  assert.deepEqual(Object.keys(env.inputs).sort(), ["address", "angle", "aspect", "bill", "country", "periods"], "only the form's fields, none empty");
  assert.equal(env.inputs.periods.length, 1200);
  assert.deepEqual(env.method, { econ: "2026-11-05.1", asOf: "2026-11-05" });
  assert.equal(verifyAttestation({ attest: env, result: est }, { secret: SECRET }).ok, true);
  assert.equal(verifyAttestation({ attest: env, result: { ...est, payback: { pess: 1, expc: 1, opti: 1 } } }, { secret: SECRET }).reason, "bad_signature");
});

test("where saving cannot work (no consumer project, an unsafe one, no signing secret) nothing is added", () => {
  const est = estimate();
  for (const env of [{}, { ...ON, CONSUMER_SUPABASE_URL: "https://grtxhoyelfvwnghvlibe.supabase.co" }, { ...ON, ANALYSIS_SIGNING_SECRET: "" }, { ...ON, CONSUMER_SUPABASE_ANON_KEY: "" }]) {
    assert.equal(attestDiscover({ env, query: { address: "x" }, result: est }), null);
    assert.equal(attestVerify({ env, offer: {}, site: {}, use: {}, result: { assessment: {} } }), null);
  }
  assert.equal(attestDiscover({ env: ON, query: {}, result: null }), null);
  assert.equal(attestVerify({ env: ON, offer: {}, site: {}, use: {}, result: {} }), null);
});

async function assessWith(env) {
  const demo = DEMOS.find((d) => d.id === "business");
  const body = { offer: demo.offer, site: { market: "MD", operator: "premier", kind: "business" }, use: { kwhYear: 38000 }, lang: "ro" };
  const res = await handleOfferAssess(new Request("http://localhost/api/offer-assess", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }), { env, limited: async () => false, sunFor: async () => { throw new Error("no sun asked for"); } });
  return { status: res.status, json: await res.json() };
}

test("Verify: the real route's answer carries a signature that verifies against exactly the assessment it returned, and not against an edited one", async () => {
  const { status, json } = await assessWith(ON);
  assert.equal(status, 200);
  assert.deepEqual(Object.keys(json).sort(), ["assessment", "attest", "notices", "ok"]);
  assert.equal(json.attest.kind, "verify");
  // the assumptions are signed too (since 2026-12-11), so the inputs are enough to run the check again from its manifest
  assert.deepEqual(Object.keys(json.attest.inputs).sort(), ["assumptions", "offer", "site", "tech", "use"]);
  assert.equal(json.attest.method.econ, json.assessment.calc.economics);
  assert.equal(json.attest.method.elec, json.assessment.calc.electrical);
  assert.equal(json.attest.method.inputs, json.assessment.manifest.inputHash.slice(0, 19));
  const result = { assessment: json.assessment, notices: json.notices };
  // through the wire and back, as a browser would send it
  const wire = JSON.parse(JSON.stringify(result));
  const attest = JSON.parse(JSON.stringify(json.attest));
  const ok = verifyAttestation({ attest, result: wire }, { secret: SECRET });
  assert.equal(ok.ok, true);
  const edited = JSON.parse(JSON.stringify(result));
  edited.assessment.records[0].outcome = edited.assessment.records[0].outcome === "ok" ? "problem" : "ok";
  assert.equal(verifyAttestation({ attest, result: edited }, { secret: SECRET }).reason, "bad_signature");
  const other = JSON.parse(JSON.stringify(attest)); other.inputs.use = { kwhYear: 1 };
  assert.equal(verifyAttestation({ attest: other, result: wire }, { secret: SECRET }).reason, "bad_signature");
});

test("Verify: where saving is not possible the answer is exactly what it was before this feature: ok, assessment, notices", async () => {
  const { status, json } = await assessWith({ NODE_ENV: "production" });
  assert.equal(status, 200);
  assert.deepEqual(Object.keys(json).sort(), ["assessment", "notices", "ok"]);
});

test("the signature does not depend on key order or on keys that JSON drops, so it survives the trip through a browser", async () => {
  const { json } = await assessWith(ON);
  const result = { notices: json.notices, assessment: json.assessment };   // different key order than the route built
  const back = JSON.parse(JSON.stringify(result));
  assert.equal(verifyAttestation({ attest: JSON.parse(JSON.stringify(json.attest)), result: back }, { secret: SECRET }).ok, true);
});
