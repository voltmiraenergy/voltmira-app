import { test } from "node:test";
import assert from "node:assert/strict";
import { unzipSync } from "fflate";
import { DOC_LIMITS, imageSize, sniff, classifyFile, checkXlsxArchive, hiddenSheetNames, decodeText, cleanText } from "./docLimits.js";
import { makeXlsx, bombXlsx, liarXlsx, withMacro, withManyParts, withHiddenSheet } from "./xlsxFixtures.testutil.js";

const b = (s) => new TextEncoder().encode(s);
const rows = [["Item", "Qty"], ["Panou", 12]];

test("a file is known by its first bytes", () => {
  assert.equal(sniff(b("%PDF-1.7\n1 0 obj")), "pdf");
  assert.equal(sniff(makeXlsx([{ name: "A", rows }])), "zip");
  assert.equal(sniff(Uint8Array.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0, 0])), "ole");
  assert.equal(sniff(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 1, 2])), "image");
  assert.equal(sniff(Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0, 0])), "image");
  assert.equal(sniff(b("RIFF\0\0\0\0WEBPVP8 ")), "image");
  assert.equal(sniff(b("Item;Qty;Pret\nPanou;12;1150\n")), "text");
  assert.equal(sniff(Uint8Array.from([1, 2, 3, 0, 5, 6, 7, 8])), "unknown");
  assert.equal(sniff(Uint8Array.of(1, 2)), "unknown");
});

test("each file is accepted for what it is, or refused with a code that names the way out", () => {
  const xlsx = makeXlsx([{ name: "A", rows }]);
  assert.deepEqual(classifyFile({ name: "oferta.xlsx", size: xlsx.length, bytes: xlsx }), { ok: true, kind: "xlsx" });
  assert.deepEqual(classifyFile({ name: "oferta.PDF", bytes: b("%PDF-1.4 ...") }), { ok: true, kind: "pdf" });
  assert.deepEqual(classifyFile({ name: "oferta.csv", bytes: b("a;b\n1;2\n") }), { ok: true, kind: "csv" });
  assert.deepEqual(classifyFile({ name: "x.pdf", bytes: new Uint8Array(0) }), { ok: false, code: "empty" });
  assert.deepEqual(classifyFile({ name: "x.pdf", size: DOC_LIMITS.fileBytes + 1 }), { ok: false, code: "too_large" });
  assert.deepEqual(classifyFile({ name: "x.xls", bytes: b("whatever") }), { ok: false, code: "unsupported_format", format: "xls" });
  assert.deepEqual(classifyFile({ name: "x.xlsm", bytes: xlsx }), { ok: false, code: "unsupported_format", format: "xlsm" });
  assert.deepEqual(classifyFile({ name: "x.docx", bytes: xlsx }), { ok: false, code: "unsupported_format", format: "docx" });
  assert.deepEqual(classifyFile({ name: "x.heic", bytes: b("....") }), { ok: false, code: "unsupported_format", format: "heic" });
  assert.deepEqual(classifyFile({ name: "locked.xlsx", bytes: Uint8Array.from([0xd0, 0xcf, 0x11, 0xe0, 0, 0, 0, 0]) }), { ok: false, code: "encrypted_or_old" });
  assert.deepEqual(classifyFile({ name: "foto.jpg", bytes: Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 1, 2]) }), { ok: true, kind: "image" }, "a photo of the pages is read as a picture");
  assert.deepEqual(classifyFile({ name: "oferta.pdf", bytes: Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, 1, 2]) }), { ok: true, kind: "image" }, "by its first bytes, not its name");
  assert.deepEqual(classifyFile({ name: "IMG_0001.HEIC", size: 2e6 }), { ok: false, code: "unsupported_format", format: "heic" });
  assert.deepEqual(classifyFile({ name: "poza.png", size: 2e6 }), { ok: true, kind: "image" });
  assert.deepEqual(classifyFile({ name: "oferta.pdf", bytes: b("a;b\n1;2\n") }), { ok: false, code: "unreadable_type" }, "a text file called .pdf is not a PDF");
  const bigZip = new Uint8Array(DOC_LIMITS.xlsxBytes + 1); bigZip.set([0x50, 0x4b, 0x03, 0x04]);
  assert.deepEqual(classifyFile({ name: "oferta.xlsx", bytes: bigZip }), { ok: false, code: "too_large" }, "size is taken from the bytes when no size is given");
  assert.deepEqual(classifyFile({ name: "oferta.xlsx", size: DOC_LIMITS.xlsxBytes + 1 }), { ok: false, code: "too_large" }, "and a workbook over 5 MB is refused before it is read");
});

test("an archive is judged by what it declares, without inflating anything", () => {
  assert.equal(checkXlsxArchive(makeXlsx([{ name: "A", rows }]), unzipSync).ok, true);
  assert.equal(checkXlsxArchive(makeXlsx([{ name: "A", rows }], { deflated: true }), unzipSync).ok, true);
  assert.deepEqual(checkXlsxArchive(b("not a zip at all"), unzipSync), { ok: false, code: "not_xlsx" });
  assert.deepEqual(checkXlsxArchive(bombXlsx(60), unzipSync), { ok: false, code: "too_large_inflated" });
  assert.deepEqual(checkXlsxArchive(withMacro(), unzipSync), { ok: false, code: "has_macros" });
  assert.deepEqual(checkXlsxArchive(withManyParts(DOC_LIMITS.xlsxParts + 5), unzipSync), { ok: false, code: "too_many_parts" });
});

test("an archive that declares less than it inflates to cannot make the reader allocate more", () => {
  // the declared size is what the inflater is held to: the part comes out cut at the declaration, never longer
  const lie = liarXlsx(20);
  assert.equal(checkXlsxArchive(lie, unzipSync).ok, true, "the pre-check believes the declaration...");
  assert.equal(unzipSync(lie)["xl/worksheets/sheet1.xml"].length, 1000, "...and the inflater holds the part to it (20 MB of data, 1000 bytes out)");
});

test("hidden sheets are named from the workbook part, whatever the attribute order or quoting", () => {
  assert.deepEqual(hiddenSheetNames('<sheets><sheet name="Oferta" sheetId="1" r:id="rId1"/><sheet name="Costuri" sheetId="2" state="hidden" r:id="rId2"/></sheets>'), ["Costuri"]);
  assert.deepEqual(hiddenSheetNames("<sheets><sheet state='veryHidden' name='A &amp; B' sheetId='3'/></sheets>"), ["A & B"]);
  assert.deepEqual(hiddenSheetNames('<sheets><sheet name="Vizibil" state="visible" sheetId="1"/></sheets>'), []);
  assert.deepEqual(hiddenSheetNames("<sheets><sheet name='&#x218;ablon' sheetId='1' state='hidden'/></sheets>"), ["Șablon"]);
  assert.deepEqual(hiddenSheetNames(""), []);
  assert.deepEqual(hiddenSheetNames(null), []);
});

test("a hidden sheet in a real archive is found from its workbook part", () => {
  const wb = withHiddenSheet([{ name: "Oferta", rows }]);
  const xml = new TextDecoder().decode(unzipSync(wb, { filter: (f) => f.name === "xl/workbook.xml" })["xl/workbook.xml"]);
  assert.deepEqual(hiddenSheetNames(xml), ["Costuri interne"]);
});

test("text is decoded as UTF-8 when it is, else as the code page that fits", () => {
  assert.deepEqual(decodeText(b("Preț: 1150 lei, panou fotovoltaic")), { text: "Preț: 1150 lei, panou fotovoltaic", encoding: "utf-8" });
  const cyr1251 = Uint8Array.from([0xd1, 0xee, 0xeb, 0xed, 0xe5, 0xf7, 0xed, 0xe0, 0xff, 0x20, 0xef, 0xe0, 0xed, 0xe5, 0xeb, 0xfc]);  // "Солнечная панель"
  assert.equal(decodeText(cyr1251).encoding, "windows-1251");
  assert.equal(decodeText(cyr1251).text, "Солнечная панель");
  const ro1250 = Uint8Array.from([0x50, 0x72, 0x65, 0xfe, 0x3a, 0x20, 0xe3, 0x6e, 0x20, 0xee, 0x6e, 0xe2]);  // "Preț: ăn înâ" in windows-1250
  assert.equal(decodeText(ro1250).encoding, "windows-1250");
  assert.match(decodeText(ro1250).text, /Pre[țţ]/, "Windows-1250 has the cedilla form of t; quote checks fold the two (lib/studyPages.js)");
});

test("control characters never reach the preview or the model", () => {
  assert.equal(cleanText("a\u0000b\u0007c\td\ne‮f​g"), "abc\td\nefg");
  assert.equal(cleanText("x".repeat(9000)).length, DOC_LIMITS.charsPerPage);
  assert.equal(cleanText(null), "");
});

test("a picture's size is read from its header alone, so a picture too big to decode is refused before it is", () => {
  const png = new Uint8Array(40); png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 0x0f, 0xa0, 0, 0, 0x0b, 0xb8]);
  assert.deepEqual(imageSize(png), { w: 4000, h: 3000 });
  // a JPEG: start, an APP0 segment of 16 bytes, then the frame header (height 1200, width 1600)
  const jpg = new Uint8Array(64); jpg.set([0xff, 0xd8, 0xff, 0xe0, 0, 16]); jpg.set([0xff, 0xc0, 0, 17, 8, 0x04, 0xb0, 0x06, 0x40, 3], 20);
  assert.deepEqual(imageSize(jpg), { w: 1600, h: 1200 });
  const vp8x = new Uint8Array(40); vp8x.set([...Buffer.from("RIFF"), 0, 0, 0, 0, ...Buffer.from("WEBPVP8X")]); vp8x.set([0x3f, 0x1f, 0x00, 0xff, 0x0f, 0x00], 24);
  assert.deepEqual(imageSize(vp8x), { w: 8000, h: 4096 });
  const bomb = png.slice(); bomb.set([0, 1, 0x86, 0xa0, 0, 1, 0x86, 0xa0], 16);
  const s = imageSize(bomb);
  assert.ok(s.w * s.h > DOC_LIMITS.imagePixels, "100,000 by 100,000 is refused");
  assert.equal(imageSize(Uint8Array.from([0xff, 0xd8, 0xff, 0xda, ...new Array(40).fill(0)])), null, "image data before any frame header");
  assert.equal(imageSize(new Uint8Array(10)), null);
});
