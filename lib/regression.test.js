// The regression offers (lib/regression/cases.js) give the results recorded in lib/regression/expected.json, and each one's report can be made
// in all three languages. A failure names the case and what moved. If the change is intended: `npm run regression:update`, read the diff of
// expected.json, and say in the commit why the results moved.
import { test } from "node:test";
import assert from "node:assert/strict";
import { CASES, runCase, digestOf, readExpected, sunAnswerFor, REGRESSION_TODAY } from "./regression/cases.js";
import { renderReportHtml } from "./offerReport.js";
import { wordsFor } from "./verifyWords.js";
import { normalizeOffer } from "./offerModel.js";

const expected = readExpected();
const results = new Map();
const resultOf = async (c) => { if (!results.has(c.id)) results.set(c.id, await runCase(c)); return results.get(c.id); };

test("every regression case has a recorded result, and every recorded result a case", () => {
  assert.deepEqual(Object.keys(expected).sort(), CASES.map((c) => c.id).sort(), "a case was added or removed: run npm run regression:update");
  assert.ok(CASES.length >= 10);
  assert.equal(new Set(CASES.map((c) => c.id)).size, CASES.length);
});

for (const c of CASES) {
  test(`regression: ${c.id} (${c.about})`, async () => {
    const got = digestOf(c, await resultOf(c));
    const want = expected[c.id];
    assert.ok(want, `${c.id} has no recorded result: run npm run regression:update`);
    // part by part first, so a failure says which part moved
    for (const k of Object.keys(want)) assert.deepEqual(got[k], want[k], `${c.id}: "${k}" moved. If intended, run npm run regression:update and say why in the commit.`);
    assert.deepEqual(got, want);
  });
}

test("the regression cases' own rules: the headline is never better than the weakest area, and the report is made in en, ro and ru", async () => {
  const WORSE = { verified: 0, consistent: 1, insufficient: 2, clarify: 3, inconsistent: 4 };
  for (const c of CASES) {
    const { status, json } = await resultOf(c);
    assert.equal(status, 200, c.id);
    const d = digestOf(c, { status, json });
    const weakest = Object.values(d.areas).reduce((w, l) => (WORSE[l] > WORSE[w] ? l : w), "verified");
    assert.equal(d.headline.worst, weakest, c.id);
    for (const lang of ["en", "ro", "ru"]) {
      const html = renderReportHtml({ assessment: json.assessment, notices: json.notices, offer: normalizeOffer(c.body.offer), site: c.body.site, id: "0123456789abcdef", lang, t: wordsFor(lang), madeOn: REGRESSION_TODAY });
      for (let s = 1; s <= 7; s++) assert.match(html, new RegExp(`<h2( class="s1")?>${s}\\. `), `${c.id} ${lang}: section ${s}`);
      assert.doesNotMatch(html.replace(/<style[\s\S]*?<\/style>/g, ""), /\{[a-zA-Z]+\}/, `${c.id} ${lang}: a sentence with a hole`);
      assert.doesNotMatch(html, /\bNaN\b|\bundefined\b|\[object Object\]/, `${c.id} ${lang}`);
    }
  }
});

test("the comparison catches a moved result: the home demo under a sun 10 % weaker differs in production and money, and nowhere it should not", async () => {
  const c = CASES.find((x) => x.id === "home-demo");
  const base = digestOf(c, await resultOf(c));
  const weaker = { ...c, world: { sunFor: async ({ angle, aspect }) => { const s = sunAnswerFor(angle, aspect); return { ...s, yieldPerKwp: Math.round(s.yieldPerKwp * 0.9) }; } } };
  const moved = digestOf(weaker, await runCase(weaker));
  assert.notDeepEqual(moved.production, base.production);
  assert.notDeepEqual(moved.money, base.money);
  assert.deepEqual(moved.completeness, base.completeness, "what the offer includes does not depend on the sun");
});

test("a report names its sources as they were: the makers' values from the register are never \"a datasheet you added\" when none was added", async () => {
  for (const lang of ["en", "ro", "ru"]) {
    const t = wordsFor(lang);
    for (const c of CASES) {
      const { json } = await resultOf(c);
      const html = renderReportHtml({ assessment: json.assessment, notices: json.notices, offer: normalizeOffer(c.body.offer), site: c.body.site, id: "0123456789abcdef", lang, t, madeOn: REGRESSION_TODAY });
      const sheets = (c.body.offer.documents || []).some((d) => d.role === "datasheet") || (c.body.offer.datasheets || []).length > 0;
      if (!sheets) assert.ok(!html.includes(t("rp_ref_sheet")), `${c.id} ${lang}: no datasheet was added`);
      if (c.id.startsWith("register")) assert.ok(html.includes(t("rp_ref_register")), `${c.id} ${lang}: the register is named`);
    }
  }
});
