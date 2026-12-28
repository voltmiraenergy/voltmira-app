// lib/offerParts.js: which part of the client's offer page (app/p/[code]/OfferView.jsx) is written in which step of the offer
// editor. The editor shows that page on a phone beside its steps (app/(app)/projects/[id]/steps/ClientPhone.jsx): pressing a part
// opens the step it comes from, at its field, and opening a step rolls the phone to its part. Pure data, no I/O;
// lib/offerParts.test.js checks that the page and the steps still have every part named here.

// [the part on the client's page, the editor's step, the field in that step], the narrower part before the one that holds it
export const OFFER_PARTS = [
  [".po-photo", "client", ".qb-photo"],
  [".po-map", "client", "#q-house"],
  [".po-local", "client", "#q-house"],
  [".po-for", "client", "#q-client"],
  [".po-intro", "oferta", "#offer-intro"],
  ["#pp-hero > .po-lead", "oferta", "#offer-intro"],
  [".po-h1", "client", "#q-title"],
  ["#pp-hero > .po-facts", "sistem", "#q-power"],
  [".po-price", "pret", "#q-price"],
  [".po-est", "consum", "#q-cons"],
  ['[aria-labelledby="pp-opt-h"]', "pret", "#q-options"],
  [".po-eq", "sistem", "#bom"],
  ['[aria-labelledby="pp-buy-h"] .po-callout', "sistem", "#battery"],
  ['[aria-labelledby="pp-buy-h"]', "sistem", "#q-power"],
  ['[aria-labelledby="pp-en-h"]', "sistem", "#q-prod"],
  [".po-pay", "oferta", "#q-terms"],
  [".po-scen", "pret", "#q-payback"],
  ['[aria-labelledby="pp-money-h"]', "pret", "#q-payback"],
  ['[aria-labelledby="pp-fin-h"]', "pret", "#qg-q-loan"],
  ['[aria-labelledby="pp-asm-h"]', "consum", "#q-tariff"],
  ['[aria-labelledby="pp-terms-h"]', "oferta", "#q-terms"],
  ["#accept", "oferta", "#q-send"],
  [".po-top", "oferta", "#q-terms"],
  [".pp-foot", "oferta", "#q-terms"],
];

/** Where the phone rolls to when a step opens: the first of these the page has; none of them, its top. */
export const STEP_VIEW = { client: [], consum: [".po-est"], sistem: ["#po-2"], pret: [".po-deal"], oferta: [".po-h1"] };

/**
 * The part of the offer something on it belongs to.
 * @param {{ closest: (sel: string) => any }|null} el  what was pressed or pointed at
 * @returns {{ el: any, step: string, field: string }|null}
 */
export function partOf(el) {
  if (!el?.closest) return null;
  for (const [sel, step, field] of OFFER_PARTS) { const hit = el.closest(sel); if (hit) return { el: hit, step, field }; }
  return null;
}
