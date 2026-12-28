// Homepage v18 (2026-12-20): two tabs in the first screen beside a real house with panels, where the numbers come from, the example label with
// three steps, why it is free, one band for installers, a few answers and a last word. SHELVED on 2026-12-21 at the user's request (v17 was the
// homepage again, v20 since 2026-12-23); v18 stays on disk and renders by name, and these tests keep it whole should it ever come back.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { renderLanding, dictFor, DEFAULT_DESIGN } from "./landing.js";
import { SITE_LANGS, SITE_PATHS } from "./sitePaths.js";
import { I18N_V18 } from "../app/_landing/i18n-v18.mjs";

const ROOT = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const read = (p) => fs.readFileSync(ROOT + p, "utf8");
const ON = { CONSUMER_SUPABASE_URL: "https://abcdefghij0123456789.supabase.co", CONSUMER_SUPABASE_ANON_KEY: "k", ANALYSIS_SIGNING_SECRET: "s".repeat(40), NODE_ENV: "test" };
const OFF = { NODE_ENV: "test" };

test("v18 is shelved: it is not the homepage, and it still renders by name", () => {
  assert.notEqual(DEFAULT_DESIGN, "v18");
  assert.equal(renderLanding("ro"), renderLanding("ro", DEFAULT_DESIGN));
  assert.ok(renderLanding("ro", "v18").includes('class="x18-hero"'), "v18 renders by name");
});

test("the first screen: the headline, two tabs (an address for the estimate, the offer check), a real house, no video", () => {
  for (const l of SITE_LANGS) {
    const html = renderLanding(l, "v18", OFF);
    const hero = /<section class="x18-hero" id="hero"[\s\S]*?<\/section>/.exec(html)?.[0] || "";
    assert.ok(hero, `${l}: the first screen`);
    assert.match(hero, /<h1 id="h1"/, `${l}: one headline`);
    assert.equal((hero.match(/data-tab="/g) || []).length, 2, `${l}: two tabs`);
    assert.ok(hero.includes(`action="${SITE_PATHS.discover[l]}"`), `${l}: the address opens the estimate`);
    assert.ok(hero.includes(`href="${SITE_PATHS.verify[l]}#quick"`), `${l}: the second tab opens the offer check`);
    assert.ok(hero.includes("/landing/v18/photo/house-1600.webp"), `${l}: the house`);
    assert.ok(!/<video\b/.test(html), `${l}: no video anywhere`);
    assert.ok(hero.includes('href="#studio"'), `${l}: one small way in for installers`);
    for (const f of ["960", "1600", "2400"]) for (const ext of ["avif", "webp"]) assert.ok(fs.existsSync(ROOT + `public/landing/v18/photo/house-${f}.${ext}`), `house-${f}.${ext}`);
  }
});

test("without script both tabs show, each with its heading; the script makes them tabs and keeps them reachable by keyboard", () => {
  const html = read("app/_landing/landing-v18.html");
  assert.match(html, /<div class="x18-tablist" data-tablist hidden>/, "the tab row waits for the script");
  assert.ok(!/class="x18-panel"[^>]*hidden/.test(html), "no panel is hidden in the markup");
  const js = read("public/landing/v18/home18.js");
  for (const k of ['"tablist"', '"tab"', '"tabpanel"', "aria-selected", "ArrowRight", "ArrowLeft", "Home", "End"]) assert.ok(js.includes(k), k);
});

// (the /credits entry left with the design on 2026-12-21: a photo no served page shows is not listed there; it goes back if v18 does)
test("the photograph is credited next to it", () => {
  const html = renderLanding("ro", "v18", OFF);
  assert.match(html, /<figcaption>[\s\S]*?Nickispeaki, CC BY-SA 4\.0[\s\S]*?<\/figcaption>/);
});

test("My VoltMira is on the page where accounts are on, and nothing promises it where they are off", () => {
  for (const l of SITE_LANGS) {
    const on = renderLanding(l, "v18", ON), off = renderLanding(l, "v18", OFF);
    const main = (h) => /<main id="main">[\s\S]*?<\/main>/.exec(h)[0];
    assert.ok(main(on).includes('href="/my/login"'), `${l}: a way into My VoltMira`);
    assert.ok(main(on).includes(">My VoltMira<"), `${l}: by its name`);
    assert.ok(!main(off).includes("/my/login"), `${l}: no sign-in link when accounts are off`);
    assert.ok(!/<!--MY_(ON|OFF)-->/.test(on + off), `${l}: no marker left`);
  }
});

test("the sections are there, once each, with the ids the menu links to", () => {
  for (const l of SITE_LANGS) {
    const html = renderLanding(l, "v18", OFF);
    for (const id of ["hero", "example", "start", "trust", "pricing", "studio", "answers"]) assert.equal((html.match(new RegExp(`id="${id}"`, "g")) || []).length, 1, `${l}: #${id}`);
    assert.equal((html.match(/<section/g) || []).length, 6, `${l}: six sections`);
    assert.ok(html.includes('class="lb'), `${l}: the example label`);
    assert.ok(html.includes(`/landing/v16/sample/sample-${l}.pdf`), `${l}: the full example in this language`);
    assert.ok(html.includes(`href="${SITE_PATHS.methodology[l]}#independence"`), `${l}: how we stay independent`);
    assert.ok(html.includes('href="/demo"') && /href="\/login\?lang=/.test(html), `${l}: the demo and the workspace`);
  }
});

test("every line of v18 is translated in Romanian and Russian, and keeps the house rules", () => {
  const html = read("app/_landing/landing-v18.html");
  const keys = [...new Set([...html.matchAll(/data-i18n(?:-ph|-alt|-aria)?="([^"]+)"/g)].map((m) => m[1]))];
  for (const l of ["ro", "ru"]) {
    const d = dictFor(l, "v18");
    for (const k of keys) assert.ok(d[k], `${l}: ${k}`);
  }
  for (const l of ["ro", "ru"]) assert.deepEqual(Object.keys(I18N_V18[l]).sort(), Object.keys(I18N_V18.ro).sort(), `${l}: the same keys as Romanian`);
  for (const l of ["ro", "ru"]) {
    for (const [k, v] of Object.entries(I18N_V18[l])) {
      assert.ok(!/[—✓✔•]/.test(v) && !/·/.test(v.replace(/кВт·ч/g, "")), `${l}: ${k} keeps the house rules`);
    }
  }
});
