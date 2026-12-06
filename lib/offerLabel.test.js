// The offer label (lib/offerLabel.js), its HTML (lib/offerLabelHtml.js), the example on the site's pages (lib/sampleLabel.js) and the words
// for years and days (lib/plural.js). What matters: the number line puts the promise where it really is against the check's range; only the
// concerning side of a range is drawn in the warning colour (a slower payback is cautious, not a warning); every word is the page's own and
// agrees with its number in Romanian and Russian; and nothing from a document can become markup.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { labelOf, labelTree, rangeGeometry } from "./offerLabel.js";
import { treeToHtml } from "./offerLabelHtml.js";
import { sampleLabelHtml } from "./sampleLabel.js";
import { countWord, yearsWord, daysWord } from "./plural.js";
import { wordsFor } from "./verifyWords.js";
import { formats } from "../app/_verify/facts.js";

const plain = (h) => h.replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/\s+/g, " ").trim();
const nodes = (n, out = []) => { if (n && typeof n === "object") { out.push(n); for (const k of n.k || []) nodes(k, out); } return out; };

/** A label's facts with the given promises and ranges (everything else not stated). */
function facts(over = {}) {
  return {
    headline: "hl_clarify", problems: 0, installer: null, currency: "MDL", price: 98500, perKwp: 14924, dcKwp: 6.6, acKw: 6, batteryKwh: null,
    production: { claim: null, lo: null, hi: null, mid: null }, saving: { claim: null, lo: null, hi: null, mid: null },
    payback: { claim: null, lo: null, hi: null, mid: null, open: false, horizon: 25 },
    outage: null, warranty: { panel: null, performance: null, inverter: null, battery: null, work: null },
    advancePct: null, advanceState: null, validityDays: null, validityState: null, scopeGaps: [], scope: null, questions: 3, questionsAll: 9,
    ...over,
  };
}
const draw = (m, lang = "en", o = {}) => { const { n0, n1 } = formats(lang); return labelTree(m, { t: wordsFor(lang), n0, n1, lang, ...o }); };
const toneOf = (tree, rowKey, lang = "en") => {
  const t = wordsFor(lang);
  const range = nodes(tree).find((n) => n.c === "lb-range" && nodes(n).some((x) => x.c === "lb-k" && x.x === t(rowKey)));
  if (!range) return null;
  const claim = nodes(range).find((x) => /\brb-claim\b/.test(x.c || ""));
  const rel = nodes(range).find((x) => /\blb-rel\b/.test(x.c || ""));
  return { claim: claim && claim.c.match(/rb-(in|warn|safe|none)\b/)[1], rel: rel && rel.c.match(/lb-rel-(\w+)/)[1], word: rel && rel.x };
};

test("the number line holds the range, its middle and the promise, and says where the promise sits", () => {
  const g = rangeGeometry({ lo: 7400, hi: 8700, mid: 8000, claim: 9800 });
  for (const v of [g.band.left, g.band.left + g.band.width, g.mid, g.claim, g.lo, g.hi]) assert.ok(v >= 0 && v <= 100, `in the drawing: ${v}`);
  assert.ok(g.lo < g.mid && g.mid < g.hi && g.hi < g.claim, "in order along the line");
  assert.equal(g.relation, "above");
  assert.equal(rangeGeometry({ lo: 7400, hi: 8700, claim: 8000 }).relation, "in");
  assert.equal(rangeGeometry({ lo: 7400, hi: 8700, claim: 6000 }).relation, "below");
  assert.equal(rangeGeometry({ lo: 7400, hi: 8700 }).relation, null, "no promise, no relation");
  assert.equal(rangeGeometry({ claim: 8000 }).relation, null, "no range, no relation");
  assert.equal(rangeGeometry({}), null);
  // a payback whose worst case is beyond the horizon: the band runs open to the right edge
  const open = rangeGeometry({ lo: 6, hi: null, claim: 5, open: true });
  assert.equal(open.band.open, true);
  assert.equal(open.band.left + open.band.width, 100);
  assert.equal(open.relation, "below");
});

test("only the concerning side of a range is a warning: more production or saving than the range, or a payback faster than it", () => {
  const m = facts({
    production: { claim: 9800, lo: 7420, hi: 8711, mid: 8100 },
    saving: { claim: 15000, lo: 19800, hi: 24300, mid: 21900 },
    payback: { claim: 4.9, lo: 2.5, hi: 3.5, mid: 3, open: false, horizon: 25 },
  });
  const tree = draw(m);
  assert.deepEqual(toneOf(tree, "lb_prod"), { claim: "warn", rel: "warn", word: wordsFor("en")("lb_rel_above") }, "production above the sun data");
  assert.equal(toneOf(tree, "lb_save").rel, "safe", "a saving below our scenarios is cautious");
  const slow = toneOf(tree, "lb_payback");
  assert.equal(slow.rel, "safe", "a payback slower than our scenarios is cautious");
  assert.equal(slow.word, wordsFor("en")("lb_rel_slower"));
  const fast = toneOf(draw(facts({ payback: { claim: 1.5, lo: 2.5, hi: 3.5, mid: 3, open: false, horizon: 25 } })), "lb_payback");
  assert.deepEqual([fast.claim, fast.rel, fast.word], ["warn", "warn", wordsFor("en")("lb_rel_faster")], "a payback faster than our scenarios");
  const inside = toneOf(draw(facts({ production: { claim: 8000, lo: 7420, hi: 8711, mid: 8100 } })), "lb_prod");
  assert.deepEqual([inside.claim, inside.rel], ["in", "in"]);
  // nothing promised: no marker and no verdict word, the range is still drawn
  const none = toneOf(draw(facts({ production: { claim: null, lo: 7420, hi: 8711, mid: 8100 } })), "lb_prod");
  assert.deepEqual([none.claim, none.rel], [undefined, undefined]);
});

test("years and days agree with their number in Russian and Romanian", () => {
  const t = wordsFor("ru"), r = wordsFor("ro"), e = wordsFor("en");
  const ru = (n) => yearsWord(n, t, "ru");
  assert.deepEqual([1, 2, 4, 5, 11, 12, 14, 21, 22, 25, 101, 111].map(ru), ["год", "года", "года", "лет", "лет", "лет", "лет", "год", "года", "лет", "год", "лет"]);
  assert.equal(ru(4.9), "года", "a fraction takes года");
  assert.equal(ru(2.5), "года");
  assert.deepEqual([1, 3, 5, 21].map((n) => daysWord(n, t, "ru")), ["день", "дня", "дней", "день"]);
  assert.deepEqual([1, 2, 19, 20, 25, 100, 101, 4.9].map((n) => yearsWord(n, r, "ro")), ["an", "ani", "ani", "de ani", "de ani", "de ani", "ani", "ani"]);
  assert.deepEqual([1, 7, 30].map((n) => daysWord(n, r, "ro")), ["zi", "zile", "de zile"]);
  assert.deepEqual([1, 2, 1.5].map((n) => yearsWord(n, e, "en")), ["year", "years", "years"]);
  assert.equal(countWord("years", null, e, "en"), "years", "no number: the plain word");
});

test("the label speaks the language's own units: кВт·ч and года in Russian, de ani in Romanian", () => {
  const m = facts({ production: { claim: 8300, lo: 7422, hi: 8713, mid: 8100 }, payback: { claim: 4.9, lo: 2.5, hi: 3.5, mid: 3, open: false, horizon: 25 }, warranty: { panel: 25, performance: null, inverter: 10, battery: null, work: 2 }, validityDays: 30 });
  const ru = plain(treeToHtml(draw(m, "ru")));
  assert.match(ru, /8 300 кВт·ч/);
  assert.match(ru, /4,9 года/);
  assert.match(ru, /от 2,5 до 3,5 года/);
  assert.match(ru, /работы 2 года/);
  assert.match(ru, /30 дней/);
  assert.ok(!/kWh/.test(ru), "no English unit left in Russian");
  const ro = plain(treeToHtml(draw(m, "ro")));
  assert.match(ro, /panouri 25 de ani, invertor 10 ani, lucrare 2 ani/);
  assert.match(ro, /30 de zile/);
});

test("the label's HTML escapes every text and keeps only the attributes it means", () => {
  const evil = '<img src=x onerror="alert(1)">';
  const html = treeToHtml(draw(facts({ installer: evil, currency: '"><script>' })));
  assert.ok(!html.includes("<img") && !html.includes("<script"), "a name from a document is text");
  assert.match(html, /&lt;img src=x onerror=&quot;alert\(1\)&quot;&gt;/);
  // the escaped name is text; no real tag carries an event attribute
  assert.ok((html.match(/<[^>]+>/g) || []).every((tag) => !/\son[a-z]+=/i.test(tag)), "no event attribute");
  assert.equal(treeToHtml({ t: "script", c: "x", a: { onclick: "1", href: "javascript:1", role: "figure" }, x: "a" }), '<div class="x" role="figure">a</div>', "unknown tags become div, unknown attributes are dropped");
  assert.match(html, /^<div class="lb" role="figure" aria-label="The offer label">/);
});

test("the example label on the homepage and the offer check is the engine's real label for the invented offer, in each language", () => {
  for (const lang of ["ro", "ru", "en", "uk"]) {
    const html = sampleLabelHtml(lang, { mini: true });
    assert.ok(html.startsWith('<div class="lb lb-mini lb-example" role="figure"'), `${lang}: the mini example`);
    const text = plain(html);
    const t = wordsFor(lang === "uk" ? "en" : lang);
    assert.ok(text.includes(t("lb_foot_example")), `${lang}: says it is an invented demonstration`);
    assert.ok(text.includes(t("lb_title")), `${lang}: has its title`);
    assert.ok(!/[✓✔✅✗✘●○•≈→←—]/.test(text), `${lang}: no banned glyph`);
    assert.ok(!/·/.test(text.replace(/кВт·ч/g, "")), `${lang}: no middle dot`);
    assert.ok(!/\blb_|\bun_|\{\w+\}/.test(text), `${lang}: no bare key or placeholder`);
  }
  // the numbers are the sample assessment's own
  const m = labelOf(JSON.parse(JSON.stringify(sampleAssessment())));
  assert.ok(m.price > 0 && m.production.claim > 0 && m.production.lo > 0, "the sample has a price, a promise and a range");
  assert.ok(plain(sampleLabelHtml("en", { mini: true })).includes(formats("en").n0(m.price)), "the price drawn is the assessment's");
});

test("the PDF report carries the same label styles the pages load (run scripts/sync-label-css.mjs after editing label.css)", async () => {
  const { LABEL_CSS } = await import("./labelCss.js");
  const css = fs.readFileSync(new URL("../public/verify/label.css", import.meta.url), "utf8").replace(/\r\n?/g, "\n");
  assert.equal(LABEL_CSS, css);
  assert.ok(!/content:\s*["'][^"']+["']/.test(css), "the label draws no glyph with CSS");
});

function sampleAssessment() {
  return JSON.parse(fs.readFileSync(new URL("../app/_landing/sample-assessment.json", import.meta.url), "utf8")).assessment;
}
