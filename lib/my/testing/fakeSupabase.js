// lib/my/testing/fakeSupabase.js: a small stand-in for the two Supabase services the application talks to, FOR TESTS AND LOCAL DEMONSTRATION ONLY.
//
//   GoTrue (auth)   /auth/v1/otp, /verify, /user, /token?grant_type=refresh_token, /logout, and a SIMULATED Google sign-in:
//                   /authorize?provider=google (a local account-chooser page in place of Google's), /token?grant_type=pkce
//                   e-mail and password (2026-12-24): /signup (with "Confirm email" on, as the homeowners' project keeps it: a confirmation
//                   e-mail, and for an address that already has an account a stand-in user and no e-mail, as Supabase answers),
//                   /token?grant_type=password, /recover, /resend, PUT /user (a new password)
//   PostgREST       /rest/v1/<table> (select, insert, update, delete, count, single) and /rest/v1/rpc/<function>
//
// The database behind it is a REAL Postgres (PGlite) with the real migration (lib/my/testing/pgliteDb.js), and every request runs in a
// transaction as the `authenticated` role with the caller's JWT subject (or as `anon`), so row level security, grants, keys and constraints
// are the real ones. What is NOT real and therefore not proven by anything that uses this file: e-mail delivery, Supabase Auth's own rules
// (rate limits, templates, token lengths), Google itself and a real project's Google provider settings, PostgREST's full grammar (only what the application uses is implemented, and anything else is
// answered with an error rather than guessed), and the settings of the actual staging project.
//
// It is a development tool. It is never imported by application code, never started by the application, and the application reaches it only
// when CONSUMER_SUPABASE_URL points at it (a local address, which the environment guard accepts as its own database). Nothing in this file
// makes the product look as if a backend exists where none is configured.
import http from "node:http";
import { createHmac, createHash, randomBytes, randomInt, randomUUID, timingSafeEqual, scryptSync } from "node:crypto";
import { createConsumerDb, asUser } from "./pgliteDb.js";

const b64u = (b) => Buffer.from(b).toString("base64url");
const TABLES = ["consumer_profiles", "properties", "analyses", "reports", "home_bills", "home_readings", "home_items", "question_states"];
const RPCS = ["delete_my_data", "delete_my_account"];
const FILTER_OPS = { eq: "=", neq: "<>", gt: ">", gte: ">=", lt: "<", lte: "<=" };

export async function startFakeSupabase({ db = null, port = 0, jwtSecret = randomBytes(32).toString("hex"), anonKey = "anon-test-key", now = () => Date.now(), cooldownMs = 0, otpTtlMs = 3_600_000, codeLength = 6, accessTtlSec = 3600, confirmEmail = true, passwordMin = 8 } = {}) {
  db ||= await createConsumerDb();
  // column types of the four tables, so values can be cast and names checked before they go near SQL
  const cols = {};
  for (const t of TABLES) {
    const r = await db.query("select column_name, data_type from information_schema.columns where table_schema = 'public' and table_name = $1", [t]);
    cols[t] = Object.fromEntries(r.rows.map((c) => [c.column_name, c.data_type]));
  }

  const mails = new Map();      // email (a sign-in code) or "signup:<email>" / "recovery:<email>" -> { kind, code, tokenHash, expiresAt, usedAt, sentAt }
  const creds = new Map();      // user id -> { salt, hash }: a password, hashed (scrypt), in memory only; the test database's tables are unchanged
  const unconfirmed = new Set();// user ids whose address is not confirmed yet (signed up, link not opened)
  const refreshes = new Map();  // refresh token -> { uid, email, sid }
  const sessions = new Set();   // live session ids
  const flows = new Map();      // simulated Google: flow id -> { redirectTo, challenge, method }
  const authCodes = new Map();  // one-time PKCE codes -> { uid, challenge, method, expiresAt, usedAt }
  const requests = [];          // { method, path, role, apikey }: no bodies, no tokens
  const faults = [];            // injected failures: { method, table, status, times }
  let outbox = [];              // every e-mail "sent", in order: { email, kind, type, code, tokenHash, redirectTo, at }

  // ---------------------------------------------------------------- tokens
  const sign = (payload) => {
    const head = b64u(JSON.stringify({ alg: "HS256", typ: "JWT" }));
    const body = b64u(JSON.stringify(payload));
    return `${head}.${body}.${createHmac("sha256", jwtSecret).update(`${head}.${body}`).digest("base64url")}`;
  };
  const readJwt = (token) => {
    const p = String(token || "").split(".");
    if (p.length !== 3) return { error: "invalid" };
    const want = createHmac("sha256", jwtSecret).update(`${p[0]}.${p[1]}`).digest();
    let got;
    try { got = Buffer.from(p[2], "base64url"); } catch { return { error: "invalid" }; }
    if (want.length !== got.length || !timingSafeEqual(want, got)) return { error: "invalid" };
    let claims;
    try { claims = JSON.parse(Buffer.from(p[1], "base64url").toString("utf8")); } catch { return { error: "invalid" }; }
    if (!claims.exp || claims.exp * 1000 <= now()) return { error: "expired" };
    return { claims };
  };
  const userJson = (u) => ({
    id: u.id, aud: "authenticated", role: "authenticated", email: u.email, email_confirmed_at: unconfirmed.has(u.id) ? null : u.created_at, phone: "", confirmed_at: unconfirmed.has(u.id) ? null : u.created_at,
    last_sign_in_at: new Date(now()).toISOString(), app_metadata: { provider: "email", providers: ["email"] }, user_metadata: {}, identities: [],
    created_at: u.created_at, updated_at: u.created_at, is_anonymous: false,
  });
  const newSession = (user) => {
    const sid = randomBytes(8).toString("hex");
    sessions.add(sid);
    const exp = Math.floor(now() / 1000) + accessTtlSec;
    const refresh = randomBytes(9).toString("base64url");
    refreshes.set(refresh, { uid: user.id, email: user.email, sid });
    const access = sign({ aud: "authenticated", role: "authenticated", sub: user.id, email: user.email, session_id: sid, iat: Math.floor(now() / 1000), exp });
    return { access_token: access, token_type: "bearer", expires_in: accessTtlSec, expires_at: exp, refresh_token: refresh, user: userJson(user) };
  };

  // ---------------------------------------------------------------- responses
  const send = (res, status, body, headers = {}) => {
    const text = body === undefined ? "" : JSON.stringify(body);
    res.writeHead(status, { "content-type": "application/json", ...headers });
    res.end(text);
  };
  const authErr = (res, status, errorCode, msg) => send(res, status, { code: status, error_code: errorCode, msg });
  const readBody = (req) => new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (c) => { size += c.length; if (size > 5_000_000) { reject(new Error("too_large")); req.destroy(); } else chunks.push(c); });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
  const parseJson = (text) => { if (!text) return {}; try { return JSON.parse(text); } catch { return null; } };

  // ---------------------------------------------------------------- GoTrue
  const findUser = async (email) => (await db.query("select id, email, created_at from auth.users where email = $1", [email])).rows[0] || null;
  const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[a-z]{2,}$/;
  const hashOf = (password, salt) => scryptSync(String(password), salt, 32);
  const setPassword = (uid, password) => { const salt = randomBytes(16); creds.set(uid, { salt, hash: hashOf(password, salt) }); };
  const passwordIs = (uid, password) => { const c = creds.get(uid); if (!c) return false; const got = hashOf(password, c.salt); return got.length === c.hash.length && timingSafeEqual(got, c.hash); };
  // an e-mail with a link (a new account's confirmation, a new password), "sent" to the inbox like the codes; `type` is what the link carries
  const sendLink = (kind, type, email, url) => {
    const code = String(randomInt(0, 10 ** codeLength)).padStart(codeLength, "0");
    const tokenHash = createHash("sha256").update(`${kind}:${code}:${email}:${jwtSecret}`).digest("hex");
    mails.set(`${kind}:${email}`, { kind, code, tokenHash, expiresAt: now() + otpTtlMs, usedAt: null, sentAt: now() });
    outbox.push({ email, kind, type, code, tokenHash, redirectTo: url.searchParams.get("redirect_to") || null, at: now() });
  };
  const coolingDown = (key) => { const prev = mails.get(key); return !!(cooldownMs && prev && now() - prev.sentAt < cooldownMs); };
  // which link types each kind of e-mail answers to (Supabase: a sign-up is confirmed with type "email" or the older "signup")
  const ACCEPTS = { otp: ["email", "magiclink"], signup: ["email", "signup"], recovery: ["recovery"] };

  async function auth(req, res, url, body) {
    const path = url.pathname.replace(/^\/auth\/v1/, "");
    if (req.method === "POST" && path === "/otp") {
      const email = String(body.email || "").trim().toLowerCase();
      if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(email)) return authErr(res, 400, "validation_failed", "Unable to validate email address: invalid format");
      const prev = mails.get(email);
      if (cooldownMs && prev && now() - prev.sentAt < cooldownMs) return authErr(res, 429, "over_email_send_rate_limit", "For security purposes, you can only request this after 60 seconds.");
      if (body.create_user === false && !(await findUser(email))) return authErr(res, 400, "otp_disabled", "Signups not allowed for otp");
      const code = String(randomInt(0, 10 ** codeLength)).padStart(codeLength, "0");
      const tokenHash = createHash("sha256").update(`${code}:${email}:${jwtSecret}`).digest("hex");
      mails.set(email, { kind: "otp", code, tokenHash, expiresAt: now() + otpTtlMs, usedAt: null, sentAt: now() });
      outbox.push({ email, kind: "otp", type: "email", code, tokenHash, redirectTo: url.searchParams.get("redirect_to") || null, at: now() });
      return send(res, 200, {});
    }
    if (req.method === "POST" && path === "/verify") {
      const email = String(body.email || "").trim().toLowerCase();
      const type = String(body.type || "email");
      let target = null;
      if (body.token_hash) target = [...mails.entries()].find(([, m]) => m.tokenHash === body.token_hash) || null;
      else if (email && body.token) { const m = mails.get(email); if (m && m.code === String(body.token)) target = [email, m]; }
      // a token is only good as the kind of e-mail it came in: a new-password link confirms nothing else, and the other way round
      if (!target || !(ACCEPTS[target[1].kind || "otp"] || []).includes(type) || target[1].usedAt || target[1].expiresAt <= now()) return authErr(res, 403, "otp_expired", "Email link is invalid or has expired");
      const [key, mail] = target;
      const addr = key.includes(":") ? key.slice(key.indexOf(":") + 1) : key;
      mail.usedAt = now();
      let user = await findUser(addr);
      if (!user) user = (await db.query("insert into auth.users (email) values ($1) returning id, email, created_at", [addr])).rows[0];
      unconfirmed.delete(user.id);   // opening any e-mailed link proves the address
      return send(res, 200, newSession(user));
    }
    // ---- e-mail and password
    if (req.method === "POST" && path === "/signup") {
      const email = String(body.email || "").trim().toLowerCase();
      const password = typeof body.password === "string" ? body.password : "";
      if (!EMAIL_RE.test(email)) return authErr(res, 400, "validation_failed", "Unable to validate email address: invalid format");
      if ([...password].length < passwordMin) return send(res, 422, { code: 422, error_code: "weak_password", msg: `Password should be at least ${passwordMin} characters.`, weak_password: { reasons: ["length"] } });
      const known = await findUser(email);
      if (!confirmEmail) {
        if (known) return authErr(res, 422, "user_already_exists", "User already registered");
        const user = (await db.query("insert into auth.users (email) values ($1) returning id, email, created_at", [email])).rows[0];
        setPassword(user.id, password);
        return send(res, 200, newSession(user));
      }
      if (coolingDown(`signup:${email}`)) return authErr(res, 429, "over_email_send_rate_limit", "For security purposes, you can only request this after 60 seconds.");
      if (known && !unconfirmed.has(known.id)) {
        // an address that already has an account: a stand-in user, no session, and NO e-mail, as Supabase answers so nobody learns it is taken
        return send(res, 200, { id: randomUUID(), aud: "authenticated", role: "", email, phone: "", confirmation_sent_at: new Date(now()).toISOString(), app_metadata: { provider: "email", providers: ["email"] }, user_metadata: {}, identities: [], created_at: new Date(now()).toISOString(), updated_at: new Date(now()).toISOString(), is_anonymous: false });
      }
      let user = known;
      if (!user) { user = (await db.query("insert into auth.users (email) values ($1) returning id, email, created_at", [email])).rows[0]; setPassword(user.id, password); unconfirmed.add(user.id); }
      sendLink("signup", "signup", email, url);
      return send(res, 200, userJson(user));
    }
    if (req.method === "POST" && path === "/token" && url.searchParams.get("grant_type") === "password") {
      const email = String(body.email || "").trim().toLowerCase();
      const user = EMAIL_RE.test(email) ? await findUser(email) : null;
      // the same answer for an unknown address, an account without a password (made with a code or Google) and a wrong password
      if (!user || !passwordIs(user.id, body.password)) return authErr(res, 400, "invalid_credentials", "Invalid login credentials");
      if (unconfirmed.has(user.id)) return authErr(res, 400, "email_not_confirmed", "Email not confirmed");
      return send(res, 200, newSession(user));
    }
    if (req.method === "POST" && path === "/recover") {
      const email = String(body.email || "").trim().toLowerCase();
      if (!EMAIL_RE.test(email)) return authErr(res, 400, "validation_failed", "Unable to validate email address: invalid format");
      if (coolingDown(`recovery:${email}`)) return authErr(res, 429, "over_email_send_rate_limit", "For security purposes, you can only request this after 60 seconds.");
      if (await findUser(email)) sendLink("recovery", "recovery", email, url);
      return send(res, 200, {});
    }
    if (req.method === "POST" && path === "/resend") {
      const email = String(body.email || "").trim().toLowerCase();
      if (!EMAIL_RE.test(email)) return authErr(res, 400, "validation_failed", "Unable to validate email address: invalid format");
      if (body.type !== "signup") return authErr(res, 400, "validation_failed", "Missing one of these types: signup, email_change, sms, phone_change");
      if (coolingDown(`signup:${email}`)) return authErr(res, 429, "over_email_send_rate_limit", "For security purposes, you can only request this after 60 seconds.");
      const user = await findUser(email);
      if (user && unconfirmed.has(user.id)) sendLink("signup", "signup", email, url);
      return send(res, 200, {});
    }
    if (req.method === "PUT" && path === "/user") {
      const jwt = readJwt((req.headers.authorization || "").replace(/^Bearer\s+/i, ""));
      if (jwt.error) return authErr(res, 401, "bad_jwt", jwt.error === "expired" ? "invalid JWT: token is expired" : "invalid JWT: signature is invalid");
      if (!sessions.has(jwt.claims.session_id)) return authErr(res, 403, "session_not_found", "Session from session_id claim in JWT does not exist");
      const user = (await db.query("select id, email, created_at from auth.users where id = $1", [jwt.claims.sub])).rows[0];
      if (!user) return authErr(res, 403, "user_not_found", "User from sub claim in JWT does not exist");
      if (typeof body.password === "string") {
        if ([...body.password].length < passwordMin) return send(res, 422, { code: 422, error_code: "weak_password", msg: `Password should be at least ${passwordMin} characters.`, weak_password: { reasons: ["length"] } });
        if (passwordIs(user.id, body.password)) return authErr(res, 422, "same_password", "New password should be different from the old password.");
        setPassword(user.id, body.password);
      }
      return send(res, 200, userJson(user));
    }
    if (req.method === "GET" && path === "/user") {
      const jwt = readJwt((req.headers.authorization || "").replace(/^Bearer\s+/i, ""));
      if (jwt.error) return authErr(res, 401, jwt.error === "expired" ? "bad_jwt" : "bad_jwt", jwt.error === "expired" ? "invalid JWT: token is expired" : "invalid JWT: signature is invalid");
      if (!sessions.has(jwt.claims.session_id)) return authErr(res, 403, "session_not_found", "Session from session_id claim in JWT does not exist");
      const user = (await db.query("select id, email, created_at from auth.users where id = $1", [jwt.claims.sub])).rows[0];
      if (!user) return authErr(res, 403, "user_not_found", "User from sub claim in JWT does not exist");
      return send(res, 200, userJson(user));
    }
    if (req.method === "POST" && path === "/token" && url.searchParams.get("grant_type") === "refresh_token") {
      const row = refreshes.get(String(body.refresh_token || ""));
      if (!row || !sessions.has(row.sid)) return send(res, 400, { code: 400, error_code: "refresh_token_not_found", msg: "Invalid Refresh Token: Refresh Token Not Found" });
      refreshes.delete(body.refresh_token);
      const user = (await db.query("select id, email, created_at from auth.users where id = $1", [row.uid])).rows[0];
      if (!user) return send(res, 400, { code: 400, error_code: "user_not_found", msg: "User not found" });
      sessions.delete(row.sid);
      return send(res, 200, newSession(user));
    }
    // ---- the simulated Google sign-in. Supabase Auth would send the browser on to Google; here a local page stands in for Google's account
    // chooser, and the code it hands back can be exchanged only with the verifier whose challenge started the flow (PKCE), as in Supabase.
    if (req.method === "GET" && path === "/authorize") {
      const p = url.searchParams;
      if (p.get("provider") !== "google") return authErr(res, 400, "validation_failed", "Unsupported provider: provider is not enabled");
      let back;
      try { back = new URL(p.get("redirect_to") || ""); } catch { return authErr(res, 400, "validation_failed", "redirect_to is not a URL"); }
      if (!["http:", "https:"].includes(back.protocol)) return authErr(res, 400, "validation_failed", "redirect_to is not http(s)");
      if (!p.get("code_challenge")) return authErr(res, 400, "validation_failed", "PKCE flow requires code_challenge");
      const id = randomBytes(12).toString("hex");
      flows.set(id, { redirectTo: back.toString(), challenge: p.get("code_challenge"), method: p.get("code_challenge_method") || "s256", at: now() });
      res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
      return res.end(CHOOSER_HTML(id));
    }
    if (req.method === "GET" && path === "/fake-google/choose") {
      const flow = flows.get(url.searchParams.get("flow") || "");
      if (!flow) return authErr(res, 404, "flow_state_not_found", "invalid flow state, no valid flow state found");
      flows.delete(url.searchParams.get("flow"));
      const to = new URL(flow.redirectTo);
      if (url.searchParams.get("cancel")) {
        to.searchParams.set("error", "access_denied"); to.searchParams.set("error_description", "The user denied access");
      } else {
        const email = String(url.searchParams.get("email") || "").trim().toLowerCase();
        if (!/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/.test(email)) return authErr(res, 400, "validation_failed", "Unable to validate email address: invalid format");
        let user = await findUser(email);
        if (!user) user = (await db.query("insert into auth.users (email) values ($1) returning id, email, created_at", [email])).rows[0];
        const code = randomUUID();
        authCodes.set(code, { uid: user.id, challenge: flow.challenge, method: flow.method, expiresAt: now() + 5 * 60_000, usedAt: null });
        to.searchParams.set("code", code);
      }
      res.writeHead(302, { location: to.toString(), "cache-control": "no-store" });
      return res.end();
    }
    if (req.method === "POST" && path === "/token" && url.searchParams.get("grant_type") === "pkce") {
      const row = authCodes.get(String(body.auth_code || ""));
      if (!row || row.usedAt || row.expiresAt <= now()) return authErr(res, 404, "flow_state_not_found", "invalid flow state, no valid flow state found");
      const verifier = String(body.code_verifier || "");
      const got = row.method === "plain" ? verifier : createHash("sha256").update(verifier).digest("base64url");
      if (!verifier || got !== row.challenge) return authErr(res, 400, "bad_code_verifier", "code challenge does not match previously saved code verifier");
      row.usedAt = now();
      const user = (await db.query("select id, email, created_at from auth.users where id = $1", [row.uid])).rows[0];
      return send(res, 200, newSession(user));
    }
    if (req.method === "POST" && path === "/logout") {
      const jwt = readJwt((req.headers.authorization || "").replace(/^Bearer\s+/i, ""));
      if (jwt.claims) {
        const scope = url.searchParams.get("scope") || "global";
        for (const [tok, r] of refreshes) if (r.uid === jwt.claims.sub && (scope !== "local" || r.sid === jwt.claims.session_id)) { refreshes.delete(tok); sessions.delete(r.sid); }
        sessions.delete(jwt.claims.session_id);
      }
      res.writeHead(204); return res.end();
    }
    return authErr(res, 404, "not_found", `fake GoTrue does not implement ${req.method} ${path}`);
  }

  // ---------------------------------------------------------------- PostgREST
  const pgrstErr = (res, status, code, message, extra = {}) => send(res, status, { code, details: null, hint: null, message, ...extra });
  const mapPgError = (e, role) => {
    const code = e && e.code ? String(e.code) : "XX000";
    let status = 400;
    if (code === "23505" || code === "23503") status = 409;
    else if (code === "42501") status = role === "anon" ? 401 : 403;
    else if (code === "42P01") status = 404;
    return { status, body: { code, details: e.detail || null, hint: e.hint || null, message: String(e.message || "error") } };
  };

  function identity(req) {
    const apikey = req.headers.apikey;
    if (!apikey) return { error: { status: 401, body: { message: "No API key found in request", hint: "No `apikey` request header or url param was found." } } };
    const bearer = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
    if (!bearer || bearer === anonKey) return { role: "anon", uid: null, apikey };
    const jwt = readJwt(bearer);
    if (jwt.error) return { error: { status: 401, body: { code: "PGRST301", details: null, hint: null, message: jwt.error === "expired" ? "JWT expired" : "JWSError JWSInvalidSignature" } } };
    return { role: "authenticated", uid: jwt.claims.sub, apikey };
  }

  // WHERE from the query string. Values are bound parameters; names are checked against the table's columns.
  function where(table, url, params) {
    const parts = [];
    for (const [key, raw] of url.searchParams) {
      if (["select", "order", "limit", "offset", "columns", "on_conflict"].includes(key)) continue;
      if (!(key in cols[table])) throw Object.assign(new Error(`unknown column ${key}`), { status: 400, code: "PGRST204" });
      const m = /^(not\.)?([a-z]+)\.(.*)$/.exec(raw);
      if (!m) throw Object.assign(new Error("bad filter"), { status: 400, code: "PGRST100" });
      const [, neg, op, val] = m;
      let sql;
      if (op === "is") {
        if (!["null", "true", "false"].includes(val)) throw Object.assign(new Error("bad is filter"), { status: 400, code: "PGRST100" });
        sql = `"${key}" is ${val}`;
      } else if (op === "in") {
        const items = val.replace(/^\(|\)$/g, "").split(",").map((s) => s.replace(/^"|"$/g, ""));
        params.push(items);
        sql = `"${key}" = any($${params.length})`;
      } else if (FILTER_OPS[op]) {
        params.push(val);
        sql = `"${key}" ${FILTER_OPS[op]} $${params.length}`;
      } else throw Object.assign(new Error(`operator ${op} is not implemented by the fake`), { status: 400, code: "PGRST100" });
      parts.push(neg ? `not (${sql})` : sql);
    }
    return parts.length ? ` where ${parts.join(" and ")}` : "";
  }
  function selectList(table, raw) {
    if (!raw || raw === "*") return "*";
    const names = raw.split(",").map((s) => s.trim());
    for (const n of names) if (!(n in cols[table])) throw Object.assign(new Error(`unknown column ${n}`), { status: 400, code: "42703" });
    return names.map((n) => `"${n}"`).join(", ");
  }
  function orderBy(table, raw) {
    if (!raw) return "";
    const items = raw.split(",").map((s) => {
      const [col, dir, nulls] = s.split(".");
      if (!(col in cols[table])) throw Object.assign(new Error(`unknown column ${col}`), { status: 400, code: "42703" });
      return `"${col}" ${dir === "desc" ? "desc" : "asc"}${nulls === "nullsfirst" ? " nulls first" : nulls === "nullslast" ? " nulls last" : ""}`;
    });
    return ` order by ${items.join(", ")}`;
  }
  // an insert or update row: only known columns, jsonb columns given as JSON text
  function assign(table, row, params) {
    const out = [];
    for (const [k, v] of Object.entries(row)) {
      if (!(k in cols[table])) throw Object.assign(new Error(`Could not find the '${k}' column of '${table}' in the schema cache`), { status: 400, code: "PGRST204" });
      params.push(cols[table][k] === "jsonb" ? JSON.stringify(v) : v);
      out.push([k, `$${params.length}${cols[table][k] === "jsonb" ? "::jsonb" : ""}`]);
    }
    return out;
  }

  async function rest(req, res, url, body) {
    const who = identity(req);
    if (who.error) return send(res, who.error.status, who.error.body);
    requests.push({ method: req.method, path: url.pathname, role: who.role, apikey: who.apikey });
    const rel = url.pathname.replace(/^\/rest\/v1\//, "");
    const fault = faults.find((x) => x.times > 0 && x.method === req.method && (!x.table || x.table === rel));
    if (fault) { fault.times--; return send(res, fault.status, { message: "injected fault" }); }
    const prefer = String(req.headers.prefer || "");
    const wantsRows = /return=representation/.test(prefer);
    const single = /vnd\.pgrst\.object\+json/.test(String(req.headers.accept || ""));
    try {
      if (rel.startsWith("rpc/")) {
        const fn = rel.slice(4);
        if (!RPCS.includes(fn) || req.method !== "POST") return pgrstErr(res, 404, "PGRST202", `Could not find the function public.${fn} in the schema cache`);
        await asUser(db, who.uid, (tx) => tx.query(`select public.${fn}()`));
        res.writeHead(204); return res.end();
      }
      if (!TABLES.includes(rel)) return pgrstErr(res, 404, "42P01", `relation "public.${rel}" does not exist`);
      const table = rel;
      const params = [];

      if (req.method === "GET" || req.method === "HEAD") {
        const w = where(table, url, params);
        const sel = selectList(table, url.searchParams.get("select"));
        const limit = url.searchParams.get("limit"), offset = url.searchParams.get("offset");
        const lim = limit != null ? ` limit ${Math.max(0, parseInt(limit, 10) || 0)}` : "", off = offset != null ? ` offset ${Math.max(0, parseInt(offset, 10) || 0)}` : "";
        const q = `select coalesce(jsonb_agg(to_jsonb(q)), '[]'::jsonb) as j from (select ${sel} from public."${table}"${w}${orderBy(table, url.searchParams.get("order"))}${lim}${off}) q`;
        const { rows, total } = await asUser(db, who.uid, async (tx) => {
          const rows = (await tx.query(q, params)).rows[0].j;
          const total = /count=exact/.test(prefer) ? (await tx.query(`select count(*)::int as n from public."${table}"${w}`, params)).rows[0].n : null;
          return { rows, total };
        });
        const headers = {};
        if (total != null) headers["content-range"] = rows.length ? `${parseInt(offset || "0", 10)}-${parseInt(offset || "0", 10) + rows.length - 1}/${total}` : `*/${total}`;
        if (req.method === "HEAD") { res.writeHead(200, headers); return res.end(); }
        if (single) {
          if (rows.length !== 1) return pgrstErr(res, 406, "PGRST116", "JSON object requested, multiple (or no) rows returned", { details: `The result contains ${rows.length} rows` });
          return send(res, 200, rows[0], headers);
        }
        return send(res, 200, rows, headers);
      }

      if (req.method === "POST") {
        if (url.searchParams.get("on_conflict")) return pgrstErr(res, 400, "PGRST100", "on_conflict is not implemented by the fake");
        const list = Array.isArray(body) ? body : [body];
        if (!list.length || list.some((r) => !r || typeof r !== "object" || Array.isArray(r))) return pgrstErr(res, 400, "PGRST102", "All object keys must match");
        const results = await asUser(db, who.uid, async (tx) => {
          const out = [];
          for (const row of list) {
            const p = [];
            const a = assign(table, row, p);
            const sql = a.length
              ? `insert into public."${table}" (${a.map(([k]) => `"${k}"`).join(", ")}) values (${a.map(([, v]) => v).join(", ")})`
              : `insert into public."${table}" default values`;
            out.push(...(await tx.query(`with ins as (${sql} returning *) select to_jsonb(ins) as j from ins`, p)).rows.map((r) => r.j));
          }
          return out;
        });
        if (!wantsRows) { res.writeHead(201); return res.end(); }
        if (single) return results.length === 1 ? send(res, 201, results[0]) : pgrstErr(res, 406, "PGRST116", "JSON object requested, multiple (or no) rows returned");
        return send(res, 201, results);
      }

      if (req.method === "PATCH") {
        if (!body || typeof body !== "object" || Array.isArray(body) || !Object.keys(body).length) return pgrstErr(res, 400, "PGRST102", "Empty or invalid json");
        const sets = assign(table, body, params);
        const w = where(table, url, params);
        const rows = await asUser(db, who.uid, async (tx) => (await tx.query(`with upd as (update public."${table}" set ${sets.map(([k, v]) => `"${k}" = ${v}`).join(", ")}${w} returning *) select to_jsonb(upd) as j from upd`, params)).rows.map((r) => r.j));
        if (!wantsRows) { res.writeHead(204); return res.end(); }
        if (single) return rows.length === 1 ? send(res, 200, rows[0]) : pgrstErr(res, 406, "PGRST116", "JSON object requested, multiple (or no) rows returned");
        return send(res, 200, rows);
      }

      if (req.method === "DELETE") {
        const w = where(table, url, params);
        const rows = await asUser(db, who.uid, async (tx) => (await tx.query(`with del as (delete from public."${table}"${w} returning *) select to_jsonb(del) as j from del`, params)).rows.map((r) => r.j));
        if (!wantsRows) { res.writeHead(204); return res.end(); }
        return send(res, 200, rows);
      }
      return pgrstErr(res, 405, "PGRST117", `Unsupported HTTP method: ${req.method}`);
    } catch (e) {
      if (e && e.status && e.code && String(e.code).startsWith("PGRST")) return pgrstErr(res, e.status, e.code, e.message);
      const m = mapPgError(e, who.role);
      return send(res, m.status, m.body);
    }
  }

  // ---------------------------------------------------------------- the test inbox
  // The e-mails this simulation "sends" are shown here, on screen, because nothing is delivered to a real mailbox: /inbox is a page, /inbox.json its feed.
  // The link is what the project's e-mail template builds: the address the app gave, then the token (docs: supabase/consumer/README.md).
  const inboxItems = () => [...outbox].reverse().slice(0, 30).map((m) => {
    let link = null;
    if (m.redirectTo) link = `${m.redirectTo}${m.redirectTo.includes("?") ? "&" : "?"}token_hash=${m.tokenHash}&type=${m.type || "email"}`;
    return { email: m.email, kind: m.kind || "otp", code: m.kind && m.kind !== "otp" ? null : m.code, link, at: m.at || null };
  });
  const INBOX_HTML = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Test inbox</title>
<style>
  :root{color-scheme:light}*{box-sizing:border-box}
  body{margin:0;background:#f6f3ec;color:#0f2118;font:16px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
  main{max-width:640px;margin:0 auto;padding:32px 20px 64px}
  h1{font-size:1.5rem;margin:0 0 6px;letter-spacing:-.02em}
  .note{margin:0 0 24px;color:#4a5a50;font-size:.92rem}
  .mail{background:#fff;border:1px solid #e3ddd0;border-radius:14px;padding:18px 20px;margin-bottom:12px}
  .to{font-size:.85rem;color:#4a5a50;margin:0 0 6px;overflow-wrap:anywhere}
  .kind{font-weight:600;margin:0 0 12px}
  .code{font:600 2rem/1.1 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;letter-spacing:.22em;margin:2px 0 12px}
  .row{display:flex;flex-wrap:wrap;gap:10px;align-items:center}
  button,a.btn{font:600 .9rem/1 inherit;padding:11px 16px;border-radius:10px;border:1px solid #cfc8b8;background:#fff;color:#0f2118;cursor:pointer;text-decoration:none}
  a.btn{background:#e89b2d;border-color:#e89b2d}
  .when{font-size:.8rem;color:#7a867e;margin-left:auto}
  .empty{background:#fff;border:1px dashed #cfc8b8;border-radius:14px;padding:28px 20px;text-align:center;color:#4a5a50}
</style></head><body><main>
<h1>Test inbox</h1>
<p class="note">Local test mode: nothing is sent to a real mailbox. The e-mails the app asks for (confirming a new account, a new password) appear here, newest first.</p>
<div id="list"></div>
</main><script>
(function () {
  var list = document.getElementById("list");
  function el(tag, cls, text) { var n = document.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; }
  function render(items) {
    list.textContent = "";
    if (!items.length) { list.appendChild(el("div", "empty", "No e-mail yet. Create an account in the app and its confirmation e-mail will show up here.")); return; }
    items.forEach(function (m) {
      var card = el("div", "mail");
      card.appendChild(el("p", "to", "To " + m.email));
      card.appendChild(el("p", "kind", m.kind === "signup" ? "Confirm your new account" : m.kind === "recovery" ? "Choose a new password" : "Your sign-in code"));
      var row = el("div", "row");
      if (m.code) {
        card.appendChild(el("div", "code", m.code));
        var copy = el("button", null, "Copy code");
        copy.type = "button";
        copy.onclick = function () { if (navigator.clipboard) navigator.clipboard.writeText(m.code); copy.textContent = "Copied"; setTimeout(function () { copy.textContent = "Copy code"; }, 1500); };
        row.appendChild(copy);
      }
      var label = m.kind === "signup" ? "Open the confirmation link" : m.kind === "recovery" ? "Open the new password link" : "Open the sign-in link";
      if (m.link && /^https?:\\/\\//.test(m.link)) { var a = el("a", "btn", label); a.href = m.link; row.appendChild(a); }
      if (m.at) row.appendChild(el("span", "when", new Date(m.at).toLocaleTimeString()));
      card.appendChild(row);
      list.appendChild(card);
    });
  }
  function tick() { fetch("/inbox.json", { cache: "no-store" }).then(function (r) { return r.json(); }).then(render).catch(function () {}); }
  tick(); setInterval(tick, 1500);
})();
</script></body></html>`;

  // the simulated Google account chooser: one address to sign in with (any address works), or cancel
  const CHOOSER_HTML = (flow) => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Simulated Google sign-in</title><style>
  body{margin:0;font:16px/1.5 system-ui,-apple-system,"Segoe UI",sans-serif;background:#f4f5f7;color:#1f1f1f}
  main{max-width:420px;margin:48px auto;padding:28px 24px;background:#fff;border:1px solid #dadce0;border-radius:8px}
  h1{font-size:1.35rem;margin:0 0 4px}.note{margin:0 0 20px;color:#5f6368;font-size:.9rem}
  label{display:block;font-size:.85rem;color:#5f6368;margin-bottom:6px}
  input{width:100%;box-sizing:border-box;font:inherit;padding:12px;border:1px solid #dadce0;border-radius:6px;margin-bottom:16px}
  .row{display:flex;flex-direction:row-reverse;gap:10px;justify-content:flex-start}
  button{font:600 .95rem/1 inherit;padding:12px 18px;border-radius:6px;border:1px solid #dadce0;background:#fff;cursor:pointer}
  button.go{background:#1a73e8;border-color:#1a73e8;color:#fff}
</style></head><body><main>
<h1>Simulated Google sign-in</h1>
<p class="note">Local test mode: this page stands in for Google's account chooser. No Google account is used and nothing leaves this machine.</p>
<form method="get" action="/auth/v1/fake-google/choose">
  <input type="hidden" name="flow" value="${flow}">
  <label for="email">Google account</label>
  <input id="email" name="email" type="email" value="google.test@example.com" autocomplete="off">
  <div class="row"><button class="go" type="submit">Continue</button><button type="submit" name="cancel" value="1">Cancel</button></div>
</form></main></body></html>`;

  // ---------------------------------------------------------------- server
  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, "http://fake.invalid");
      if (url.pathname === "/__test/ping") return send(res, 200, { ok: true });
      if (req.method === "GET" && (url.pathname === "/inbox" || url.pathname === "/")) { res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" }); return res.end(INBOX_HTML); }
      if (req.method === "GET" && url.pathname === "/inbox.json") return send(res, 200, inboxItems(), { "cache-control": "no-store" });
      const text = req.method === "GET" || req.method === "HEAD" || req.method === "DELETE" ? "" : await readBody(req);
      const body = parseJson(text);
      if (body === null) return pgrstErr(res, 400, "PGRST102", "Empty or invalid json");
      if (url.pathname.startsWith("/auth/v1/")) return await auth(req, res, url, body);
      if (url.pathname.startsWith("/rest/v1/")) return await rest(req, res, url, body);
      return send(res, 404, { message: "not found" });
    } catch (e) {
      return send(res, 500, { message: String(e && e.message) });
    }
  });
  await new Promise((resolve) => server.listen(port, "127.0.0.1", resolve));
  const url = `http://127.0.0.1:${server.address().port}`;

  return {
    url, db, anonKey, jwtSecret, requests,
    /** The most recent e-mail "sent" to an address (of one kind: "otp", "signup", "recovery", when given): { kind, type, code, tokenHash } or null. */
    mail: (email, kind = null) => [...outbox].reverse().find((m) => m.email === String(email).toLowerCase() && (!kind || (m.kind || "otp") === kind)) || null,
    get outbox() { return outbox; },
    clearOutbox() { outbox = []; },
    /** Make the last code for an address already expired (to test the expired state). */
    expireMail(email, kind = null) { const m = mails.get(kind && kind !== "otp" ? `${kind}:${String(email).toLowerCase()}` : String(email).toLowerCase()); if (m) m.expiresAt = now() - 1; },
    /** Whether an account's address is still waiting for its confirmation link. */
    isUnconfirmed: async (email) => { const u = await findUser(String(email).toLowerCase()); return !!(u && unconfirmed.has(u.id)); },
    /** End every session of every person (what revoking sessions on the server looks like). */
    revokeAllSessions() { sessions.clear(); refreshes.clear(); },
    /** Make the next `times` matching database requests fail with `status` (an interrupted save, a database that is down). */
    fail({ method, table = null, status = 500, times = 1 }) { faults.push({ method, table, status, times }); },
    async close() { await new Promise((r) => server.close(r)); await db.close(); },
  };
}
