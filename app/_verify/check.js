// app/_verify/check.js: step 3. The person says where the roof is and how they use electricity; the offer they confirmed (with the datasheets
// read with it and any equipment they confirmed from VoltMira's register) and those answers go to /api/offer-assess (no AI, nothing
// stored); the assessment comes back and results.js shows it as the offer sheet. After "the installer answered", the next sheet also says what changed since the previous one (lib/offerDiff.js).
// Where the report switch is on, the sheet also offers the PDF report and the comparison of up to three offers (both in development).
// A number that is not a number is refused here with its field's name, never sent as "not given".
// Entering the step fills the address from the place the offer names; the person sees a note saying so and can change it. Nobody is asked
// for a technical value any more (since 2026-12-12): the check takes the panels' and the inverter's values from the register, from a
// datasheet added with the offer, or from the offer itself (lib/assessTechnical.js), and says which.
import { $ } from "./dom.js";
import { parseNumberLoose } from "../../lib/offerModel.js";
import { renderAssessment } from "./results.js";
import { diffChecks } from "../../lib/offerDiff.js";
import { addToCompare } from "./compare.js";
import { bindPickers } from "./pickers.js";

export function createCheck({ t, T, lang, getOffer, back, announce, onRevise, features = () => ({}), onShowCompare, onStage = () => {} }) {
  const f = {
    form: $("#ckForm"), addr: $("#ckAddr"), country: $("#ckCountry"), dir: $("#ckDir"), tilt: $("#ckTilt"), op: $("#ckOp"), use: $("#ckUse"), bill: $("#ckBill"),
    price: $("#ckPrice"), profile: $("#ckProfile"), kind: $("#ckKind"), profileFld: $("#ckProfileFld"), cur: $("#ckCur"), err: $("#ckErr"), go: $("#ckGo"), back: $("#ckBack"), busy: $("#ckBusy"), result: $("#ckResult"),
    intro: $("#ckIntro"), filled: $("#ckFilled"),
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

  /** The request: the confirmed offer, and what the person said. Throws an Error with words when a box holds something that is not a number. */
  function collect(offer) {
    const dir = f.dir.value, tilt = f.tilt.value;
    // the place picked from the address suggestions (public/landing/v12/addrpick.js): its exact pin, not the geocoder's guess for the text
    const place = typeof window !== "undefined" && window.VMAddr && window.VMAddr.place ? window.VMAddr.place() : null;
    return {
      offer,
      site: { market: f.country.value, operator: f.op.value || null, kind: f.kind.value || "residential", profile: f.kind.value === "residential" && f.profile.value ? f.profile.value : null, address: f.addr.value.trim(), aspect: dir === "" ? null : Number(dir), angle: tilt === "" ? null : Number(tilt), ...(place ? { lat: place.lat, lon: place.lon } : {}) },
      // the box the person chose (kWh a year or the monthly bill) is the one sent; the other keeps what was typed in it
      use: { kwhYear: pk.billMode() ? null : number(f.use), billMonth: pk.billMode() ? number(f.bill) : null, retailPerKwh: number(f.price, { decimal: true }) },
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
  async function downloadPdf(btn, a, notices, attest) {
    const label = btn.textContent;
    btn.disabled = true; btn.textContent = t("rp_busy");
    let res = null;
    try {
      res = await fetch("/api/offer-report", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ attest, result: { assessment: a, notices }, lang }) });
    } catch { res = null; }
    btn.disabled = false; btn.textContent = label;
    if (!res || !res.ok) { const k = res && res.status === 410 ? "rp_er_expired" : "rp_er"; announce(t(k)); f.err.textContent = t(k); return; }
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
    });
    announce(t("as_h"));
    f.result.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
  }

  // a home's description of its day sets its central scenario; the other kinds of property have their own scenarios and ask nothing more
  const syncKind = () => { f.profileFld.hidden = f.kind.value !== "residential"; };
  f.kind.addEventListener("change", syncKind);
  syncKind();

  f.back.addEventListener("click", back);
  f.form.addEventListener("submit", async (e) => {
    e.preventDefault();
    f.err.textContent = "";
    const offer = getOffer();
    if (!offer) return;
    let body;
    try { body = collect(offer); } catch (x) { f.err.textContent = x.message; return; }
    f.go.disabled = true;
    f.busy.hidden = false;
    f.busy.textContent = t("as_busy");
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 65000);
    let res = null, json = {};
    try {
      res = await fetch("/api/offer-assess", { method: "POST", signal: ctrl.signal, headers: { "content-type": "application/json", Accept: "application/json" }, body: JSON.stringify(body) });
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
  });

  /** The answers a demonstration suggests (or, with null, an empty form): the person can change any of them. */
  function prefill(c) {
    const set = (box, v) => { box.value = v == null ? "" : String(v); };
    set(f.addr, c && c.address); set(f.dir, c && c.dir); set(f.tilt, c && c.tilt); set(f.op, c && c.operator);
    f.kind.value = (c && c.kind) || "residential"; set(f.profile, c && c.profile); set(f.use, c && c.use);
    if (!c) { set(f.bill, ""); set(f.price, ""); }
    syncKind();
    pk.refresh();
  }

  // ---------- what the documents can fill in: the place the offer names
  /** A value a document gave and nobody disputes, or null. */
  const given = (fld) => (fld && fld.value != null && fld.value !== "" ? fld.value : null);
  function fillFromOffer(offer) {
    for (const box of f.form.querySelectorAll("[data-filled]")) { if (box.value === box.dataset.filled) box.value = ""; delete box.dataset.filled; }
    const filled = [];
    const put = (box, v) => { if (!box || v == null || box.value.trim()) return false; box.value = String(v); box.dataset.filled = box.value; return true; };
    if (offer && put(f.addr, given(offer.siteLocality))) filled.push("place");
    f.filled.hidden = !filled.length;
    f.filled.textContent = filled.length ? t("ck_filled", { what: filled.map((k) => t("ck_filled_" + k)).join(", ") }) : "";
    pk.refresh();
  }

  /** A property picked in My VoltMira (?property=): its details become the starting answers of this step. The person can change any of them. */
  function prefillProperty(p) {
    const ch = p.characteristics || {};
    prefill({ address: p.location || "", dir: ch.roofAspect == null ? "" : String(ch.roofAspect), tilt: ch.roofAngle == null ? "" : String(ch.roofAngle), operator: ch.operator === "premier" || ch.operator === "rednord" ? ch.operator : "", kind: p.category || "residential", profile: ch.daytimeUse || "", use: p.annualKwh == null ? "" : p.annualKwh });
  }

  return {
    prefill, prefillProperty,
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
      fillFromOffer(offer);
    },
  };
}
