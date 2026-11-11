// app/_verify/check.js: step 5. The person says where the roof is and how they use electricity (and, if they have it, the datasheet values);
// the offer they confirmed and those answers go to /api/offer-assess (no AI, nothing stored); the assessment comes back and results.js shows it.
// A number that is not a number is refused here with its field's name, never sent as "not given".
import { $ } from "./dom.js";
import { parseNumberLoose } from "../../lib/offerModel.js";
import { renderAssessment } from "./results.js";

export function createCheck({ t, T, lang, getOffer, back, announce }) {
  const f = {
    form: $("#ckForm"), addr: $("#ckAddr"), country: $("#ckCountry"), dir: $("#ckDir"), tilt: $("#ckTilt"), op: $("#ckOp"), use: $("#ckUse"), bill: $("#ckBill"),
    price: $("#ckPrice"), profile: $("#ckProfile"), kind: $("#ckKind"), profileFld: $("#ckProfileFld"), cur: $("#ckCur"), tech: $("#ckTech"), err: $("#ckErr"), go: $("#ckGo"), back: $("#ckBack"), busy: $("#ckBusy"), result: $("#ckResult"),
  };
  const reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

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
    const tech = {};
    let any = false;
    for (const box of f.tech.querySelectorAll("[data-t]")) {
      const v = number(box, { decimal: true });
      if (v == null) continue;
      const [group, key] = box.dataset.t.split(".");
      (tech[group] ||= {})[key] = v;
      any = true;
    }
    const dir = f.dir.value, tilt = f.tilt.value;
    return {
      offer,
      site: { market: f.country.value, operator: f.op.value || null, kind: f.kind.value || "residential", profile: f.kind.value === "residential" && f.profile.value ? f.profile.value : null, address: f.addr.value.trim(), aspect: dir === "" ? null : Number(dir), angle: tilt === "" ? null : Number(tilt) },
      use: { kwhYear: number(f.use), billMonth: number(f.bill), retailPerKwh: number(f.price, { decimal: true }) },
      tech: any ? tech : null,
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

  function show(a, notices, attest) {
    f.form.hidden = true;
    renderAssessment(f.result, a, notices, {
      t, lang, onCopied: (msg) => announce(msg), after: (wrap) => offerSave(wrap, a, notices, attest),
      onAgain: () => { f.result.hidden = true; f.form.hidden = false; f.addr.focus(); f.form.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" }); },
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
    show(json.assessment, json.notices || {}, json.attest || null);
  });

  /** The answers a demonstration suggests (or, with null, an empty form): the person can change any of them. */
  function prefill(c) {
    const set = (box, v) => { box.value = v == null ? "" : String(v); };
    set(f.addr, c && c.address); set(f.dir, c && c.dir); set(f.tilt, c && c.tilt); set(f.op, c && c.operator);
    f.kind.value = (c && c.kind) || "residential"; set(f.profile, c && c.profile); set(f.use, c && c.use);
    if (!c) { set(f.bill, ""); set(f.price, ""); }
    syncKind();
  }

  /** A property picked in My VoltMira (?property=): its details become the starting answers of this step. The person can change any of them. */
  function prefillProperty(p) {
    const ch = p.characteristics || {};
    prefill({ address: p.location || "", dir: ch.roofAspect == null ? "" : String(ch.roofAspect), tilt: ch.roofAngle == null ? "" : String(ch.roofAngle), operator: ch.operator === "premier" || ch.operator === "rednord" ? ch.operator : "", kind: p.category || "residential", profile: ch.daytimeUse || "", use: p.annualKwh == null ? "" : p.annualKwh });
  }

  return {
    prefill, prefillProperty,
    /** The offer was changed and confirmed again: an assessment of the old one is not shown. */
    reset() { f.result.hidden = true; f.form.hidden = false; },
    /** Entering the step: the bill's currency is the offer's. */
    open() {
      const offer = getOffer();
      f.cur.textContent = offer && offer.currency && offer.currency.value ? offer.currency.value : "";
    },
  };
}
