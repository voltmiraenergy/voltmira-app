import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { PDFDocument, StandardFonts } from "pdf-lib";
import { handleBillRead, billReadEnabled, billReadMock, BILL_LIMITS, MAX_IMAGE_BYTES } from "./billRoute.js";
import { MOCK_BILLS } from "./billMock.js";
import { parsePeriods, consumptionFromBills } from "./billPeriods.js";
import { MAX_FILE_BYTES } from "./uploadCheck.js";

const RO = fs.readFileSync(new URL("./fixtures/bill-ro.txt", import.meta.url), "utf8");
const ON = { BILL_READ: "on", ANTHROPIC_API_KEY: "test-key-not-real" };
const f = (value, quote, page = 1) => ({ value, page, quote });
const e = (value, unit, quote) => ({ value, unit, page: 1, quote });
const RAW = {
  is_electricity_bill: true, supplier: f("Energia Exemplu SA", "Furnizor: Energia Exemplu SA"),
  period_start: f("2026-03-01", "Perioada de facturare: 01.03.2026 - 31.03.2026"), period_end: f("2026-03-31", "Perioada de facturare: 01.03.2026 - 31.03.2026"),
  consumption: e(420, "kWh", "Consum facturat: 420 kWh"), day_consumption: { value: null, unit: "none", page: null, quote: "" }, night_consumption: { value: null, unit: "none", page: null, quote: "" },
  meter_previous: f(12450, "Index vechi: 12 450 Index nou: 12 870"), meter_current: f(12870, "Index vechi: 12 450 Index nou: 12 870"), meter_multiplier: { value: null, page: null, quote: "" },
  tariff: { value: 3.75, currency: "lei", page: 1, quote: "Tarif: 3,75 lei/kWh" }, amount_due: { value: 1692.5, currency: "lei", page: 1, quote: "Total de plata: 1 692,50 lei" },
};

/** A real PDF with a text layer, made in memory from the invented Romanian bill (plain ASCII, so the standard font can draw it). */
async function billPdf(text = RO, pages = 1) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (let p = 0; p < pages; p++) {
    const page = doc.addPage([595, 842]);
    text.split("\n").forEach((line, i) => page.drawText(line, { x: 40, y: 790 - i * 18, size: 11, font }));
  }
  return doc.save();
}
async function blankPdf() {
  const doc = await PDFDocument.create();
  doc.addPage([595, 842]);
  return doc.save();
}

const post = (parts, { headers = {} } = {}) => {
  const form = new FormData();
  for (const [k, v] of Object.entries(parts)) form.append(k, v);
  return new Request("http://localhost/api/bill-read", { method: "POST", body: form, headers });
};
const file = (bytes, name = "bill.pdf", type = "application/pdf") => new File([bytes], name, { type });
const calls = () => { const c = { n: 0, req: null, limited: [] }; return c; };
const rig = (over = {}) => {
  const c = calls();
  const deps = {
    env: ON, ip: "1.2.3.4",
    limited: async (key) => { c.limited.push(key); return false; },
    client: { messages: { create: async (req) => { c.n++; c.req = req; return { stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify(RAW) }] }; } } },
    ...over,
  };
  return { c, deps };
};
const body = async (res) => res.json();

test("the page can ask whether reading is on, and it is only on with both the switch and the key", async () => {
  assert.equal(billReadEnabled({}), false);
  assert.equal(billReadEnabled({ BILL_READ: "on" }), false);
  assert.equal(billReadEnabled({ ANTHROPIC_API_KEY: "k" }), false);
  assert.equal(billReadEnabled(ON), true);
  const off = await handleBillRead(new Request("http://localhost/api/bill-read"), { env: {}, limited: async () => false, client: null });
  assert.deepEqual(await body(off), { enabled: false, maxBytes: MAX_FILE_BYTES, maxFiles: 3 });
  const on = await handleBillRead(new Request("http://localhost/api/bill-read"), { env: ON, limited: async () => false, client: null });
  assert.equal((await body(on)).enabled, true);
  assert.equal(on.headers.get("cache-control"), "no-store");
});

test("switched off, a bill is refused before it is read", async () => {
  const { c, deps } = rig({ env: {} });
  const res = await handleBillRead(post({ consent: "yes", file: file(await billPdf()) }), deps);
  assert.equal(res.status, 503);
  assert.deepEqual(await body(res), { error: "unavailable" });
  assert.equal(c.n, 0);
});

test("a real PDF with a text layer is read, and its quotes are checked against the text that was extracted from it", async () => {
  const { c, deps } = rig();
  const res = await handleBillRead(post({ consent: "yes", file: file(await billPdf()) }), deps);
  assert.equal(res.status, 200);
  const out = await body(res);
  assert.equal(out.ok, true);
  assert.equal(out.bill.source, "text");
  assert.equal(out.bill.consumption.value, 420);
  assert.equal(out.bill.consumption.check, "verified", "found in the PDF's own text");
  assert.equal(out.bill.period.days, 31);
  assert.equal(c.n, 1);
  const doc = c.req.messages[0].content[0];
  assert.equal(doc.type, "document");
  assert.match(doc.source.data, /Consum facturat: 420 kWh/);
});

test("without consent nothing is read, and the model is never asked", async () => {
  const { c, deps } = rig();
  for (const parts of [{ file: file(await billPdf()) }, { consent: "no", file: file(await billPdf()) }, { consent: "true", file: file(await billPdf()) }]) {
    const res = await handleBillRead(post(parts), deps);
    assert.equal(res.status, 400);
    assert.deepEqual(await body(res), { error: "consent_required" });
  }
  assert.equal(c.n, 0);
});

test("a form with no file, or something that is not a form, is a bad request", async () => {
  const { c, deps } = rig();
  assert.equal((await handleBillRead(post({ consent: "yes", file: "just text" }), deps)).status, 400);
  assert.equal((await handleBillRead(new Request("http://localhost/api/bill-read", { method: "POST", body: "{}", headers: { "content-type": "application/json" } }), deps)).status, 400);
  assert.equal(c.n, 0);
});

test("a file that is not a PDF or a picture is refused by its bytes, whatever it is called", async () => {
  const { c, deps } = rig();
  const exe = file(Uint8Array.from([0x4d, 0x5a, 0x90, 0, 3, 0, 0, 0, 4, 0, 0, 0, 0xff, 0xff]), "bill.pdf", "application/pdf");
  const res = await handleBillRead(post({ consent: "yes", file: exe }), deps);
  assert.equal(res.status, 415);
  assert.deepEqual(await body(res), { error: "bad_type" });
  const html = file(new TextEncoder().encode("<html><script>alert(1)</script></html>"), "bill.jpg", "image/jpeg");
  assert.equal((await handleBillRead(post({ consent: "yes", file: html }), deps)).status, 415);
  assert.equal(c.n, 0);
});

test("a file over the platform's limit is refused, by its size and by what the request says", async () => {
  const { c, deps } = rig();
  const big = file(new Uint8Array(MAX_FILE_BYTES + 1).fill(0x25), "big.pdf");
  assert.equal((await handleBillRead(post({ consent: "yes", file: big }), deps)).status, 413);
  const huge = new Request("http://localhost/api/bill-read", { method: "POST", body: "x", headers: { "content-length": String(MAX_FILE_BYTES * 3) } });
  assert.equal((await handleBillRead(huge, deps)).status, 413);
  assert.equal(c.n, 0);
});

test("a scanned PDF has no text, so it is refused with a clear reason and costs no model call", async () => {
  const { c, deps } = rig();
  const res = await handleBillRead(post({ consent: "yes", file: file(await blankPdf()) }), deps);
  assert.equal(res.status, 422);
  assert.deepEqual(await body(res), { error: "scan_pdf" });
  assert.equal(c.n, 0);
});

test("a PDF of too many pages is refused", async () => {
  const { c, deps } = rig();
  const res = await handleBillRead(post({ consent: "yes", file: file(await billPdf(RO, 13)) }), deps);
  assert.equal(res.status, 413);
  assert.deepEqual(await body(res), { error: "too_many_pages" });
  assert.equal(c.n, 0);
});

test("a damaged PDF is refused, not crashed on", async () => {
  const { c, deps } = rig();
  const broken = file(new TextEncoder().encode("%PDF-1.7\nthis is not a pdf at all, only its first bytes are"));
  const res = await handleBillRead(post({ consent: "yes", file: broken }), deps);
  assert.equal(res.status, 422);
  assert.equal((await body(res)).error, "unreadable_pdf");
  assert.equal(c.n, 0);
});

test("a photo goes to the model as an image, and is read with no text to compare against", async () => {
  const { c, deps } = rig();
  const jpg = file(Uint8Array.from([0xff, 0xd8, 0xff, 0xe0, ...Array(200).fill(7)]), "photo.jpg", "image/jpeg");
  const res = await handleBillRead(post({ consent: "yes", file: jpg }), deps);
  assert.equal(res.status, 200);
  const out = await body(res);
  assert.equal(out.bill.source, "image");
  assert.equal(out.bill.consumption.check, "image");
  assert.equal(c.req.messages[0].content[0].type, "image");
  assert.equal(c.req.messages[0].content[0].source.media_type, "image/jpeg");
  const png = new Uint8Array(MAX_IMAGE_BYTES + 10); png.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  assert.equal((await handleBillRead(post({ consent: "yes", file: file(png, "x.png", "image/png") }), deps)).status, 413);
});

test("past its limits a caller is turned away before anything is read, and every limit has its own key", async () => {
  const { c, deps } = rig({ limited: async (key) => { c0.keys.push(key); return key === "billread:everyone"; } });
  const c0 = { keys: [] };
  const res = await handleBillRead(post({ consent: "yes", file: file(await billPdf()) }), deps);
  assert.equal(res.status, 429);
  assert.deepEqual(await body(res), { error: "rate" });
  assert.deepEqual(c0.keys, ["billread:min:1.2.3.4", "billread:day:1.2.3.4", "billread:everyone"]);
  assert.equal(c.n, 0);
  assert.deepEqual(BILL_LIMITS.perIpMinute, [6, 60_000]);
  assert.ok(BILL_LIMITS.everyoneDay[0] >= BILL_LIMITS.perIpDay[0], "the ceiling is above one person's day");
});

test("what the model gets wrong comes back as a code, with nothing from the document in it", async () => {
  const marker = "ZZ-UNIQUE-BILL-MARKER-ZZ";
  const pdf = await billPdf(RO + "\n" + marker);
  for (const [error, status, reply] of [
    ["auth", 503, Object.assign(new Error(marker), { status: 401 })],
    ["rate", 429, Object.assign(new Error(marker), { status: 429 })],
    ["failed", 502, Object.assign(new Error(marker), { status: 500 })],
  ]) {
    const { deps } = rig({ client: { messages: { create: async () => { throw reply; } } } });
    const res = await handleBillRead(post({ consent: "yes", file: file(pdf) }), deps);
    assert.equal(res.status, status);
    const text = await res.text();
    assert.deepEqual(JSON.parse(text), { error });
    assert.ok(!text.includes(marker), "no document text in an error");
  }
  const { deps } = rig({ client: { messages: { create: async () => ({ stop_reason: "end_turn", content: [{ type: "text", text: JSON.stringify({ ...RAW, is_electricity_bill: false }) }] }) } } });
  const res = await handleBillRead(post({ consent: "yes", file: file(pdf) }), deps);
  assert.equal(res.status, 422);
  assert.deepEqual(await body(res), { error: "not_bill" });
});

test("nothing is stored: the module touches no database, no file system and no cache", () => {
  const src = fs.readFileSync(new URL("./billRoute.js", import.meta.url), "utf8").replace(/\/\/[^\n]*/g, "");
  assert.ok(!/supabase|writeFile|appendFile|createWriteStream|localStorage|\.upsert\(|\.insert\(|console\.(log|error|warn)/.test(src));
  const route = fs.readFileSync(new URL("../app/api/bill-read/route.js", import.meta.url), "utf8").replace(/\/\/[^\n]*/g, "");
  assert.ok(!/supabase|writeFile|console\.(log|error|warn)/.test(route));
});

test("BILL_READ=mock is a development preview: no key, no model, the upload still checked, and off in production", async () => {
  const DEV = { BILL_READ: "mock", NODE_ENV: "development" };
  assert.equal(billReadMock(DEV), true);
  assert.equal(billReadEnabled(DEV), true);
  assert.equal(billReadMock({ BILL_READ: "mock", NODE_ENV: "production" }), false);
  assert.equal(billReadEnabled({ BILL_READ: "mock", NODE_ENV: "production" }), false);
  assert.equal(billReadMock({ BILL_READ: "on", ANTHROPIC_API_KEY: "k", NODE_ENV: "development" }), false, "the real reader is not the preview");

  const deps = { env: DEV, ip: "1.2.3.4", limited: async () => false, client: null };
  assert.equal((await handleBillRead(post({ file: file(await billPdf()) }), deps)).status, 400, "consent is still required");
  assert.equal((await handleBillRead(post({ consent: "yes", file: file(new TextEncoder().encode("not a pdf")) }), deps)).status, 415, "and so is a real PDF or picture");
  const a = await body(await handleBillRead(post({ consent: "yes", file: file(await billPdf()) }), deps));
  const b = await body(await handleBillRead(post({ consent: "yes", file: file(await billPdf()) }), deps));
  assert.equal(a.mock, true);
  assert.notEqual(a.bill.period.start.value, b.bill.period.start.value, "two uploads give two different months");

  const prod = await handleBillRead(post({ consent: "yes", file: file(await billPdf()) }), { ...deps, env: { BILL_READ: "mock", NODE_ENV: "production" } });
  assert.equal(prod.status, 503, "in production the preview does not exist");
});

test("the two invented bills are marked as invented and can be used together for an estimate", () => {
  assert.match(MOCK_BILLS[0].supplier.value, /Synthetic/);
  const list = MOCK_BILLS.map((x) => `${x.period.start.value}:${x.period.end.value}:${x.consumption.value}`).join(";");
  const used = consumptionFromBills(parsePeriods(list).list);
  assert.equal(used.ok, true);
  assert.equal(used.basis, "bills_estimated");
  for (const x of MOCK_BILLS) assert.ok(!/[\u2014\u00b7]/.test(JSON.stringify(x)), "no em dash or middle dot in what the page shows");
});

test("in production the reader is on only with a limiter that is not the live database", () => {
  const PROD = { ...ON, NODE_ENV: "production", SUPABASE_SERVICE_ROLE_KEY: "service-key-not-real" };
  assert.equal(billReadEnabled(PROD), false, "no shared limiter: switched off, not counted in the live database");
  assert.equal(billReadEnabled({ ...PROD, UPSTASH_REDIS_REST_URL: "https://x.upstash.io", UPSTASH_REDIS_REST_TOKEN: "t" }), true);
  assert.equal(billReadEnabled(ON), true, "local development is unchanged");
});
