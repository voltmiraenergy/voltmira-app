// lib/fitPages.js: the offer PDF's pages fill their sheet (2026-12-06, the user on a phone: "make the size bigger so they fit the
// page"). The offer pages hold different amounts: the money page is full, while the short offer and the system page used to end
// halfway down. Each page that has room is enlarged as a whole (type, tables, the chart and the map alike) until it fills its sheet,
// up to `max`; a full page stays as it is, so the PDF keeps its cover and four pages.
//
// How: the page is narrowed by 1/z and zoomed by z, so it keeps its printed width while its type grows z times; the largest z
// whose height still fits is found by halving. It runs in the headless browser before printing (lib/renderProposalPdf.js), after
// the fonts and the pictures are in, so what it measures is what prints. `fitPagesInPage` is passed to page.evaluate as it is:
// it must use nothing from outside its own body.

/**
 * @param {{ sel?: string, availMm?: number, slackMm?: number, max?: number }} [o]
 *   sel      the pages to fit (the cover is a whole page of its own and is left alone)
 *   availMm  the printable height of one sheet: A4 297 mm less the @page margins of PrintSheet.jsx (17 + 16)
 *   slackMm  room kept free at the foot, so rounding in print never pushes a line onto a new sheet
 *   max      the largest enlargement
 * @returns {number[]} the zoom of each page, 1 where it was left alone
 */
export function fitPagesInPage({ sel = ".p-page:not(.p-cover)", availMm = 264, slackMm = 6, max = 1.45 } = {}) {
  const target = (availMm - slackMm) * (96 / 25.4);
  const out = [];
  for (const el of document.querySelectorAll(sel)) {
    el.style.zoom = "";
    el.style.width = "";
    el.classList.remove("fit-big");
    const box = el.getBoundingClientRect();
    const W = box.width;
    if (!(W > 0) || box.height >= target * 0.96) { out.push(1); continue; }
    // above a fifth larger the page is narrow enough that PrintSheet.jsx sets its two-column lists in one (class fit-big)
    const at = (z) => {
      el.classList.toggle("fit-big", z > 1.2);
      el.style.width = `${W / z}px`;
      el.style.zoom = String(z);
      return el.getBoundingClientRect().height;
    };
    let lo = 1, hi = max;
    if (at(hi) <= target) lo = hi;
    else for (let i = 0; i < 9; i++) { const mid = (lo + hi) / 2; if (at(mid) <= target) lo = mid; else hi = mid; }
    const z = Math.floor(lo * 100) / 100;
    if (z <= 1.02) { el.style.zoom = ""; el.style.width = ""; el.classList.remove("fit-big"); out.push(1); continue; }
    at(z);
    out.push(z);
  }
  return out;
}
