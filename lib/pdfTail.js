// lib/pdfTail.js: no almost empty last page (2026-12-25). The Atelier's certificate and the bank report each ended with a page that
// carried a closing sentence and the signature lines, nothing else. Such a paper is set a touch smaller, by the least that brings
// it back onto the page before. One that really needs its last page keeps it, at its full size.

/** How many pages a PDF printed by Chromium has: its page objects are written in the open, one each. */
export function pdfPageCount(buf) {
  return (Buffer.from(buf).toString("latin1").match(/\/Type\s*\/Page(?![A-Za-z])/g) || []).length;
}

/**
 * @param {Uint8Array} first  the paper printed at its full size
 * @param {(zoom: number) => Promise<Uint8Array>} printAt  prints it again, that much smaller
 * @param {{ floor?: number, steps?: number }} [o]  the smallest size allowed, and how closely the best one is looked for
 * @returns {Promise<{ pdf: Uint8Array, zoom: number }>}
 */
export async function pullTail(first, printAt, { floor = 0.9, steps = 3 } = {}) {
  const pages = pdfPageCount(first);
  if (pages < 2) return { pdf: first, zoom: 1 };
  const smallest = await printAt(floor);
  if (pdfPageCount(smallest) >= pages) return { pdf: first, zoom: 1 };
  let best = { pdf: smallest, zoom: floor }, low = floor, high = 1;
  for (let i = 0; i < steps; i++) {
    const zoom = Math.round(((low + high) / 2) * 1000) / 1000;
    const pdf = await printAt(zoom);
    if (pdfPageCount(pdf) < pages) { best = { pdf, zoom }; low = zoom; } else high = zoom;
  }
  return best;
}
