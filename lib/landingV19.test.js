// The v19 homepage (2026-12-21): the two doors the user picked ("I want panels", "I got an offer") built out as a whole page.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { renderLanding, dictFor, DEFAULT_DESIGN } from "./landing.js";
import { SITE_LANGS, SITE_PATHS } from "./sitePaths.js";

const ROOT = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const read = (p) => fs.readFileSync(ROOT + p, "utf8");
const OFF = {}; // an environment with no My VoltMira configured

function section(html, id) {
  const i = html.indexOf(`id="${id}"`);
  if (i < 0) return "";
  const start = html.lastIndexOf("<section", i);
  let depth = 0;
  const re = /<section\b|<\/section>/g;
  re.lastIndex = start;
  for (let m; (m = re.exec(html));) { depth += m[0] === "</section>" ? -1 : 1; if (depth === 0) return html.slice(start, re.lastIndex); }
  return "";
}

test("v19 is the homepage", () => {
  assert.equal(DEFAULT_DESIGN, "v19");
  assert.equal(renderLanding("ro"), renderLanding("ro", "v19"));
});

test("the first screen: one headline, a real photograph, and the two doors a homeowner comes through", () => {
  for (const l of SITE_LANGS) {
    const hero = section(renderLanding(l, "v19", OFF), "hero");
    assert.ok(hero, `${l}: the first screen`);
    assert.equal((hero.match(/<h1\b/g) || []).length, 1, `${l}: one headline`);
    assert.match(hero, /\/landing\/v19\/photo\/panels-1920\.webp/, `${l}: the photograph`);
    assert.ok(hero.includes(`<form class="v19-form" id="heroForm" action="${SITE_PATHS.discover[l]}"`), `${l}: the address opens the estimate`);
    assert.match(hero, /id="heroAddr"[^>]*data-addrpick="nomap"/, `${l}: the shared address picker`);
    assert.ok(hero.includes(`href="${SITE_PATHS.verify[l]}"`), `${l}: the second door opens the offer check`);
    assert.ok(hero.includes('href="/my/login"'), `${l}: people who already have panels find My VoltMira`);
    assert.ok(!/\/demo"|\/login\?lang/.test(hero), `${l}: installers are not asked to choose in the first screen`);
    assert.ok(!/<video\b/.test(hero), `${l}: no video`);
  }
  assert.ok(!/video|pause/i.test(read("public/landing/v19/hero.js")), "the first screen's script only handles the address");
});

test("the example is the engine's own: 12 months that add up to the year, and the sample offer's figures", () => {
  const html = read("app/_landing/landing-v19.html");
  const months = [...html.matchAll(/style="--v:(\d+)"/g)].map((m) => +m[1]);
  assert.equal(months.length, 12);
  assert.ok(Math.abs(months.reduce((a, b) => a + b, 0) - 4888) < 5, "the months add up to 4,888 kWh");
  assert.equal(Math.max(...months), 601, "the bars are drawn against the best month");
  for (const v of ["8,300 kWh", "6,746 to 7,919 kWh", "30,000 MDL", "22,900 to 24,900 MDL", "95,000 MDL"]) assert.ok(html.includes(v), v);
});

test("installers have their own band with the demo and the sign-in, and every line is in Romanian and Russian", () => {
  for (const l of SITE_LANGS) {
    const studio = section(renderLanding(l, "v19", OFF), "studio");
    assert.match(studio, /href="\/demo"/, `${l}: the demo`);
    assert.match(studio, /href="\/login\?lang=[a-z]{2}"/, `${l}: the sign-in in the page's language`);
    assert.ok(studio.includes(`studio-${l}-900.webp`), `${l}: the screen in the page's language`);
  }
  const keys = [...new Set([...read("app/_landing/landing-v19.html").matchAll(/data-i18n(?:-ph|-alt|-aria)?="([a-z0-9_]+)"/g)].map((m) => m[1]))];
  for (const l of ["ro", "ru"]) {
    const d = dictFor(l, "v19");
    assert.deepEqual(keys.filter((k) => !(k in d)), [], `${l}: every line is translated`);
  }
});

test("every photograph is on disk and credited", () => {
  const html = read("app/_landing/landing-v19.html");
  for (const m of html.matchAll(/\/landing\/[a-z0-9/-]+\.(?:webp|avif)/g)) assert.ok(fs.existsSync(ROOT + "public" + m[0].replace("__SHOT__", "en")), m[0]);
  const credits = read("app/(legal)/credits/page.jsx");
  for (const name of ["Robert So", "Lena Netkach", "Marianne Rixhon"]) assert.ok(credits.includes(name), `${name} is on the credits page`);
  assert.ok(credits.includes("https://www.pexels.com/photo/a-house-with-solar-panel-on-the-roof-12243093/"));
  assert.ok(credits.includes("https://www.pexels.com/photo/modern-solar-powered-homes-with-red-tile-roofs-38041368/"));
});
