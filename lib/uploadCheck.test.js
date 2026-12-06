import { test } from "node:test";
import assert from "node:assert/strict";
import { sniffKind, checkUpload, MAX_FILE_BYTES, MAX_FILES } from "./uploadCheck.js";

const bytes = (...head) => Uint8Array.from([...head, ...Array(32).fill(0)]);
const PDF = bytes(0x25, 0x50, 0x44, 0x46, 0x2d, 0x31, 0x2e, 0x37);
const JPG = bytes(0xff, 0xd8, 0xff, 0xe0);
const PNG = bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
const WEBP = Uint8Array.from([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50, 0x56, 0x50, 0x38, 0x20]);

test("PDF, JPEG, PNG and WebP are recognised by their first bytes", () => {
  assert.deepEqual(sniffKind(PDF), { kind: "pdf", mime: "application/pdf" });
  assert.deepEqual(sniffKind(JPG), { kind: "image", mime: "image/jpeg" });
  assert.deepEqual(sniffKind(PNG), { kind: "image", mime: "image/png" });
  assert.deepEqual(sniffKind(WEBP), { kind: "image", mime: "image/webp" });
});

test("everything else is refused, whatever it is called", () => {
  const text = new TextEncoder();
  for (const [name, b] of [
    ["an executable", bytes(0x4d, 0x5a, 0x90, 0x00)],
    ["a zip", bytes(0x50, 0x4b, 0x03, 0x04)],
    ["html", text.encode("<!doctype html><script>alert(1)</script>")],
    ["an svg with script", text.encode('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>')],
    ["plain text named .pdf", text.encode("%PDF is what this file is called, not what it holds")],
    ["a RIFF that is not WebP", Uint8Array.from([0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x41, 0x56, 0x45, 0, 0, 0, 0])],
  ]) assert.deepEqual(checkUpload({ bytes: b }), { ok: false, code: "bad_type" }, name);
});

test("a PDF that has junk before its header is not trusted", () => {
  assert.equal(sniffKind(Uint8Array.from([0x20, 0x25, 0x50, 0x44, 0x46, 0x2d, 0, 0, 0, 0, 0, 0])), null);
});

test("empty and oversized files are refused with their own reasons", () => {
  assert.deepEqual(checkUpload({ bytes: new Uint8Array(0) }), { ok: false, code: "empty" });
  assert.deepEqual(checkUpload({ bytes: PDF, size: MAX_FILE_BYTES + 1 }), { ok: false, code: "too_large" });
  assert.equal(checkUpload({ bytes: PDF, size: MAX_FILE_BYTES }).ok, true, "exactly the limit is fine");
  assert.deepEqual(checkUpload({ bytes: JPG }), { ok: true, kind: "image", mime: "image/jpeg" });
});

test("a file is under the platform's 4.5 MB request limit, and at most three go in one go", () => {
  assert.ok(MAX_FILE_BYTES <= 4 * 1024 * 1024);
  assert.equal(MAX_FILES, 3);
});

test("too-short input is not mistaken for a file", () => {
  assert.equal(sniffKind(Uint8Array.from([0x25, 0x50, 0x44, 0x46, 0x2d])), null);
  assert.equal(sniffKind(null), null);
});
