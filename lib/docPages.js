// lib/docPages.js — which pages of a proposal to offer for sending. A proposal is a few pages of figures, often inside a brochure of
// marketing pages; at most 12 pages leave the browser, and the person sees which and can change them. The first page is always
// offered (who offers, the date, the total), then the pages that talk about equipment, prices, warranty and scope, in page order.
// Pure; runs in the browser worker and in tests.
import { DOC_LIMITS } from "./docLimits.js";

/** Words that mark a page with figures worth reading, in Romanian, Russian and English, with a weight each. */
const MARKERS = [
  [/\b(kwp|wp|kwh|mwh)\b|кВт|квт|кВт·ч/giu, 2],
  [/\b(panou|panouri|modul|module|invertor|baterie|acumulator|structur[ăa]|montaj)\b|панел|инвертор|аккумулятор|батаре|монтаж|\b(panel|inverter|battery|mounting|installation)\b/giu, 2],
  [/\b(pre[țt]|total|tva|valoare|cant\.?)\b|цен[аы]|итого|ндс|стоимост|сумма|кол-во|\b(price|vat|amount|quantity|subtotal)\b/giu, 2],
  [/garan[țt]i[ea]|garantie|гаранти|warranty/giu, 1.5],
  [/\b(include|nu include|inclus|exclus)\b|включено|не включено|входит|\b(included|excluded)\b/giu, 1.5],
  [/produc[țt]i[ea]|economie|recuperare|amortizare|выработк|экономи|окупаемост|\b(production|savings|payback)\b/giu, 1.5],
  [/\bplat[ăa]\b|termen|valabil|оплата|срок|действител|\b(payment|delivery|valid)\b/giu, 1],
  [/\d[\d .,]{2,}\s*(lei|mdl|ron|eur|€|лей|руб)/giu, 1.5],
];

/** How strongly a page reads like one with the proposal's figures; each marker counts at most 6 times. */
export function scoreOfferPage(text) {
  const s = String(text || "");
  let score = 0;
  for (const [re, w] of MARKERS) score += Math.min(6, (s.match(re) || []).length) * w;
  return score;
}

/**
 * The pages to offer for sending, in page order: the first page and the best-scoring ones, up to `max`, with no more characters than
 * the limit. Pages with no real text score nothing and are not offered.
 * @param {Array<{n:number,text:string}>} pages
 * @returns {number[]} page numbers
 */
export function pickOfferPages(pages, { max = DOC_LIMITS.pagesSent, maxChars = DOC_LIMITS.charsSent } = {}) {
  const list = (Array.isArray(pages) ? pages : []).filter((p) => p && typeof p.text === "string");
  if (!list.length) return [];
  const withText = list.filter((p) => p.text.replace(/\s+/g, "").length >= 20);
  if (!withText.length) return [];
  const first = withText[0];
  const ranked = withText.slice(1).map((p) => ({ n: p.n, s: scoreOfferPage(p.text), len: p.text.length })).filter((x) => x.s > 0).sort((a, b) => b.s - a.s || a.n - b.n);
  const chosen = [first.n];
  let chars = first.text.length;
  for (const x of ranked) {
    if (chosen.length >= max) break;
    if (chars + x.len > maxChars) continue;
    chosen.push(x.n); chars += x.len;
  }
  return chosen.sort((a, b) => a - b);
}
