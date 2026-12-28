// lib/my/env.js: whether My VoltMira can work in this environment, and why not when it cannot.
//
// It works only when the CONSUMER Supabase project is configured and is provably not the live installer project (lib/consumerDb.js
// refuses that). With nothing configured every private page and route answers "unavailable" honestly: nothing falls back to anything.
import { consumerUserStatus } from "../consumerDbStatus.js";   // the pure rules: asking whether My VoltMira can work reaches no database library

/** @returns {{ available: boolean, reason?: string, ref?: string }} */
export function myStatus(env = process.env) {
  const st = consumerUserStatus(env);
  return st.ok ? { available: true, ref: st.ref } : { available: false, reason: st.reason };
}

/**
 * Whether "Continue with Google" is offered on the sign-in page: only with MY_GOOGLE=on AND a working consumer project. The switch exists so the
 * button never shows before Google is set up as a provider in that project (Google Cloud OAuth client, Supabase Auth provider, allowed redirect
 * address: docs/deploy/deploy-everything.md), where it could only fail.
 */
export function myGoogleOn(env = process.env) {
  return String(env.MY_GOOGLE || "").toLowerCase() === "on" && myStatus(env).available;
}

/**
 * The e-mailed sign-in codes (2026-11, the first way in): off since 2026-12-24, when sign-in became e-mail and password (the user: "make it
 * email with password"). Kept, not deleted: MY_EMAIL_CODE=on brings /api/my/auth/start and /verify back. The e-mailed LINKS are not affected:
 * confirming a new account and choosing a new password still land on /my/auth/confirm.
 */
export function myEmailCodeOn(env = process.env) {
  return String(env.MY_EMAIL_CODE || "").toLowerCase() === "on";
}

/**
 * Cloudflare Turnstile on the sign-in card, as on the installers' sign-in: only with MY_CAPTCHA=on and a site key. Supabase Auth checks the
 * token, so the homeowners' project must have captcha protection turned on with the same widget's secret first (its dashboard, Auth, Attack
 * Protection); until then the switch stays off, and the rate limits here are what stop guessing. Returns the public site key, or null.
 */
export function myCaptchaKey(env = process.env) {
  if (String(env.MY_CAPTCHA || "").toLowerCase() !== "on" || !myStatus(env).available) return null;
  const key = String(env.NEXT_PUBLIC_TURNSTILE_SITE_KEY || "").trim();
  return /^[0-9A-Za-z_-]{10,100}$/.test(key) ? key : null;
}

/**
 * Local test mode only: where a developer reads the sign-in codes that the Supabase look-alike "e-mails" (scripts/my-fake-supabase.mjs serves an inbox
 * page). Nothing is delivered to a real mailbox there, and without this notice that looks like a broken sign-in. It is returned only when BOTH hold:
 * MY_TEST_INBOX_URL is an http(s) address on this machine, and the consumer project itself is on this machine. For any real project and any
 * deployment it is null and the page shows nothing about it.
 */
export function testInboxUrl(env = process.env) {
  const st = consumerUserStatus(env);
  if (!st.ok || st.ref !== "local") return null;
  try {
    const u = new URL(String(env.MY_TEST_INBOX_URL || ""));
    if (!["http:", "https:"].includes(u.protocol)) return null;
    if (!["localhost", "127.0.0.1", "[::1]", "::1"].includes(u.hostname)) return null;
    if (u.username || u.password) return null;
    return u.origin + u.pathname.replace(/\/+$/, "");
  } catch {
    return null;
  }
}

/** Shown to a person who cannot sign in here, by the reason code. Never names a project or a variable. */
export const UNAVAILABLE_KEY = {
  not_configured: "unavail_off",
  bad_url: "unavail_off",
  no_anon_key: "unavail_off",
  is_production: "unavail_off",
};
