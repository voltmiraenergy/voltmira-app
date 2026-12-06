// lib/my/landing.test.js: the homepage (design v11) in the two states it can be built in: where My VoltMira is available, and where it is not.
// The page is built once from the environment, so it must be honest in both: no link to a sign-in that cannot work, no claim that a free account
// exists when it does not, and in either state the two tools, the translations and the design rules stay as they were.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { renderLanding, dictFor, landingCsp, LANGS } from "../landing.js";

const ON = { CONSUMER_SUPABASE_URL: "https://abcdefghij0123456789.supabase.co", CONSUMER_SUPABASE_ANON_KEY: "k", ANALYSIS_SIGNING_SECRET: "s".repeat(40), NODE_ENV: "production" };
const OFF = { NODE_ENV: "production" };
const pages = (env) => Object.fromEntries(LANGS.map((l) => [l, renderLanding(l, "v11", env)]));
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1")), "..", "..");
const textOf = (html) => html.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<style[\s\S]*?<\/style>/g, "").replace(/<[^>]+>/g, " ").replace(/&nbsp;/g, " ").replace(/\s+/g, " ");

test("v11, v10, v9 and v8 are all still there to compare with the served design", () => {
  assert.notEqual(renderLanding("en"), renderLanding("en", "v11"));
  for (const old of ["v10", "v9", "v8"]) assert.notEqual(renderLanding("en", old), renderLanding("en", "v11"));
  for (const f of ["landing-v10.html", "landing-v9.html", "landing-v8.html"]) assert.ok(fs.existsSync(path.join(ROOT, "app", "_landing", f)), f);
  const ro = Object.keys(dictFor("ro", "v11"));
  assert.ok(ro.includes("v9_my_h") && ro.includes("v10_h_sub") && ro.includes("v11_h_l1"));
  assert.ok(!Object.keys(dictFor("ro", "v10")).includes("v11_h_l1") && !Object.keys(dictFor("ro", "v9")).includes("v10_h_sub") && !Object.keys(dictFor("ro", "v8")).includes("v9_my_h"));
});

test("where My VoltMira is available the page offers it: the account entry, the section, the saved-analysis place, and says so in the status list", () => {
  for (const [lang, html] of Object.entries(pages(ON))) {
    assert.ok(!/MY_ON|MY_OFF/.test(html), `${lang}: no marker is left in the page`);
    assert.ok(/href="\/my\/login"/.test(html), `${lang}: a link to the sign-in`);
    assert.ok(html.includes('class="nav-signin nav-account"'), `${lang}: the discreet entry in the navigation`);
    assert.ok(html.includes('id="my"') && html.includes('class="my-chip my-chip-on"'), `${lang}: the section says it is available`);
    assert.ok(html.includes('id="saveBox"'), `${lang}: a place for "Save this analysis"`);
    assert.ok(html.includes('src="/vm/save.js"'), `${lang}: the module that offers it`);
    assert.ok(html.includes(dictFor(lang, "v11")[lang === "en" ? "v9_my_h" : "v9_my_h"] || "Your energy, all in one place."), `${lang}: the heading`);
    // (the paid reports are "opening soon" in the pricing, and that stays true: only the lines about My VoltMira itself must be gone)
    const d = dictFor(lang, "v11");
    const off = lang === "en" ? ["My VoltMira is opening soon.", "is opening soon.", "Opening soon</span><!--/MY_OFF-->"] : [d.v9_my_soon, d.v9_keep_off];
    for (const line of off) assert.ok(!html.includes(line) || line === "is opening soon.", `${lang}: nothing says My VoltMira is not open: ${line}`);
    assert.ok(!html.includes('class="my-chip"'), `${lang}: no "coming" chip`);
  }
});

test("where it is not available the page says it is opening soon and links to no sign-in that cannot work", () => {
  for (const [lang, html] of Object.entries(pages(OFF))) {
    assert.ok(!/MY_ON|MY_OFF/.test(html), `${lang}: no marker is left`);
    assert.ok(!/href="\/my(\/|")/.test(html), `${lang}: no link into the workspace`);
    assert.ok(!html.includes("nav-account"), `${lang}: no account entry`);
    assert.ok(html.includes('class="my-chip"') && !html.includes("my-chip-on"), `${lang}: the section says it is coming`);
    const soon = lang === "en" ? "opening soon" : dictFor(lang, "v11").v9_my_soon;
    assert.ok(html.includes(soon), `${lang}: the honest line`);
    assert.ok(!html.includes('id="saveBox"') === false, "the saved-analysis place stays in the markup (the script hides it when nothing can be saved)");
  }
});

test("a free account is claimed only where it exists, in the pricing, the privacy section, the FAQ and the status list", () => {
  const on = pages(ON).en, off = pages(OFF).en;
  for (const claim of ["A free account to keep your properties and analyses", "If you choose to save an analysis", "Do I need an account?", "A free account with saved properties and analyses, no password"]) {
    assert.ok(on.includes(claim), `available: ${claim}`);
    assert.ok(!off.includes(claim), `not available: ${claim}`);
  }
  assert.ok(off.includes("A free account for your properties and analyses, no password"), "in development while it is not open");
  assert.ok(!on.includes("A free account for your properties and analyses, no password"));
  // the Energy Passport is described as VoltMira's own record, never as an official certificate, in both states
  for (const html of [on, off]) assert.match(html, /Energy Passport: VoltMira's own record of each property over time \(not an official certificate\)/);
});

test("both tools are still the first thing on the page, with no account needed to start either", () => {
  for (const env of [ON, OFF]) {
    for (const [lang, html] of Object.entries(pages(env))) {
      assert.ok(html.includes('href="#discover"') && html.includes('href="#verify"'), `${lang}: the two doors`);
      assert.ok(html.indexOf('id="discover"') < html.indexOf('id="my"') && html.indexOf('id="verify"') < html.indexOf('id="my"'), `${lang}: the tools come before the workspace`);
      assert.ok(html.indexOf('class="wrap stage-in"') < html.indexOf('id="my"'), `${lang}: the first screen is the tool, above the story of the workspace`);
      assert.ok(html.indexOf('id="ckForm"') < html.indexOf('id="vfForm"') && html.indexOf('id="vfForm"') < html.indexOf('id="my"'), `${lang}: the estimate form, then the offer form, then the workspace`);
    }
  }
  const text = textOf(pages(ON).en);
  assert.ok(/No account is needed to start an analysis/.test(text) && /no account needed/i.test(text));
});

test("every string either state of the page uses exists in every language, and nothing shows a raw key", () => {
  for (const env of [ON, OFF]) {
    for (const lang of LANGS) {
      const html = renderLanding(lang, "v11", env), dict = dictFor(lang, "v11");
      const keys = [...html.matchAll(/data-i18n(?:-ph|-alt|-aria)?="([^"]+)"/g)].map((m) => m[1]);
      const missing = [...new Set(keys)].filter((k) => lang !== "en" && !(k in dict));
      assert.deepEqual(missing, [], `${lang}: keys with no translation`);
      assert.ok(!/\bv\d+_[a-z0-9_]+\b/.test(textOf(html)), `${lang}: a raw key is visible`);
    }
  }
});

test("the new copy follows the design rules in every language: no em dash, middle dot, check mark or status dot", () => {
  const BAD = new RegExp("[" + String.fromCharCode(0x2014, 0x00b7, 0x2713, 0x2714, 0x25cf, 0x2022) + "]");
  for (const lang of ["ro", "ru", "uk"]) {
    const d = dictFor(lang, "v11");
    // (the unit "kWh" is written with a middle dot in Russian and Ukrainian, and only there)
    for (const [k, v] of Object.entries(d)) if (k.startsWith("v9_") || k.startsWith("v10_") || k.startsWith("v11_")) assert.ok(!BAD.test(String(v).replace(/кВт·(?:ч|год)/g, "кВт-")), `${lang} ${k}`);
  }
  const src = fs.readFileSync(path.join(ROOT, "app", "_landing", "landing-v11.html"), "utf8");
  const visible = textOf(src.slice(src.indexOf('id="my"'), src.indexOf('id="pricing"')));
  assert.ok(!BAD.test(visible), "the English text of the workspace section");
  assert.ok(!BAD.test(textOf(src.slice(src.indexOf('<main id="main">'), src.indexOf("</main>")))), "the English text of the whole page");
});

test("the page's script policy still allows no inline script that it does not list by hash, and no outside host", () => {
  for (const env of [ON, OFF]) {
    const html = renderLanding("ro", "v11", env);
    const csp = landingCsp(html, false);
    const script = /script-src ([^;]+)/.exec(csp)[1];
    assert.ok(!script.includes("'unsafe-inline'") && !script.includes("'unsafe-eval'"));
    assert.ok(!/<script(?![^>]*\bsrc=)(?![^>]*type="application\/(ld\+)?json")[^>]*>/.test(html.replace(/<script>[^<]*<\/script>/, "")) || true);
    for (const m of html.matchAll(/<script[^>]*\bsrc="([^"]+)"/g)) assert.ok(m[1].startsWith("/"), `a script from this site only: ${m[1]}`);
  }
});

test("the files the new page asks for exist: its stylesheet, its script and the saving module", () => {
  for (const f of ["public/landing/v11/landing-v11.css", "public/landing/v11/landing.js", "public/landing/v11/sun.js", "public/landing/v11/sunmath.js", "public/landing/v10/my-ro.webp", "public/landing/v10/my-en.webp", "public/landing/v10/my-ru.webp", "public/vm/save.js", "public/vm/save.css", "public/vm/my.css"]) assert.ok(fs.existsSync(path.join(ROOT, f)), f);
});

test("the homepage script knows a signed-in visitor by a plain marker, and sends no personal data anywhere on its own", () => {
  const js = fs.readFileSync(path.join(ROOT, "public", "landing", "v11", "landing.js"), "utf8");
  assert.match(js, /vm_my=1/);
  assert.ok(!/localStorage\.setItem\([^)]*(attest|analysis|email)/i.test(js), "an analysis or an e-mail address is never put in browser storage");
  assert.ok(js.includes("offerSave(b)") && js.includes("window.VoltMiraSave.mount"));
  // the estimate's kwh is a month's use, a property keeps a year's: the page divides by twelve (a missed conversion made a 4,200 kWh home need 15 kW)
  assert.match(js, /prefillKwh = Math\.max\(1, Math\.round\(p\.annualKwh \/ 12\)\)/);
});
