// lib/uploadCheck.js — is this upload what it says it is, and small enough to take.
//
// An uploaded file is untrusted input. The type the browser declares and the name it carries are chosen by whoever sent it, so
// neither is believed: the first bytes decide (the "magic number"), and only four kinds are accepted: PDF, JPEG, PNG, WebP.
// Anything else (an executable, an SVG with script in it, an HTML page, a zip) is refused before any code reads it further.
//
// The size limit is the platform's, not a taste: a serverless function on Vercel takes a request body of at most 4.5 MB, so a
// file is at most 4 MB (the form's own overhead is the rest). Photos are shrunk in the browser before they are sent. Pure.

export const MAX_FILE_BYTES = 4 * 1024 * 1024;
export const MAX_FILES = 3;
export const MAX_PDF_PAGES = 12;

const startsWith = (b, sig, at = 0) => sig.every((v, i) => b[at + i] === v);

/** What the first bytes say the file is: { kind: "pdf"|"image", mime } or null. */
export function sniffKind(bytes) {
  const b = bytes;
  if (!b || b.length < 12) return null;
  if (startsWith(b, [0x25, 0x50, 0x44, 0x46, 0x2d])) return { kind: "pdf", mime: "application/pdf" };                     // %PDF-
  if (startsWith(b, [0xff, 0xd8, 0xff])) return { kind: "image", mime: "image/jpeg" };
  if (startsWith(b, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return { kind: "image", mime: "image/png" };
  if (startsWith(b, [0x52, 0x49, 0x46, 0x46]) && startsWith(b, [0x57, 0x45, 0x42, 0x50], 8)) return { kind: "image", mime: "image/webp" }; // RIFF....WEBP
  return null;
}

/**
 * @param {{ bytes: Uint8Array, size?: number }} f  the whole file (size defaults to its length)
 * @returns {{ ok: true, kind: "pdf"|"image", mime: string } | { ok: false, code: "empty"|"too_large"|"bad_type" }}
 */
export function checkUpload({ bytes, size }) {
  const n = Number.isFinite(size) ? size : bytes?.length || 0;
  if (!(n > 0)) return { ok: false, code: "empty" };
  if (n > MAX_FILE_BYTES) return { ok: false, code: "too_large" };
  const k = sniffKind(bytes);
  return k ? { ok: true, ...k } : { ok: false, code: "bad_type" };
}
