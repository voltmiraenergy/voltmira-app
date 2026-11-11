// lib/my/attest.js: the server's signature on an analysis it produced, so that what a person saves is exactly what the engine returned.
//
// WHY. The result of Discover or Verify is computed on the server and shown in the browser. When the person saves it, the browser sends it
// back. Without more, a saved analysis could be edited on its way (a payback of 3 years, a "supported" verdict) and later be passed off as
// an analysis VoltMira made: in a report, in an Energy Passport, to a bank. So the routes that compute a result sign it (HMAC-SHA-256 with a
// secret only the server knows) together with the inputs it was computed from and the versions of the method, and saving verifies the
// signature. The browser can keep the result, drop it or save it; it cannot change it. The signature expires after a day: it vouches for
// "this is what the engine said then", not for ever.
//
// This is not authentication (anyone can obtain a signed result for their own inputs) and not secrecy (the result is the person's own).
import { createHmac, createHash, timingSafeEqual, randomBytes } from "node:crypto";

export const ATTEST_VERSION = 1;
export const KINDS = ["discover", "verify"];
export const MAX_AGE_MS = 24 * 60 * 60 * 1000;
const FUTURE_SLACK_MS = 5 * 60 * 1000;

let devSecret = null;
/**
 * The signing secret. ANALYSIS_SIGNING_SECRET (at least 32 characters) in any environment; without it a development server makes a random one
 * per process (signatures then do not survive a restart, which is fine on a developer's machine); production without it signs nothing, so
 * saving is simply not offered.
 */
export function signingSecret(env = process.env) {
  const s = env.ANALYSIS_SIGNING_SECRET;
  if (typeof s === "string" && s.length >= 32) return s;
  if (env.NODE_ENV !== "production") return (devSecret ||= randomBytes(32).toString("hex"));
  return null;
}

/** JSON with sorted keys and no insignificant white space: the same bytes however an object was built or transported. */
export function canonical(value, depth = 0) {
  if (depth > 60) throw new Error("too_deep");
  if (value === null || typeof value === "boolean" || typeof value === "string") return JSON.stringify(value);
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new Error("not_finite");
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) return "[" + value.map((x) => canonical(x === undefined ? null : x, depth + 1)).join(",") + "]";
  if (typeof value === "object") {
    const keys = Object.keys(value).filter((k) => value[k] !== undefined).sort();
    return "{" + keys.map((k) => JSON.stringify(k) + ":" + canonical(value[k], depth + 1)).join(",") + "}";
  }
  throw new Error("not_json");
}

const mac = (secret, env) => createHmac("sha256", secret).update("vm-attest/" + ATTEST_VERSION + "\n" + canonical(env)).digest("base64url");

/**
 * Sign a result. Returns the envelope to send with the result (kind, time, method versions, the inputs it came from, the signature), or null
 * when there is no secret. The result itself is not inside the envelope: it travels beside it and is covered by the signature.
 */
export function attest({ kind, inputs, result, method }, { secret, now = Date.now() } = {}) {
  if (!secret || !KINDS.includes(kind)) return null;
  const iat = Math.floor(now / 1000);
  const body = { v: ATTEST_VERSION, kind, iat, method, inputs };
  return { ...body, sig: mac(secret, { ...body, result }) };
}

/**
 * Check a result against the envelope it came with.
 * @returns {{ ok: true, kind: string, id: string, method: object, inputs: object } | { ok: false, reason: "unavailable"|"bad_format"|"expired"|"future"|"bad_signature" }}
 */
export function verifyAttestation({ attest: env, result }, { secret, now = Date.now(), maxAgeMs = MAX_AGE_MS } = {}) {
  if (!secret) return { ok: false, reason: "unavailable" };
  try {
    if (!env || typeof env !== "object" || env.v !== ATTEST_VERSION || !KINDS.includes(env.kind) || !Number.isInteger(env.iat)
      || !env.method || typeof env.method !== "object" || Array.isArray(env.method) || !env.inputs || typeof env.inputs !== "object" || Array.isArray(env.inputs)
      || typeof env.sig !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(env.sig) || !result || typeof result !== "object" || Array.isArray(result)) return { ok: false, reason: "bad_format" };
    const age = now - env.iat * 1000;
    if (age < -FUTURE_SLACK_MS) return { ok: false, reason: "future" };
    if (age > maxAgeMs) return { ok: false, reason: "expired" };
    const { sig, ...body } = env;
    const want = Buffer.from(mac(secret, { ...body, result }));
    const got = Buffer.from(sig);
    if (want.length !== got.length || !timingSafeEqual(want, got)) return { ok: false, reason: "bad_signature" };
    return { ok: true, kind: env.kind, id: createHash("sha256").update(sig).digest("hex"), method: env.method, inputs: env.inputs };
  } catch {
    return { ok: false, reason: "bad_format" };
  }
}
