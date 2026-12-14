// app/_verify/review.js: step 3, "check what was read". The offer as a form: every value next to where it was read and how well that
// checked out, every value editable, lines addable and removable. A value the person changes becomes theirs (kind "user") and keeps the
// original reading beside it ("changed by you, read as 12"). Nothing counts until they confirm; the reader's flags are shown first.
// With several documents, a value names the document it was read in, and where two documents disagree the value stays empty and the
// readings are offered to choose from (or to leave out: a value left out is not used by any check, lib/assessCommon.js). Values read
// from datasheets have their own section. Each panel, inverter and battery line says whether its model is in VoltMira's equipment
// register: exactly, or one of up to three close models the person confirms with one tap, or not at all (lib/equipmentLines.js).
import { emptyLine, emptyField, offerTotals, checkLineMath, parseNumberLoose, CATEGORIES, RATING_UNITS, CURRENCIES, TOPOLOGIES, MOUNTINGS, SCOPE_ITEMS, SCOPE_STATUS, SHEET_KEYS } from "../../lib/offerModel.js";
import { same } from "../../lib/docMerge.js";
import { resolveLine, NONE_PICK } from "../../lib/equipmentLines.js";
import { labelOf, sourceOf } from "@voltmira/engine/equipment";
import { el, clear, uid, formatter } from "./dom.js";

const NO_SRC = () => ({ kind: null, page: null, label: "", quote: "", check: null });
const USER_SRC = () => ({ kind: "user", page: null, label: "", quote: "", check: null });
const UNCHECKED = ["unverified", "quote_only", "scan"];

// [label key, field name, decimal]: decimal fields read a lone "6.600" as 6.6, the others as 6600
const STATED = [["st_dc", "dcKwp", true], ["st_ac", "acKw", true], ["st_bu", "batteryKwhUsable", true], ["st_bn", "batteryKwhNominal", true], ["st_bp", "batteryPowerKw", true], ["st_price", "priceTotal", false]];
const CLAIMS = [["cl_kwh", "annualKwh", false], ["cl_save", "annualSavings", false], ["cl_payback", "paybackYears", true], ["cl_self", "selfConsumptionPct", true], ["cl_tariff", "tariffPerKwh", true]];
const LAYOUT = [["ly_mps", "modulesPerString", false], ["ly_strings", "strings", false], ["ly_mppts", "mpptsUsed", false], ["ly_phases", "phases", false]];
const TC_KEYS = new Set(["tcVoc", "tcIsc", "tcPmax"]);
/** Two or more documents gave different values, and none is chosen yet. */
export const disputed = (f) => !!f && Array.isArray(f.conflict) && f.conflict.length > 1 && (f.value == null || f.value === "");
const TERMS = [["tm_wpp", "warrantyPanelProductYears", true], ["tm_wpy", "warrantyPanelPerformanceYears", true], ["tm_wpc", "warrantyPanelPerformancePct", true], ["tm_wi", "warrantyInverterYears", true], ["tm_wb", "warrantyBatteryYears", true], ["tm_wbc", "warrantyBatteryCyclesOrPct", false], ["tm_wk", "workmanshipYears", true], ["tm_valid", "validityDays", false], ["tm_delivery", "deliveryWeeks", false]];

/** Every Field of an offer (a value with its source), for confirming and for counting what the text did not back. */
function* fieldsOf(o) {
  yield o.currency; yield o.vatIncluded; yield o.vatRatePct; yield o.seller;
  if (o.siteLocality) yield o.siteLocality;
  if (o.layout) for (const k of Object.keys(o.layout)) yield o.layout[k];
  for (const sh of o.datasheets || []) for (const k of Object.keys(sh.values || {})) yield sh.values[k];
  for (const k of Object.keys(o.stated)) yield o.stated[k];
  for (const k of Object.keys(o.claims)) yield o.claims[k];
  for (const k of Object.keys(o.terms)) if (k !== "payment") yield o.terms[k];
  for (const l of o.lines) { yield l.quantity; yield l.unitRating; yield l.unitPrice; yield l.lineTotal; yield l.warrantyYears; }
}

/** The person changes a value: it becomes theirs, and the reading it replaces is kept (and restored if they change it back). */
function userEdit(f, value) {
  if (!f._orig && f.source && f.source.kind && f.source.kind !== "user") f._orig = { value: f.value, source: f.source };
  f.value = value;
  if (f._orig && value === f._orig.value) { f.source = f._orig.source; delete f._orig; }
  else f.source = value == null && !f._orig ? NO_SRC() : USER_SRC();
  f.confirmed = false;
}

export function createReview(ui, t, lang, hooks = {}) {
  const fmt = formatter(lang);
  let offer = null, flags = [], addCategory = "panel";
  const changed = () => { renderSums(); renderNotice(); if (hooks.onChange) hooks.onChange(); };

  // ---------- where a value came from: the page (and, with several documents, which document)
  const docs = () => (offer && offer.documents) || [];
  const docName = (id) => { const d = docs().find((x) => x.id === id); return d ? d.name : id || ""; };
  function where(s) {
    if (!s) return "";
    const at = s.label ? t("src_sheet", { name: s.label }) : s.page ? t("src_page", { n: s.page }) : "";
    if (!s.doc || docs().length < 2) return at;
    return at ? t("src_doc_at", { doc: docName(s.doc), at }) : docName(s.doc);
  }
  function renderChip(box, f) {
    clear(box);
    if (disputed(f)) { el("b", "ck ck-conflict", box, t("ck_conflict")); return; }
    if (f.value == null && !f._orig) return;
    let cls, label;
    if (f._orig) { cls = "ck-user"; label = t("ck_changed", { v: typeof f._orig.value === "number" ? fmt(f._orig.value) : String(f._orig.value) }); }
    else if (f.source.kind === "user") { cls = "ck-user"; label = t("ck_user"); }
    else { const c = f.source.check || "unverified"; cls = "ck-" + c; label = t("ck_" + c); }
    el("b", "ck " + cls, box, label);
    const s = f._orig ? f._orig.source : f.source;
    if (s && s.quote) {
      el("span", "", box, where(s));
      const btn = el("button", "blink", box, t("src_show"));
      btn.type = "button";
      const q = el("div", "srcq", box, s.quote);
      q.hidden = true;
      btn.setAttribute("aria-expanded", "false");
      btn.addEventListener("click", () => { q.hidden = !q.hidden; btn.setAttribute("aria-expanded", String(!q.hidden)); });
    }
  }

  // ---------- documents that disagree: their readings, one to choose, or none
  /**
   * @param {HTMLElement} parent
   * @param {{ v: any, source: object }[]} readings
   * @param {{ show: (v: any) => string, current: () => number, apply: (i: number) => void }} o  current: the reading in use (-1: none)
   */
  function chooser(parent, readings, { show, current, apply }) {
    const box = el("fieldset", "cfl", parent);
    el("legend", "", box, t("cfl_h"));
    const name = uid("c");
    const radios = [];
    readings.forEach((r, i) => {
      const lab = el("label", "cfl-o", box);
      const rb = el("input", "", lab);
      rb.type = "radio"; rb.name = name; rb.value = String(i);
      const txt = el("span", "", lab);
      el("b", "", txt, show(r.v));
      const at = where(r.source);
      if (at) txt.appendChild(document.createTextNode(" " + t("cfl_at", { at })));
      if (r.source && r.source.quote) el("span", "srcq cfl-q", txt, r.source.quote);
      radios.push(rb);
    });
    const lab = el("label", "cfl-o", box);
    const none = el("input", "", lab);
    none.type = "radio"; none.name = name; none.value = "-1";
    el("span", "", lab, t("cfl_none"));
    radios.push(none);
    const sync = () => { const c = current(); for (const rb of radios) rb.checked = Number(rb.value) === c; };
    for (const rb of radios) rb.addEventListener("change", () => { if (rb.checked) { apply(Number(rb.value)); changed(); } });
    sync();
    return { sync };
  }
  /** A Field's chooser: picking a reading makes it the value, with that reading's own document, page and quote; typing makes it the person's. */
  function fieldChooser(parent, f, show, after) {
    if (!Array.isArray(f.conflict) || f.conflict.length < 2) return { sync() {} };
    return chooser(parent, f.conflict.map((c) => ({ v: c.value, source: c.source })), {
      show,
      current: () => (f.value == null ? -1 : f.source && f.source.kind === "user" ? -2 : f.conflict.findIndex((c) => same(c.value, f.value))),
      apply: (i) => {
        delete f._orig;
        if (i < 0) { f.value = null; f.source = NO_SRC(); } else { f.value = f.conflict[i].value; f.source = JSON.parse(JSON.stringify(f.conflict[i].source)); }
        f.confirmed = false;
        after();
      },
    });
  }

  // ---------- inputs
  function numField(parent, label, f, { dec = false, onEdit } = {}) {
    const box = el("div", "fld", parent), id = uid();
    el("label", "", box, label).htmlFor = id;
    const inp = el("input", "inp", box);
    inp.id = id; inp.type = "text"; inp.inputMode = "decimal"; inp.autocomplete = "off";
    inp.value = f.value == null ? "" : String(f.value);
    const chip = el("div", "src", box);
    const pick = fieldChooser(box, f, (v) => fmt(v), () => { inp.value = f.value == null ? "" : String(f.value); renderChip(chip, f); if (onEdit) onEdit(); });
    inp.addEventListener("input", () => {
      const raw = inp.value.trim();
      const n = raw === "" ? null : parseNumberLoose(raw, { lone: dec ? "decimal" : "thousands" });
      inp.setAttribute("aria-invalid", raw !== "" && !Number.isFinite(n) ? "true" : "false");
      userEdit(f, Number.isFinite(n) ? n : null);
      renderChip(chip, f);
      pick.sync();
      if (onEdit) onEdit();
      changed();
    });
    renderChip(chip, f);
    return inp;
  }
  function textField(parent, label, obj, key, { max = 160, onEdit } = {}) {
    const box = el("div", "fld", parent), id = uid();
    el("label", "", box, label).htmlFor = id;
    const inp = el("input", "inp", box);
    inp.id = id; inp.type = "text"; inp.maxLength = max; inp.value = obj[key] || "";
    inp.addEventListener("input", () => { obj[key] = inp.value; if (onEdit) onEdit(); changed(); });
    return box;
  }
  function selectField(parent, label, options, value, onPick) {
    const box = el("div", "fld", parent), id = uid();
    el("label", "", box, label).htmlFor = id;
    const sel = el("select", "inp sel", box);
    sel.id = id;
    for (const [v, text] of options) { const o = el("option", "", sel, text); o.value = v; }
    sel.value = value;
    sel.addEventListener("change", () => { onPick(sel.value); changed(); });
    return box;
  }

  // ---------- the reader's flags, and the hints that follow a line as it is edited
  /** A flag in words, with what it names: the value, the model, the document (named first when the check has several). */
  const flagText = (fl, { inLine = false } = {}) => {
    let text = t("fl_" + fl.code, {
      n: fl.n, kind: fl.kind ? t("dk_" + fl.kind) : "", key: fl.key ? t("ds_" + fl.key) : "", model: fl.model || "", offerModel: fl.offerModel || "",
      offer: fl.offer == null ? "" : fmt(fl.offer), sheet: fl.sheet == null ? "" : fmt(fl.sheet), unit: fl.unit || "",
    });
    if (fl.line && !inLine) { const idx = offer.lines.findIndex((l) => l._flags && l._flags.includes(fl)); if (idx >= 0) text = t("rv_flag_line", { n: idx + 1, text }); }
    if (fl.doc && docs().length > 1) text = t("rv_flag_doc", { doc: docName(fl.doc), text });
    return text;
  };
  function hint(box, cls, text, btn) {
    const p = el("p", "hint " + cls, box);
    el("i", "vm", p);
    el("span", "", p, text);
    if (btn) p.appendChild(btn);
    return p;
  }
  function renderFlags() {
    clear(ui.flags);
    const list = flags.filter((f) => t("fl_" + f.code, {}) !== "fl_" + f.code && f.code !== "line_math");
    if (!list.length) return;
    const box = el("div", "rbox", ui.flags);
    el("p", "rbox-h", box, t("fl_h"));
    const ul = el("ul", "rflags", box);
    for (const fl of list) {
      const li = el("li", /suspicious/.test(fl.code) ? "v-red" : "v-orange", ul);
      el("i", "vm", li);
      el("span", "", li, flagText(fl));
    }
  }
  function renderHints(l, box) {
    clear(box);
    const m = checkLineMath(l);
    if (m.status === "inconsistent") {
      let btn = null;
      if (m.suggestion) {
        const s = m.suggestion;
        const val = s.unitPrice !== l.unitPrice.value ? s.unitPrice : s.lineTotal !== l.lineTotal.value ? s.lineTotal : s.quantity;
        btn = el("button", "blink", null, t("fl_use", { value: fmt(val) }));
        btn.type = "button";
        btn.addEventListener("click", () => {
          if (s.quantity !== l.quantity.value) userEdit(l.quantity, s.quantity);
          if (s.unitPrice !== l.unitPrice.value) userEdit(l.unitPrice, s.unitPrice);
          if (s.lineTotal !== l.lineTotal.value) userEdit(l.lineTotal, s.lineTotal);
          renderLines(); changed();
        });
      }
      hint(box, "v-orange", t("fl_line_math"), btn);
    }
    for (const fl of l._flags || []) if (fl.code !== "line_math") hint(box, /suspicious/.test(fl.code) ? "v-red" : "v-orange", flagText(fl, { inLine: true }));
  }

  // ---------- the equipment register: is this line's model in it, and from which of its maker's documents
  const LOCALE = { ro: "ro-RO", ru: "ru-RU", en: "en-GB" };
  const fmtDate = (iso) => { try { return new Date(iso + "T00:00:00Z").toLocaleDateString(LOCALE[lang] || "en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }); } catch { return iso; } };
  const RATING_UNIT = { module: "W", inverter: "kW", battery: "kWh" };
  const pickButton = (parent, text, onClick, cls = "btn btn-ghost btn-sm") => { const b = el("button", cls, parent, text); b.type = "button"; b.addEventListener("click", onClick); return b; };
  function regSource(box, e) {
    const s = sourceOf(e);
    if (!s) return;
    const p = el("p", "reg-src", box);
    el("span", "", p, t(s.kind === "official_datasheet" ? "rg_src_sheet" : "rg_src_page", { maker: e.maker, date: fmtDate(s.retrieved) }));
    const a = el("a", "", p, t("rg_src_open"));
    a.href = s.url; a.target = "_blank"; a.rel = "noopener noreferrer";
    for (const c of e.caveats || []) el("p", "reg-cav", box, t("rg_cav_" + c));
  }
  function renderRegister(l, box) {
    clear(box);
    const r = resolveLine(l);
    if (!r || ![l.maker, l.model, l.description].some((x) => x && String(x).trim())) return;
    const wrap = el("div", "reg", box);
    wrap.dataset.reg = r.entry ? r.how : r.declined ? "declined" : r.status;
    const again = () => { renderRegister(l, box); changed(); };
    if (r.entry) {
      el("p", "reg-h", wrap, t(r.how === "exact" ? "rg_exact" : "rg_confirmed", { model: labelOf(r.entry) }));
      if (r.ratingMismatch) el("p", "reg-warn", wrap, t("rg_rating_off", { line: `${fmt(r.ratingMismatch.line)} ${RATING_UNIT[r.kind]}`, model: `${fmt(r.ratingMismatch.register)} ${RATING_UNIT[r.kind]}` }));
      regSource(wrap, r.entry);
      if (r.how === "confirmed") pickButton(wrap, t("rg_change"), () => { delete l.registerPick; again(); }, "blink");
      return;
    }
    if (r.status === "candidates" && !r.declined) {
      el("p", "reg-h", wrap, t("rg_ask_" + r.kind));
      const row = el("div", "reg-picks", wrap);
      for (const e of r.candidates) pickButton(row, `${labelOf(e)}, ${fmt(e.rating)} ${RATING_UNIT[r.kind]}`, () => { l.registerPick = e.id; again(); });
      pickButton(row, t("rg_none_of_these"), () => { l.registerPick = NONE_PICK; again(); });
      el("p", "reg-src", wrap, t("rg_ask_why"));
      return;
    }
    if (r.declined) {
      el("p", "reg-h", wrap, t("rg_declined"));
      pickButton(wrap, t("rg_change"), () => { delete l.registerPick; again(); }, "blink");
      return;
    }
    // a line that names no maker and no model (only "Solar panel 550 W"): its datasheet cannot be looked up at all
    const unnamed = ![l.maker, l.model].some((x) => x && String(x).trim());
    el("p", "reg-h", wrap, r.status === "family" ? t("rg_family", { family: r.family })
      : r.why === "rating_not_in_register" ? t("rg_rating_not", { family: r.family })
      : unnamed ? t("rg_no_model_" + r.kind) : t("rg_not_in"));
    if (unnamed && r.status === "none") wrap.dataset.reg = "unnamed";
  }

  // ---------- lines
  function lineCard(l) {
    const card = el("div", "ln");
    const head = el("div", "ln-head", card);
    let regBox = null;
    const reg = () => { if (regBox) renderRegister(l, regBox); };
    selectField(head, t("ln_cat"), CATEGORIES.map((c) => [c, t("cat_" + c)]), l.category, (v) => { l.category = v; reg(); });
    textField(head, t("ln_description"), l, "description", { onEdit: reg });
    const side = el("div", "", head);
    const own = el("label", "ln-owned", side);
    const cb = el("input", "", own); cb.type = "checkbox"; cb.checked = !!l.owned;
    el("span", "", own, t("ln_owned"));
    cb.addEventListener("change", () => { l.owned = cb.checked; changed(); });
    const rm = el("button", "btn btn-ghost btn-sm", side, t("ln_remove"));
    rm.type = "button";
    rm.addEventListener("click", () => { offer.lines = offer.lines.filter((x) => x !== l); renderLines(); changed(); });

    const hintsBox = el("div", "ln-hints", card);
    const refresh = () => renderHints(l, hintsBox);
    const grid = el("div", "fgrid", card);
    textField(grid, t("ln_maker"), l, "maker", { max: 60, onEdit: reg });
    textField(grid, t("ln_model"), l, "model", { max: 80, onEdit: reg });
    numField(grid, t("ln_qty"), l.quantity, { onEdit: refresh });
    const ratingBox = el("div", "fld", grid);
    const rid = uid();
    el("label", "", ratingBox, t("ln_rating")).htmlFor = rid;
    const rate = el("div", "rate", ratingBox);
    const rin = el("input", "inp", rate);
    rin.id = rid; rin.type = "text"; rin.inputMode = "decimal"; rin.value = l.unitRating.value == null ? "" : String(l.unitRating.value);
    const rsel = el("select", "inp sel", rate);
    rsel.setAttribute("aria-label", t("ln_unit"));
    for (const u of RATING_UNITS) { const o = el("option", "", rsel, u === "none" ? t("un_none") : u); o.value = u; }
    rsel.value = l.ratingUnit;
    const rchip = el("div", "src", ratingBox);
    rin.addEventListener("input", () => {
      const raw = rin.value.trim(), n = raw === "" ? null : parseNumberLoose(raw, { lone: "decimal" });
      rin.setAttribute("aria-invalid", raw !== "" && !Number.isFinite(n) ? "true" : "false");
      userEdit(l.unitRating, Number.isFinite(n) ? n : null); renderChip(rchip, l.unitRating); reg(); changed();
    });
    rsel.addEventListener("change", () => { l.ratingUnit = rsel.value; reg(); changed(); });
    renderChip(rchip, l.unitRating);
    numField(grid, t("ln_unit_price"), l.unitPrice, { onEdit: refresh });
    numField(grid, t("ln_total"), l.lineTotal, { onEdit: refresh });
    numField(grid, t("ln_warranty"), l.warrantyYears, { dec: true });
    regBox = el("div", "ln-reg", card);
    refresh();
    reg();
    return card;
  }
  function renderLines() {
    clear(ui.lines);
    if (!offer.lines.length) el("p", "fine", ui.lines, t("ln_empty"));
    for (const l of offer.lines) ui.lines.appendChild(lineCard(l));
    const add = el("div", "ln-add", ui.lines);
    const box = selectField(add, t("ln_cat"), CATEGORIES.map((c) => [c, t("cat_" + c)]), addCategory, (v) => { addCategory = v; });
    box.style.minWidth = "200px";
    const b = el("button", "btn btn-ghost", add, t("ln_add"));
    b.type = "button";
    b.addEventListener("click", () => { offer.lines.push({ ...emptyLine(addCategory), id: "L" + (offer.lines.length + 1) }); renderLines(); changed(); });
  }

  // ---------- the rest of the form
  function section(parent, titleKey) {
    const s = el("section", "rsec", parent);
    el("h3", "vh3", s, t(titleKey));
    return s;
  }
  function grid(parent, rows, group) {
    const g = el("div", "fgrid", parent);
    for (const [label, key, dec] of rows) numField(g, t(label), group[key], { dec });
    return g;
  }
  function renderPayment(box) {
    clear(box);
    el("span", "lbl", box, t("tm_payment"));
    offer.terms.payment.forEach((p, i) => {
      const row = el("div", "pay", box);
      const a = el("div", "fld", row), aid = uid();
      el("label", "", a, t("tm_pay_pct")).htmlFor = aid;
      const pi = el("input", "inp", a); pi.id = aid; pi.type = "text"; pi.inputMode = "decimal"; pi.value = p.pct == null ? "" : String(p.pct);
      pi.addEventListener("input", () => { const n = parseNumberLoose(pi.value, { lone: "decimal" }); p.pct = Number.isFinite(n) ? n : null; changed(); });
      const w = el("div", "fld", row), wid = uid();
      el("label", "", w, t("tm_pay_when")).htmlFor = wid;
      const wi = el("input", "inp", w); wi.id = wid; wi.type = "text"; wi.maxLength = 80; wi.value = p.when || "";
      wi.addEventListener("input", () => { p.when = wi.value; changed(); });
      const rm = el("button", "btn btn-ghost btn-sm", row, t("ln_remove")); rm.type = "button";
      rm.addEventListener("click", () => { offer.terms.payment.splice(i, 1); renderPayment(box); changed(); });
    });
    const add = el("button", "btn btn-ghost btn-sm", box, t("tm_pay_add")); add.type = "button";
    add.addEventListener("click", () => { offer.terms.payment.push({ pct: null, when: "", source: USER_SRC() }); renderPayment(box); });
  }
  function renderScope(parent) {
    const g = el("div", "fgrid", parent);
    for (const k of SCOPE_ITEMS) {
      const sc = offer.scope[k];
      let scPick = null;
      const box = selectField(g, t("sc_" + k), SCOPE_STATUS.map((s) => [s, t("ss_" + s)]), sc.status, (v) => {
        if (!sc._orig && sc.source && sc.source.kind && sc.source.kind !== "user") sc._orig = { status: sc.status, source: sc.source };
        sc.status = v;
        if (sc._orig && v === sc._orig.status) { sc.source = sc._orig.source; delete sc._orig; } else sc.source = v === "not_stated" ? null : USER_SRC();
        drawChip();
        if (scPick) scPick.sync();
      });
      const chip = el("div", "src", box);
      const unresolved = () => Array.isArray(sc.conflict) && sc.conflict.length > 1 && sc.status === "not_stated";
      const drawChip = () => renderChip(chip, { value: sc.status === "not_stated" && !sc._orig ? null : sc.status, source: sc.source || NO_SRC(), _orig: sc._orig ? { value: t("ss_" + sc._orig.status), source: sc._orig.source } : undefined, ...(unresolved() ? { conflict: sc.conflict } : {}) });
      if (Array.isArray(sc.conflict) && sc.conflict.length > 1) {
        const sel = box.querySelector("select");
        scPick = chooser(box, sc.conflict.map((c) => ({ v: c.status, source: c.source })), {
          show: (v) => t("ss_" + v),
          current: () => (sc.source && sc.source.kind === "user" ? -2 : sc.conflict.findIndex((c) => c.status === sc.status)),
          apply: (i) => { delete sc._orig; if (i < 0) { sc.status = "not_stated"; sc.source = null; } else { sc.status = sc.conflict[i].status; sc.source = JSON.parse(JSON.stringify(sc.conflict[i].source)); } sel.value = sc.status; drawChip(); },
        });
      }
      drawChip();
    }
  }

  // ---------- what the datasheets say: each product read, its values with where they were read (editable like any other)
  function renderSheets(parent) {
    for (const sh of offer.datasheets || []) {
      const box = el("div", "ds", parent);
      el("h4", "ds-h", box, [t("dk_" + sh.kind), [sh.maker, sh.model].filter(Boolean).join(" ")].filter(Boolean).join(": "));
      el("p", "fine", box, t("ds_from", { doc: docName(sh.doc) }));
      const others = (sh.models || []).filter((m) => m && m !== sh.model);
      if (others.length) el("p", "fine", box, t("ds_models", { models: others.join(", ") }));
      const g = el("div", "fgrid", box);
      for (const key of Object.keys(SHEET_KEYS[sh.kind] || {})) {
        const f = sh.values[key];
        if (!f || (f.value == null && !disputed(f))) continue;
        const unit = TC_KEYS.has(key) && sh.units && sh.units[key] && sh.units[key] !== "none" ? ` (${sh.units[key]})` : "";
        numField(g, t("ds_" + key) + unit, f, { dec: true });
      }
    }
    el("p", "fine", parent, t("ds_note"));
  }

  // ---------- what the lines add up to, and what is still unconfirmed
  function renderSums() {
    if (!offer) return;
    clear(ui.sums);
    const tt = offerTotals(offer), cur = offer.currency.value || "";
    const row = (label, value, unit, stated, incomplete) => {
      const d = el("div", "", ui.sums);
      el("dt", "", d, label);
      const dd = el("dd", "", d, value == null ? t("none") : `${fmt(value)} ${unit}`.trim());
      if (stated != null) el("small", "", dd, `${t("sm_stated")}: ${fmt(stated)} ${unit}`.trim());
      if (incomplete) el("small", "", dd, t("sm_incomplete"));
    };
    row(t("sm_kwp"), tt.dcKwp.value, "kWp", offer.stated.dcKwp.value, tt.dcKwp.incomplete.length > 0);
    row(t("sm_ac"), tt.acKw.value, "kW", offer.stated.acKw.value, tt.acKw.incomplete.length > 0);
    row(t("sm_batt"), tt.batteryKwh.value, "kWh", offer.stated.batteryKwhUsable.value ?? offer.stated.batteryKwhNominal.value, tt.batteryKwh.incomplete.length > 0);
    row(t("sm_total"), tt.linesTotal, cur, offer.stated.priceTotal.value);
  }
  const unconfirmedCount = () => { let n = 0; for (const f of fieldsOf(offer)) if (f && f.value != null && !f._orig && f.source.kind !== "user" && UNCHECKED.includes(f.source.check)) n++; return n; };
  /** Values two documents disagree on that nobody has chosen yet (scope items included). */
  const conflictCount = () => {
    if (!offer) return 0;
    let n = 0;
    for (const f of fieldsOf(offer)) if (disputed(f)) n++;
    for (const k of SCOPE_ITEMS) { const sc = offer.scope[k]; if (Array.isArray(sc.conflict) && sc.conflict.length > 1 && sc.status === "not_stated") n++; }
    return n;
  };
  let conflictNote = null;
  function renderNotice() {
    if (!offer) return;
    const n = unconfirmedCount(), c = conflictCount();
    ui.notice.textContent = [n ? t("cf_notice", { n }) : "", c ? t("cf_conflicts", { n: c }) : ""].filter(Boolean).join(" ");
    if (conflictNote) { conflictNote.hidden = !c; conflictNote.textContent = c ? t("cf_conflicts", { n: c }) : ""; }
  }

  function build() {
    clear(ui.form);
    const basics = section(ui.form, "rv_basics");
    const g = el("div", "fgrid", basics);
    const cur = selectField(g, t("f_currency"), [["", t("none")], ...CURRENCIES.map((c) => [c, c])], offer.currency.value || "", (v) => { userEdit(offer.currency, v || null); renderChip(curChip, offer.currency); curPick.sync(); });
    const curChip = el("div", "src", cur); renderChip(curChip, offer.currency);
    const curPick = fieldChooser(cur, offer.currency, (v) => String(v), () => { cur.querySelector("select").value = offer.currency.value || ""; renderChip(curChip, offer.currency); });
    const vatWord = (v) => t(v === true ? "vat_yes" : v === false ? "vat_no" : "vat_unknown");
    const vat = selectField(g, t("f_vat"), [["", t("vat_unknown")], ["true", t("vat_yes")], ["false", t("vat_no")]], offer.vatIncluded.value == null ? "" : String(offer.vatIncluded.value), (v) => { userEdit(offer.vatIncluded, v === "" ? null : v === "true"); renderChip(vatChip, offer.vatIncluded); vatPick.sync(); });
    const vatChip = el("div", "src", vat); renderChip(vatChip, offer.vatIncluded);
    const vatPick = fieldChooser(vat, offer.vatIncluded, vatWord, () => { vat.querySelector("select").value = offer.vatIncluded.value == null ? "" : String(offer.vatIncluded.value); renderChip(vatChip, offer.vatIncluded); });
    numField(g, t("f_vat_rate"), offer.vatRatePct, { dec: true });
    selectField(g, t("f_topology"), TOPOLOGIES.map((x) => [x, t("tp_" + x)]), offer.topology, (v) => { offer.topology = v; });
    // where the panels go: PVGIS counts panels built into the roof as warmer than any other (lib/offerModel.js pvgisMounting)
    selectField(g, t("f_mounting"), MOUNTINGS.map((x) => [x, t("mnt_" + x)]), offer.mounting || "unknown", (v) => { if (v === "unknown") delete offer.mounting; else offer.mounting = v; });
    // the installer's company, as the offer names it (looked up later in CNED's register by the person)
    const sb = el("div", "fld", g), sid = uid();
    el("label", "", sb, t("f_seller")).htmlFor = sid;
    const si = el("input", "inp", sb);
    si.id = sid; si.type = "text"; si.maxLength = 120; si.autocomplete = "off";
    si.value = (offer.seller && offer.seller.value) || "";
    const sellerChip = el("div", "src", sb);
    const sellerPick = fieldChooser(sb, offer.seller, (v) => String(v), () => { si.value = offer.seller.value || ""; renderChip(sellerChip, offer.seller); });
    si.addEventListener("input", () => { userEdit(offer.seller, si.value.trim() || null); renderChip(sellerChip, offer.seller); sellerPick.sync(); changed(); });
    renderChip(sellerChip, offer.seller);
    // where the system is to be installed, as the offer prints it (it fills in the address of the next step if that is empty)
    offer.siteLocality = offer.siteLocality || emptyField();
    const pb = el("div", "fld", g), pid = uid();
    el("label", "", pb, t("f_site")).htmlFor = pid;
    const pi = el("input", "inp", pb);
    pi.id = pid; pi.type = "text"; pi.maxLength = 80; pi.autocomplete = "off";
    pi.value = offer.siteLocality.value || "";
    const placeChip = el("div", "src", pb);
    const placePick = fieldChooser(pb, offer.siteLocality, (v) => String(v), () => { pi.value = offer.siteLocality.value || ""; renderChip(placeChip, offer.siteLocality); });
    pi.addEventListener("input", () => { userEdit(offer.siteLocality, pi.value.trim() || null); renderChip(placeChip, offer.siteLocality); placePick.sync(); changed(); });
    renderChip(placeChip, offer.siteLocality);

    const lines = section(ui.form, "rv_lines");
    ui.lines = el("div", "", lines);
    renderLines();
    const stated = section(ui.form, "rv_stated");
    grid(stated, STATED, offer.stated);
    // the string layout, if the offer states it (used by the string check of the next step)
    offer.layout = offer.layout || Object.fromEntries(LAYOUT.map(([, k]) => [k, emptyField()]));
    el("p", "masked-h", stated, t("rv_layout"));
    grid(stated, LAYOUT, offer.layout);
    if ((offer.datasheets || []).length) renderSheets(section(ui.form, "rv_sheets"));
    grid(section(ui.form, "rv_claims"), CLAIMS, offer.claims);
    const terms = section(ui.form, "rv_terms");
    grid(terms, TERMS, offer.terms);
    renderPayment(el("div", "rsec", terms));
    renderScope(section(ui.form, "rv_scope"));
    const sums = section(ui.form, "rv_sums");
    ui.sums = el("dl", "sums", sums);
    renderSums();
  }

  /** @param {object} o a clean offer  @param {object[]} fl the reader's flags */
  function show(o, fl, ctx = {}) {
    offer = o; flags = Array.isArray(fl) ? fl : [];
    // each line keeps the flags that named it, so they stay with it when lines are removed or added
    for (const l of offer.lines) l._flags = flags.filter((x) => x.line === l.id);
    clear(ui.banner);
    if (ctx.demo) el("p", "vnote", ui.banner, t("rv_demo"));
    if (ctx.mock) el("p", "vnote", ui.banner, t("rv_mock"));
    if (ctx.manual) el("p", "vnote", ui.banner, t("rv_manual"));
    if (ctx.revise) el("p", "vnote", ui.banner, t("rv_revise"));
    for (const x of ctx.failed || []) el("p", "vnote vnote-warn", ui.banner, t("rv_doc_failed", { name: x.name, text: x.text }));
    if (docs().length > 1) el("p", "vnote", ui.banner, t("rv_docs", { n: docs().filter((d) => d.read).length }));
    conflictNote = el("p", "vnote vnote-warn", ui.banner);
    conflictNote.hidden = true;
    renderFlags();
    build();
    ui.confirm.checked = false;
    ui.err.textContent = "";
    renderNotice();
  }
  function confirmAll() { for (const f of fieldsOf(offer)) if (f && f.value != null) f.confirmed = true; }
  return { show, getOffer: () => offer, confirmAll, conflicts: () => conflictCount() };
}
