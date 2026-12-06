// The preview a chat app shows for an offer link (app/p/[code]/linkPreview.js, opengraph-image.jsx; 2026-12-06). It is copied into the
// chat app's servers, so it carries the installer's name and the system, never the client's name, address, the offer's title or its price.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { previewFacts, previewText, LP_TABLE } from "../app/p/[code]/linkPreview.js";

const ROOT = new URL("..", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1");
const read = (p) => fs.readFileSync(ROOT + p, "utf8");

const offer = (lang, o = {}) => ({
  company: { name: "SolarTech Moldova SRL", shortName: "SolarTech", lang },
  inputs: { kw: 6.2, batt: true, battKwh: 10, title: "Ion Popescu, 6,2 kW", client: "Ion Popescu", address: "str. Florilor 12, Chișinău", price: 4321 },
  quote: { prod0: 7812, cost: 9876, year1: 1234, assumptions: { quoteValidityDays: 30 } },
  sentAt: new Date(Date.now() - 864e5).toISOString(), accepted: false, expired: false, ...o,
});

test("the preview names the installer and the system, in the client's language, and never the client, the title or the price", () => {
  for (const lang of ["ro", "en", "ru"]) {
    const d = offer(lang);
    const t = previewText(d);
    const f = previewFacts(d);
    const all = [t.title, t.description, t.alt, f.co, f.sys, ...f.facts.flatMap((x) => [x.label, x.value])].join(" | ");
    assert.equal(t.lang, lang);
    assert.match(t.title, /SolarTech/, `${lang}: the installer`);
    assert.match(f.sys, lang === "en" ? /6\.2 kWp/ : lang === "ro" ? /6,2 kWp/ : /6,2 кВт/, `${lang}: the system`);
    assert.doesNotMatch(all, /Ion|Popescu|Florilor|Chișinău|4[\s.,]?321|9[\s.,]?876|1[\s.,]?234/, `${lang}: nothing about the client or the money: ${all}`);
    assert.doesNotMatch(all, /free|gratuit|бесплатн/i, `${lang}: no "free"`);
    assert.ok(f.facts.some((x) => /7[\s.,  ]?812/.test(x.value)), `${lang}: the estimated production`);
  }
  assert.equal(previewText(offer("uk")).lang, "en", "a saved Ukrainian reads English (removed 2026-12-06)");
});

test("an offer that cannot be read gets a generic preview in Romanian; a signed one says so, an expired one shows no date", () => {
  for (const d of [null, { missing: true }, {}]) {
    const t = previewText(d);
    assert.equal(t.lang, "ro");
    assert.equal(t.title, "Ofertă solară");
    assert.equal(previewFacts(d), null);
  }
  assert.ok(previewFacts(offer("ro", { accepted: true })).facts.some((x) => x.value === "Oferta este semnată"));
  assert.ok(!previewFacts(offer("ro", { expired: true })).facts.some((x) => x.label === "Valabilă până la"));
  const grid = previewFacts(offer("ro", { inputs: { kw: 10, batt: false } }));
  assert.ok(grid.facts.some((x) => x.value === "Racordat la rețea"), "no battery: the type instead");
});

test("every line is in Romanian, English and Russian, with no em dash, check mark or decorative middle dot", () => {
  for (const [k, row] of Object.entries(LP_TABLE)) {
    for (const l of ["ro", "en", "ru"]) {
      assert.ok(typeof row[l] === "string" && row[l].length > 0, `${k}: ${l}`);
      assert.ok(!/[—–✓✔]/.test(row[l]) && !/·/.test(row[l].replace(/кВт·ч/g, "")), `${k} ${l}`);
    }
    assert.equal(row.uk, undefined, `${k}: no Ukrainian`);
  }
});

test("the offer page sends its own title, description and picture, and the app no longer says \"Free software\" under every link", () => {
  const page = read("app/p/[code]/page.jsx");
  assert.match(page, /previewText\(data\)/);
  assert.match(page, /openGraph: \{/);
  assert.match(page, /card: "summary_large_image"/);
  assert.match(page, /robots: \{ index: false, follow: false, nocache: true \}/, "still never indexed");
  const og = read("app/p/[code]/opengraph-image.jsx");
  assert.match(og, /export const size = \{ width: 1200, height: 630 \}/);
  assert.match(og, /isRateLimited\(`prop:og:/, "the picture is rate limited like the page");
  assert.ok(!/\.insert\(|\.update\(|rpc\(/.test(og), "reading the picture records nothing");
  for (const f of ["InterTight-500.ttf", "InterTight-700.ttf"]) assert.ok(fs.statSync(ROOT + "assets/fonts/og/" + f).size > 40000, f);
  assert.ok(!/Free software/.test(read("app/layout.jsx")) && !/Free software/.test(read("app/manifest.js")));
  assert.match(read("next.config.mjs"), /"\/p\/\*\/opengraph-image\*": \["\.\/assets\/fonts\/og\/\*\*"\]/);
});
