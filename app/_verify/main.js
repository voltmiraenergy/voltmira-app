// app/_verify/main.js: the /verify page. Four steps on one page, each its own section:
//   1 add      the person chooses a file (or enters the offer by hand, or opens an invented demonstration proposal to see how a check looks)
//   2 preview  the text that would be sent, masked and editable; the person consents
//   3 review   the offer as read, every value with its source, every value editable
//   4 result   the confirmed offer, to keep
//   5 check    the independent assessment of the confirmed offer (roof, use, optional datasheet values; results.js)
// Nothing is stored: the offer lives in this page and goes nowhere unless the person downloads or copies it.
import { $, el, strings, formatter } from "./dom.js";
import { classifyFile } from "../../lib/docLimits.js";
import { emptyOffer, normalizeOffer, offerTotals } from "../../lib/offerModel.js";
import { readFile } from "./read.js";
import { createPreview } from "./preview.js";
import { createReview } from "./review.js";
import { createCheck } from "./check.js";
import DEMOS from "./demoData.json";

const lang = document.documentElement.lang || "ro";
const { t, T } = strings();
const fmt = formatter(lang);
const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const ui = {
  fileIn: $("#fileIn"), drop: $("#drop"), addErr: $("#addErr"), addOff: $("#addOff"), addMock: $("#addMock"), manual: $("#manualBtn"),
  pv: { file: $("#pvFile"), notes: $("#pvNotes"), pages: $("#pvPages"), masked: $("#pvMasked"), total: $("#pvTotal"), consent: $("#pvConsent"), go: $("#pvGo"), back: $("#pvBack"), err: $("#pvErr") },
  rv: { banner: $("#rvBanner"), flags: $("#rvFlags"), form: $("#rvForm"), confirm: $("#rvConfirm"), notice: $("#rvNotice"), err: $("#rvErr"), done: $("#rvDone"), exp: $("#rvExp") },
  dn: { summary: $("#dnSummary"), json: $("#dnJson"), download: $("#dnDownload"), copy: $("#dnCopy"), edit: $("#dnEdit"), check: $("#dnCheck") },
  live: $("#live"),
};

let status = { enabled: false, mock: false, validated: false };

// ---------- steps
const ORDER = ["add", "preview", "review", "result", "check"];
const SECTION = { add: "#stepAdd", preview: "#stepPreview", review: "#stepReview", result: "#stepDone", check: "#stepCheck" };
function go(step) {
  for (const [k, sel] of Object.entries(SECTION)) $(sel).hidden = k !== step;
  const idx = ORDER.indexOf(step);
  document.querySelectorAll("#steps li").forEach((li, i) => { li.classList.toggle("on", i === idx); li.classList.toggle("done", i < idx); });
  const sec = $(SECTION[step]);
  sec.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  const h = sec.querySelector("h2");
  if (h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
}
function applyStatus() {
  ui.drop.hidden = !status.enabled;
  ui.addOff.hidden = !!status.enabled;
  ui.addMock.hidden = !status.mock;
  ui.rv.exp.hidden = !!status.validated;
}

// ---------- parts
const preview = createPreview(ui.pv, t, lang);
const review = createReview({ ...ui.rv }, t, lang, {});
let confirmedPayload = null;
const check = createCheck({ t, T, lang, getOffer: () => (confirmedPayload ? confirmedPayload.offer : null), back: () => go("result"), announce: (m) => { ui.live.textContent = m; } });

// ---------- step 1: a file
const say = (key, params) => { ui.live.textContent = t(key, params); };
function failRead(r) {
  const key = "er_" + (r.code || "unreadable");
  ui.addErr.textContent = T[key] != null ? t(key, { format: r.format ? "." + r.format : "" }) : t("er_unreadable");
}
async function pick(file) {
  ui.addErr.textContent = "";
  if (!file) return;
  check.prefill(null);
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
ui.manual.addEventListener("click", () => { check.prefill(null); review.show(emptyOffer(), [], { manual: true }); go("review"); });
// an invented demonstration proposal: the same review, the same check, nothing read from a file. It suggests the answers of the last step
// (a public street, the supplier, the kind of property, the year's use), which the person can change
document.querySelectorAll("[data-demo]").forEach((b) => b.addEventListener("click", () => {
  const d = DEMOS.find((x) => x.id === b.dataset.demo);
  if (!d) return;
  const copy = (x) => JSON.parse(JSON.stringify(x));
  check.prefill(d.check);
  review.show(normalizeOffer(copy(d.offer)), copy(d.flags), { demo: true });
  go("review");
}));

// ---------- step 2: send what was approved
const busy = el("p", "vnote", null);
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
  review.show(normalizeOffer(body.offer), body.flags, { mock: !!body.mock });
  go("review");
});

// ---------- step 3: confirm
ui.rv.done.addEventListener("click", () => {
  if (!ui.rv.confirm.checked) { ui.rv.err.textContent = t("cf_need"); return; }
  ui.rv.err.textContent = "";
  review.confirmAll();
  const offer = normalizeOffer(review.getOffer());
  confirmedPayload = { format: "voltmira-offer", version: 1, exportedAt: new Date().toISOString(), offer };
  check.reset();
  const tt = offerTotals(offer), price = offer.stated.priceTotal.value;
  ui.dn.summary.textContent = t("cf_summary", { lines: offer.lines.length, price: price == null ? t("none") : `${fmt(price)} ${offer.currency.value || ""}`.trim(), kwp: tt.dcKwp.value == null ? t("none") : fmt(tt.dcKwp.value) });
  ui.dn.json.textContent = JSON.stringify(confirmedPayload, null, 2);
  go("result");
});

// ---------- step 4: keep it
ui.dn.edit.addEventListener("click", () => go("review"));
ui.dn.check.addEventListener("click", () => { check.open(); go("check"); });
ui.dn.download.addEventListener("click", () => {
  if (!confirmedPayload) return;
  const blob = new Blob([JSON.stringify(confirmedPayload, null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = el("a", "", document.body);
  a.href = url; a.download = "voltmira-offer.json";
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
});
ui.dn.copy.addEventListener("click", async () => {
  if (!confirmedPayload) return;
  try { await navigator.clipboard.writeText(JSON.stringify(confirmedPayload, null, 2)); ui.live.textContent = t("cf_copied"); } catch { /* the box above can be selected by hand */ }
});

// ---------- a property picked in My VoltMira (?property=<id>): its details are the starting answers of step 5. The module that fetches them
// (public/vm/save.js) loads after this one, so ask once the page has finished loading.
const askProperty = () => { if (window.VoltMiraSave) window.VoltMiraSave.prefill((p) => check.prefillProperty(p)); };
if (document.readyState === "complete") askProperty(); else window.addEventListener("load", askProperty, { once: true });

// ---------- is reading switched on here?
fetch("/api/offer-read", { headers: { Accept: "application/json" } })
  .then((r) => (r.ok ? r.json() : null))
  .then((j) => { if (j && typeof j.enabled === "boolean") status = j; })
  .catch(() => {})
  .finally(applyStatus);
applyStatus();
