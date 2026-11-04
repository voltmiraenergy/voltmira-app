// lib/csvRead.js — a CSV or TSV read as one page of lines, the delimiter found from the file (Romanian and Moldovan exports
// often use a semicolon because the comma is the decimal mark).
import { parseCsv } from "./csvImport.js";
import { DOC_LIMITS, decodeText, cleanText } from "./docLimits.js";

/**
 * The delimiter most rows agree on. Each candidate (a tab, a semicolon, a comma, a bar) splits the first 40 lines the way a reader
 * would, quotes respected; the winner is the one that gives the most rows the same number of cells (two or more), weighted by how many
 * cells that is. An export that opens with one-cell title lines and a semicolon table, whose prices carry decimal commas, still reads
 * as a semicolon file, because commas split those rows into a different number of cells each time. Ties go to the first candidate.
 */
export function detectDelimiter(text) {
  const head = String(text || "").split(/\r?\n/).slice(0, 40).join("\n");
  let best = ",", bestScore = 0;
  for (const d of ["\t", ";", ",", "|"]) {
    const freq = new Map();
    for (const row of parseCsv(head, d)) if (row.length >= 2) freq.set(row.length, (freq.get(row.length) || 0) + 1);
    let cells = 0, rows = 0;
    for (const [n, c] of freq) if (c > rows || (c === rows && n > cells)) { cells = n; rows = c; }
    const score = rows * (cells - 1);
    if (score > bestScore) { best = d; bestScore = score; }
  }
  return best;
}

/** @returns {{ok:true,pages:object[],delimiter:string,encoding:string}|{ok:false,code:string}} */
export function readCsv(bytes) {
  const { text, encoding } = decodeText(bytes);
  const delimiter = detectDelimiter(text);
  const rows = parseCsv(text, delimiter, { keepBlank: true });   // blank lines kept, so a row number is the line in the file
  const lines = [];
  rows.slice(0, DOC_LIMITS.rows).forEach((row, i) => {
    const cells = row.slice(0, DOC_LIMITS.cols).map((c) => cleanText(String(c).replace(/\s+/g, " ").trim(), 300)).filter(Boolean);
    if (cells.length) lines.push(`R${i + 1}: ${cells.join(" | ")}`);
  });
  if (!lines.length) return { ok: false, code: "no_text" };
  return { ok: true, pages: [{ n: 1, label: "CSV", text: lines.join("\n"), rows: lines.length, truncated: rows.length > DOC_LIMITS.rows }], delimiter, encoding };
}
