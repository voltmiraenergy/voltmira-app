// lib/readerWorker.js — reads a proposal file INSIDE A WORKER in the browser: no page, no cookies, no storage, and the page stops it
// after 20 seconds. It returns the text of the pages (a PDF's rows rebuilt from positions, a workbook's visible sheets, a CSV) and
// nothing else; masking and the choice of what to send happen on the page, where the person can see them.
//
// Bundled for the browser by scripts/vendor-verify.mjs into public/verify/vendor/reader.worker.js. PDF.js is a separate file loaded
// only when a PDF is chosen. Text extraction only: no viewer, no scripting, no eval (PDF.js is told not to build code from strings,
// and the page's policy would refuse it anyway).
//
// Messages: in { id, name, buffer }, out { id, ok: true, kind, pages: [{ n, label, text, selected }], skipped, totalPages } or { id, ok: false, code }.
import { getDocumentProxy, extractTextItems, definePDFJSModule } from "unpdf";
import readXlsx from "read-excel-file/web-worker";
import { unzipSync } from "fflate";
import { classifyFile, DOC_LIMITS, cleanText } from "./docLimits.js";
import { rowsFromItems } from "./pdfRows.js";
import { readWorkbook } from "./sheetRows.js";
import { readCsv } from "./csvRead.js";
import { hasTextLayer } from "./studyPages.js";
import { pickOfferPages } from "./docPages.js";

definePDFJSModule(() => import("/verify/vendor/pdfjs.mjs"));

const reply = (id, msg) => self.postMessage({ id, ...msg });

async function readPdf(bytes) {
  let pdf;
  try {
    pdf = await getDocumentProxy(bytes, { isEvalSupported: false, disableFontFace: true, verbosity: 0 });
  } catch (e) {
    return { ok: false, code: /password/i.test(String((e && e.name) || "") + String((e && e.message) || "")) ? "encrypted_pdf" : "unreadable_pdf" };
  }
  try {
    if (pdf.numPages > 300) return { ok: false, code: "too_many_pages" };
    const { items, totalPages } = await extractTextItems(pdf);
    const pages = items.slice(0, DOC_LIMITS.pdfPagesRead).map((it, i) => ({ n: i + 1, label: "", text: cleanText(rowsFromItems(it).join("\n"), DOC_LIMITS.charsPerPage) }));
    if (!hasTextLayer(pages.map((p) => p.text))) return { ok: false, code: "scan_pdf", totalPages };
    return { ok: true, pages, skipped: [], totalPages };
  } catch {
    return { ok: false, code: "unreadable_pdf" };
  } finally {
    try { await pdf.destroy(); } catch { /* nothing to release */ }
  }
}

self.onmessage = async (ev) => {
  const { id, name, buffer } = ev.data || {};
  if (!(buffer instanceof ArrayBuffer)) return; // PDF.js shares this channel: anything that is not a file to read is not ours
  try {
    const bytes = new Uint8Array(buffer);
    const c = classifyFile({ name, size: bytes.length, bytes });
    if (!c.ok) return reply(id, c);
    const r = c.kind === "pdf" ? await readPdf(bytes) : c.kind === "xlsx" ? await readWorkbook(bytes, { readXlsx, unzipSync }) : readCsv(bytes);
    if (!r.ok) return reply(id, r);
    const chosen = new Set(pickOfferPages(r.pages));
    return reply(id, {
      ok: true, kind: c.kind, totalPages: r.totalPages || r.pages.length, skipped: r.skipped || [],
      pages: r.pages.map((p) => ({ n: p.n, label: p.label || "", text: p.text, selected: chosen.has(p.n) })),
    });
  } catch {
    return reply(id, { ok: false, code: "unreadable" });
  }
};
