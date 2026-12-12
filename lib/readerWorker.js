// lib/readerWorker.js — reads a proposal file INSIDE A WORKER in the browser: no page, no cookies, no storage, and the page stops it
// after 20 seconds (45 once it is drawing pages). It returns the text of the pages (a PDF's rows rebuilt from positions, a workbook's
// visible sheets, a CSV), or, for a scan or a photo, pictures of the pages, and nothing else; masking, blacking out and the choice of
// what to send happen on the page, where the person can see them.
//
// Bundled for the browser by scripts/vendor-verify.mjs into public/verify/vendor/reader.worker.js. PDF.js is a separate file loaded
// only when a PDF is chosen, and its image decoders (the ones scans use: CCITT, JBIG2, JPEG 2000) are separate chunks loaded only when a
// scan needs them. No viewer, no scripting, no eval (PDF.js is told not to build code from strings, and the page's policy would refuse it).
//
// Pictures: a PDF with no text layer has its first pages drawn on an OffscreenCanvas; a photo (JPEG, PNG or WebP) is decoded with its
// camera orientation applied. Both are drawn again as JPEG with the long side at most DOC_LIMITS.imageLongSide: the new file carries no
// camera data (no place, no date, no device), only the picture. A picture whose header claims too many pixels is refused undecoded.
//
// Messages: in { id, name, buffer }; out { id, ok: true, kind, mode: "text", pages: [{ n, label, text, selected }], skipped, totalPages }
// or { id, ok: true, kind, mode: "image", images: [{ n, w, h, small, buffer }], totalPages } (the buffers are JPEG files, transferred),
// or { id, ok: false, code }. While pages are drawn it says { id, phase: "render" } so the page can wait longer.
import { getDocumentProxy, extractTextItems, definePDFJSModule, registerImageDecoders } from "unpdf";
import readXlsx from "read-excel-file/web-worker";
import { unzipSync } from "fflate";
import { classifyFile, DOC_LIMITS, cleanText, imageSize } from "./docLimits.js";
import { rowsFromItems } from "./pdfRows.js";
import { readWorkbook } from "./sheetRows.js";
import { readCsv } from "./csvRead.js";
import { hasTextLayer } from "./studyPages.js";
import { pickOfferPages } from "./docPages.js";

definePDFJSModule(() => import("/verify/vendor/pdfjs.mjs"));

const reply = (id, msg, transfer = []) => self.postMessage({ id, ...msg }, transfer);
const QUALITY = 0.82;
const canDraw = () => typeof OffscreenCanvas === "function";

/** The canvases PDF.js draws on: OffscreenCanvas, the only canvas a Worker has. */
class WorkerCanvasFactory {
  create(w, h) {
    if (w <= 0 || h <= 0) throw new Error("Invalid canvas size");
    const canvas = new OffscreenCanvas(w, h);
    return { canvas, context: canvas.getContext("2d") };
  }
  reset(cc, w, h) { if (!cc.canvas) throw new Error("Canvas is not specified"); cc.canvas.width = w; cc.canvas.height = h; }
  destroy(cc) { if (cc.canvas) { cc.canvas.width = 0; cc.canvas.height = 0; } cc.canvas = null; cc.context = null; }
}
/** PDF.js builds its colour filters as SVG in a document, which a Worker does not have: it is told there are none and draws without them. */
class NoFilterFactory {
  addFilter() { return "none"; }
  addHCMFilter() { return "none"; }
  addAlphaFilter() { return "none"; }
  addLuminosityFilter() { return "none"; }
  addKnockoutFilter() { return "none"; }
  addHighlightHCMFilter() { return "none"; }
  addSelectionHCMFilter() { return "none"; }
  addSelectionFilter() { return "none"; }
  createSelectionStyle() { return null; }
  destroy() {}
}

/** One page as a JPEG, the long side at most DOC_LIMITS.imageLongSide. */
async function drawPage(pdf, n) {
  const page = await pdf.getPage(n);
  try {
    const base = page.getViewport({ scale: 1 });
    const scale = Math.min(DOC_LIMITS.imageLongSide / Math.max(base.width, base.height), 4);
    const viewport = page.getViewport({ scale });
    const canvas = new OffscreenCanvas(Math.max(1, Math.floor(viewport.width)), Math.max(1, Math.floor(viewport.height)));
    await page.render({ canvas, viewport, background: "#ffffff" }).promise;
    const blob = await canvas.convertToBlob({ type: "image/jpeg", quality: QUALITY });
    return { n, w: canvas.width, h: canvas.height, small: false, buffer: await blob.arrayBuffer() };
  } finally {
    page.cleanup();
  }
}

async function readPdf(bytes, id) {
  let pdf;
  try {
    pdf = await getDocumentProxy(bytes, {
      isEvalSupported: false, disableFontFace: true, verbosity: 0, maxImageSize: DOC_LIMITS.imagePixels,
      ...(canDraw() ? { CanvasFactory: WorkerCanvasFactory, FilterFactory: NoFilterFactory } : {}),
    });
  } catch (e) {
    return { ok: false, code: /password/i.test(String((e && e.name) || "") + String((e && e.message) || "")) ? "encrypted_pdf" : "unreadable_pdf" };
  }
  try {
    if (pdf.numPages > 300) return { ok: false, code: "too_many_pages" };
    const { items, totalPages } = await extractTextItems(pdf);
    const pages = items.slice(0, DOC_LIMITS.pdfPagesRead).map((it, i) => ({ n: i + 1, label: "", text: cleanText(rowsFromItems(it).join("\n"), DOC_LIMITS.charsPerPage) }));
    if (hasTextLayer(pages.map((p) => p.text))) return { ok: true, mode: "text", pages, skipped: [], totalPages };
    // a scan: its first pages as pictures, if this browser can draw in a Worker
    if (!canDraw()) return { ok: false, code: "scan_pdf", totalPages };
    reply(id, { phase: "render" });
    registerImageDecoders();
    const images = [];
    for (let n = 1; n <= Math.min(pdf.numPages, DOC_LIMITS.pagesSent); n++) images.push(await drawPage(pdf, n));
    return { ok: true, mode: "image", images, totalPages: pdf.numPages };
  } catch {
    return { ok: false, code: "unreadable_pdf" };
  } finally {
    try { await pdf.destroy(); } catch { /* nothing to release */ }
  }
}

/** A photo of a page: its size from the header first, then decoded with the camera's orientation, then drawn again as a JPEG. */
async function readImage(bytes) {
  const size = imageSize(bytes);
  if (!size) return { ok: false, code: "image_unreadable" };
  if (size.w * size.h > DOC_LIMITS.imagePixels) return { ok: false, code: "image_too_big" };
  if (!canDraw()) return { ok: false, code: "image_unsupported" };
  const blob = new Blob([bytes]);
  let bmp;
  try { bmp = await createImageBitmap(blob, { imageOrientation: "from-image" }); } catch {
    try { bmp = await createImageBitmap(blob); } catch { return { ok: false, code: "image_unreadable" }; }
  }
  try {
    const long = Math.max(bmp.width, bmp.height);
    const k = Math.min(1, DOC_LIMITS.imageLongSide / long);
    const w = Math.max(1, Math.round(bmp.width * k)), h = Math.max(1, Math.round(bmp.height * k));
    const canvas = new OffscreenCanvas(w, h);
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(bmp, 0, 0, w, h);
    const out = await canvas.convertToBlob({ type: "image/jpeg", quality: QUALITY });
    return { ok: true, mode: "image", images: [{ n: 1, w, h, small: long < DOC_LIMITS.imageSmall, buffer: await out.arrayBuffer() }], totalPages: 1 };
  } catch {
    return { ok: false, code: "image_unreadable" };
  } finally {
    bmp.close();
  }
}

self.onmessage = async (ev) => {
  const { id, name, buffer } = ev.data || {};
  if (!(buffer instanceof ArrayBuffer)) return; // PDF.js shares this channel: anything that is not a file to read is not ours
  try {
    const bytes = new Uint8Array(buffer);
    const c = classifyFile({ name, size: bytes.length, bytes });
    if (!c.ok) return reply(id, c);
    const r = c.kind === "pdf" ? await readPdf(bytes, id) : c.kind === "image" ? await readImage(bytes) : c.kind === "xlsx" ? await readWorkbook(bytes, { readXlsx, unzipSync }) : readCsv(bytes);
    if (!r.ok) return reply(id, r);
    if (r.mode === "image") return reply(id, { ok: true, kind: c.kind, mode: "image", totalPages: r.totalPages, images: r.images }, r.images.map((i) => i.buffer));
    const chosen = new Set(pickOfferPages(r.pages));
    return reply(id, {
      ok: true, kind: c.kind, mode: "text", totalPages: r.totalPages || r.pages.length, skipped: r.skipped || [],
      pages: r.pages.map((p) => ({ n: p.n, label: p.label || "", text: p.text, selected: chosen.has(p.n) })),
    });
  } catch {
    return reply(id, { ok: false, code: "unreadable" });
  }
};
