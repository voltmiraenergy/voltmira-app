// The v19 homepage (2026-12-22): the whole page in the look of the My VoltMira sign-in page, served at the preview addresses until the user
// makes it the homepage (PREVIEW_DESIGN in lib/landing.js). Its copy is v17's wherever v17 already said it; the new lines are app/_landing/i18n-v19.mjs.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { renderLanding, dictFor, DEFAULT_DESIGN, PREVIEW_DESIGN } from "./landing.js";
import { PREVIEW_PATHS, SITE_LANGS, SITE_PATHS } from "./sitePaths.js";

const ROOT = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const read = (p) => fs.readFileSync(ROOT + p, "utf8");
const OFF = { NODE_ENV: "production" };      // no consumer project configured: My VoltMira is not offered
const main = (html) => html.slice(html.indexOf('<main id="main">'), html.indexOf("</main>"));

// v20 took the preview addresses on 2026-12-23; v19 keeps rendering by name, on its own preview links, never as the homepage
test("v19 is not the homepage; rendered, it stays on the preview addresses and points search at the homepage", () => {
  assert.notEqual(PREVIEW_DESIGN, "v19");
  assert.notEqual(DEFAULT_DESIGN, "v19", "the homepage changes only on the user's word");
  for (const l of SITE_LANGS) {
    const html = renderLanding(l, "v19", OFF);
    assert.match(html, new RegExp(`<link rel="canonical" href="https://voltmira.com${SITE_PATHS.home[l] === "/" ? "/" : SITE_PATHS.home[l]}"`), `${l}: canonical is the homepage`);
    for (const k of SITE_LANGS) assert.ok(html.includes(`data-path="${PREVIEW_PATHS[k]}"`), `${l}: the language menu offers ${PREVIEW_PATHS[k]}`);
    assert.ok(html.includes(`class="logo" href="${PREVIEW_PATHS[l]}"`), `${l}: the logo stays on the preview`);
    assert.ok(!/__[A-Z_]+__/.test(html), `${l}: no unfilled placeholder`);
  }
});

test("every line of v19 exists in Romanian and Russian", () => {
  const src = read("app/_landing/landing-v19.html");
  const keys = [...new Set([...src.matchAll(/data-i18n(?:-ph|-alt|-aria)?="([^"]+)"/g)].map((m) => m[1]))];
  assert.ok(keys.length > 40);
  for (const l of ["ro", "ru"]) {
    const d = dictFor(l, "v19");
    assert.deepEqual(keys.filter((k) => !(k in d)), [], `${l}: missing lines`);
  }
});

test("the anchors the menu links to are on the page, and the Studio rule is written on it", () => {
  const words = { ro: /VoltMira Studio nu schimbă niciodată/, en: /VoltMira Studio never changes a homeowner's check/, ru: /VoltMira Studio никогда не меняет/ };
  for (const l of SITE_LANGS) {
    const html = renderLanding(l, "v19", OFF);
    for (const id of ["studio", "pricing", "answers", "main"]) assert.ok(html.includes(`id="${id}"`), `${l}: #${id}`);
    assert.match(html, new RegExp(`class="st19-rule"[^>]*>[^<]*${words[l].source}`), `${l}: the rule`);
    assert.equal((html.match(/<h1\b/g) || []).length, 1, `${l}: one h1`);
  }
});

test("My VoltMira is offered only where accounts work; otherwise the page says it opens soon", () => {
  for (const l of SITE_LANGS) {
    const html = main(renderLanding(l, "v19", OFF));
    assert.ok(!html.includes('href="/my/login"'), `${l}: no account link while accounts are off`);
    assert.match(html, /data-i18n="v19_my_off"|My VoltMira (se deschide|opens|скоро)/, `${l}: says it opens soon`);
  }
});

test("house rules in the copy: no em dash, no middle dot, no check marks, no uppercase labels", () => {
  for (const l of SITE_LANGS) {
    const text = main(renderLanding(l, "v19", OFF)).replace(/<[^>]+>/g, " ");
    assert.ok(!/\u2014/.test(text), `${l}: em dash`);
    assert.ok(!/[\u00B7\u2022]/.test(text), `${l}: middle dot`);
    assert.ok(!/[\u2713\u2714\u2705]/.test(text), `${l}: check mark`);
  }
  const css = read("public/landing/v19/home19.css");
  assert.ok(!/text-transform\s*:\s*uppercase/.test(css), "no uppercase labels");
  assert.ok(!/infinite/.test(css), "nothing blinks or loops");
  assert.match(css, /prefers-reduced-motion:no-preference/, "motion only for visitors who did not ask for less");
});
