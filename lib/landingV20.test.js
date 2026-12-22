// Homepage v20 (2026-12-22): the two-door page. VoltMira Studio (Discover, Verify) and My VoltMira right under the hero, then why VoltMira
// exists, Discover, Verify, how it works, the data it is built on and a last call. These tests keep it whole: every language renders with no
// placeholder left, every link goes to a page that exists, My VoltMira is only offered where it can work, and the copy keeps the house rules.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { renderLanding, landingCsp, DEFAULT_DESIGN, LANGS } from "./landing.js";
import { SITE_LANGS, SITE_PATHS } from "./sitePaths.js";
import { I18N_V20 } from "../app/_landing/i18n-v20.mjs";

const ROOT = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const read = (p) => fs.readFileSync(ROOT + p, "utf8");
const ON = { CONSUMER_SUPABASE_URL: "https://abcdefghij0123456789.supabase.co", CONSUMER_SUPABASE_ANON_KEY: "k", ANALYSIS_SIGNING_SECRET: "s".repeat(40), NODE_ENV: "test" };
const OFF = { NODE_ENV: "test" };
const markup = () => read("app/_landing/landing-v20.html");

test("v20 is the homepage, and renders in every language with nothing left unfilled", () => {
  assert.equal(DEFAULT_DESIGN, "v20");
  for (const l of LANGS) {
    for (const env of [ON, OFF]) {
      const html = renderLanding(l, "v20", env);
      assert.deepEqual(html.match(/__[A-Za-z_]+__|<!--INCLUDE:[^>]*-->|<!--\/?MY_O(N|FF)-->|\{\{\w+\}\}/g) || [], [], `${l}: no placeholder`);
      assert.match(html, new RegExp(`<html[^>]*lang="${l}"`), `${l}: document language`);
      assert.ok(landingCsp(html, false).includes("script-src 'self'"), `${l}: policy`);
    }
  }
});

test("the two doors sit right under the hero: My VoltMira for homeowners, VoltMira Studio for engineers, each to its real pages", () => {
  for (const l of SITE_LANGS) {
    const html = renderLanding(l, "v20", ON);
    const hero = html.indexOf('<section class="hero"'), doors = html.indexOf('<section class="doors" id="doors"');
    assert.ok(hero > 0 && doors > hero, `${l}: the doors come straight after the hero`);
    assert.equal((html.slice(hero + 1, doors).match(/<section\b/g) || []).length, 0, `${l}: nothing between them`);
    const my = (/<article class="door door-my[\s\S]*?<\/article>/.exec(html) || [""])[0];
    const st = (/<article class="door door-st[\s\S]*?<\/article>/.exec(html) || [""])[0];
    assert.ok(my.includes(`href="${SITE_PATHS.discover[l]}"`), `${l}: the homeowners' door opens Discover`);
    assert.ok(my.includes(`href="${SITE_PATHS.verify[l]}"`), `${l}: the homeowners' door opens Verify`);
    assert.ok(my.indexOf("My VoltMira") > 0 && st.indexOf("VoltMira Studio") > 0, `${l}: each door carries its product's name`);
    assert.ok(/href="\/login(\?lang=[a-z]+)?"/.test(st) && /href="\/login\?(lang=[a-z]+&)?mode=signup"/.test(st), `${l}: Studio's door leads to the engineers' sign-in and new account`);
    assert.ok(!st.includes(SITE_PATHS.discover[l] + '"') , `${l}: Studio is not the homeowners' tools`);
    const sx = (/<section class="sx" id="studio"[\s\S]*?<\/section>/.exec(html) || [""])[0];
    assert.match(sx, /\/landing\/v17\/studio-(en|ro|ru)-1400\.webp/, `${l}: the Studio section shows the dashboard`);
    assert.ok(sx.includes('<form class="acc-f" id="accForm" action="/login"') && sx.includes('id="accTup"') && sx.includes('href="/demo"'), `${l}: the Studio section's card leads to the sign-in or a new account, and to the demo`);
    assert.ok(html.includes('<!--SAMPLE_LABEL-->') === false && html.includes('class="lb'), `${l}: Verify's section shows the engine's real label`);
    assert.doesNotMatch(html, /class="hero-foot/, `${l}: no facts under the first screen (removed on the user's wish)`);
    assert.ok(html.includes('href="/my/login"'), `${l}: My VoltMira opens its sign-in where it works`);
    for (const k of ["ro", "en", "ru"]) assert.ok(html.includes(`href="${SITE_PATHS.home[k]}" hreflang="${k}"`), `${l}: language link to ${k}`);
  }
});

test("where My VoltMira cannot work, the doors say it opens soon, and the header's account menu still leads to a sign-in that says so", () => {
  for (const l of SITE_LANGS) {
    const html = renderLanding(l, "v20", OFF);
    assert.ok(html.includes('class="soon"'), `${l}: an honest "soon" on the door`);
    // the header keeps both sign-ins on every page (the user, 2026-12-21: My VoltMira and its login always in the header); /my/login
    // itself says accounts are not open and offers the tools that need none (app/my/login/page.jsx, lib/my/copy.js login_unavailable_*)
    const menu = (/<ul class="acct-menu" id="nvAcct">([\s\S]*?)<\/ul>/.exec(html) || [])[1] || "";
    assert.ok(menu.includes('class="nav-account" href="/my/login"'), `${l}: My VoltMira in the account menu`);
    assert.match(menu, /href="\/login(\?lang=[a-z]+)?"/, `${l}: the installers' sign-in in the account menu`);
    const doors = (/<section[^>]*id="doors"[\s\S]*?<\/section>/.exec(html) || [""])[0];
    assert.ok(!doors.includes('href="/my/login"'), `${l}: the My VoltMira door offers no sign-in that cannot work`);
  }
  assert.match(read("lib/my/copy.js"), /login_unavailable_h: \["My VoltMira se deschide în curând"/);
});

test("every key of the markup has a Romanian and a Russian line, and the copy keeps the house rules", () => {
  const keys = new Set([...markup().matchAll(/data-i18n(?:-alt|-aria)?="(\w+)"/g)].map((m) => m[1]));
  for (const l of ["ro", "ru"]) {
    for (const k of keys) assert.ok(I18N_V20[l][k], `${l}: ${k}`);
    for (const [k, v] of Object.entries(I18N_V20[l])) {
      assert.ok(!/[\u2014\u2013]/.test(v), `${l}: ${k} has no long dash`);
      assert.ok(!v.includes("\u00b7") || v.includes("кВт·ч"), `${l}: ${k} has no middle dot`);
    }
  }
  for (const l of ["ro", "en", "ru"]) for (const k of ["meta_title", "meta_desc", "og_title"]) assert.ok(I18N_V20[l][k], `${l}: ${k}`);
});

test("every file the page asks for is on disk, and nothing loads from another site", () => {
  const html = renderLanding("ro", "v20", ON);
  for (const m of html.matchAll(/(?:src|href)="(\/landing\/[^"\s?]+)/g)) assert.ok(fs.existsSync(ROOT + "public" + m[1]), m[1]);
  for (const m of html.matchAll(/(\/landing\/[^\s,"]+\.webp)\s+\d+w/g)) assert.ok(fs.existsSync(ROOT + "public" + m[1]), m[1]);
  for (const f of ["fonts/inter-latin", "fonts/inter-tight-latin", "fonts/jetbrains-mono-latin", "fonts/jetbrains-mono-cyrillic"]) assert.ok(fs.existsSync(`${ROOT}public/landing/v8/${f}.woff2`), f);
  assert.deepEqual(html.match(/<(?:script|link|img)[^>]+(?:src|href)="https?:\/\/(?!voltmira\.com)[^"]+"/g) || [], [], "no outside resource");
});

test("the footer reaches every page of the site in its language, the installer's sign-in and the demo", () => {
  for (const l of SITE_LANGS) {
    const html = renderLanding(l, "v20", ON);
    const foot = /<footer class="foot">([\s\S]*?)<\/footer>/.exec(html)?.[1] || "";
    const links = [...foot.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
    for (const [key, byLang] of Object.entries(SITE_PATHS)) assert.ok(links.includes(byLang[l]), `${l}: the footer reaches ${key}`);
    for (const app of ["/login", "/demo", "/privacy", "/terms", "/credits"]) assert.ok(links.some((h) => h === app || h.startsWith(app + "?")), `${l}: the footer reaches ${app}`);
  }
});
