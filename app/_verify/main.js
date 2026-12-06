// app/_verify/main.js: the /verify page, four steps on one page.
//   1 the offer    a file (read in the browser, then the text that would be sent is shown and the person consents), the main numbers typed
//                  by hand (the form opens on "Type the numbers" or at /verify#quick), every line of the offer entered by hand, or an invented
//                  demonstration offer
//   2 the numbers  the numbers that matter as cards, the whole offer below them as a form; values read from a file are confirmed here
//   3 your home    where the roof is and how electricity is used, answered with tiles (pickers.js)
//   4 the label    the offer label and the offer sheet (results.js)
// After a result, "the installer answered" brings the offer back to step 2; the next result says what changed.
// Nothing is stored: the offer lives in this page and goes nowhere unless the person downloads, copies or saves it.
import { $, strings } from "./dom.js";
import { classifyFile } from "../../lib/docLimits.js";
import { emptyOffer, normalizeOffer, parseNumberLoose } from "../../lib/offerModel.js";
import { readFile } from "./read.js";
import { createPreview } from "./preview.js";
import { createReview } from "./review.js";
import { createCheck } from "./check.js";
import { renderKeyCards } from "./keycards.js";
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
  pv: { file: $("#pvFile"), notes: $("#pvNotes"), pages: $("#pvPages"), masked: $("#pvMasked"), total: $("#pvTotal"), consent: $("#pvConsent"), go: $("#pvGo"), back: $("#pvBack"), err: $("#pvErr") },
  rv: { banner: $("#rvBanner"), flags: $("#rvFlags"), form: $("#rvForm"), confirm: $("#rvConfirm"), confirmBox: $("#rvConfirmBox"), notice: $("#rvNotice"), err: $("#rvErr"), done: $("#rvDone"), exp: $("#rvExp"), key: $("#rvKey"), more: $("#rvMore") },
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
  ui.addMock.hidden = !status.mock;
  ui.rv.exp.hidden = !!status.validated || mode === "manual" || mode === "revise";
}

// ---------- parts
let mode = null;            // where the offer under review came from: "file", "demo", "manual", "revise"
let confirmed = null;       // the offer as confirmed, the one the check assesses
const preview = createPreview(ui.pv, t, lang);
const drawCards = () => renderKeyCards(ui.rv.key, review.getOffer(), { t, lang, onFix: () => { ui.rv.more.open = true; ui.rv.more.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" }); } });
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
  ui.rv.more.open = mode === "manual" || mode === "revise";
  // a value the person typed is theirs already; values read from a document (or a demonstration's) are confirmed against it
  ui.rv.confirmBox.hidden = mode === "manual" || mode === "revise";
  applyStatus();
  drawCards();
  go("review");
}

// ---------- step 1: a file
const say = (key, params) => { ui.live.textContent = t(key, params); };
function failRead(r) {
  const key = "er_" + (r.code || "unreadable");
  ui.addErr.textContent = T[key] != null ? t(key, { format: r.format ? "." + r.format : "" }) : t("er_unreadable");
}
async function pick(file) {
  ui.addErr.textContent = "";
  if (!file) return;
  check.forget();
  const pre = classifyFile({ name: file.name, size: file.size });
  if (!pre.ok) return failRead(pre);
  say("reading_file");
  ui.fileIn.disabled = true;
  const r = await readFile(file);
  ui.fileIn.disabled = false;
  ui.live.textContent = "";
  if (!r.ok) return failRead(r);
  preview.show(r, file.name);
  go("preview");
}
ui.fileIn.addEventListener("change", () => { const f = ui.fileIn.files && ui.fileIn.files[0]; ui.fileIn.value = ""; pick(f); });
for (const ev of ["dragenter", "dragover"]) ui.drop.addEventListener(ev, (e) => { e.preventDefault(); ui.drop.classList.add("over"); });
for (const ev of ["dragleave", "drop"]) ui.drop.addEventListener(ev, () => ui.drop.classList.remove("over"));
ui.drop.addEventListener("drop", (e) => { e.preventDefault(); pick(e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]); });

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
  check.forget(); check.reset(); check.open();
  go("check");
});
// every line of the offer, by hand: the form opens with whatever the quick form already holds
ui.manual.addEventListener("click", () => { check.forget(); openReview(quickOffer({ strict: false }), [], { manual: true }); });

// an invented demonstration proposal: the same review, the same check, nothing read from a file. It suggests the answers of the last step
// (a public street, the supplier, the kind of property, the year's use), which the person can change
document.querySelectorAll("[data-demo]").forEach((b) => b.addEventListener("click", () => {
  const d = DEMOS.find((x) => x.id === b.dataset.demo);
  if (!d) return;
  const copy = (x) => JSON.parse(JSON.stringify(x));
  check.forget();
  check.prefill(d.check);
  openReview(normalizeOffer(copy(d.offer)), copy(d.flags), { demo: true });
}));

// ---------- the preview: send what was approved
const busy = document.createElement("p");
busy.className = "vnote";
busy.setAttribute("role", "status");
busy.hidden = true;
ui.pv.err.before(busy);
ui.pv.back.addEventListener("click", () => go("add"));
ui.pv.go.addEventListener("click", async () => {
  const sel = preview.selection();
  if (!sel.ok || !ui.pv.consent.checked) return;
  ui.pv.err.textContent = "";
  ui.pv.go.disabled = true;
  busy.hidden = false;
  busy.textContent = status.mock ? t("pv_mock") : t("pv_reading");
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 70000);
  let res = null, body = {};
  try {
    res = await fetch("/api/offer-read", {
      method: "POST", signal: ctrl.signal, headers: { "content-type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ consent: true, source: preview.kind, lang, fileName: preview.fileName, pages: sel.pages }),
    });
    body = await res.json().catch(() => ({}));
  } catch { res = null; }
  clearTimeout(timer);
  busy.hidden = true;
  if (!res) { ui.pv.err.textContent = t("ro_network"); ui.pv.go.disabled = false; return; }
  if (!res.ok || !body.offer) {
    const key = "ro_" + (body.error || "failed");
    ui.pv.err.textContent = T[key] != null ? t(key) : t("ro_failed");
    ui.pv.go.disabled = false;
    return;
  }
  ui.pv.go.disabled = false;
  openReview(normalizeOffer(body.offer), body.flags, { mock: !!body.mock });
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
    if (handed && handed.kind === "file" && status.enabled) pick(handed.file);
    else if (handed && handed.kind === "quick") openQuick();
  });
applyStatus();
