// lib/docLimits.js — what a proposal file may be, decided BEFORE anything is parsed. Pure; runs in the browser and in Node.
//
// A proposal is a document from a third party, so every limit here is a way to say no early: by size, by what the first bytes
// are (not what the file is called), by what the archive declares it will inflate to. Anything refused comes back as a code
// the page words in the visitor's language, naming what to do instead (export to .xlsx, CSV or PDF).

export const DOC_LIMITS = {
  fileBytes: 15 * 1024 * 1024,          // any file
  csvBytes: 2 * 1024 * 1024,
  xlsxBytes: 5 * 1024 * 1024,           // compressed
  xlsxUncompressed: 40 * 1024 * 1024,   // declared by the archive, summed over its parts
  xlsxPartBytes: 25 * 1024 * 1024,      // declared, any one part
  xlsxParts: 400,
  sheets: 20, rows: 5000, cols: 60,
  pdfPagesRead: 60,
  pagesSent: 12, charsPerPage: 7000, charsSent: 84000,
  parseMs: 20000,
  // pictures: a scan's pages or a photo of them, redrawn in the Worker as JPEG with the long side at most this (what Claude reads
  // without scaling it down again), and a picture whose header claims more pixels than this is refused before it is decoded
  imageLongSide: 1568, imagePixels: 50_000_000, imageSmall: 1000, renderMs: 45000,
};

/**
 * Pictures sent for reading: the host takes a request body of at most 4.5 MB, so all the pictures of one document together stay under
 * 3.4 million base64 characters (about 2.5 MB of JPEG), and one page under 1.4 million. The browser draws pages at DOC_LIMITS.imageLongSide
 * on the long side and lowers the JPEG quality until a document fits; the route refuses what does not.
 */
export const IMAGE_LIMITS = { bodyBytes: 3_600_000, pageChars: 1_400_000, totalChars: 3_400_000 };

/**
 * A picture's width and height as its header states them (JPEG, PNG or WebP), read without decoding it, or null when the header
 * cannot be read. Lets a picture that would need gigabytes once decoded be refused first.
 */
export function imageSize(bytes) {
  const u = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
  if (u.length < 30) return null;
  const be16 = (i) => (u[i] << 8) | u[i + 1], le16 = (i) => u[i] | (u[i + 1] << 8), le24 = (i) => u[i] | (u[i + 1] << 8) | (u[i + 2] << 16);
  const be32 = (i) => ((u[i] << 24) >>> 0) + (u[i + 1] << 16) + (u[i + 2] << 8) + u[i + 3];
  const ok = (w, h) => (w > 0 && h > 0 ? { w, h } : null);
  if (u[0] === 0x89 && u[1] === 0x50 && u[2] === 0x4e && u[3] === 0x47) return ok(be32(16), be32(20));
  if (u[0] === 0xff && u[1] === 0xd8) {
    let i = 2;
    while (i + 9 < u.length) {
      if (u[i] !== 0xff) { i++; continue; }
      const m = u[i + 1];
      if (m === 0xff) { i++; continue; }
      if (m === 0x01 || (m >= 0xd0 && m <= 0xd8)) { i += 2; continue; }
      if (m === 0xd9 || m === 0xda) return null;   // the image data starts before any frame header: not a JPEG we can size
      if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) return ok(be16(i + 7), be16(i + 5));
      i += 2 + be16(i + 2);
    }
    return null;
  }
  const tag = (i) => String.fromCharCode(u[i], u[i + 1], u[i + 2], u[i + 3]);
  if (tag(0) === "RIFF" && tag(8) === "WEBP") {
    const chunk = tag(12);
    if (chunk === "VP8X") return ok(1 + le24(24), 1 + le24(27));
    if (chunk === "VP8L") { const [b0, b1, b2, b3] = [u[21], u[22], u[23], u[24]]; return ok(1 + (((b1 & 0x3f) << 8) | b0), 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6))); }
    if (chunk === "VP8 ") return ok(le16(26) & 0x3fff, le16(28) & 0x3fff);
  }
  return null;
}

/** What the first bytes say a file is: "pdf", "zip" (an .xlsx is one), "ole" (old .xls or an encrypted workbook), "image", "text", "unknown". */
export function sniff(bytes) {
  const u = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
  if (u.length < 4) return "unknown";
  const head = String.fromCharCode(...u.subarray(0, Math.min(1024, u.length)));
  if (head.includes("%PDF-")) return "pdf";
  if (u[0] === 0x50 && u[1] === 0x4b && (u[2] === 0x03 || u[2] === 0x05) ) return "zip";
  if (u[0] === 0xd0 && u[1] === 0xcf && u[2] === 0x11 && u[3] === 0xe0) return "ole";
  if (u[0] === 0xff && u[1] === 0xd8 && u[2] === 0xff) return "image";
  if (u[0] === 0x89 && u[1] === 0x50 && u[2] === 0x4e && u[3] === 0x47) return "image";
  if (head.startsWith("RIFF") && head.slice(8, 12) === "WEBP") return "image";
  // text: mostly printable, no NUL bytes in the start
  const n = Math.min(u.length, 4096); let odd = 0;
  for (let i = 0; i < n; i++) { const c = u[i]; if (c === 0) return "unknown"; if (c < 9 || (c > 13 && c < 32)) odd++; }
  return odd / n < 0.02 ? "text" : "unknown";
}

const EXT_UNSUPPORTED = {
  xls: "xls", xlsb: "xlsb", xlsm: "xlsm", xltx: "xlsx_template", ods: "ods", numbers: "numbers",
  doc: "doc", docx: "docx", odt: "odt", pages: "pages", ppt: "ppt", pptx: "pptx", rtf: "rtf",
  heic: "heic", heif: "heic", gif: "gif", tif: "tiff", tiff: "tiff", bmp: "bmp", zip: "zip", rar: "rar", "7z": "7z",
};

/**
 * Whether a file can be read, and as what.
 * @returns {{ok:true, kind:"pdf"|"xlsx"|"csv"|"image"} | {ok:false, code:string, format?:string}}
 *   codes: empty, too_large, unsupported_format (with `format`), encrypted_or_old, unreadable_type
 * A picture (JPEG, PNG or WebP by its first bytes) is a photo of the pages: the Worker re-draws it, and the person sees and blacks out what is sent.
 */
export function classifyFile({ name = "", size = 0, bytes }) {
  const n = String(name).toLowerCase();
  const ext = n.includes(".") ? n.split(".").pop() : "";
  const len = size || (bytes ? bytes.length : 0);
  if (!len) return { ok: false, code: "empty" };
  if (len > DOC_LIMITS.fileBytes) return { ok: false, code: "too_large" };
  if (EXT_UNSUPPORTED[ext]) return { ok: false, code: "unsupported_format", format: EXT_UNSUPPORTED[ext] };
  const k = bytes ? sniff(bytes) : null;
  if (k === "pdf" || (ext === "pdf" && !bytes)) return { ok: true, kind: "pdf" };
  if (k === "ole") return { ok: false, code: "encrypted_or_old" };
  if (k === "image") return { ok: true, kind: "image" };
  if (!bytes && ["jpg", "jpeg", "png", "webp"].includes(ext)) return { ok: true, kind: "image" };
  if (k === "zip") {
    if (ext && ext !== "xlsx") return { ok: false, code: "unsupported_format", format: ext === "zip" ? "zip" : ext };
    return len > DOC_LIMITS.xlsxBytes ? { ok: false, code: "too_large" } : { ok: true, kind: "xlsx" };
  }
  if (k === "text" && ["csv", "tsv", "txt", ""].includes(ext)) return len > DOC_LIMITS.csvBytes ? { ok: false, code: "too_large" } : { ok: true, kind: "csv" };
  if (!bytes) {   // by name and size alone, before the file is read
    if (ext === "xlsx") return len > DOC_LIMITS.xlsxBytes ? { ok: false, code: "too_large" } : { ok: true, kind: "xlsx" };
    if (["csv", "tsv", "txt"].includes(ext)) return len > DOC_LIMITS.csvBytes ? { ok: false, code: "too_large" } : { ok: true, kind: "csv" };
  }
  return { ok: false, code: "unreadable_type" };
}

/**
 * An .xlsx archive's declared sizes, checked WITHOUT inflating anything. `unzipSync` is fflate's: its `filter` sees each part's
 * name and declared sizes before it decides to inflate, and returning false skips the part. An archive that declares less than it
 * inflates to is stopped by the inflater itself (it cannot write past the declared size).
 * @param {Uint8Array} bytes
 * @param {(data: Uint8Array, opts: {filter: (f: any) => boolean}) => object} unzipSync
 * @returns {{ok:true, parts:number, uncompressed:number} | {ok:false, code:"not_xlsx"|"too_many_parts"|"too_large_inflated"|"has_macros"}}
 */
export function checkXlsxArchive(bytes, unzipSync) {
  let parts = 0, total = 0, biggest = 0, workbook = false, macros = false;
  try {
    unzipSync(bytes, {
      filter: (f) => {
        parts++; total += Number(f.originalSize) || 0; biggest = Math.max(biggest, Number(f.originalSize) || 0);
        if (f.name === "xl/workbook.xml") workbook = true;
        if (/(^|\/)vbaProject\.bin$/i.test(f.name)) macros = true;
        return false;
      },
    });
  } catch { return { ok: false, code: "not_xlsx" }; }
  if (!workbook) return { ok: false, code: "not_xlsx" };
  if (macros) return { ok: false, code: "has_macros" };
  if (parts > DOC_LIMITS.xlsxParts) return { ok: false, code: "too_many_parts" };
  if (total > DOC_LIMITS.xlsxUncompressed || biggest > DOC_LIMITS.xlsxPartBytes) return { ok: false, code: "too_large_inflated" };
  return { ok: true, parts, uncompressed: total };
}

const decodeAttr = (s) => String(s)
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
  .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

/**
 * The names of the sheets a workbook marks hidden or very hidden, from the text of xl/workbook.xml. The reader returns hidden
 * sheets like any other, and an installer's hidden sheet is often its own cost and margin working, so they are left out and listed.
 * Reads only the `name` and `state` attributes of the <sheet> tags of that one small part.
 */
export function hiddenSheetNames(workbookXml) {
  const out = [];
  for (const tag of String(workbookXml || "").match(/<sheet\b[^>]*>/g) || []) {
    const name = /\bname\s*=\s*"([^"]*)"/.exec(tag) || /\bname\s*=\s*'([^']*)'/.exec(tag);
    const state = /\bstate\s*=\s*"([^"]*)"/.exec(tag) || /\bstate\s*=\s*'([^']*)'/.exec(tag);
    if (name && state && /^(hidden|veryhidden)$/i.test(state[1])) out.push(decodeAttr(name[1]));
  }
  return out;
}

/** Text as it is read from a CSV: UTF-8 when it is, else the legacy code page that fits (Cyrillic or Central European). */
export function decodeText(bytes) {
  const u = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes || []);
  try { return { text: new TextDecoder("utf-8", { fatal: true }).decode(u), encoding: "utf-8" }; } catch { /* a legacy code page */ }
  const cyr = new TextDecoder("windows-1251").decode(u), ce = new TextDecoder("windows-1250").decode(u);
  const nCyr = (cyr.match(/[А-Яа-яЁё]/g) || []).length, nCe = (ce.match(/[ăâîșțĂÂÎȘȚşţŞŢ]/g) || []).length;
  return nCyr > nCe ? { text: cyr, encoding: "windows-1251" } : { text: ce, encoding: "windows-1250" };
}

/** Text with control characters removed (tabs and line breaks kept), and no more than `max` characters. */
export const cleanText = (s, max = DOC_LIMITS.charsPerPage) => String(s ?? "").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f​-‏‪-‮⁦-⁩﻿]/g, "").slice(0, max);
