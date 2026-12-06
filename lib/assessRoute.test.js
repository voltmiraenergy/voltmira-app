import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { handleOfferAssess, ASSESS_LIMITS, MAX_BODY_BYTES } from "./assessRoute.js";
import { rawGoodOffer, SUN } from "./assessFixtures.testutil.js";
import { EstimateError } from "./estimateCore.js";

const SENTINEL = "ZZ-SENTINEL-ADDRESS-91";
const TECH = {
  module: { voc: 49.5, vmp: 41.5, isc: 13.9, imp: 13.25, pmax: 550, tcVocPct: -0.27, tcVmpPct: -0.34 },
  inverter: { maxDcV: 600, mpptMinV: 125, mpptMaxV: 550, maxInputA: 16, maxIscA: 20, maxDcKw: 9.6 }, layout: { modulesPerString: 6, stringsPerMppt: 1, mpptsUsed: 2 }, design: { coldC: -10, hotCellC: 70 },
};
// what lib/estimateCore.js sunFor answers with
const sunAnswer = { g: { lat: 47.01, lon: 28.86, display: "Chisinau", kind: "house" }, ori: { angle: 35, aspect: 0, given: true }, precision: "house", yieldPerKwp: SUN.yieldPerKwp, monthlyShape: SUN.monthlyShape, variability: null, losses: { system: 14 } };
const calls = { sun: 0, climate: 0, clipping: 0 };
const deps = (over = {}) => ({
  env: {}, ip: "1.2.3.4", limited: async () => false, today: "2026-11-05",
  sunFor: async () => { calls.sun++; return sunAnswer; },
  climateFor: async () => { calls.climate++; return { tMinC: -24, tMaxC: 38, period: "2001-2020", db: "NASA POWER (MERRA-2)" }; },
  clippingFor: async () => { calls.clipping++; return { ratios: [0.6, 0.8, 1], lostPct: [8, 2, 0] }; },
  ...over,
});
const body = (o = {}) => ({ offer: rawGoodOffer(), site: { market: "MD", operator: "premier", address: SENTINEL }, use: { kwhYear: 7000 }, ...o });
const post = (b, headers = {}) => new Request("http://x/api/offer-assess", { method: "POST", headers: { "content-type": "application/json", ...headers }, body: typeof b === "string" ? b : JSON.stringify(b) });
const reset = () => { calls.sun = calls.climate = calls.clipping = 0; };
const read = async (res) => JSON.parse(await res.text());

test("a confirmed offer and a home are assessed: the sun is fetched, the assessment returned, nothing cached by the browser", async () => {
  reset();
  const res = await handleOfferAssess(post(body()), deps());
  assert.equal(res.status, 200);
  assert.equal(res.headers.get("cache-control"), "no-store");
  const j = await read(res);
  assert.equal(j.ok, true);
  assert.equal(j.notices.sun, "ok");
  assert.equal(j.assessment.site.yieldPerKwp, 1290);
  assert.equal(j.assessment.records.find((r) => r.id === "energy.production").result.expectedKwh, 8514);
  assert.equal(calls.sun, 1);
  assert.equal(calls.climate, 0, "no technical values, so no weather history is fetched");
  assert.equal(calls.clipping, 1, "the offer states both sizes, so the clipping curve is read");
  assert.ok(j.assessment.records.some((r) => r.id === "energy.clipping"));
});

test("the sun is asked for with the roof the person described, and the address text goes nowhere else", async () => {
  let got;
  await handleOfferAssess(post(body({ site: { market: "MD", operator: "premier", address: SENTINEL, angle: 20, aspect: -90, lat: 47.01, lon: 28.86 } })), deps({ sunFor: async (a) => { got = a; return sunAnswer; } }));
  assert.deepEqual(got, { address: SENTINEL, lat: 47.01, lon: 28.86, angle: 20, aspect: -90 });
});

test("technical values bring the recorded temperatures as context; a failure there loses only the context", async () => {
  reset();
  const j = await read(await handleOfferAssess(post(body({ tech: TECH })), deps()));
  assert.equal(calls.climate, 1);
  assert.equal(j.notices.climate, "ok");
  assert.deepEqual(j.assessment.records.find((r) => r.id === "tech.string.voc_cold").result.context, { coldMinC: -24 });
  const down = await read(await handleOfferAssess(post(body({ tech: TECH })), deps({ climateFor: async () => { throw new Error("down"); } })));
  assert.equal(down.ok, true);
  assert.equal(down.notices.climate, "unavailable");
  assert.equal(down.assessment.records.find((r) => r.id === "tech.string.voc_cold").result.context, null);
});

test("when the sun cannot be had the assessment still comes back, with what depends on it incomplete, and a notice says why", async () => {
  const notFound = await read(await handleOfferAssess(post(body()), deps({ sunFor: async () => { throw new EstimateError("not_found", "x", 404); } })));
  assert.equal(notFound.ok, true);
  assert.equal(notFound.notices.sun, "not_found");
  const prod = notFound.assessment.records.find((r) => r.id === "energy.production");
  assert.equal(prod.status, "incomplete");
  assert.ok(prod.missing.some((m) => m.item === "site_address"));
  assert.equal(notFound.assessment.records.find((r) => r.id === "doc.arith.lines").status, "validated", "the arithmetic needs no sun");
  const up = await read(await handleOfferAssess(post(body()), deps({ sunFor: async () => { throw new Error("PVGIS HTTP 500"); } })));
  assert.equal(up.notices.sun, "upstream");
  reset();
  const none = await read(await handleOfferAssess(post(body({ site: { market: "MD", operator: "premier", address: "" } })), deps()));
  assert.equal(none.notices.sun, "no_address");
  assert.equal(calls.sun, 0, "no address, nothing to look up");
  assert.equal(none.notices.clipping, "none");
});

test("the limits are checked first: over any of them nothing is fetched and the answer is 429", async () => {
  reset();
  const keys = [];
  const limitedBy = (match) => async (key, max, windowMs) => { keys.push([key, max, windowMs]); return key.startsWith(match); };
  for (const m of ["offerassess:min:", "offerassess:day:", "offerassess:everyone"]) {
    keys.length = 0;
    const res = await handleOfferAssess(post(body()), deps({ limited: limitedBy(m) }));
    assert.equal(res.status, 429, m);
    assert.deepEqual(await read(res), { error: "rate" });
  }
  assert.equal(calls.sun, 0);
  assert.deepEqual(ASSESS_LIMITS, { perIpMinute: [8, 60_000], perIpDay: [80, 86_400_000], everyoneDay: [4000, 86_400_000] });
  await handleOfferAssess(post(body()), deps({ limited: async (k, max, w) => { keys.push([k, max, w]); return false; }, ip: "9.9.9.9" }));
  assert.ok(keys.some(([k]) => k === "offerassess:min:9.9.9.9") && keys.some(([k]) => k === "offerassess:day:9.9.9.9"), "keyed by the caller's address");
});

test("a malformed or oversize request is refused with a code before any work is done", async () => {
  reset();
  const code = async (req, d = deps()) => { const r = await handleOfferAssess(req, d); return [r.status, (await read(r)).error]; };
  assert.deepEqual(await code(post("not json")), [400, "bad_request"]);
  assert.deepEqual(await code(post({ site: {} })), [400, "bad_request"], "no offer");
  assert.deepEqual(await code(post({ offer: [] })), [400, "bad_request"], "an array is not an offer");
  assert.deepEqual(await code(post("null")), [400, "bad_request"]);
  assert.deepEqual(await code(post(JSON.stringify({ offer: rawGoodOffer(), pad: "x".repeat(MAX_BODY_BYTES) }))), [413, "too_large"]);
  assert.deepEqual(await code(new Request("http://x/", { method: "GET" })), [405, "method"]);
  assert.deepEqual(await code(post(body()), deps({ env: { OFFER_ASSESS: "off" } })), [503, "unavailable"], "it can be switched off");
  assert.equal(calls.sun, 0);
});

test("whatever the offer holds, the assessment is returned or a code is: a hostile offer cannot break it", async () => {
  const hostile = { offer: { currency: { value: "<script>", confirmed: true }, lines: [{ category: "panel", quantity: { value: "NaN" } }, null, 7, { quantity: {} }], stated: { dcKwp: { value: 1e300 } }, __proto__: { x: 1 }, scope: "oops", terms: null }, site: { market: "XX", operator: {}, address: 5 }, use: { kwhYear: "abc" }, tech: "no" };
  const res = await handleOfferAssess(post(hostile), deps());
  assert.equal(res.status, 200);
  assert.equal((await read(res)).ok, true);
});

test("no part of the request is logged or echoed: the address, the offer and the answers stay out of the console and the response", async () => {
  const lines = [];
  const orig = {};
  for (const m of ["log", "info", "warn", "error", "debug"]) { orig[m] = console[m]; console[m] = (...a) => lines.push(a.join(" ")); }
  let text;
  try {
    const raw = rawGoodOffer();
    raw.lines[0].description = SENTINEL + "-desc";
    raw.notes = SENTINEL + "-notes";
    const res = await handleOfferAssess(post({ offer: raw, site: { market: "MD", operator: "premier", address: SENTINEL }, use: { kwhYear: 7000 }, tech: TECH }), deps());
    text = await res.text();
    await handleOfferAssess(post("{ not json " + SENTINEL), deps());
    await handleOfferAssess(post(body()), deps({ sunFor: async () => { throw new Error(SENTINEL); } }));
  } finally { for (const m of Object.keys(orig)) console[m] = orig[m]; }
  assert.deepEqual(lines, [], "nothing was written to the console");
  assert.ok(!text.includes(SENTINEL), "the response does not echo the address, the description or the notes");
});

test("the route and everything it imports reach neither the live database nor a model", () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const seen = new Set();
  const resolve = (from, spec) => {
    if (spec.startsWith(".")) return path.resolve(path.dirname(from), spec);
    const eng = /^@voltmira\/engine(?:\/(.+))?$/.exec(spec);
    if (eng) return path.join(root, "engine", (eng[1] || "engine") + ".js");
    return null;
  };
  const visit = (file) => {
    if (seen.has(file) || !fs.existsSync(file)) return;
    seen.add(file);
    const src = fs.readFileSync(file, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
    for (const m of src.matchAll(/(?:^|\n)\s*(?:import|export)\s[^;]*?from\s*["']([^"']+)["']|(?:^|\n)\s*import\s*["']([^"']+)["']/g)) {
      const spec = m[1] || m[2];
      assert.ok(!/supabase|anthropic/i.test(spec), `${path.relative(root, file)} imports ${spec}`);
      const next = resolve(file, spec);
      if (next) visit(next);
    }
  };
  visit(path.join(root, "app", "api", "offer-assess", "route.js"));
  assert.ok(seen.size >= 15, "the graph was walked (" + seen.size + " files)");
  for (const f of seen) assert.ok(!/supabase/i.test(path.basename(f)), f);
});
