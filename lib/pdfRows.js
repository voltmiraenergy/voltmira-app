// lib/pdfRows.js — a PDF page's positioned text items, read back as rows.
//
// A proposal's prices and quantities sit in tables. A PDF stores a table as separate pieces of text at coordinates, and
// reading them in stored order can scramble a row (a quantity beside the wrong price). This groups the pieces by their
// vertical position into rows, orders each row left to right, and puts " | " between cells that are visibly apart, so a row reads as
// one line to the person previewing it and to the model, and the server checks quotes against these very lines. Pure.
//
// Items are unpdf's StructuredTextItem: { str, x, y, width, height, fontSize, hasEOL }, origin bottom-left.

const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };

/** Gaps, in multiples of the font size: from here a gap separates cells, from here it is a space between words. */
export const GAPS = { cell: 0.8, space: 0.12 };

/**
 * @param {Array<{str:string,x:number,y:number,width?:number,height?:number,fontSize?:number}>} items  one page
 * @returns {string[]} one string per visual row, top to bottom; empty rows dropped
 */
export function rowsFromItems(items) {
  const list = (Array.isArray(items) ? items : []).filter((i) => i && typeof i.str === "string" && i.str.trim() !== "" && Number.isFinite(i.x) && Number.isFinite(i.y));
  if (!list.length) return [];
  const fontOf = (i) => (Number(i.fontSize) > 0 ? Number(i.fontSize) : Number(i.height) > 0 ? Number(i.height) : 10);
  const tol = Math.max(1, 0.45 * (median(list.map(fontOf)) || 10));
  // rows by vertical position, top first; a superscript or a slightly raised cell stays in its row
  const rows = [];
  for (const it of [...list].sort((a, b) => b.y - a.y || a.x - b.x)) {
    const row = rows.find((r) => Math.abs(r.y - it.y) <= tol);
    if (row) { row.items.push(it); row.y = (row.y * (row.items.length - 1) + it.y) / row.items.length; }
    else rows.push({ y: it.y, items: [it] });
  }
  rows.sort((a, b) => b.y - a.y);
  return rows.map((r) => {
    let line = "", end = null;
    for (const it of r.items.sort((a, b) => a.x - b.x)) {
      const s = it.str.replace(/\s+/g, " ").trim();
      if (!s) continue;
      if (end != null) {
        const gap = it.x - end, fs = fontOf(it);
        line += gap >= GAPS.cell * fs ? " | " : gap >= GAPS.space * fs ? " " : "";
      }
      line += s;
      end = it.x + (Number(it.width) > 0 ? Number(it.width) : s.length * 0.5 * fontOf(it));
    }
    return line.trim();
  }).filter(Boolean);
}

/** The page as text: its rows, one per line. */
export const pageTextFromItems = (items) => rowsFromItems(items).join("\n");
