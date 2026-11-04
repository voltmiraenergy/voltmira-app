// lib/xlsxFixtures.testutil.js — workbooks for tests, built from raw OOXML (no spreadsheet library), including the hostile ones.
// Only tests import this. Everything in it is invented.
import zlib from "node:zlib";
import { zip, unzip, crc32 } from "./zip.js";
import { buildXlsx } from "./xlsx.js";

const dec = new TextDecoder();

/** A ZIP whose parts are DEFLATED, as Excel writes them (lib/zip.js only stores). `lie` sets the declared size of a part. */
export function deflateZip(files, { lie = {} } = {}) {
  const enc = new TextEncoder(), locals = [], centrals = []; let off = 0;
  for (const f of files) {
    const name = Buffer.from(enc.encode(f.name)), raw = Buffer.from(f.data), comp = zlib.deflateRawSync(raw), crc = crc32(raw);
    const declared = lie[f.name] != null ? lie[f.name] : raw.length;
    const lh = Buffer.alloc(30 + name.length);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(0x0800, 6); lh.writeUInt16LE(8, 8);
    lh.writeUInt32LE(crc, 14); lh.writeUInt32LE(comp.length, 18); lh.writeUInt32LE(declared, 22); lh.writeUInt16LE(name.length, 26); name.copy(lh, 30);
    const ch = Buffer.alloc(46 + name.length);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE(20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(0x0800, 8); ch.writeUInt16LE(8, 10);
    ch.writeUInt32LE(crc, 16); ch.writeUInt32LE(comp.length, 20); ch.writeUInt32LE(declared, 24); ch.writeUInt16LE(name.length, 28); ch.writeUInt32LE(off, 42); name.copy(ch, 46);
    locals.push(lh, comp); centrals.push(ch); off += lh.length + comp.length;
  }
  const cd = Buffer.concat(centrals), end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(off, 16);
  return new Uint8Array(Buffer.concat([...locals, cd, end]));
}

/** The parts of a workbook built by lib/xlsx.js, as [{name, data}] to change and re-zip. */
export function partsOf(sheets) { return unzip(buildXlsx(sheets)).map((f) => ({ name: f.name, data: f.data })); }
const text = (part) => (typeof part.data === "string" ? part.data : dec.decode(part.data));

/** A plain workbook, stored or deflated. */
export function makeXlsx(sheets, { deflated = false } = {}) {
  const parts = partsOf(sheets);
  return deflated ? deflateZip(parts) : zip(parts);
}

const SHEET_NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const cellXml = (v, r) => (typeof v === "string" ? `<c r="${r}" t="inlineStr"><is><t>${v.replace(/&/g, "&amp;").replace(/</g, "&lt;")}</t></is></c>` : `<c r="${r}"><v>${v}</v></c>`);

/** A workbook with an extra sheet marked hidden (or veryHidden), holding the given rows, and optionally a formula cell with a cached value. */
export function withHiddenSheet(sheets, { name = "Costuri interne", state = "hidden", rows = [["marja interna 31%"]], formula = null } = {}) {
  const parts = partsOf(sheets);
  const wb = parts.find((p) => p.name === "xl/workbook.xml"), rels = parts.find((p) => p.name === "xl/_rels/workbook.xml.rels");
  wb.data = text(wb).replace("</sheets>", `<sheet name="${name.replace(/&/g, "&amp;")}" sheetId="99" state="${state}" r:id="rId99"/></sheets>`);
  rels.data = text(rels).replace("</Relationships>", `<Relationship Id="rId99" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet99.xml"/></Relationships>`);
  const body = rows.map((row, i) => `<row r="${i + 1}">${row.map((v, j) => cellXml(v, String.fromCharCode(65 + j) + (i + 1))).join("")}${i === 0 && formula ? `<c r="Z1"><f>${formula.f}</f><v>${formula.v}</v></c>` : ""}</row>`).join("");
  parts.push({ name: "xl/worksheets/sheet99.xml", data: `<?xml version="1.0"?><worksheet xmlns="${SHEET_NS}"><sheetData>${body}</sheetData></worksheet>` });
  return zip(parts);
}

/** A visible sheet holding a formula whose cached result differs from what the formula would compute. */
export function withFormulaCell({ formula = "SUM(1,2)", cached = 999 } = {}) {
  const parts = partsOf([{ name: "Oferta", rows: [["Total"]] }]);
  const s = parts.find((p) => p.name === "xl/worksheets/sheet1.xml");
  s.data = text(s).replace("</sheetData>", `<row r="9"><c r="A9" t="inlineStr"><is><t>Formula</t></is></c><c r="B9"><f>${formula}</f><v>${cached}</v></c></row></sheetData>`);
  return zip(parts);
}

/** An archive of a few KB that declares (honestly) `mb` megabytes for one sheet: a decompression bomb. */
export function bombXlsx(mb) {
  const parts = partsOf([{ name: "Oferta", rows: [["a", 1]] }]).filter((p) => p.name !== "xl/worksheets/sheet1.xml");
  const big = Buffer.alloc(mb * 1024 * 1024, 0x20);
  parts.push({ name: "xl/worksheets/sheet1.xml", data: Buffer.concat([Buffer.from(`<?xml version="1.0"?><worksheet xmlns="${SHEET_NS}"><sheetData>`), big, Buffer.from("</sheetData></worksheet>")]) });
  return deflateZip(parts);
}

/** The same bomb, but the archive claims the sheet is 1000 bytes. */
export function liarXlsx(mb) {
  const parts = partsOf([{ name: "Oferta", rows: [["a", 1]] }]).filter((p) => p.name !== "xl/worksheets/sheet1.xml");
  const big = Buffer.alloc(mb * 1024 * 1024, 0x20);
  parts.push({ name: "xl/worksheets/sheet1.xml", data: Buffer.concat([Buffer.from(`<?xml version="1.0"?><worksheet xmlns="${SHEET_NS}"><sheetData>`), big, Buffer.from("</sheetData></worksheet>")]) });
  return deflateZip(parts, { lie: { "xl/worksheets/sheet1.xml": 1000 } });
}

/** A workbook with a macro part, and one with a very large number of parts. */
export function withMacro() { return zip([...partsOf([{ name: "Oferta", rows: [["a"]] }]), { name: "xl/vbaProject.bin", data: "x" }]); }
export function withManyParts(n) { return zip([...partsOf([{ name: "Oferta", rows: [["a"]] }]), ...Array.from({ length: n }, (_, i) => ({ name: `xl/extra/p${i}.xml`, data: "<a/>" }))]); }

export const arrayBufferOf = (u8) => u8.buffer.slice(u8.byteOffset, u8.byteOffset + u8.byteLength);
