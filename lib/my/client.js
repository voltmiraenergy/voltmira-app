// lib/my/client.js: the two ways My VoltMira talks to the consumer Supabase project, both through lib/consumerDb.js (which refuses the live
// installer project and never falls back to anything).
//
//   createSessionClient   acts AS the signed-in person: their tokens come from, and go back to, their session cookies. Row level security is
//                         what authorizes everything it does. It only ever holds the PUBLIC anon key; no service-role key is read anywhere here.
//   createStatelessClient asks Supabase Auth to e-mail a sign-in code. It keeps no session and writes no cookie.
//
// The browser never gets either: it talks to this application's own routes, and the application talks to Supabase.
import { createServerClient } from "@supabase/ssr";
import { createClient } from "@supabase/supabase-js";
import { consumerUserConfig } from "../consumerDb.js";
import { sessionCookieOptions, hardened, SESSION_COOKIE } from "./cookies.js";

// A session cookie is base64url text (the library's encoding). Anything else in one is not a session; handing it to the library would make
// it throw from a place nothing can catch, so it is simply not passed on.
const SESSION_VALUE = /^[A-Za-z0-9_=-]*$/;
const isSessionCookie = (c) => c.name === SESSION_COOKIE || c.name.startsWith(SESSION_COOKIE + ".");
const wellFormed = (list) => list.filter((c) => !isSessionCookie(c) || SESSION_VALUE.test(String(c.value)));

/**
 * @param {object} o
 * @param {NodeJS.ProcessEnv} [o.env]
 * @param {() => {name:string,value:string}[]} o.getAll   the request's cookies
 * @param {(list:{name:string,value:string,options:object}[]) => void} o.setAll   called when the library refreshes or ends the session
 * @param {Function} [o.create]   for tests
 */
export function createSessionClient({ env = process.env, getAll, setAll, create = createServerClient }) {
  const { url, anonKey } = consumerUserConfig(env);   // throws consumer_db_unavailable when the project is missing or unsafe
  return create(url, anonKey, {
    cookieOptions: sessionCookieOptions(env),
    cookies: { getAll: () => wellFormed(getAll()), setAll: (list) => setAll(list.map(({ name, value, options }) => ({ name, value, options: hardened(options, env) }))) },
  });
}

export function createStatelessClient({ env = process.env, create = createClient } = {}) {
  const { url, anonKey } = consumerUserConfig(env);
  return create(url, anonKey, { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false, flowType: "implicit" } });
}
