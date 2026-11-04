import { test } from "node:test";
import assert from "node:assert/strict";
import { scoreOfferPage, pickOfferPages } from "./docPages.js";
import { MOCK_TEXT } from "./offerMock.js";
import { DOC_LIMITS } from "./docLimits.js";

const RU = "Итого с НДС: 29 800,00 лей. Гарантия на панели 12 лет. Монтаж 4 недели.";
const MARKETING = "Energia viitorului incepe acum. Descopera avantajele unei vieti mai verzi pentru intreaga familie si planeta noastra.";

test("a page with equipment, prices, warranty and scope scores high, a brochure page scores nothing", () => {
  assert.ok(scoreOfferPage(MOCK_TEXT) > 30);
  assert.ok(scoreOfferPage(RU) > 8);
  assert.equal(scoreOfferPage(MARKETING), 0);
  assert.equal(scoreOfferPage(""), 0);
  assert.equal(scoreOfferPage(null), 0);
});

test("the first page and the pages with figures are offered, in page order, brochure pages are not", () => {
  const pages = [{ n: 1, text: "SolarTech Exemplu: oferta pentru dumneavoastra " + MARKETING }, { n: 2, text: MARKETING }, { n: 3, text: MOCK_TEXT }, { n: 4, text: MARKETING }, { n: 5, text: RU }];
  assert.deepEqual(pickOfferPages(pages), [1, 3, 5]);
});

test("no more than the page limit, the best pages win, and the character limit is kept", () => {
  const pages = Array.from({ length: 40 }, (_, i) => ({ n: i + 1, text: i === 0 ? MARKETING : MOCK_TEXT.slice(0, 200 + i * 10) }));
  const picked = pickOfferPages(pages);
  assert.equal(picked.length, DOC_LIMITS.pagesSent);
  assert.equal(picked[0], 1);
  assert.deepEqual([...picked].sort((a, b) => a - b), picked, "in page order");
  const big = Array.from({ length: 30 }, (_, i) => ({ n: i + 1, text: ("pret total tva 12.000 lei " + "x".repeat(6000)).slice(0, 7000) }));
  const chars = pickOfferPages(big).reduce((s, n) => s + big[n - 1].text.length, 0);
  assert.ok(chars <= DOC_LIMITS.charsSent);
});

test("pages with no real text are not offered", () => {
  assert.deepEqual(pickOfferPages([{ n: 1, text: "   " }, { n: 2, text: "" }]), []);
  assert.deepEqual(pickOfferPages([]), []);
  assert.deepEqual(pickOfferPages(null), []);
  assert.deepEqual(pickOfferPages([{ n: 1, text: "" }, { n: 2, text: MOCK_TEXT }]), [2], "a blank first page is skipped");
});
