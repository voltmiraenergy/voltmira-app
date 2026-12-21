// app/_verify/main.js: the /verify page, four steps on one page.
//   1 the offer    files (the offer, its annexes, datasheets; read in the browser, then what would be sent is shown, text or pictures with what
//                  the person blacked out, and the person consents; each document is read on its own and the readings are put together
//                  without ever picking silently between two that differ, lib/docMerge.js), the main numbers typed
//                  by hand (the form opens on "Type the numbers" or at /verify#quick), every line of the offer entered by hand, or an invented
//                  demonstration offer
//   2 the numbers  the numbers that matter as cards, the whole offer below them as a form; values read from a file are confirmed here
//   3 your home    where the roof is and how electricity is used, answered with tiles (pickers.js)
//   4 the verdict  one plain sentence, the four blocks, what it rests on, the promises against our data and the offer sheet (results.js)
// The design of 2026-12-22: the first screen shows the engine's answer for an invented offer instead of a label; while the documents are read,
// the first page goes past under VoltMira's amber scan line (homepage v13) beside the logo loader; the sections under the check (the sun
// above your home, the four steps, the questions people ask) show on the first step only.
// After a result, "the installer answered" brings the offer back to step 2; the next result says what changed.
// Nothing is stored: the offer lives in this page and goes nowhere unless the person downloads, copies or saves it.
import { $, strings, loaderLine } from "./dom.js";
import { classifyFile } from "../../lib/docLimits.js";
import { emptyOffer, normalizeOffer, parseNumberLoose, MAX_DOCS } from "../../lib/offerModel.js";
import { readingOrder, specPages } from "../../lib/docSet.js";
import { mergeReadings } from "../../lib/docMerge.js";
import { readFile } from "./read.js";
import { createPreview } from "./preview.js";
import { createReview } from "./review.js";
import { createCheck } from "./check.js";
import { renderKeyCards } from "./keycards.js";
import { renderUnderstood } from "./understood.js";
import { takeHandoff } from "./handoff.js";
import { renderCompare, removeFromCompare, clearCompare } from "./compare.js";
import DEMOS from "./demoData.json";

const lang = document.documentElement.lang || "ro";
const { t, T } = strings();
const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const ui = {
  fileIn: $("#fileIn"), drop: $("#drop"), addErr: $("#addErr"), addOff: $("#addOff"), addMock: $("#addMock"), manual: $("#manualBtn"), typeBtn: $("#typeBtn"),
  vxFile: $("#vxFile"), vxType: $("#vxType"),
  q: { form: $("#quickForm"), price: $("#qPrice"), cur: $("#qCur"), kwp: $("#qKwp"), ac: $("#qAc"), bat: $("#qBat"), topo: $("#qTopo"), kwh: $("#qKwh"), save: $("#qSave"), pay: $("#qPay"), seller: $("#qSeller"), err: $("#qErr") },
  pv: {
    docs: $("#pvDocs"), addMore: $("#pvAddMore"), addIn: $("#pvAddIn"), docErr: $("#pvDocErr"), pages: $("#pvPages"), masked: $("#pvMasked"), total: $("#pvTotal"),
    imgNote: $("#pvImgNote"), sendImg: $("#pvSendImg"), consent: $("#pvConsent"), consentText: $("#pvConsentText"), go: $("#pvGo"), back: $("#pvBack"), err: $("#pvErr"),
  },
  rv: { banner: $("#rvBanner"), flags: $("#rvFlags"), form: $("#rvForm"), confirm: $("#rvConfirm"), confirmBox: $("#rvConfirmBox"), notice: $("#rvNotice"), err: $("#rvErr"), done: $("#rvDone"), exp: $("#rvExp"), key: $("#rvKey"), more: $("#rvMore"), summary: $("#rvSummary") },
  live: $("#live"),
};

let status = { enabled: false, mock: false, validated: false };
let features = { report: false };   // the paid products in development: shown only where /api/offer-report says the report can be made

// ---------- steps: the step bar has four; the preview of what is sent belongs to the first, the label shows in the section of the third
const ORDER = ["add", "review", "check", "result"];
const BAR = { add: "add", preview: "add", review: "review", check: "check", compare: "result" };
const SECTION = { add: "#stepAdd", preview: "#stepPreview", review: "#stepReview", check: "#stepCheck", compare: "#stepCompare" };
function bar(key) {
  const idx = ORDER.indexOf(key);
  document.querySelectorAll("#steps li").forEach((li, i) => {
    li.classList.toggle("on", i === idx);
    li.classList.toggle("done", i < idx);
    if (i === idx) li.setAttribute("aria-current", "step"); else li.removeAttribute("aria-current");
  });
}
function go(step) {
  for (const [k, sel] of Object.entries(SECTION)) $(sel).hidden = k !== step;
  // what the page says about the check belongs to its first step; once the person is in it, it gets out of the way
  const more = $("#vxMore");
  if (more) more.hidden = step !== "add";
  bar(BAR[step]);
  const sec = $(SECTION[step]);
  sec.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  const h = sec.querySelector("h2");
  if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
}
function applyStatus() {
  ui.drop.hidden = !status.enabled;
  // the first screen's "Choose a file" opens the same file box, so it shows only where a file can be read
  ui.vxFile.hidden = !status.enabled;
  ui.addOff.hidden = !!status.enabled;
  // with no file reading here, typing the numbers is the way in: it becomes the main (amber) button, so the first click never
  // ends at "not switched on"
  for (const b of [ui.vxType, ui.typeBtn]) {
    if (!b) continue;
    b.classList.toggle("btn-amber", !status.enabled);
    b.classList.toggle("btn-ghost", !!status.enabled);
  }
  ui.addMock.hidden = !status.mock;
  ui.rv.exp.hidden = !!status.validated || mode === "manual" || mode === "revise";
}

// ---------- parts
let mode = null;            // where the offer under review came from: "file", "demo", "manual", "revise"
let confirmed = null;       // the offer as confirmed, the one the check assesses
const preview = createPreview(ui.pv, t, lang);
// "what we understood" (Phase 7): one sentence above the cards, and how many questions about the home step 3 will put (check.js planFor)
const drawCards = () => {
  const o = review.getOffer();
  let asked = null;
  try { asked = check.planFor(o).ask.length; } catch { asked = null; }
  renderUnderstood(ui.rv.summary, o, { t, lang, asked });
  renderKeyCards(ui.rv.key, o, { t, lang, onFix: () => { ui.rv.more.open = true; ui.rv.more.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" }); } });
};
const review = createReview({ ...ui.rv }, t, lang, { onChange: () => drawCards() });
const check = createCheck({
  t, T, lang, getOffer: () => confirmed, back: () => go("review"), announce: (m) => { ui.live.textContent = m; },
  onRevise: () => { check.markRevision(); openReview(normalizeOffer(JSON.parse(JSON.stringify(confirmed))), [], { revise: true }); },
  features: () => features, onShowCompare: () => showCompare(),
  onStage: (s) => bar(s === "result" ? "result" : "check"),
});

// ---------- the comparison (in development): up to three checked offers, kept in this tab only
function showCompare() {
  renderCompare($("#cpBox"), { t, lang, onRemove: (i) => { removeFromCompare(i); showCompare(); } });
  go("compare");
}
$("#cpAdd").addEventListener("click", () => { check.forget(); check.reset(); go("add"); });
$("#cpClear").addEventListener("click", () => { clearCompare(); showCompare(); });

/** Step 2 for an offer: the cards, the form (open when the person types the whole offer or revises it), the confirmation when values were read. */
function openReview(offer, flags, ctx) {
  mode = ctx.manual ? "manual" : ctx.revise ? "revise" : ctx.demo ? "demo" : "file";
  review.show(offer, flags, ctx);
  // the whole offer opens when the person types it, revises it, or has values to choose between two documents
  ui.rv.more.open = mode === "manual" || mode === "revise" || review.conflicts() > 0;
  // a value the person typed is theirs already; values read from a document (or a demonstration's) are confirmed against it
  ui.rv.confirmBox.hidden = mode === "manual" || mode === "revise";
  applyStatus();
  drawCards();
  go("review");
}

// ---------- step 1: files. Each is read in the browser (read.js) and added to the check's documents; the preview opens once one is in
const say = (key, params) => { ui.live.textContent = t(key, params); };
const failText = (r) => { const key = "er_" + (r.code || "unreadable"); return T[key] != null ? t(key, { format: r.format ? "." + r.format : "" }) : t("er_unreadable"); };
async function pick(fileList, { from = "add" } = {}) {
  const files = [...(fileList || [])].filter(Boolean);
  const errBox = from === "add" ? ui.addErr : ui.pv.docErr;
  ui.addErr.textContent = ""; ui.pv.docErr.textContent = "";
  if (!files.length) return;
  if (!preview.count) check.forget();
  const errs = [];
  const named = (name, text) => (files.length > 1 ? t("er_named", { name, text }) : text);
  ui.fileIn.disabled = true; ui.pv.addIn.disabled = true;
  for (const file of files) {
    const pre = classifyFile({ name: file.name, size: file.size });
    if (!pre.ok) { errs.push(named(file.name, failText(pre))); continue; }
    if (preview.count >= MAX_DOCS) { errs.push(t("pv_too_many", { n: MAX_DOCS })); break; }
    say("reading_file_n", { name: file.name });
    const r = await readFile(file);
    if (!r.ok) { errs.push(named(file.name, failText(r))); continue; }
    const a = preview.add(r, file.name);
    if (!a.ok) errs.push(a.code === "duplicate" ? t("pv_dup", { name: file.name, of: a.of }) : t("pv_too_many", { n: MAX_DOCS }));
  }
  ui.fileIn.disabled = false; ui.pv.addIn.disabled = false;
  ui.live.textContent = "";
  if (!preview.count) { errBox.textContent = errs.join(" "); return; }
  ui.pv.docErr.textContent = errs.join(" ");
  if (from === "add") go("preview");
}
ui.fileIn.addEventListener("change", () => { const fl = [...(ui.fileIn.files || [])]; ui.fileIn.value = ""; pick(fl); });
ui.pv.addIn.addEventListener("change", () => { const fl = [...(ui.pv.addIn.files || [])]; ui.pv.addIn.value = ""; pick(fl, { from: "preview" }); });
for (const ev of ["dragenter", "dragover"]) ui.drop.addEventListener(ev, (e) => { e.preventDefault(); ui.drop.classList.add("over"); });
for (const ev of ["dragleave", "drop"]) ui.drop.addEventListener(ev, () => ui.drop.classList.remove("over"));
ui.drop.addEventListener("drop", (e) => { e.preventDefault(); pick(e.dataTransfer && e.dataTransfer.files); });

// ---------- step 1: the main numbers, typed. The form opens on "Type the numbers", at /verify#quick, or when the homepage sent the person here to type
function openQuick({ focus = true } = {}) {
  ui.q.form.hidden = false;
  ui.typeBtn.setAttribute("aria-expanded", "true");
  $("#wayType").classList.add("on");
  ui.q.form.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  if (focus) ui.q.price.focus({ preventScroll: true });
}
ui.typeBtn.addEventListener("click", () => openQuick());
ui.vxType.addEventListener("click", (e) => { e.preventDefault(); openQuick(); });
if (location.hash === "#quick") openQuick();
window.addEventListener("hashchange", () => { if (location.hash === "#quick") openQuick(); });
const USER = (value) => ({ value, source: { kind: "user", page: null, label: "", quote: "", check: null }, confirmed: value != null });
const labelOf = (box) => { const l = box.id && document.querySelector(`label[for="${box.id}"]`); return l ? l.textContent.trim() : box.id; };
/** A number from a box of the quick form: null when empty; with `strict`, an Error naming the box when it is not a number. */
function qnum(box, { decimal = false, strict = true } = {}) {
  const v = box.value.trim();
  if (!v) return null;
  const n = parseNumberLoose(v, { lone: decimal ? "decimal" : "thousands" });
  if (!Number.isFinite(n)) { if (strict) throw new Error(t("q_er_number", { field: labelOf(box) })); return null; }
  return n;
}
/** The offer the quick form describes (every value typed by the person). */
function quickOffer({ strict = true } = {}) {
  const q = ui.q;
  const o = emptyOffer();
  o.origin = "manual";
  o.currency = USER(q.cur.value || "MDL");
  o.topology = q.topo.value || "unknown";
  o.seller = USER(q.seller.value.trim() || null);
  o.stated.priceTotal = USER(qnum(q.price, { strict }));
  o.stated.dcKwp = USER(qnum(q.kwp, { decimal: true, strict }));
  o.stated.acKw = USER(qnum(q.ac, { decimal: true, strict }));
  o.stated.batteryKwhUsable = USER(qnum(q.bat, { decimal: true, strict }));
  o.claims.annualKwh = USER(qnum(q.kwh, { strict }));
  o.claims.annualSavings = USER(qnum(q.save, { strict }));
  o.claims.paybackYears = USER(qnum(q.pay, { decimal: true, strict }));
  return normalizeOffer(o);
}
ui.q.form.addEventListener("submit", (e) => {
  e.preventDefault();
  ui.q.err.textContent = "";
  let o;
  try { o = quickOffer(); } catch (x) { ui.q.err.textContent = x.message; return; }
  if (o.stated.priceTotal.value == null && o.stated.dcKwp.value == null) { ui.q.err.textContent = t("q_need"); return; }
  mode = "manual";
  confirmed = o;
  preview.reset();
  check.forget(); check.reset(); check.open();
  go("check");
});
// every line of the offer, by hand: the form opens with whatever the quick form already holds
ui.manual.addEventListener("click", () => { preview.reset(); check.forget(); openReview(quickOffer({ strict: false }), [], { manual: true }); });

// an invented demonstration proposal: the same review, the same check, nothing read from a file. It suggests the answers of the last step
// (a public street, the supplier, the kind of property, the year's use), which the person can change
document.querySelectorAll("[data-demo]").forEach((b) => b.addEventListener("click", () => {
  const d = DEMOS.find((x) => x.id === b.dataset.demo);
  if (!d) return;
  const copy = (x) => JSON.parse(JSON.stringify(x));
  preview.reset();
  check.forget();
  check.prefill(d.check);
  openReview(normalizeOffer(copy(d.offer)), copy(d.flags), { demo: true });
}));

// ---------- the preview: send what was approved, one document at a time (offers first, the first is the main one; then datasheets, told
// which models the offers name), and put the readings together (lib/docMerge.js)
// while the documents are read: the VoltMira mark writing itself beside what is being read (public/vm/loader.css)
const { box: busy, text: busyText } = loaderLine("vnote");
busy.hidden = true;
const readingBox = $("#pvReading"), readingDoc = $("#xrDoc");
if (readingBox) $("#pvReadingR").appendChild(busy); else ui.pv.err.before(busy);
/** The reading panel: the start of the first page sent, its lines as they stand after the masking and the person's edits, under the scan. */
function reading(on) {
  if (!readingBox) return;
  readingBox.hidden = !on;
  $("#stepPreview").classList.toggle("is-reading", on);
  if (!on) return;
  while (readingDoc.firstChild) readingDoc.removeChild(readingDoc.firstChild);
  const ta = ui.pv.pages.querySelector("textarea");
  const lines = ta ? ta.value.split(/\n/).map((x) => x.trim()).filter(Boolean).slice(0, 22) : [];
  for (const line of lines.length ? lines : ["", "", "", "", "", ""]) {
    const p = document.createElement("p");
    p.textContent = line.length > 70 ? line.slice(0, 70) : line;
    if (!line) p.className = "xr-blank";
    readingDoc.appendChild(p);
  }
  readingBox.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "center" });
}
ui.pv.back.addEventListener("click", () => { preview.reset(); ui.pv.docErr.textContent = ""; go("add"); });
/** One reading request: { ok, body } or { ok: false, code }. */
async function post(url, payload) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 70000);
  let res = null, body = {};
  try {
    res = await fetch(url, { method: "POST", signal: ctrl.signal, headers: { "content-type": "application/json", Accept: "application/json" }, body: JSON.stringify(payload) });
    body = await res.json().catch(() => ({}));
  } catch { res = null; }
  clearTimeout(timer);
  if (!res) return { ok: false, code: "network" };
  return res.ok ? { ok: true, body } : { ok: false, code: body.error || "failed" };
}
const readErr = (code) => { const key = "ro_" + (code || "failed"); return T[key] != null ? t(key) : t("ro_failed"); };
const EQUIPMENT = new Set(["panel", "inverter", "battery"]);
ui.pv.go.addEventListener("click", async () => {
  const sel = preview.selection();
  if (!sel.ok || !ui.pv.consent.checked) return;
  ui.pv.err.textContent = "";
  ui.pv.go.disabled = true;
  busy.hidden = false;
  reading(true);
  const order = readingOrder(sel.docs);
  const offers = [], sheets = [], failed = [], read = new Set();
  let mock = false;
  const models = () => [...new Set(offers.flatMap((o) => o.offer.lines.filter((l) => EQUIPMENT.has(l.category) && l.model).map((l) => l.model)))].slice(0, 12);
  for (const [i, d] of order.entries()) {
    busyText.textContent = (status.mock ? t("pv_mock") + " " : "") + t(order.length > 1 ? "pv_reading_n" : "pv_reading", { name: d.name, n: i + 1, total: order.length });
    let body;
    try { body = await preview.payload(d.id); } catch (e) { failed.push({ id: d.id, code: e && e.message === "too_large" ? "too_large" : "failed" }); continue; }
    const common = { consent: true, lang, fileName: d.name, doc: d.id, ...body };
    const r = d.role === "offer" ? await post("/api/offer-read", { ...common, variant: offers.length }) : await post("/api/offer-read?role=datasheet", { ...common, models: models() });
    const got = r.ok && (d.role === "offer" ? r.body.offer : r.body.sheets);
    if (!got) { failed.push({ id: d.id, code: r.code || "failed" }); if (r.code === "rate" || r.code === "network") break; continue; }
    read.add(d.id);
    mock = mock || !!r.body.mock;
    if (d.role === "datasheet") { sheets.push({ doc: d.id, sheets: r.body.sheets, flags: r.body.flags || [] }); continue; }
    offers.push({ doc: d.id, offer: normalizeOffer(r.body.offer), flags: r.body.flags || [] });
    // a datasheet bound into the offer: its pages with technical data are read for the equipment's values too (nothing more is sent)
    const tech = new Set(d.mode === "text" ? specPages(body.pages) : []);
    if (tech.size) {
      busyText.textContent = t("pv_reading_tech", { name: d.name });
      const r2 = await post("/api/offer-read?role=datasheet", { ...common, pages: body.pages.filter((p) => tech.has(p.n)), models: models() });
      if (r2.ok && Array.isArray(r2.body.sheets)) sheets.push({ doc: d.id, sheets: r2.body.sheets, flags: r2.body.flags || [] });
    }
  }
  busy.hidden = true;
  reading(false);
  ui.pv.go.disabled = false;
  if (!offers.length) {
    const offerFail = failed.find((x) => sel.docs.some((d) => d.id === x.id && d.role === "offer")) || failed[0];
    ui.pv.err.textContent = offerFail ? readErr(offerFail.code) : t("ro_failed");
    return;
  }
  const merged = mergeReadings({ documents: preview.documents(read), offers, sheets });
  openReview(merged.offer, merged.flags, { mock, failed: failed.map((x) => ({ name: preview.name(x.id), text: readErr(x.code) })) });
});

// ---------- step 2: confirm, then on to the home
ui.rv.done.addEventListener("click", () => {
  if (!ui.rv.confirmBox.hidden && !ui.rv.confirm.checked) { ui.rv.err.textContent = t("cf_need"); return; }
  ui.rv.err.textContent = "";
  review.confirmAll();
  confirmed = normalizeOffer(review.getOffer());
  check.reset();
  check.open();
  go("check");
});

// ---------- a property picked in My VoltMira (?property=<id>): its details are the starting answers of step 3. The module that fetches them
// (public/vm/save.js) loads after this one, so ask once the page has finished loading.
const askProperty = () => { if (window.VoltMiraSave) window.VoltMiraSave.prefill((p) => check.prefillProperty(p)); };
if (document.readyState === "complete") askProperty(); else window.addEventListener("load", askProperty, { once: true });

// ---------- can the report be made here? (the paid products show only then)
fetch("/api/offer-report", { headers: { Accept: "application/json" } })
  .then((r) => (r.ok ? r.json() : null))
  .then((j) => { if (j && typeof j.enabled === "boolean") features = { report: j.enabled }; })
  .catch(() => {});

// ---------- is reading switched on here? Then, a file handed over by the homepage (it never left the browser) opens as if dropped here
fetch("/api/offer-read", { headers: { Accept: "application/json" } })
  .then((r) => (r.ok ? r.json() : null))
  .then((j) => { if (j && typeof j.enabled === "boolean") status = j; })
  .catch(() => {})
  .finally(async () => {
    applyStatus();
    const handed = await takeHandoff();
    if (handed && handed.kind === "file" && status.enabled) pick([handed.file]);
    else if (handed && handed.kind === "quick") openQuick();
  });
applyStatus();
