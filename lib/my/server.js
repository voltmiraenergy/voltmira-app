// lib/my/server.js: the glue between Next's request world (cookies, headers, redirects) and the testable modules. The only file in lib/my that
// imports next/*; it holds no logic that is not just wiring.
//
// myContext() is called by the layout and by the page of the same request and does its work once (React cache): it opens the signed-in person's
// session, asks Supabase Auth who they are, reads their profile, and decides the language. A page that needs a person calls requireMy(), which
// sends a visitor to the sign-in page and never returns; a page that only needs to know calls myContext() and looks at `user`.
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { myStatus } from "./env.js";
import { createSessionClient } from "./client.js";
import { whoAmI } from "./session.js";
import { PATHS } from "./paths.js";
import { pickMyLang, LANG_COOKIE } from "./lang.js";
import * as repo from "./repo.js";

export const myContext = cache(async () => {
  const [store, h] = await Promise.all([cookies(), headers()]);
  const cookieLang = (store.get(LANG_COOKIE) || {}).value;
  const base = { lang: pickMyLang({ cookie: cookieLang, acceptLanguage: h.get("accept-language") }) };
  const status = myStatus();
  if (!status.available) return { ...base, available: false, reason: status.reason, user: null, db: null };
  try {
    const db = createSessionClient({
      getAll: () => store.getAll().map((c) => ({ name: c.name, value: c.value })),
      // a page may not set cookies; the proxy already renewed the session for this request, so a failed write here costs nothing
      setAll: (list) => { try { for (const c of list) store.set(c.name, c.value, c.options); } catch { /* pages cannot set cookies */ } },
    });
    const user = await whoAmI(db);
    if (!user) return { ...base, available: true, user: null, db: null };
    const got = await repo.getProfile(db);
    let profile = got.ok ? got.profile : null;
    if (got.ok && !profile) {   // signed in before a profile existed, or its creation failed at sign-in
      const lang = pickMyLang({ cookie: cookieLang, acceptLanguage: h.get("accept-language") });
      await repo.ensureProfile(db, user.id, lang);
      profile = { id: user.id, lang };
    }
    return { available: true, user, db, profile, lang: pickMyLang({ profile: profile && profile.lang, cookie: cookieLang, acceptLanguage: h.get("accept-language") }) };
  } catch {
    return { ...base, available: false, reason: "error", user: null, db: null };
  }
});

/** The signed-in person's context, or a redirect to the sign-in page. */
export async function requireMy(next = null) {
  const ctx = await myContext();
  if (!ctx.user) redirect(next && next !== PATHS.home ? `${PATHS.login}?next=${encodeURIComponent(next)}` : PATHS.login);
  return ctx;
}
