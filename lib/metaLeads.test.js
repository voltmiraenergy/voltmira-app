import { test } from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import {
  GRAPH_VERSION, META_SCOPES, META_STATE_TTL_MS, metaConfig, appSecretProof, graphUrl, connectUrl,
  verifySignature, verifyChallenge, parseLeadgen, leadFromMeta, signState, readState, graphErrorKind,
} from "./metaLeads.js";

const KEY = crypto.randomBytes(32).toString("base64");
const ENV = { META_APP_ID: "1234567890123", META_APP_SECRET: "a".repeat(32), META_VERIFY_TOKEN: "v".repeat(24), CREDENTIALS_SECRET_KEY: KEY };

test("the feature is on only with the app id, secret, verify token and a sealing key", () => {
  assert.deepEqual(metaConfig(ENV), { appId: "1234567890123", appSecret: "a".repeat(32), verifyToken: "v".repeat(24), version: GRAPH_VERSION, configId: null });
  assert.equal(metaConfig({ ...ENV, META_LOGIN_CONFIG_ID: "987654321012345" }).configId, "987654321012345");
  assert.equal(metaConfig({ ...ENV, META_LOGIN_CONFIG_ID: "abc" }).configId, null);
  assert.equal(metaConfig({}), null);
  assert.equal(metaConfig({ ...ENV, META_APP_ID: "abc" }), null, "an app id is digits");
  assert.equal(metaConfig({ ...ENV, META_APP_SECRET: "short" }), null);
  assert.equal(metaConfig({ ...ENV, META_VERIFY_TOKEN: "short" }), null);
  assert.equal(metaConfig({ ...ENV, CREDENTIALS_SECRET_KEY: "" }), null, "no key: the page tokens could not be stored sealed");
  assert.equal(metaConfig({ ...ENV, CREDENTIALS_SECRET_KEY: "", INVERTER_SECRET_KEY: KEY }).appId, "1234567890123", "the key's earlier name works");
  assert.equal(metaConfig({ ...ENV, META_GRAPH_VERSION: "v25.0" }).version, "v25.0");
  assert.equal(metaConfig({ ...ENV, META_GRAPH_VERSION: "latest" }).version, GRAPH_VERSION, "a version that is not one falls back");
});

test("the sign-in link asks for the page and lead permissions and carries the state", () => {
  const u = new URL(connectUrl({ appId: "123456", version: "v24.0", redirectUri: "https://app.example.test/api/meta/callback", state: "s.t" }));
  assert.equal(u.origin + u.pathname, "https://www.facebook.com/v24.0/dialog/oauth");
  assert.equal(u.searchParams.get("client_id"), "123456");
  assert.equal(u.searchParams.get("redirect_uri"), "https://app.example.test/api/meta/callback");
  assert.equal(u.searchParams.get("state"), "s.t");
  assert.equal(u.searchParams.get("response_type"), "code");
  assert.deepEqual(u.searchParams.get("scope").split(","), META_SCOPES);
  assert.ok(META_SCOPES.includes("leads_retrieval"));
  const biz = new URL(connectUrl({ appId: "123456", version: "v24.0", redirectUri: "https://x.test/cb", state: "s", configId: "987654321" }));
  assert.equal(biz.searchParams.get("config_id"), "987654321", "Facebook Login for Business: the configuration carries the permissions");
  assert.equal(biz.searchParams.get("scope"), null);
});

test("Graph addresses and the app secret proof", () => {
  assert.equal(graphUrl("v24.0", "/123/subscribed_apps", { a: 1, b: "", c: null }), "https://graph.facebook.com/v24.0/123/subscribed_apps?a=1");
  assert.equal(appSecretProof("tok", "sec"), crypto.createHmac("sha256", "sec").update("tok").digest("hex"));
});

test("a webhook counts only with Meta's signature of the exact body", () => {
  const body = Buffer.from(JSON.stringify({ object: "page", entry: [] }));
  const sig = "sha256=" + crypto.createHmac("sha256", "secret-1").update(body).digest("hex");
  assert.equal(verifySignature(body, sig, "secret-1"), true);
  assert.equal(verifySignature(body, sig.toUpperCase().replace("SHA256=", "sha256="), "secret-1"), true, "hex in either case");
  assert.equal(verifySignature(body, sig, "secret-2"), false, "another app's secret");
  assert.equal(verifySignature(Buffer.from(body.toString() + " "), sig, "secret-1"), false, "a changed body");
  assert.equal(verifySignature(body, "", "secret-1"), false);
  assert.equal(verifySignature(body, "sha1=abc", "secret-1"), false);
  assert.equal(verifySignature(body, sig, ""), false);
});

test("the webhook address check echoes the challenge only for the right token", () => {
  const q = new URLSearchParams({ "hub.mode": "subscribe", "hub.verify_token": "v".repeat(24), "hub.challenge": "1158201444" });
  assert.equal(verifyChallenge(q, "v".repeat(24)), "1158201444");
  assert.equal(verifyChallenge({ "hub.mode": "subscribe", "hub.verify_token": "v".repeat(24), "hub.challenge": "42" }, "v".repeat(24)), "42");
  assert.equal(verifyChallenge(q, "w".repeat(24)), null);
  assert.equal(verifyChallenge(new URLSearchParams({ "hub.mode": "unsubscribe", "hub.verify_token": "v".repeat(24), "hub.challenge": "1" }), "v".repeat(24)), null);
  assert.equal(verifyChallenge(new URLSearchParams({ "hub.mode": "subscribe", "hub.verify_token": "v".repeat(24) }), "v".repeat(24)), null);
  assert.equal(verifyChallenge(q, ""), null);
});

test("a delivery's new leads: only lead-form changes on pages, each lead once", () => {
  const body = {
    object: "page",
    entry: [
      { id: "111", time: 1, changes: [
        { field: "leadgen", value: { leadgen_id: "900", page_id: "111", form_id: "55", ad_id: "77", created_time: 1766500000 } },
        { field: "leadgen", value: { leadgen_id: "900", page_id: "111" } },
        { field: "feed", value: { post_id: "1_2" } },
        { field: "leadgen", value: { leadgen_id: "x1", page_id: "111" } },
      ] },
      { id: "222", changes: [{ field: "leadgen", value: { leadgen_id: 901 } }] },
    ],
  };
  assert.deepEqual(parseLeadgen(body), [
    { leadgenId: "900", pageId: "111", formId: "55", adId: "77", createdTime: 1766500000 },
    { leadgenId: "901", pageId: "222", formId: null, adId: null, createdTime: null },
  ]);
  assert.deepEqual(parseLeadgen({ object: "instagram", entry: body.entry }), []);
  assert.deepEqual(parseLeadgen(null), []);
  assert.deepEqual(parseLeadgen({ object: "page" }), []);
});

test("a Meta lead becomes a lead with its channel; private questions are never kept", () => {
  const lead = {
    id: "900", platform: "ig",
    field_data: [
      { name: "full_name", values: ["Ana Rusu"] },
      { name: "phone_number", values: ["+37369000000"] },
      { name: "email", values: ["ana@example.test"] },
      { name: "city", values: ["Chișinău"] },
      { name: "street_address", values: ["str. Ștefan cel Mare 1"] },
      { name: "date_of_birth", values: ["1990-01-01"] },
      { name: "gender", values: ["female"] },
      { name: "factura_lunara_lei", values: ["1200"] },
      { name: "cand_doriti_montajul", values: ["primavara"] },
      { name: "empty_answer", values: [""] },
    ],
  };
  const m = leadFromMeta(lead);
  assert.equal(m.name, "Ana Rusu");
  assert.equal(m.phone, "+37369000000");
  assert.equal(m.email, "ana@example.test");
  assert.equal(m.address, "str. Ștefan cel Mare 1, Chișinău");
  assert.equal(m.channel, "instagram");
  assert.equal(m.message, "factura lunara lei: 1200; cand doriti montajul: primavara");
  assert.doesNotMatch(JSON.stringify(m), /1990|female/, "birth date and gender are never kept");

  const fb = leadFromMeta({ field_data: [{ name: "first_name", values: ["Ion"] }, { name: "last_name", values: ["Popa"] }] });
  assert.equal(fb.name, "Ion Popa");
  assert.equal(fb.channel, "facebook", "no platform: Facebook");
  assert.equal(leadFromMeta({ platform: "fb", field_data: [] }).channel, "facebook");
  assert.deepEqual(leadFromMeta(null), { name: "", phone: "", email: "", address: "", message: "", channel: "facebook" });
});

test("the connect state is signed, tied to one person and workspace, and expires", () => {
  const now = Date.UTC(2026, 11, 23, 10);
  const s = signState({ userId: "u1", companyId: "c1", nowMs: now }, "app-secret");
  assert.deepEqual(readState(s, now + 60_000, "app-secret"), { userId: "u1", companyId: "c1" });
  assert.equal(readState(s, now + META_STATE_TTL_MS + 1000, "app-secret"), null, "expired");
  assert.equal(readState(s, now, "other-secret"), null);
  const [body, mac] = s.split(".");
  const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(body, "base64url").toString()), c: "c2" })).toString("base64url");
  assert.equal(readState(forged + "." + mac, now, "app-secret"), null, "another workspace written in");
  assert.equal(readState("", now, "app-secret"), null);
  assert.equal(signState({ userId: "u1", companyId: "", nowMs: now }, "app-secret"), null);
  assert.notEqual(signState({ userId: "u1", companyId: "c1", nowMs: now }, "app-secret"), s, "each link is new");
});

test("which Graph errors need a new connection and which pass by themselves", () => {
  assert.equal(graphErrorKind({ code: 190 }), "auth");
  assert.equal(graphErrorKind({ code: 10 }), "auth");
  assert.equal(graphErrorKind({ code: 200 }), "auth");
  assert.equal(graphErrorKind({ code: 283 }), "auth");
  assert.equal(graphErrorKind({ code: 100 }), "gone");
  for (const code of [1, 2, 4, 17, 32, 613, undefined]) assert.equal(graphErrorKind({ code }), "retry", String(code));
});
