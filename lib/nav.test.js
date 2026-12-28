// lib/nav.test.js: the header of every public page reaches everything VoltMira offers (Batch 14, 2026-12-07). Each page, in each language,
// carries the same three menus (app/_landing/partial-nav.html): every page of the site table in that language (the site map for people
// among them), the installer's sign-in and demo, and every entry has its translated name and description (no English left in the ro and ru headers).
import { test } from "node:test";
import assert from "node:assert/strict";
import { renderLanding } from "./landing.js";
import { renderSitePage, SITE_PAGE_NAMES } from "./sitePages.js";
import { renderVerify } from "./toolPage.js";
import { SITE_PATHS, SITE_LANGS } from "./sitePaths.js";

const pages = () => [
  ...SITE_LANGS.map((l) => ["home", l, renderLanding(l)]),
  ...SITE_LANGS.map((l) => ["verify", l, renderVerify(l)]),
  ...SITE_PAGE_NAMES.flatMap((n) => SITE_LANGS.map((l) => [n, l, renderSitePage(n, l)])),
];
const headerOf = (html) => {
  const m = /<header class="nav(?: has-me)?" id="siteNav">([\s\S]*?)<\/header>/.exec(html);
  return m ? m[1] : "";
};
const hrefs = (html) => [...html.matchAll(/<a\b[^>]*\shref="([^"]+)"/g)].map((m) => m[1].replace(/&amp;/g, "&"));

test("every public page's header links to every page of the site in its language, the installer's sign-in and the demo", () => {
  for (const [name, lang, html] of pages()) {
    const nav = headerOf(html);
    assert.ok(nav, `${name}:${lang}: the shared header is there`);
    const links = hrefs(nav);
    for (const [key, byLang] of Object.entries(SITE_PATHS)) {
      // the homepage is the logo; its Studio section has its own entry
      assert.ok(links.includes(byLang[lang]) || (key === "home" && links.includes(byLang[lang] + "#studio")), `${name}:${lang}: the header reaches ${key} (${byLang[lang]})`);
    }
    // the homepage opens /login in the language being read (/login?lang=ro)
    for (const app of ["/login", "/demo"]) assert.ok(links.some((h) => h === app || h.startsWith(app + "?")), `${name}:${lang}: the header reaches ${app}`);
    assert.equal((nav.match(/class="nv-btn"/g) || []).length, 3, `${name}:${lang}: three menus`);
    assert.ok(!/__P_|__CUR_|data-i18n="nv_[a-z_]+"><\/|__SELF_/.test(nav), `${name}:${lang}: nothing left to fill in`);
  }
});

test("the header names the page the visitor is on, and only that one", () => {
  for (const [name, lang, html] of pages()) {
    const cur = [...headerOf(html).matchAll(/<a\b[^>]*aria-current="page"[^>]*>/g)].map((m) => /href="([^"]+)"/.exec(m[0])[1]);
    if (name === "home") assert.deepEqual(cur, [], `${lang}: the homepage is the logo, no menu entry is current`);
    else assert.deepEqual(cur, [SITE_PATHS[name][lang]], `${name}:${lang}: exactly its own entry is current`);
  }
});

test("the ro and ru headers are translated: no entry keeps its English name or description", () => {
  const english = /Find the right system|Check an offer you received|For installers|Sign in to Studio|Try the demo|Solar in numbers|How we check|About us|Site map|Every page, in three languages/;
  for (const lang of ["ro", "ru"]) {
    for (const [name, l, html] of pages()) {
      if (l !== lang) continue;
      assert.ok(!english.test(headerOf(html)), `${name}:${lang}: an English menu line is left in the header`);
    }
  }
});

// "My account" (2026-12-08): where My VoltMira is on, the header asks which sign-in, VoltMira Studio (/login) or My VoltMira (/my/login),
// on a computer as a menu like the three and on a phone as an open group in the sheet. Since 2026-12-21 (the user: "add back the My Voltmira
// please and the user login for it") both show whether or not accounts are switched on; /my/login says plainly when they are not
test("My account asks which sign-in: VoltMira Studio or My VoltMira", () => {
  const ON = { CONSUMER_SUPABASE_URL: "https://abcdefghij0123456789.supabase.co", CONSUMER_SUPABASE_ANON_KEY: "k", NODE_ENV: "test" };
  for (const lang of SITE_LANGS) {
    for (const [name, html] of [["home", renderLanding(lang, undefined, ON)], ["faq", renderSitePage("faq", lang, ON)]]) {
      const nav = headerOf(html);
      const menu = /<div class="nv-group nv-acct">([\s\S]*?)<\/div>/.exec(nav);
      assert.ok(menu, `${name}:${lang}: the account menu is there`);
      assert.match(menu[1], /<button type="button" class="nv-btn nv-acct-btn" aria-expanded="false" aria-controls="nvAcct">/);
      // the homepage opens /login in the language being read (/login?lang=ro)
      const bare = (h) => h.replace(/\?lang=[a-z]{2}$/, "");
      assert.deepEqual(hrefs(menu[1]).map(bare), ["/login", "/my/login"], `${name}:${lang}: Studio first, then My VoltMira`);
      const phone = /<div class="nv-group only-m nv-acct-m">([\s\S]*?)<\/div>/.exec(nav);
      assert.ok(phone, `${name}:${lang}: the same two in the phone's sheet`);
      assert.deepEqual(hrefs(phone[1]).map(bare), ["/login", "/my/login"]);
      if (lang !== "en") assert.ok(!/Sign in as an installer|Sign in for your home/.test(nav), `${name}:${lang}: translated`);
      // and My VoltMira straight in the top bar at every width (2026-12-20; on a computer it takes the place of the account menu, by CSS), with its name read out even where only the person shows;
      // since 2026-12-23 every sign-in link opens in the language being read (lib/landing.js signInLang)
      assert.match(html, /<header class="nav has-me" id="siteNav">/, `${name}:${lang}: the top bar knows the button is there`);
      const me = new RegExp(`<a class="nv-me" href="/my/login\\?lang=${lang}">([\\s\\S]*?)</a>`).exec(nav);
      assert.ok(me, `${name}:${lang}: My VoltMira in the top bar, in this language`);
      assert.match(me[1], /<span class="nv-me-t" data-i18n="nv_acc_my_t">My VoltMira<\/span>/);
      assert.deepEqual([...new Set(hrefs(nav).filter((h) => /^\/(my\/)?login\b/.test(h)).map((h) => /[?&]lang=([a-z]{2})/.exec(h)?.[1]))], [lang], `${name}:${lang}: every sign-in opens in this language`);
    }
    const off = renderLanding(lang, undefined, {});
    assert.match(off, /<header class="nav has-me" id="siteNav">/, `${lang}: the My VoltMira button where accounts are off too`);
    assert.match(headerOf(off), new RegExp(`<a class="nv-me" href="/my/login\\?lang=${lang}">`), `${lang}: the sign-in is one click away`);
    assert.match(headerOf(off), /<div class="nv-group nv-acct">/, `${lang}: and "My account" still asks which sign-in`);
  }
});
