// `npm run dev:all` (lib/devAll.js): every switch on except the ones that must stay off, on the user's laptop (2026-12-23). Each switch is read
// here by the same function the app reads it with, starting from a .env.local that tries to switch on everything that must stay off.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { DEV_ALL_ON, DEV_ALL_OFF, devAllEnv } from "./devAll.js";
import { catalogOn } from "./stockFollow.js";
import { estimatePageOn, offerNearbyOn, offerTrackingOn, offerFinancingOn, offerSupportOn } from "./offerSwitches.js";
import { reportEnabled } from "./offerReportRoute.js";
import { aiOnIn } from "./featureFlags.js";
import { offerReadMock } from "./offerRoute.js";
import { billReadMock } from "./billRoute.js";
import { myGoogleOn } from "./my/env.js";
import { cnedEnabled } from "./cnedData.js";
import { feePaywallOn } from "./jobFees.js";
import { paywallOn } from "./packPricing.js";
import { countingOn } from "./funnelCount.js";
import { qsignMode } from "./qsignFlow.js";
import { efacturaAdapterFor } from "./efactura.js";

const ROOT = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
// the laptop: the local My VoltMira stand-in (as scripts/dev-my.mjs sets it), a signing secret, and a .env.local that says "on" to everything
const LAPTOP = {
  NODE_ENV: "development",
  CONSUMER_SUPABASE_URL: "http://127.0.0.1:54399",
  CONSUMER_SUPABASE_ANON_KEY: "anon-test-key",
  ANALYSIS_SIGNING_SECRET: "s".repeat(40),
  UPSTASH_REDIS_REST_URL: "https://example.upstash.io",
  UPSTASH_REDIS_REST_TOKEN: "t",
  ...Object.fromEntries(Object.keys(DEV_ALL_OFF).map((k) => [k, "on"])),
};

test("dev:all turns on every built feature, each as its own reader sees it", () => {
  const env = devAllEnv(LAPTOP);
  assert.equal(catalogOn(env), true, "the Catalog");
  assert.equal(estimatePageOn(env), true, "the installer's estimate page");
  assert.equal(offerNearbyOn(env), true, "nearby production on the offer");
  assert.equal(offerTrackingOn(env), true, "reading time per section");
  assert.equal(offerFinancingOn(env), true, "the bank loan section");
  assert.equal(offerSupportOn(env), true, "the support programme section");
  assert.equal(reportEnabled(env), true, "the report PDF");
  assert.equal(aiOnIn(env), true, "the website form and the assistants");
  assert.equal(offerReadMock(env), true, "the offer reader, in preview");
  assert.equal(billReadMock(env), true, "the bill reader, in preview");
  assert.equal(myGoogleOn(env), true, "Continue with Google, against the stand-in");
});

test("dev:all keeps off the CNED map, every charge and every simulation that would write into the live database, whatever .env.local says", () => {
  const env = devAllEnv(LAPTOP);
  assert.equal(cnedEnabled(env), false, "no CNED map (the user's word)");
  assert.equal(feePaywallOn(env), false, "no job fees");
  assert.equal(paywallOn(env), false, "no pack paywall");
  assert.equal(qsignMode(env), null, "no simulated qualified signature");
  assert.equal(efacturaAdapterFor(env).id, "sfs", "no made-up fiscal number: e-Factura says access is not set up");
  assert.equal(countingOn(env, { privacy: true }), false, "no counting, even once the privacy page covers it");
  // spelled out, never empty: Next.js fills an empty value from .env.local
  for (const [k, v] of Object.entries({ ...DEV_ALL_ON, ...DEV_ALL_OFF })) assert.ok(v && v.trim(), `${k} has a value`);
  for (const k of Object.keys(DEV_ALL_OFF)) assert.ok(!(k in DEV_ALL_ON), `${k} is in one list only`);
  // the readers' preview works only outside production, so the live site can never be put into it by this list
  assert.equal(offerReadMock({ ...env, NODE_ENV: "production" }), false);
  assert.equal(billReadMock({ ...env, NODE_ENV: "production" }), false);
});

test("npm run dev:all starts the stand-in with --all, and the launch sheet lists the same switches for Vercel", () => {
  const pkg = JSON.parse(fs.readFileSync(ROOT + "package.json", "utf8"));
  assert.equal(pkg.scripts["dev:all"], "node scripts/dev-my.mjs --all");
  const script = fs.readFileSync(ROOT + "scripts/dev-my.mjs", "utf8");
  assert.match(script, /process\.argv\.includes\("--all"\)/);
  assert.match(script, /ALL \? devAllEnv\(base\) : base/);
  const sheet = fs.readFileSync(ROOT + "docs/deploy/launch-sheet.md", "utf8");
  for (const k of [...Object.keys(DEV_ALL_ON), ...Object.keys(DEV_ALL_OFF)]) assert.ok(sheet.includes("`" + k + "`"), `the launch sheet names ${k}`);
});
