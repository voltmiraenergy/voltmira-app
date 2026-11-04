// lib/csvRead.js — a CSV or TSV read as one page of lines, the delimiter found from the file (Romanian and Moldovan exports
// often use a semicolon because the comma is the decimal mark).
import { parseCsv } from "./csvImport.js";
import { DOC_LIMITS, decodeText, cleanText } from "./docLimits.js";

/** The delimiter the first lines agree on: a tab, a semicolon, else a comma. */
export function detectDelimiter(text) {
  const lines = String(text || "").split(/\r?\n/).filter((l) => l.trim()).slice(0, 12);
  if (!lines.length) return ",";
  const share = (ch) => lines.filter((l) => l.includes(ch)).length / lines.length;
  if (share("\t") >= 0.8) return "\t";
  if (share(";") >= 0.8) return ";";
  return ",";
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
