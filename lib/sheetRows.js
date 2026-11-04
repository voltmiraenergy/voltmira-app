// lib/sheetRows.js — a workbook read as text a person can preview and a model can read, one "page" per visible sheet.
//
// The reading itself is the maintained library's (read-excel-file): it returns each cell's STORED value, never a computed one, so a
// formula is not run (a cell holding SUM(...) comes back as the number saved with it). This file only decides what may be read
// (archive size checks before anything is inflated, hidden sheets left out and listed) and how rows become lines:
//     R7: Panou fotovoltaic 550 W | 12 | 1150.5 | 13806
// where 7 is the real row number (the library returns the grid from A1, blank rows and columns kept). Pure apart from the two
// injected functions, so the same code runs in the browser worker and in tests.
import { DOC_LIMITS, cleanText, checkXlsxArchive, hiddenSheetNames } from "./docLimits.js";

/** A cell as the text a person would read: numbers as stored (noise from floating point removed), dates as ISO days. */
export function cellText(v) {
  if (v == null) return "";
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? "" : v.toISOString().slice(0, 10);
  if (typeof v === "number") return Number.isFinite(v) ? String(Number(v.toPrecision(12))) : "";
  if (typeof v === "boolean") return v ? "TRUE" : "FALSE";
  return cleanText(String(v).replace(/\s+/g, " ").trim(), 300);
}

/**
 * @param {Array<{sheet:string, data:any[][]}>} sheets  read-excel-file's answer
 * @param {{hidden?:string[]}} [opts]  sheet names to leave out
 * @returns {{ pages: Array<{n:number,label:string,text:string,rows:number,truncated:boolean}>, skipped: Array<{sheet:string,reason:string}> }}
 */
export function sheetsToPages(sheets, { hidden = [] } = {}) {
  const hide = new Set(hidden), pages = [], skipped = [];
  for (const s of Array.isArray(sheets) ? sheets : []) {
    const name = String(s?.sheet ?? "");
    if (hide.has(name)) { skipped.push({ sheet: name, reason: "hidden" }); continue; }
    if (pages.length >= DOC_LIMITS.sheets) { skipped.push({ sheet: name, reason: "too_many_sheets" }); continue; }
    const data = Array.isArray(s?.data) ? s.data : [];
    const lines = [];
    data.slice(0, DOC_LIMITS.rows).forEach((row, i) => {
      const cells = (Array.isArray(row) ? row : []).slice(0, DOC_LIMITS.cols).map(cellText).filter((c) => c !== "");
      if (cells.length) lines.push(`R${i + 1}: ${cells.join(" | ")}`);
    });
    if (!lines.length) { skipped.push({ sheet: name, reason: "empty" }); continue; }
    pages.push({ n: pages.length + 1, label: name, text: `Sheet: ${name}\n${lines.join("\n")}`, rows: lines.length, truncated: data.length > DOC_LIMITS.rows });
  }
  return { pages, skipped };
}

/**
 * Read an .xlsx from its bytes. `readXlsx` is read-excel-file's default export (any entry), `unzipSync` is fflate's.
 * @returns {Promise<{ok:true, pages:object[], skipped:object[]} | {ok:false, code:string}>}
 */
export async function readWorkbook(bytes, { readXlsx, unzipSync }) {
  const u = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  const arch = checkXlsxArchive(u, unzipSync);
  if (!arch.ok) return { ok: false, code: arch.code };
  let hidden = [];
  try {
    const part = unzipSync(u, { filter: (f) => f.name === "xl/workbook.xml" })["xl/workbook.xml"];
    hidden = hiddenSheetNames(new TextDecoder().decode(part || new Uint8Array(0)));
  } catch { /* the sheets are all read, and all shown in the preview */ }
  let sheets;
  try {
    sheets = await readXlsx(u.buffer.slice(u.byteOffset, u.byteOffset + u.byteLength));
  } catch (e) {
    return { ok: false, code: /InvalidInput|look like|unzip/i.test(String(e && e.name) + String(e && e.message)) ? "not_xlsx" : "unreadable" };
  }
  const { pages, skipped } = sheetsToPages(sheets, { hidden });
  return pages.length ? { ok: true, pages, skipped } : { ok: false, code: "no_text" };
}
