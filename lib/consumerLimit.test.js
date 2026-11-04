import { test } from "node:test";
import assert from "node:assert/strict";
import { consumerBackend, sharedLimiterAvailable, consumerAiAllowed, consumerLimited } from "./consumerLimit.js";
import { rateLimitBackend } from "./ratelimit.js";

const PROD_DB = { NODE_ENV: "production", SUPABASE_SERVICE_ROLE_KEY: "service-key-not-real" };
const PROD_UPSTASH = { ...PROD_DB, UPSTASH_REDIS_REST_URL: "https://x.upstash.io", UPSTASH_REDIS_REST_TOKEN: "t" };

test("the shared limiter still uses the live database in production, the consumer one never does", () => {
  assert.equal(rateLimitBackend(PROD_DB), "postgres", "unchanged for the installer app");
  assert.equal(consumerBackend(PROD_DB), "memory");
  assert.equal(consumerBackend(PROD_UPSTASH), "upstash");
  assert.equal(consumerBackend({}), "memory");
});

test("a model may be called in production only behind a limiter shared across servers", () => {
  assert.equal(sharedLimiterAvailable(PROD_DB), false);
  assert.equal(sharedLimiterAvailable(PROD_UPSTASH), true);
  assert.equal(consumerAiAllowed({}), true, "local development");
  assert.equal(consumerAiAllowed({ NODE_ENV: "development" }), true);
  assert.equal(consumerAiAllowed(PROD_DB), false, "production with only the live database to count in");
  assert.equal(consumerAiAllowed(PROD_UPSTASH), true);
});

test("counting for a consumer route never reaches the database, even in production with a service key", async () => {
  const db = { rpc: () => { throw new Error("the live database was used"); } };
  const key = "consumer-test:" + Math.random();
  for (let i = 0; i < 3; i++) assert.equal(await consumerLimited(key, 3, 60_000, { env: PROD_DB, db }), false);
  assert.equal(await consumerLimited(key, 3, 60_000, { env: PROD_DB, db }), true, "the fourth call is over the limit, counted in memory");
});
