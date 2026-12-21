// app/_verify/check.js: step 3. The person says where the roof is and how they use electricity; the offer they confirmed (with the datasheets
// read with it and any equipment they confirmed from VoltMira's register) and those answers go to /api/offer-assess (no AI, nothing
// stored); the assessment comes back and results.js shows it as the offer sheet. After "the installer answered", the next sheet also says what changed since the previous one (lib/offerDiff.js).
// Where the report switch is on, the sheet also offers the PDF report and the comparison of up to three offers (both in development).
// A number that is not a number is refused here with its field's name, never sent as "not given".
// Entering the step fills the address from the place the offer names; the person sees a note saying so and can change it. Nobody is asked
// for a technical value any more (since 2026-12-12): the check takes the panels' and the inverter's values from the register, from a
// datasheet added with the offer, or from the offer itself (lib/assessTechnical.js), and says which.
// The use is given one of four ways (pickers.js): kWh a year, the monthly bill, twelve months, or a smart meter's file. The file is read
// here, in the browser (lib/meterFile.js): only its 8,760 hourly totals are sent, and the file itself never leaves the device.
// Since Phase 7 (2026-12-14) the step asks one question at a time (lib/clarify.js): only what no document, saved property or earlier answer
// gives, highest impact first, at most three, each with why it is asked and what happens without it, and a skip. The whole form stays one
// click away, and when nothing needs asking (a demonstration, a saved property) the form is shown as before. Answers stay in this tab
// (sessionStorage) so a second offer for the same property does not ask again; a skipped answer holds back only the checks that need it,
// and the result says which and offers to answer them.
// Since the redesign (2026-12-22) the last question leads to "Check your answers": every answer about the home on one screen, each with a
// Change that goes back to its question, then the verdict (GOV.UK's one thing per page, then check your answers). Under the address, once
// one is typed, VoltMira's example roof outline draws itself (homepage v8): an example, and the caption says it is not the person's roof.
import { $, el } from "./dom.js";
import { clarifyPlan, HOME_FIELDS } from "../../lib/clarify.js";
import { parseNumberLoose } from "../../lib/offerModel.js";
import { renderAssessment } from "./results.js";
import { diffChecks } from "../../lib/offerDiff.js";
import { addToCompare } from "./compare.js";
import { bindPickers } from "./pickers.js";
import { parseMeterFile, METER_LIMITS } from "../../lib/meterFile.js";

export function createCheck({ t, T, lang, getOffer, back, announce, onRevise, features = () => ({}), onShowCompare, onStage = () => {} }) {
  const f = {
    form: $("#ckForm"), addr: $("#ckAddr"), country: $("#ckCountry"), dir: $("#ckDir"), tilt: $("#ckTilt"), op: $("#ckOp"), use: $("#ckUse"), bill: $("#ckBill"),
    price: $("#ckPrice"), profile: $("#ckProfile"), kind: $("#ckKind"), profileFld: $("#ckProfileFld"), cur: $("#ckCur"), err: $("#ckErr"), go: $("#ckGo"), back: $("#ckBack"), busy: $("#ckBusy"), result: $("#ckResult"),
    intro: $("#ckIntro"), filled: $("#ckFilled"),
    ask: $("#ckAsk"), askN: $("#askN"), askQ: $("#askQ"), askWhy: $("#askWhy"), askWo: $("#askWo"), askAct: $("#askAct"), askNext: $("#askNext"),
    askSkip: $("#askSkip"), askBack: $("#askBack"), askFoot: $("#askFoot"), askAll: $("#askAll"),
    meter: $("#ckMeter"), meterName: $("#meterName"), meterSum: $("#meterSum"), meterUnitFld: $("#meterUnitFld"), meterUnit: $("#meterUnit"), months: $("#useMonths"),
    sum: $("#ckSum"), sumH: $("#ckSumH"), sumList: $("#ckSumList"), sumGo: $("#ckSumGo"), sumBack: $("#ckSumBack"), roof: $("#ckRoof"),
  };
  // the compass, the roof tilts and the other tiles write into the hidden inputs above (pickers.js)
  const pk = bindPickers(f.form);
  // the step's heading and its form give way to the label once there is one; the step bar says so (main.js)
  const stage = (s) => { f.intro.hidden = s === "result"; onStage(s); };
  const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  let previous = null;     // the last check of this offer: { offer, assessment }
  let revising = false;    // the person came back from a result to change the offer: the next result says what changed

  const labelOf = (input) => { const l = input.id && document.querySelector(`label[for="${input.id}"]`); return l ? l.textContent.trim() : input.id; };
  /** A number from a box: null when empty, an Error naming the box when it is text. */
  function number(input, { decimal = false } = {}) {
    const v = input.value.trim();
    if (!v) return null;
    const n = parseNumberLoose(v, { lone: decimal ? "decimal" : "thousands" });
    if (!Number.isFinite(n)) throw new Error(t("as_er_number", { field: labelOf(input) }));
    return n;
  }

  // ---- a smart meter's file, read on this device
  let meter = { text: null, unit: null, result: null };
  const zoneOf = () => (f.country.value === "RO" ? "Europe/Bucharest" : "Europe/Chisinau");
  const nf = (v) => new Intl.NumberFormat(lang).format(v);
  // a calendar day (the file's own, from meterFile.js), shown as it is: noon UTC of that day keeps it the same day in any format
  const day = (iso) => { try { return new Intl.DateTimeFormat(lang, { dateStyle: "medium", timeZone: "UTC" }).format(new Date(iso + "T12:00:00Z")); } catch { return iso; } };
  const unitButtons = f.meterUnit ? [...f.meterUnit.querySelectorAll("[data-unit]")] : [];
  function meterSummary(r) {
    const parts = [t("mt_sum", { from: day(r.from), to: day(r.to), interval: nf(r.intervalMin), kwh: nf(r.kwhYear) })];
    if (r.filledHours) parts.push(t("mt_filled", { n: nf(r.filledHours) }));
    if (r.labelled === "end") parts.push(t("mt_end"));
    return parts.join(" ");
  }
  function readMeter() {
    if (!f.meter) return;
    if (meter.text == null) { f.meterSum.textContent = ""; meter.result = null; f.meterUnitFld.hidden = true; return; }
    const r = parseMeterFile(meter.text, { timeZone: zoneOf(), unit: meter.unit });
    meter.result = r.ok ? r : null;
    // the unit is asked only when the file does not say it, and stays on screen once chosen so it can be changed
    f.meterUnitFld.hidden = !(r.needsUnit || (r.ok && r.unitFrom === "person"));
    f.meterSum.textContent = r.ok ? meterSummary(r) : t("mt_er_" + r.code);
    f.meterSum.classList.toggle("meter-er", !r.ok);
  }
  if (f.meter) {
    f.meter.addEventListener("change", async () => {
      const file = f.meter.files && f.meter.files[0];
      meter = { text: null, unit: null, result: null };
      for (const b of unitButtons) b.setAttribute("aria-checked", "false");
      if (f.meterName) f.meterName.textContent = file ? file.name : "";
      if (!file) { readMeter(); return; }
      if (file.size > METER_LIMITS.maxBytes) { f.meterSum.textContent = t("mt_er_too_large"); f.meterSum.classList.add("meter-er"); f.meterUnitFld.hidden = true; return; }
      f.meterSum.classList.remove("meter-er");
      f.meterSum.textContent = t("mt_reading");
      try { meter.text = await file.text(); } catch { meter.text = null; f.meterSum.textContent = t("mt_er_empty"); return; }
      readMeter();
      announce(f.meterSum.textContent);
    });
    f.meterUnit.addEventListener("click", (e) => {
      const b = e.target.closest("[data-unit]");
      if (!b) return;
      meter.unit = b.dataset.unit;
      for (const x of unitButtons) x.setAttribute("aria-checked", String(x === b));
      readMeter();
      announce(f.meterSum.textContent);
    });
    // the clock the file is read in follows the country
    f.country.addEventListener("change", () => { if (meter.text != null) readMeter(); });
  }

  /** The year's use as the person chose to give it (pickers.js mode()). Throws an Error with words when something is missing or not a number. */
  function yearOfUse() {
    const retailPerKwh = number(f.price, { decimal: true });
    const mode = pk.mode();
    if (mode === "bill") return { kwhYear: null, billMonth: number(f.bill), retailPerKwh };
    if (mode === "months") {
      const boxes = f.months ? [...f.months.querySelectorAll("input")] : [];
      const monthly = boxes.map((b) => number(b));
      if (monthly.length !== 12 || monthly.some((v) => v == null)) throw new Error(t("as_er_months"));
      return { kwhYear: null, billMonth: null, monthly, retailPerKwh };
    }
    if (mode === "meter") {
      if (!meter.result) throw new Error(t("as_er_meter"));
      return { kwhYear: null, billMonth: null, hourly: meter.result.hourly, retailPerKwh };
    }
    return { kwhYear: number(f.use), billMonth: null, retailPerKwh };
  }

  /** The request: the confirmed offer, and what the person said. Throws an Error with words when a box holds something that is not a number. */
  function collect(offer) {
    const dir = f.dir.value, tilt = f.tilt.value;
    // the place picked from the address suggestions (public/landing/v12/addrpick.js): its exact pin, not the geocoder's guess for the text
    const place = typeof window !== "undefined" && window.VMAddr && window.VMAddr.place ? window.VMAddr.place() : null;
    return {
      offer,
      site: { market: f.country.value, operator: f.op.value || null, kind: f.kind.value || "residential", profile: f.kind.value === "residential" && f.profile.value ? f.profile.value : null, address: f.addr.value.trim(), aspect: dir === "" ? null : Number(dir), angle: tilt === "" ? null : Number(tilt), ...(place ? { lat: place.lat, lon: place.lon } : {}) },
      // the way the person chose is the one sent; the others keep what was typed in them
      use: yearOfUse(),
      tech: null,
      lang,
    };
  }

  // "Save this analysis" (public/vm/save.js), offered only when the engine signed the answer and saving works here; never for an invented demonstration
  function offerSave(wrap, a, notices, attest) {
    if (!attest || a.origin === "demo" || !window.VoltMiraSave) return;
    const box = document.createElement("div");
    wrap.appendChild(box);
    window.VoltMiraSave.mount(box, { kind: "verify", attest, result: { assessment: a, notices } });
  }

  /** The report PDF: the signed result goes back to the server, which checks the signature and draws the report from it alone. */
  // the report's own message line, under its button: the step's error line is inside the form, which is hidden while the result is shown
  const reportMsg = (btn) => {
    const box = btn.closest(".rs-paid") || btn.parentElement;
    let p = box.querySelector(".rp-err");
    if (!p) { p = document.createElement("p"); p.className = "verr rp-err"; p.setAttribute("role", "alert"); box.appendChild(p); }
    return p;
  };
  async function downloadPdf(btn, a, notices, attest) {
    const label = btn.textContent;
    const msg = reportMsg(btn);
    msg.textContent = "";
    btn.disabled = true; btn.textContent = t("rp_busy");
    let res = null;
    try {
      res = await fetch("/api/offer-report", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ attest, result: { assessment: a, notices }, lang }) });
    } catch { res = null; }
    btn.disabled = false; btn.textContent = label;
    if (!res || !res.ok) { const k = res && res.status === 410 ? "rp_er_expired" : res && (res.status === 429 || res.status === 503) ? "rp_er_busy" : "rp_er"; msg.textContent = t(k); return; }
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url; link.download = "voltmira-raport.pdf"; document.body.appendChild(link); link.click(); link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    announce(t("rp_done"));
  }

  function show(a, notices, attest, offer) {
    const diff = revising && previous ? diffChecks(previous, { offer, assessment: a }) : null;
    revising = false;
    previous = { offer: JSON.parse(JSON.stringify(offer)), assessment: a };
    // the questions are settled once per property in this tab: a second offer is checked on the same answers (or the same estimates),
    // so two offers for the same home stay comparable; anything can still be changed in the form
    for (const id of HOME_FIELDS) answered.add(id);
    remember();
    showAll();
    f.form.hidden = true;
    stage("result");
    renderAssessment(f.result, a, notices, {
      t, lang, diff, offer, onRevise, onCopied: (msg) => announce(msg), after: (wrap) => offerSave(wrap, a, notices, attest),
      onPdf: features().report && attest && a.origin !== "demo" ? (btn) => downloadPdf(btn, a, notices, attest) : null,
      onCompare: features().report ? (btn) => {
        const seller = offer && offer.seller && offer.seller.value;
        const r = addToCompare({ assessment: a, offer, label: seller || null, home: { address: f.addr.value.trim(), kwhYear: a.use && a.use.kwhYear, kind: a.kind } });
        const msg = r.ok ? t("cp_added", { n: r.n }) : t(r.code === "full" ? "cp_full" : "cp_storage");
        btn.textContent = msg; btn.disabled = r.ok || r.code === "full"; announce(msg);
      } : null,
      onShowCompare: features().report ? onShowCompare : null,
      onAgain: () => { f.result.hidden = true; f.form.hidden = false; stage("form"); f.addr.focus(); f.intro.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" }); },
      skipped: skippedOf(offer),
    });
    announce(t("as_h"));
    f.result.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  }

  // ---- the example roof outline under the address: it draws itself when an address first appears, and again when the question is shown
  function roofPanels() {
    const o = getOffer();
    const kwp = o && o.stated && o.stated.dcKwp && Number(o.stated.dcKwp.value);
    const n = Number.isFinite(kwp) && kwp > 0 ? Math.max(4, Math.min(19, Math.round((kwp * 1000) / 500))) : 12;
    if (f.roof) [...f.roof.querySelectorAll(".x-p")].forEach((g, i) => g.classList.toggle("x-gone", i >= n));
  }
  function playRoof() {
    if (!f.roof || f.roof.hidden) return;
    const r = f.roof.querySelector(".roof");
    r.classList.remove("go");
    void r.offsetWidth;
    r.classList.add("go");
  }
  function syncRoof({ replay = false } = {}) {
    if (!f.roof) return;
    const was = !f.roof.hidden;
    f.roof.hidden = f.addr.value.trim().length < 5;
    if (!f.roof.hidden && (!was || replay)) { roofPanels(); playRoof(); }
  }
  f.addr.addEventListener("input", () => syncRoof());
  f.addr.addEventListener("change", () => syncRoof());

  // a home's description of its day sets its central scenario; the other kinds of property have their own scenarios and ask nothing more
  const syncKind = () => { f.profileFld.hidden = f.kind.value !== "residential"; };
  f.kind.addEventListener("change", syncKind);
  syncKind();

  f.back.addEventListener("click", back);
  f.form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (guide) { next(false); return; }
    run();
  });
  async function run() {
    f.err.textContent = "";
    const offer = getOffer();
    if (!offer) return;
    let body;
    // a box the guided questions did not show holds something that is not a number: the whole form opens, so the box can be seen
    try { body = collect(offer); } catch (x) { showAll(); f.err.textContent = x.message; return; }
    f.go.disabled = true;
    f.busy.hidden = false;
    f.busy.textContent = t("as_busy");
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 65000);
    let res = null, json = {};
    try {
      // the page language goes along only to be filed under, if the daily totals are on (lib/funnelCount.js); the check never uses it
      res = await fetch("/api/offer-assess", { method: "POST", signal: ctrl.signal, headers: { "content-type": "application/json", Accept: "application/json" }, body: JSON.stringify({ ...body, lang }) });
      json = await res.json().catch(() => ({}));
    } catch { res = null; }
    clearTimeout(timer);
    f.busy.hidden = true;
    f.go.disabled = false;
    if (!res) { f.err.textContent = t("as_er_network"); return; }
    if (!res.ok || !json.ok || !json.assessment) {
      const key = "as_er_" + (json.error || "internal");
      f.err.textContent = T[key] != null ? t(key) : t("as_er_internal");
      return;
    }
    show(json.assessment, json.notices || {}, json.attest || null, offer);
  }

  // ---------- Phase 7: what is known about the home, and the questions worth asking (lib/clarify.js)
  // where each answer came from: "document" (the offer), "demo", "property" (My VoltMira), "earlier" (this tab), "person" (typed or picked here)
  const from = {};
  const answered = new Set(), skipped = new Set();
  const blocks = [...f.form.querySelectorAll("[data-q]")];
  const sets = [...f.form.querySelectorAll(".ckset")];
  const vact = f.go.parentElement;
  let guide = null;        // { list: [field ids], i }
  // a value typed or picked here is the person's own
  const mark = (e) => {
    const b = e.target && e.target.closest && e.target.closest("[data-q]");
    if (b) from[b.dataset.q] = "person";
    // a corrected answer: the error about the old one goes
    if (guide) f.err.textContent = "";
  };
  f.form.addEventListener("input", mark);
  f.form.addEventListener("change", mark);

  const monthBoxes = () => (f.months ? [...f.months.querySelectorAll("input")] : []);
  /** Is there an answer for this field now? (The kind of property always has a value; it counts only once someone chose it.) */
  function present(id) {
    if (id === "place") return !!f.addr.value.trim();
    if (id === "orientation") return f.dir.value !== "";
    if (id === "operator") return f.op.value !== "";
    if (id === "profile") return f.profile.value !== "";
    if (id === "kind") return !!from.kind;
    const m = pk.mode();
    if (m === "bill") return !!f.bill.value.trim();
    if (m === "months") return monthBoxes().some((b) => b.value.trim());
    if (m === "meter") return !!meter.result;
    return !!f.use.value.trim();
  }
  /** The plan for this offer and what the form holds now: the questions to put one at a time, highest impact first. */
  function planFor(offer) {
    const known = {};
    for (const id of HOME_FIELDS) if (present(id)) known[id] = from[id] || "person";
    // the place the offer names fills the address on entering the step: it counts as known before then too
    if (!known.place && offer && given(offer.siteLocality)) known.place = "document";
    return clarifyPlan({ offer, known, answered: [...answered], market: f.country.value, kind: f.kind.value || "residential" });
  }
  /** A skipped question leaves its field empty, so nothing half-typed is sent as an answer. */
  function clearField(id) {
    if (id === "place") { f.addr.value = ""; delete f.addr.dataset.filled; f.addr.dispatchEvent(new Event("input", { bubbles: false })); }
    if (id === "orientation") { f.dir.value = ""; f.tilt.value = ""; }
    if (id === "operator") f.op.value = "";
    if (id === "profile") f.profile.value = "";
    if (id === "kind") { f.kind.value = "residential"; syncKind(); }
    if (id === "use") {
      f.use.value = ""; f.bill.value = "";
      for (const b of monthBoxes()) b.value = "";
      if (f.meter) { f.meter.value = ""; meter = { text: null, unit: null, result: null }; if (f.meterName) f.meterName.textContent = ""; readMeter(); }
    }
    delete from[id];
    pk.refresh();
  }

  // ---- answers kept in this tab (sessionStorage), never a demonstration's, a saved property's or the offer's own
  const KEEP = "vm.verify.home.v1";
  const own = (id) => from[id] === "person" || from[id] === "earlier";
  function remember() {
    const v = { answered: [...answered], skipped: [...skipped] };
    if (own("place") && f.addr.value.trim()) v.addr = f.addr.value.trim();
    if (own("orientation")) { v.dir = f.dir.value; v.tilt = f.tilt.value; }
    if (own("operator") && f.op.value) v.op = f.op.value;
    if (own("profile") && f.profile.value) v.profile = f.profile.value;
    if (own("kind")) v.kind = f.kind.value;
    if (own("use")) { if (f.use.value.trim()) v.use = f.use.value.trim(); if (f.bill.value.trim()) v.bill = f.bill.value.trim(); }
    try { sessionStorage.setItem(KEEP, JSON.stringify(v)); } catch { /* storage off: nothing is kept */ }
  }
  function restore() {
    let v = null;
    try { v = JSON.parse(sessionStorage.getItem(KEEP) || "null"); } catch { v = null; }
    if (!v || typeof v !== "object") return;
    const put = (id, box, val) => { if (typeof val === "string" && val && !box.value.trim()) { box.value = val.slice(0, 200); from[id] = "earlier"; return true; } return false; };
    put("place", f.addr, v.addr);
    if (f.dir.value === "" && typeof v.dir === "string" && v.dir !== "") { f.dir.value = v.dir; f.tilt.value = typeof v.tilt === "string" ? v.tilt : ""; from.orientation = "earlier"; }
    put("operator", f.op, v.op);
    put("profile", f.profile, v.profile);
    if (!from.kind && typeof v.kind === "string" && ["residential", "business", "farm", "commercial"].includes(v.kind)) { f.kind.value = v.kind; from.kind = "earlier"; syncKind(); }
    if (!present("use")) { put("use", f.use, v.use) || put("use", f.bill, v.bill); }
    for (const id of Array.isArray(v.answered) ? v.answered : []) if (HOME_FIELDS.includes(id)) answered.add(id);
    for (const id of Array.isArray(v.skipped) ? v.skipped : []) if (HOME_FIELDS.includes(id)) skipped.add(id);
    pk.refresh();
  }

  // ---- check your answers: every answer about the home on one screen, each with a way back to its question
  const pickedWord = (name, value) => {
    const box = value === "" || value == null ? null : f.form.querySelector(`input[name="${name}"][value="${CSS && CSS.escape ? CSS.escape(String(value)) : String(value)}"]`);
    const span = box && box.parentElement && box.parentElement.querySelector("span");
    return span ? span.textContent.trim() : "";
  };
  function answerText(id) {
    // the kind of property always holds one (it starts on Home)
    if (id === "kind") return pickedWord("pkKind", f.kind.value);
    if (!present(id)) return null;
    if (id === "place") return f.addr.value.trim() + (from.place === "document" ? ` (${t("cs_from_offer")})` : "");
    if (id === "orientation") return [pickedWord("pkDir", f.dir.value), pickedWord("pkTilt", f.tilt.value)].filter(Boolean).join(", ");
    if (id === "operator") return pickedWord("pkOp", f.op.value);
    if (id === "profile") return pickedWord("pkProfile", f.profile.value);
    const m = pk.mode();
    if (m === "bill") return t("cs_use_bill", { v: f.bill.value.trim(), cur: f.cur.textContent || "" }).trim();
    if (m === "months") return t("cs_use_months");
    if (m === "meter") return meter.result ? `${t("cs_use_meter")}, ${t("cs_use_kwh", { v: nf(meter.result.kwhYear) })}` : t("cs_use_meter");
    return t("cs_use_kwh", { v: f.use.value.trim() });
  }
  function hideSummary() { if (f.sum) f.sum.hidden = true; }
  function showSummary() {
    if (!f.sum) { run(); return; }
    f.form.classList.add("guided");
    for (const b of blocks) b.hidden = true;
    for (const s2 of sets) s2.hidden = true;
    f.ask.hidden = true; f.askAct.hidden = true; f.askFoot.hidden = true; vact.hidden = true;
    while (f.sumList.firstChild) f.sumList.removeChild(f.sumList.firstChild);
    const ids = ["place", "orientation", "operator", "use", "kind", ...(f.kind.value === "residential" ? ["profile"] : [])];
    for (const id of ids) {
      const row = el("div", "", f.sumList);
      el("dt", "", row, t("cs_" + id));
      const v = answerText(id);
      // a question passed over says so; one never asked, because it mattered little for this offer, is simply not given
      el("dd", v ? "" : skipped.has(id) ? "cs-skip" : "cs-none", row, v || t(skipped.has(id) ? "cs_skipped" : "cs_none"));
      const dd = el("dd", "cs-act", row);
      const b = el("button", "blink", dd, t("cs_change"));
      b.type = "button";
      el("span", "sr", b, " " + t("cs_" + id));
      b.addEventListener("click", () => changeAnswer(id));
    }
    f.sum.hidden = false;
    f.sumH.focus();
    f.sum.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  }
  /** Change from "Check your answers": the question again, alone, and Next comes straight back to the answers. */
  function changeAnswer(id) {
    hideSummary();
    if (!guide) guide = { list: [], i: 0 };
    let i = guide.list.indexOf(id);
    if (i < 0) { guide.list.push(id); i = guide.list.length - 1; }
    guide.toSum = true;
    guideTo(i);
  }
  if (f.sumGo) f.sumGo.addEventListener("click", () => run());
  if (f.sumBack) f.sumBack.addEventListener("click", () => { hideSummary(); if (guide && guide.list.length) guideTo(guide.list.length - 1); else showAll(); });

  // ---- one question at a time
  function showAll() {
    hideSummary();
    guide = null;
    f.form.classList.remove("guided");
    f.ask.hidden = true; f.askAct.hidden = true; f.askFoot.hidden = true;
    for (const b of blocks) b.hidden = false;
    for (const s of sets) s.hidden = false;
    vact.hidden = false;
    syncKind();
  }
  function guideTo(i, { focus = true } = {}) {
    hideSummary();
    guide.i = i;
    const id = guide.list[i];
    f.form.classList.add("guided");
    for (const b of blocks) b.hidden = b.dataset.q !== id;
    for (const s of sets) s.hidden = !s.querySelector(`[data-q="${id}"]`);
    vact.hidden = true;
    f.ask.hidden = false; f.askAct.hidden = false; f.askFoot.hidden = false;
    f.askN.textContent = t("ak_n", { i: i + 1, n: guide.list.length });
    f.askQ.textContent = t("ak_q_" + id);
    f.askWhy.textContent = t("ak_why_" + id);
    f.askWo.textContent = t("ak_wo_" + id);
    f.askNext.textContent = t(i === guide.list.length - 1 || guide.toSum ? "ak_go" : "ak_next");
    if (id === "place") syncRoof({ replay: true });
    if (focus) f.askQ.focus();
  }
  function startGuide(list, opts) {
    if (!list.length) { showAll(); return; }
    guide = { list: [...list], i: 0, toSum: false };
    guideTo(0, opts);
  }
  /** Next (skip = false) or Skip (true): the answer is kept, and the next question comes, or the label after the last. */
  function next(skip) {
    const id = guide.list[guide.i];
    f.err.textContent = "";
    if (skip) clearField(id);
    // the kind of property starts on "Home": Next with it chosen is an answer
    else if (id === "kind") from.kind = "person";
    else if (id === "use" && present("use")) { try { yearOfUse(); } catch (x) { f.err.textContent = x.message; return; } }
    answered.add(id);
    if (present(id)) skipped.delete(id); else skipped.add(id);
    remember();
    let i = guide.i + 1;
    // a home's day is asked only about a home
    while (i < guide.list.length && guide.list[i] === "profile" && f.kind.value !== "residential") i++;
    if (i >= guide.list.length || guide.toSum) { showSummary(); return; }
    guideTo(i);
  }
  f.askNext.addEventListener("click", () => { if (guide) next(false); });
  f.askSkip.addEventListener("click", () => { if (guide) next(true); });
  f.askBack.addEventListener("click", () => { if (!guide || guide.i === 0) { back(); return; } f.err.textContent = ""; guideTo(guide.i - 1); });
  f.askAll.addEventListener("click", () => {
    const id = guide && guide.list[guide.i];
    showAll();
    const b = id && blocks.find((x) => x.dataset.q === id);
    const box = b && b.querySelector("input:not([type=hidden]), button");
    if (box) box.focus();
  });

  /**
   * The answers about the home skipped in this tab: what waits for one, what was estimated without one, and how to answer them. The result
   * says them in "Still unknown" and offers the answering as a step (app/_verify/results.js); null when nothing was skipped.
   */
  function skippedOf(offer) {
    const open = HOME_FIELDS.filter((id) => skipped.has(id) && !present(id));
    if (!open.length) return null;
    const fields = planFor(offer).fields;
    const without = (id) => (fields.find((x) => x.id === id) || {}).without;
    const wait = open.filter((id) => without(id) === "wait"), est = open.filter((id) => without(id) && without(id) !== "wait");
    if (!wait.length && !est.length) return null;
    return {
      wait, est,
      go: () => {
        f.result.hidden = true; f.form.hidden = false; stage("form");
        startGuide([...wait, ...est]);
        f.intro.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
      },
    };
  }

  /** The answers a demonstration suggests (or, with null, an empty form): the person can change any of them. */
  function prefill(c, src = "demo") {
    const set = (box, v) => { box.value = v == null ? "" : String(v); };
    set(f.addr, c && c.address); set(f.dir, c && c.dir); set(f.tilt, c && c.tilt); set(f.op, c && c.operator);
    f.kind.value = (c && c.kind) || "residential"; set(f.profile, c && c.profile); set(f.use, c && c.use);
    if (!c) { set(f.bill, ""); set(f.price, ""); }
    for (const id of HOME_FIELDS) delete from[id];
    if (c) {
      const has = { place: c.address, orientation: c.dir, operator: c.operator, profile: c.profile, kind: c.kind, use: c.use };
      for (const [id, v] of Object.entries(has)) if (v != null && v !== "") from[id] = src;
    }
    syncKind();
    pk.refresh();
  }

  // ---------- what the documents can fill in: the place the offer names
  /** A value a document gave and nobody disputes, or null. */
  const given = (fld) => (fld && fld.value != null && fld.value !== "" ? fld.value : null);
  function fillFromOffer(offer) {
    for (const box of f.form.querySelectorAll("[data-filled]")) { if (box.value === box.dataset.filled) { box.value = ""; if (box === f.addr) delete from.place; } delete box.dataset.filled; }
    const filled = [];
    const put = (box, v) => { if (!box || v == null || box.value.trim()) return false; box.value = String(v); box.dataset.filled = box.value; return true; };
    if (offer && put(f.addr, given(offer.siteLocality))) { filled.push("place"); from.place = "document"; }
    f.filled.hidden = !filled.length;
    f.filled.textContent = filled.length ? t("ck_filled", { what: filled.map((k) => t("ck_filled_" + k)).join(", ") }) : "";
    pk.refresh();
  }

  /** A property picked in My VoltMira (?property=): its details become the starting answers of this step. The person can change any of them. */
  function prefillProperty(p) {
    const ch = p.characteristics || {};
    prefill({ address: p.location || "", dir: ch.roofAspect == null ? "" : String(ch.roofAspect), tilt: ch.roofAngle == null ? "" : String(ch.roofAngle), operator: ch.operator === "premier" || ch.operator === "rednord" ? ch.operator : "", kind: p.category || "residential", profile: ch.daytimeUse || "", use: p.annualKwh == null ? "" : p.annualKwh }, "property");
  }

  // the answers kept in this tab are back before the first offer is reviewed (its summary counts the questions left)
  restore();

  return {
    prefill, prefillProperty, planFor,
    /** The offer was changed and confirmed again: an assessment of the old one is not shown. */
    reset() { f.result.hidden = true; f.form.hidden = false; f.intro.hidden = false; },
    /** The person is changing the offer after a result: the next result compares itself with that one. */
    markRevision() { revising = !!previous; },
    /** A different offer altogether: there is nothing to compare with. */
    forget() { previous = null; revising = false; },
    /** Entering the step: the bill's currency is the offer's, and empty boxes take what the documents say. */
    open() {
      const offer = getOffer();
      f.cur.textContent = offer && offer.currency && offer.currency.value ? offer.currency.value : "";
      // a demonstration's invented answers never carry over to a real offer
      if (!offer || offer.origin !== "demo") for (const id of HOME_FIELDS) if (from[id] === "demo") clearField(id);
      restore();
      fillFromOffer(offer);
      startGuide(planFor(offer).ask, { focus: false });
      syncRoof({ replay: true });
    },
  };
}
