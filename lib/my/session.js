// lib/my/session.js: opening the signed-in person's session from a request.
//
// getUser() asks Supabase Auth to validate the token; it is the only thing here that decides who someone is. The cookie's own contents are
// never trusted on their own: a forged or expired token yields no user, and the database would refuse it anyway.
import { createSessionClient } from "./client.js";
import { parseCookies } from "./cookies.js";

/**
 * A client for whoever the request's cookies belong to, and the list of cookies the session library wants written back (a refreshed or ended
 * session). The caller puts `pending` on the response.
 * @returns {{ client: object, pending: {name:string,value:string,options:object}[], jar: {name:string,value:string}[] }}
 */
export function openSession(req, { env = process.env, create } = {}) {
  const jar = parseCookies(req.headers.get("cookie"));
  const pending = [];
  const client = createSessionClient({ env, create, getAll: () => jar.map((c) => ({ ...c })), setAll: (list) => { for (const c of list) pending.push(c); } });
  return { client, pending, jar };
}

/** The validated user of a client, or null. Never throws. */
export async function whoAmI(client) {
  try {
    const { data, error } = await client.auth.getUser();
    return error || !data || !data.user ? null : data.user;
  } catch {
    return null;
  }
}
