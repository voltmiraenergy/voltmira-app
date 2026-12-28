// lib/my/auth.js: signing in and out of My VoltMira. Since 2026-12-24 with an e-mail address and a PASSWORD, like the installers' sign-in (the
// user: "make it email with password, something easy to do, use the studio login as an example"). A new account confirms its address once,
// by a link in an e-mail (the user's choice), and from then on it is the address and the password. Nothing else is asked.
//
//   signin   POST /api/my/auth/signin   address + password -> a session (cookies). A wrong password and an unknown address get the same answer.
//   signup   POST /api/my/auth/signup   address + password -> Supabase Auth e-mails a link that confirms the address. The answer is the same for
//                                       an address that already has an account (Supabase then sends nothing), so nobody learns which are taken.
//   resend   POST /api/my/auth/resend   the confirmation e-mail again. Always the same answer.
//   forgot   POST /api/my/auth/forgot   an e-mail with a link to choose a new password. Always the same answer.
//   password POST /api/my/auth/password signed in: a new password (from that link, or from the settings).
//
// The e-mailed codes of the first version (start, verify below) are switched off, not deleted: MY_EMAIL_CODE=on brings them back.
//
//   start    POST /api/my/auth/start    e-mail address -> Supabase Auth e-mails a code and a link. The answer never says whether the address is known.
//   verify   POST /api/my/auth/verify   address + code -> a session (cookies). The page stays where it is, so a result on screen is not lost.
//   confirm  POST /api/my/auth/confirm  the e-mailed link, after the person presses "Continue" on /my/auth/confirm (a GET must not use up a
//                                       one-time token: mail scanners open links). Works on any device, because it needs no state from the
//                                       browser that asked for the e-mail. type=signup confirms a new account, type=recovery opens a session
//                                       that lands on /my/password, anything else is the sign-in link of the codes.
//   google   GET  /api/my/auth/google   "Continue with Google" (only with MY_GOOGLE=on): Supabase Auth's Google sign-in with PKCE. The one-time
//                                       verifier goes into a short-lived cookie of this browser; only this browser can finish the sign-in.
//   callback GET  /api/my/auth/callback Google, through Supabase Auth, sends the person back here with a one-time code; it becomes a session
//                                       only together with that verifier cookie, so a code sent to someone else's browser signs no one in.
//   logout   POST /api/my/auth/logout   ends this device's session and clears its cookies.
//   session  GET  /api/my/session       is anyone signed in here, and can this environment save? (the static pages ask, to offer "Save")
//
// Every handler takes its collaborators (environment, caller's address, limiter, clients) as arguments, so it is tested without a server.
// None logs anything: not an address, not a code, not an error message.
import { createHash } from "node:crypto";
import { myStatus, myGoogleOn, myEmailCodeOn } from "./env.js";
import { json, redirect, sameOrigin, readJson, readForm } from "./http.js";
import { cleanEmail, cleanCode, cleanPassword } from "./validate.js";
import { PATHS, AUTH_ROUTES, safeMyNext } from "./paths.js";
import { createStatelessClient } from "./client.js";
import { openSession, whoAmI } from "./session.js";
import { flagCookie, clearingCookies, hasSessionCookie, parseCookies } from "./cookies.js";
import { pickMyLang, LANG_COOKIE } from "./lang.js";
import { signingSecret } from "./attest.js";
import { consumerUserConfig } from "../consumerDb.js";
import * as repo from "./repo.js";
import { withUser } from "./api.js";

const WINDOW = 10 * 60_000;
const digest = (s) => createHash("sha256").update(s).digest("hex").slice(0, 24);
const none = async () => false;

function langOf(req) {
  const jar = parseCookies(req.headers.get("cookie"));
  return pickMyLang({ cookie: (jar.find((c) => c.name === LANG_COOKIE) || {}).value, acceptLanguage: req.headers.get("accept-language") });
}

export async function handleAuthStart(req, { env = process.env, ip = "unknown", limited = none, makeStateless = createStatelessClient } = {}) {
  if (!myStatus(env).available) return json(503, { error: "unavailable" }, { env });
  if (!myEmailCodeOn(env)) return json(404, { error: "off" }, { env });
  if (req.method !== "POST") return json(405, { error: "method" }, { env });
  if (!sameOrigin(req)) return json(403, { error: "forbidden" }, { env });
  const body = await readJson(req, 2048);
  if (!body) return json(400, { error: "bad_request" }, { env });
  const email = cleanEmail(body.email);
  if (!email) return json(400, { error: "bad_email" }, { env });
  if (await limited(`my:start:ip:${ip}`, 8, WINDOW) || await limited(`my:start:mail:${digest(email)}`, 4, WINDOW)) return json(429, { error: "rate" }, { env });
  // where the e-mailed link will send the person after it signs them in (sanitized: a path of this workspace or the dashboard). The address always
  // carries a query, so the e-mail template can append the token with "&" whatever the destination is. See supabase/consumer/README.md.
  const redirectTo = new URL(`${PATHS.confirm}?next=${encodeURIComponent(safeMyNext(body.next))}`, new URL(req.url).origin).toString();
  try {
    const { error } = await makeStateless({ env }).auth.signInWithOtp({ email, options: { shouldCreateUser: true, emailRedirectTo: redirectTo } });
    if (error) {
      const code = String(error.code || error.error_code || "");
      if (Number(error.status) === 429 || /rate_limit/.test(code)) return json(429, { error: "rate_email" }, { env });
      return json(502, { error: "send_failed" }, { env });
    }
  } catch {
    return json(502, { error: "send_failed" }, { env });
  }
  return json(200, { ok: true }, { env });
}

export async function handleAuthVerify(req, { env = process.env, ip = "unknown", limited = none, createSession } = {}) {
  if (!myStatus(env).available) return json(503, { error: "unavailable" }, { env });
  if (!myEmailCodeOn(env)) return json(404, { error: "off" }, { env });
  if (req.method !== "POST") return json(405, { error: "method" }, { env });
  if (!sameOrigin(req)) return json(403, { error: "forbidden" }, { env });
  const body = await readJson(req, 2048);
  if (!body) return json(400, { error: "bad_request" }, { env });
  const email = cleanEmail(body.email), code = cleanCode(body.code);
  if (!email) return json(400, { error: "bad_email" }, { env });
  if (!code) return json(400, { error: "bad_code" }, { env });
  if (await limited(`my:verify:ip:${ip}`, 20, WINDOW) || await limited(`my:verify:mail:${digest(email)}`, 10, WINDOW)) return json(429, { error: "rate" }, { env });
  try {
    const s = openSession(req, { env, create: createSession });
    const { data, error } = await s.client.auth.verifyOtp({ email, token: code, type: "email" });
    if (error || !data || !data.user) return json(401, { error: "invalid_code" }, { env });
    await repo.ensureProfile(s.client, data.user.id, langOf(req));   // best effort: the workspace creates it again if this failed
    return json(200, { ok: true, next: safeMyNext(body.next) }, { env, cookies: [...s.pending, flagCookie(env)] });
  } catch {
    return json(503, { error: "unavailable" }, { env });
  }
}

const TOKEN_HASH = /^[A-Za-z0-9_-]{16,160}$/;
export async function handleAuthConfirm(req, { env = process.env, ip = "unknown", limited = none, createSession } = {}) {
  const back = (error) => redirect(`${PATHS.login}?error=${error}`, { env });
  if (!myStatus(env).available) return back("unavailable");
  if (req.method !== "POST") return json(405, { error: "method" }, { env });
  if (!sameOrigin(req)) return json(403, { error: "forbidden" }, { env });
  const f = await readForm(req);
  if (!f || typeof f.token_hash !== "string" || !TOKEN_HASH.test(f.token_hash)) return back("expired");
  if (await limited(`my:confirm:ip:${ip}`, 20, WINDOW)) return back("rate");
  // the kinds of link, each tried only as what it says it is: a link to choose a new password never confirms anything else, and the other way round
  const recovery = f.type === "recovery";
  const types = recovery ? ["recovery"] : f.type === "signup" ? ["email", "signup"] : ["email", "magiclink"];
  try {
    const s = openSession(req, { env, create: createSession });
    let r = null;
    for (const type of types) {
      r = await s.client.auth.verifyOtp({ token_hash: f.token_hash, type });
      if (!r.error) break;
    }
    if (!r || r.error || !r.data || !r.data.user) return back("expired");
    await repo.ensureProfile(s.client, r.data.user.id, langOf(req));
    // a password link signs the person in only to choose the new password, so it always lands there
    return redirect(recovery ? `${PATHS.password}?reset=1` : safeMyNext(f.next), { env, cookies: [...s.pending, flagCookie(env)] });
  } catch {
    return back("unavailable");
  }
}

// ---------------------------------------------------------------- e-mail and password (2026-12-24)
// The guards every one of them shares, in this order: the workspace is on here, a POST, from a page of this site, a small JSON body with an
// address in it. Returns the body and the address, or the response to send.
async function passwordRequest(req, env) {
  if (!myStatus(env).available) return { res: json(503, { error: "unavailable" }, { env }) };
  if (req.method !== "POST") return { res: json(405, { error: "method" }, { env }) };
  if (!sameOrigin(req)) return { res: json(403, { error: "forbidden" }, { env }) };
  const body = await readJson(req, 8192);
  if (!body) return { res: json(400, { error: "bad_request" }, { env }) };
  const email = cleanEmail(body.email);
  if (!email) return { res: json(400, { error: "bad_email" }, { env }) };
  return { body, email };
}
// the Turnstile token the card sends when MY_CAPTCHA is on (Supabase Auth checks it); anything that cannot be one is not passed on
const captchaOf = (body) => (typeof body.captcha === "string" && /^[\w.:-]{10,4096}$/.test(body.captcha) ? body.captcha : undefined);
// where an e-mailed link lands: the confirm page, which knows where to go next. It always carries a query, so the e-mail template can append
// the token with "&" (supabase/consumer/README.md).
const landing = (req, next) => new URL(`${PATHS.confirm}?next=${encodeURIComponent(next)}`, new URL(req.url).origin).toString();
const codeOf = (error) => String((error && (error.code || error.error_code)) || "");
const isRate = (error) => Number(error && error.status) === 429 || /rate_limit/.test(codeOf(error));
const isCaptcha = (error) => /captcha/.test(codeOf(error));
// Supabase Auth unreachable or failing on its side, as opposed to saying no
const isDown = (error) => !error || !error.status || Number(error.status) >= 500;

export async function handlePasswordSignIn(req, { env = process.env, ip = "unknown", limited = none, createSession } = {}) {
  const got = await passwordRequest(req, env);
  if (got.res) return got.res;
  const { body, email } = got;
  // nothing that cannot be a password is sent on; the answer is then the same as for a wrong one
  const password = typeof body.password === "string" && body.password && Buffer.byteLength(body.password, "utf8") <= 72 ? body.password : null;
  if (!password) return json(401, { error: "invalid" }, { env });
  if (await limited(`my:pw:ip:${ip}`, 10, WINDOW) || await limited(`my:pw:mail:${digest(email)}`, 6, WINDOW)) return json(429, { error: "rate" }, { env });
  try {
    const s = openSession(req, { env, create: createSession });
    const { data, error } = await s.client.auth.signInWithPassword({ email, password, options: { captchaToken: captchaOf(body) } });
    if (error) {
      // told only to someone who typed the right password: the account exists, and its address is not confirmed yet
      if (codeOf(error) === "email_not_confirmed") return json(403, { error: "not_confirmed" }, { env });
      if (isRate(error)) return json(429, { error: "rate" }, { env });
      if (isCaptcha(error)) return json(400, { error: "captcha" }, { env });
      if (isDown(error)) return json(503, { error: "unavailable" }, { env });
      return json(401, { error: "invalid" }, { env });
    }
    if (!data || !data.user) return json(401, { error: "invalid" }, { env });
    await repo.ensureProfile(s.client, data.user.id, langOf(req));   // best effort: the workspace creates it again if this failed
    return json(200, { ok: true, next: safeMyNext(body.next) }, { env, cookies: [...s.pending, flagCookie(env)] });
  } catch {
    return json(503, { error: "unavailable" }, { env });
  }
}

export async function handleSignUp(req, { env = process.env, ip = "unknown", limited = none, createSession, makeStateless = createStatelessClient } = {}) {
  const got = await passwordRequest(req, env);
  if (got.res) return got.res;
  const { body, email } = got;
  const password = cleanPassword(body.password);
  if (!password) return json(400, { error: "bad_password" }, { env });
  if (await limited(`my:up:ip:${ip}`, 6, WINDOW) || await limited(`my:up:mail:${digest(email)}`, 3, WINDOW)) return json(429, { error: "rate" }, { env });
  const next = safeMyNext(body.next);
  try {
    // stateless (implicit flow), as the codes were: the e-mailed link then works on any device, with nothing kept in this browser
    const { data, error } = await makeStateless({ env }).auth.signUp({ email, password, options: { emailRedirectTo: landing(req, next), captchaToken: captchaOf(body) } });
    if (error) {
      if (isRate(error)) return json(429, { error: "rate_email" }, { env });
      if (isCaptcha(error)) return json(400, { error: "captcha" }, { env });
      if (codeOf(error) === "weak_password") return json(400, { error: "weak_password" }, { env });
      // only when the project does NOT confirm addresses: then the answer cannot help saying the address is taken
      if (/^(user_already_exists|email_exists)$/.test(codeOf(error))) return json(409, { error: "exists" }, { env });
      return json(502, { error: "send_failed" }, { env });
    }
    // "Confirm email" on, as this project keeps it: no session yet, the e-mail carries the link
    if (!data || !data.session) return json(200, { ok: true, confirm: true }, { env });
    // "Confirm email" off: the account is open now, and this device is signed in to it
    const s = openSession(req, { env, create: createSession });
    const set = await s.client.auth.setSession({ access_token: data.session.access_token, refresh_token: data.session.refresh_token });
    if (set.error || !set.data || !set.data.user) return json(503, { error: "unavailable" }, { env });
    await repo.ensureProfile(s.client, set.data.user.id, langOf(req));
    return json(200, { ok: true, signedIn: true, next }, { env, cookies: [...s.pending, flagCookie(env)] });
  } catch {
    return json(502, { error: "send_failed" }, { env });
  }
}

export async function handleResend(req, { env = process.env, ip = "unknown", limited = none, makeStateless = createStatelessClient } = {}) {
  const got = await passwordRequest(req, env);
  if (got.res) return got.res;
  const { body, email } = got;
  if (await limited(`my:resend:ip:${ip}`, 6, WINDOW) || await limited(`my:resend:mail:${digest(email)}`, 3, WINDOW)) return json(429, { error: "rate" }, { env });
  try {
    const { error } = await makeStateless({ env }).auth.resend({ type: "signup", email, options: { emailRedirectTo: landing(req, safeMyNext(body.next)), captchaToken: captchaOf(body) } });
    if (error && isRate(error)) return json(429, { error: "rate_email" }, { env });
    if (error && isCaptcha(error)) return json(400, { error: "captcha" }, { env });
  } catch { /* the same answer either way: a different one would say which addresses have an unconfirmed account */ }
  return json(200, { ok: true }, { env });
}

export async function handleForgot(req, { env = process.env, ip = "unknown", limited = none, makeStateless = createStatelessClient } = {}) {
  const got = await passwordRequest(req, env);
  if (got.res) return got.res;
  const { body, email } = got;
  if (await limited(`my:forgot:ip:${ip}`, 6, WINDOW) || await limited(`my:forgot:mail:${digest(email)}`, 3, WINDOW)) return json(429, { error: "rate" }, { env });
  try {
    const { error } = await makeStateless({ env }).auth.resetPasswordForEmail(email, { redirectTo: landing(req, PATHS.password), captchaToken: captchaOf(body) });
    if (error && isRate(error)) return json(429, { error: "rate_email" }, { env });
    if (error && isCaptcha(error)) return json(400, { error: "captcha" }, { env });
  } catch { /* the same answer either way: a different one for an unknown address would let anyone probe which addresses have accounts */ }
  return json(200, { ok: true }, { env });
}

/** A new password for the signed-in person: after the e-mailed link (a session made for this), or from the settings. */
export const handlePasswordSet = (req, deps) => withUser(req, deps, async ({ db, req: r }) => {
  const body = await readJson(r, 4096);
  if (!body) return { status: 400, body: { error: "bad_request" } };
  const password = cleanPassword(body.password);
  if (!password) return { status: 400, body: { error: "bad_password" } };
  const { error } = await db.auth.updateUser({ password });
  if (!error) return { status: 200, body: { ok: true } };
  const code = codeOf(error);
  if (code === "same_password") return { status: 400, body: { error: "same_password" } };
  if (code === "weak_password") return { status: 400, body: { error: "weak_password" } };
  if (code === "reauthentication_needed") return { status: 403, body: { error: "reauth" } };
  if (isRate(error)) return { status: 429, body: { error: "rate" } };
  return { status: 503, body: { error: "unavailable" } };
}, { limit: { key: "pwset", max: 10, windowMs: WINDOW } });

// The Google sign-in's verifier lives ten minutes: long enough to choose an account, and it is deleted as soon as the sign-in finishes.
const VERIFIER_MAX_AGE = 10 * 60;
const shortVerifier = (list) => list.map((c) => (c.name.endsWith("-code-verifier") && c.value ? { ...c, options: { ...c.options, maxAge: VERIFIER_MAX_AGE } } : c));
// a Supabase Auth code: a UUID today; anything that is not a short token is not one
const AUTH_CODE = /^[A-Za-z0-9-]{8,128}$/;

export async function handleGoogleStart(req, { env = process.env, ip = "unknown", limited = none, createSession } = {}) {
  const back = (error) => redirect(`${PATHS.login}?error=${error}`, { env });
  if (req.method !== "GET") return json(405, { error: "method" }, { env });
  if (!myGoogleOn(env)) return back("google");
  // started from a page of this site, or typed in: a link on another site may not start it (it could not finish it either, see the callback)
  if (!sameOrigin(req)) return back("google");
  if (await limited(`my:google:ip:${ip}`, 20, WINDOW)) return back("rate");
  const url = new URL(req.url);
  const redirectTo = new URL(`${AUTH_ROUTES.googleBack}?next=${encodeURIComponent(safeMyNext(url.searchParams.get("next")))}`, url.origin).toString();
  try {
    const s = openSession(req, { env, create: createSession });
    const { data, error } = await s.client.auth.signInWithOAuth({ provider: "google", options: { redirectTo, queryParams: { prompt: "select_account" } } });
    if (error || !data || !data.url) return back("google");
    // the only place this may send a browser is the consumer project's own sign-in service
    if (new URL(data.url).origin !== new URL(consumerUserConfig(env).url).origin) return back("google");
    return redirect(data.url, { env, cookies: shortVerifier(s.pending) });
  } catch {
    return back("google");
  }
}

export async function handleGoogleCallback(req, { env = process.env, ip = "unknown", limited = none, createSession } = {}) {
  const back = (error, cookies = []) => redirect(`${PATHS.login}?error=${error}`, { env, cookies });
  if (req.method !== "GET") return json(405, { error: "method" }, { env });
  if (!myStatus(env).available) return back("unavailable");
  const url = new URL(req.url);
  const code = url.searchParams.get("code");
  // no code: the person closed Google's page or said no (Google answers ?error=access_denied); either way, back to the sign-in, nothing kept
  if (!code || !AUTH_CODE.test(code)) return back("google");
  if (await limited(`my:callback:ip:${ip}`, 20, WINDOW)) return back("rate");
  try {
    const s = openSession(req, { env, create: createSession });
    const { data, error } = await s.client.auth.exchangeCodeForSession(code);
    if (error || !data || !data.user) return back("google", s.pending);   // s.pending deletes the spent verifier
    await repo.ensureProfile(s.client, data.user.id, langOf(req));
    return redirect(safeMyNext(url.searchParams.get("next")), { env, cookies: [...s.pending, flagCookie(env)] });
  } catch {
    return back("google");
  }
}

export async function handleLogout(req, { env = process.env, createSession } = {}) {
  if (req.method !== "POST") return json(405, { error: "method" }, { env });
  if (!sameOrigin(req)) return json(403, { error: "forbidden" }, { env });
  const jar = parseCookies(req.headers.get("cookie"));
  let pending = [];
  if (hasSessionCookie(jar) && myStatus(env).available) {
    try {
      const s = openSession(req, { env, create: createSession });
      await s.client.auth.signOut({ scope: "local" });   // this device only; the person's other devices stay signed in
      pending = s.pending;
    } catch { /* the cookies are cleared below whatever Supabase answered */ }
  }
  const cookies = [...pending, ...clearingCookies(jar, env)];
  return String(req.headers.get("accept") || "").includes("text/html") ? redirect(PATHS.login, { env, cookies }) : json(200, { ok: true }, { env, cookies });
}

export async function handleSession(req, { env = process.env, ip = "unknown", limited = none, createSession } = {}) {
  const st = myStatus(env);
  const canSave = st.available && !!signingSecret(env);
  if (!st.available) return json(200, { available: false, signedIn: false, canSave: false }, { env });
  if (await limited(`my:session:ip:${ip}`, 120, 60_000)) return json(429, { error: "rate" }, { env });
  const jar = parseCookies(req.headers.get("cookie"));
  if (!hasSessionCookie(jar)) return json(200, { available: true, signedIn: false, canSave }, { env });
  try {
    const s = openSession(req, { env, create: createSession });
    const user = await whoAmI(s.client);
    if (!user) return json(200, { available: true, signedIn: false, canSave }, { env, cookies: clearingCookies(jar, env) });
    return json(200, { available: true, signedIn: true, email: user.email || null, canSave }, { env, cookies: s.pending });
  } catch {
    return json(200, { available: false, signedIn: false, canSave: false }, { env });
  }
}
