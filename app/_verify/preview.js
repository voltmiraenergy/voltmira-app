// app/_verify/preview.js: "check what will be sent", for every document of the check. Each document keeps its id (D1, D2, ...), its SHA-256
// (the same file added twice is refused, naming the first) and a role the person can change: the offer or a part of it, a datasheet, a bill,
// something else. Only offers and datasheets are read; a bill or anything else stays in the browser.
//   - A document with text: the text of its pages, masked as far as the page could (lib/redact.js), in boxes the person can edit. What is in
//     a box is exactly what is sent. Pages that look like brochure are off by default; for a datasheet, the pages with technical data are on.
//   - A scan or a photo: a picture of each page (lib/readerWorker.js drew it again, without camera data), on which the person blacks out what
//     they do not want sent (blackout.js). What the picture shows is exactly what is sent.
// The send button needs the consent box and something to read in at least one offer. Nothing leaves the browser from here: main.js sends,
// one document at a time, when the person clicks.
import { redact, unmaskItem, summarize } from "../../lib/redact.js";
import { DOC_LIMITS, IMAGE_LIMITS } from "../../lib/docLimits.js";
import { admit, guessRole, specPages, MAX_DOCS, DOC_ROLES } from "../../lib/docSet.js";
import { el, clear, formatter } from "./dom.js";
import { createBlackout } from "./blackout.js";

const READ = new Set(["offer", "datasheet"]);
const QUALITY_STEPS = [0.7, 0.6, 0.5, 0.4];

export function createPreview(ui, t, lang) {
  const f = formatter(lang);
  /** @type {object[]} { id, role, name, kind, mode, sha256, totalPages, skipped, pages, images, sec, body, notes, total } */
  const docs = [];

  const title = (d, p) => (d.kind === "image" ? t("pv_photo") : d.kind === "pdf" ? t("pv_page", { n: p.n }) : d.kind === "csv" ? "CSV" : t("pv_sheet", { name: p.label }));
  const chosen = (d) => (d.mode === "text" ? d.pages.filter((p) => p.box.checked) : d.images.filter((p) => p.box.checked));
  const several = () => docs.length > 1;

  /** One document's state for sending: what would go, and whether it can. */
  function docState(d) {
    const c = chosen(d);
    if (!READ.has(d.role)) return { d, read: false, count: 0, chars: 0, reason: null };
    if (d.mode === "image") return { d, read: true, count: c.length, chars: 0, reason: !c.length ? "none" : c.length > DOC_LIMITS.pagesSent ? "over" : null };
    const chars = c.reduce((s, p) => s + p.ta.value.length, 0);
    const reason = !c.length || chars < 20 ? "none" : c.length > DOC_LIMITS.pagesSent || chars > DOC_LIMITS.charsSent ? "over" : null;
    return { d, read: true, count: c.length, chars, reason };
  }

  /** What would be sent right now, for every document. `reason`: "no_offer" (nothing to read in any offer) or "over" (one is over its limits). */
  function selection() {
    const states = docs.map(docState);
    const over = states.find((s) => s.read && s.reason === "over");
    const offerOk = states.some((s) => s.d.role === "offer" && s.read && !s.reason);
    const reason = over ? "over" : !offerOk ? "no_offer" : null;
    return { ok: !reason, reason, over: over ? over.d.name : null, docs: states.filter((s) => s.read && !s.reason).map((s) => s.d), states };
  }

  function update() {
    const s = selection();
    for (const st of s.states) {
      const d = st.d;
      d.sec.classList.toggle("off", !st.read);
      d.body.hidden = !st.read;
      if (!st.read) { d.total.textContent = ""; continue; }
      d.total.className = "pv-total" + (st.reason ? " bad" : "");
      if (d.mode === "image") d.total.textContent = st.reason === "none" ? t("pv_none") : t("pv_total_img", { n: st.count }) + (st.reason === "over" ? " " + t("pv_over_img", { max: DOC_LIMITS.pagesSent }) : "");
      else d.total.textContent = st.reason === "none" ? t("pv_none") : t("pv_total", { pages: st.count, chars: f(st.chars), max: f(DOC_LIMITS.charsSent) }) + (st.reason === "over" ? " " + t("pv_over") : "");
      if (d.mode === "text") for (const p of d.pages) { p.card.classList.toggle("off", !p.box.checked); p.count.textContent = t("pv_chars", { n: f(p.ta.value.length) }); }
      else for (const p of d.images) p.card.classList.toggle("off", !p.box.checked);
    }
    ui.total.className = "pv-total" + (s.ok ? "" : " bad");
    ui.total.textContent = s.reason === "no_offer" ? t("pv_no_offer") : s.reason === "over" ? t("pv_over_doc", { name: s.over }) : "";
    const pictures = docs.some((d) => d.mode === "image" && READ.has(d.role));
    ui.imgNote.hidden = !pictures;
    ui.sendImg.hidden = !pictures;
    ui.consentText.textContent = t(pictures ? "pv_consent_img" : "pv_consent_text");
    ui.go.textContent = t(docs.filter((d) => READ.has(d.role)).length > 1 ? "pv_go_n" : "pv_go_one");
    ui.go.disabled = !(s.ok && ui.consent.checked);
    ui.addMore.hidden = docs.length >= MAX_DOCS;
    renderList();
  }

  // ---------- the list of documents: name, what it is (the person can change it), remove
  function renderList() {
    clear(ui.docs);
    if (!docs.length) return;
    el("h3", "vh3", ui.docs, t("pv_docs_h"));
    const ul = el("ul", "pv-docs", ui.docs);
    for (const d of docs) {
      const li = el("li", "pv-doc", ul);
      const who = el("div", "pv-doc-name", li);
      el("b", "", who, d.name);
      el("span", "fine", who, t("pv_doc_meta", { kind: t("pv_kind_" + d.kind), n: d.mode === "image" ? d.images.length : d.pages.length }));
      const lab = el("label", "pv-doc-role", li);
      el("span", "sr", lab, t("pv_role", { name: d.name }));
      const sel = el("select", "inp sel", lab);
      for (const r of DOC_ROLES) { const o = el("option", "", sel, t("role_" + r)); o.value = r; }
      sel.value = d.role;
      sel.addEventListener("change", () => setRole(d, sel.value));
      const rm = el("button", "btn btn-ghost btn-sm", li, t("pv_remove"));
      rm.type = "button";
      rm.setAttribute("aria-label", t("pv_remove_doc", { name: d.name }));
      rm.addEventListener("click", () => remove(d.id));
    }
    el("p", "fine", ui.docs, t("pv_role_guess"));
  }

  /** The pages a role reads by default: the offer pages the Worker picked, or a datasheet's technical pages (all of them if none is clear). */
  function defaultPages(d) {
    if (d.mode === "image") { d.images.forEach((p, i) => { p.box.checked = i < DOC_LIMITS.pagesSent; }); return; }
    if (d.role === "datasheet") {
      const tech = new Set(specPages(d.pages.map((p) => ({ n: p.n, text: p.ta.value }))));
      d.pages.forEach((p, i) => { p.box.checked = tech.size ? tech.has(p.n) : i < DOC_LIMITS.pagesSent; });
    } else d.pages.forEach((p) => { p.box.checked = p.selected; });
  }
  function setRole(d, role) {
    if (!DOC_ROLES.includes(role)) return;
    d.role = role;
    defaultPages(d);
    renderNotes(d);
    update();
  }

  // ---------- one document's section
  function renderNotes(d) {
    clear(d.notes);
    if (d.role === "bill") el("p", "vnote", d.notes, t("pv_not_read_bill"));
    else if (d.role === "other") el("p", "vnote", d.notes, t("pv_not_read_other"));
    if (!READ.has(d.role)) return;
    const names = (reason) => (d.skipped || []).filter((s) => s.reason === reason).map((s) => s.sheet).join(", ");
    if (names("hidden")) el("p", "vnote", d.notes, t("pv_skipped_hidden", { names: names("hidden") }));
    if (names("empty")) el("p", "vnote", d.notes, t("pv_skipped_empty", { names: names("empty") }));
    if (names("too_many_sheets")) el("p", "vnote", d.notes, t("pv_skipped_many", { names: names("too_many_sheets") }));
    const shown = d.mode === "image" ? d.images.length : d.pages.length;
    if (d.kind === "pdf" && d.totalPages > shown) el("p", "vnote", d.notes, t("pv_more_pages", { total: d.totalPages, read: shown }));
    if (d.mode === "image" && d.kind === "pdf") el("p", "vnote", d.notes, t("pv_scan"));
    if (d.mode === "image" && d.images.some((p) => p.small)) el("p", "vnote vnote-warn", d.notes, t("pv_small"));
    if (d.mode === "text" && d.role === "offer" && d.pages.some((p) => !p.selected)) el("p", "vnote", d.notes, t("pv_unselected"));
  }

  function textPages(d, result) {
    for (const p of result.pages) {
      const r = redact(p.text);
      const card = el("div", "pvp", d.body);
      const head = el("div", "pvp-head", card);
      const lab = el("label", "chk", head);
      const box = el("input", "", lab);
      box.type = "checkbox";
      const name = el("span", "", lab);
      el("b", "", name, title(d, p));
      name.appendChild(document.createTextNode(", " + t("pv_send_page").toLowerCase()));
      const count = el("span", "pvp-chars", head);
      const ta = el("textarea", "", card);
      ta.value = r.text; ta.spellcheck = false; ta.maxLength = DOC_LIMITS.charsPerPage;
      ta.setAttribute("aria-label", `${d.name}, ${title(d, p)}`);
      el("p", "pvp-hint", card, t("pv_edit_hint"));
      const page = { n: p.n, label: p.label || "", selected: !!p.selected, card, box, ta, count, items: r.items };
      d.pages.push(page);
      box.addEventListener("change", update);
      ta.addEventListener("input", update);
    }
  }
  function imagePages(d, result) {
    el("p", "pvp-hint", d.body, t("bo_hint"));
    for (const p of result.images) {
      const card = el("div", "pvp pvp-img", d.body);
      const head = el("div", "pvp-head", card);
      const lab = el("label", "chk", head);
      const box = el("input", "", lab);
      box.type = "checkbox";
      const name = el("span", "", lab);
      el("b", "", name, title(d, p));
      name.appendChild(document.createTextNode(", " + t("pv_send_page").toLowerCase()));
      const editor = createBlackout(card, { blob: p.blob, w: p.w, h: p.h, label: t("bo_label", { name: d.name, page: title(d, p) }) }, t, update);
      d.images.push({ n: p.n, small: !!p.small, card, box, editor });
      box.addEventListener("change", update);
    }
  }

  // ---------- what was masked in the text documents
  function renderMasked() {
    clear(ui.masked);
    const all = docs.filter((d) => d.mode === "text").flatMap((d) => d.pages.flatMap((p) => p.items.map((it) => ({ d, p, it }))));
    ui.masked.hidden = !docs.some((d) => d.mode === "text");
    if (ui.masked.hidden) return;
    el("p", "masked-h", ui.masked, t("pv_masked_h"));
    if (!all.length) el("p", "fine", ui.masked, t("pv_masked_none"));
    else {
      const counts = summarize(all.map((x) => x.it));
      el("p", "fine", ui.masked, Object.entries(counts).map(([k, n]) => `${t("mk_" + k)}: ${n}`).join(", "));
      const ul = el("ul", "mk-list", ui.masked);
      for (const { d, p, it } of all) {
        const li = el("li", "", ul);
        el("code", "tok", li, it.token);
        el("code", "", li, it.original.length > 60 ? it.original.slice(0, 60) + "..." : it.original);
        el("span", "fine", li, several() ? `${d.name}, ${title(d, p)}` : title(d, p));
        const b = el("button", "blink", li, t("pv_unmask"));
        b.type = "button";
        b.addEventListener("click", () => { p.ta.value = unmaskItem(p.ta.value, it); p.items = p.items.filter((x) => x !== it); renderMasked(); update(); });
      }
    }
    el("p", "fine", ui.masked, t("pv_masked_note"));
  }

  /**
   * Add a document that was read in the browser.
   * @returns {{ ok: true, id: string } | { ok: false, code: "duplicate", of: string } | { ok: false, code: "too_many_docs" }}
   */
  function add(result, fileName) {
    const a = admit(docs, { name: fileName, sha256: result.sha256 || null });
    if (!a.ok) return a;
    const mode = result.mode === "image" ? "image" : "text";
    const role = guessRole({ pages: mode === "text" ? result.pages : [], name: fileName, taken: docs.map((d) => d.role) });
    const d = { id: a.id, role, name: fileName, kind: result.kind, mode, sha256: result.sha256 || null, totalPages: result.totalPages || 0, skipped: result.skipped || [], pages: [], images: [] };
    d.sec = el("section", "pvdoc", ui.pages);
    d.sec.setAttribute("aria-label", fileName);
    el("h3", "vh3 pvdoc-h", d.sec, fileName);
    d.notes = el("div", "", d.sec);
    d.body = el("div", "", d.sec);
    if (mode === "text") textPages(d, result); else imagePages(d, result);
    d.total = el("p", "pv-total", d.sec);
    d.total.setAttribute("aria-live", "polite");
    docs.push(d);
    defaultPages(d);
    renderNotes(d);
    renderMasked();
    ui.consent.checked = false;
    ui.err.textContent = "";
    update();
    return { ok: true, id: d.id };
  }

  function remove(id) {
    const i = docs.findIndex((d) => d.id === id);
    if (i < 0) return;
    for (const p of docs[i].images) p.editor.destroy();
    docs[i].sec.remove();
    docs.splice(i, 1);
    renderMasked();
    update();
  }

  /** Every document gone: a new check starts. */
  function reset() {
    for (const d of docs) { for (const p of d.images) p.editor.destroy(); d.sec.remove(); }
    docs.length = 0;
    clear(ui.masked);
    ui.consent.checked = false;
    ui.err.textContent = "";
    update();
  }

  /**
   * What is sent for one document: its text pages as they are in the boxes, or its pictures as they are shown (the JPEG quality lowered
   * step by step until they fit the limits of one request). Throws Error("too_large") if they cannot fit.
   */
  async function payload(id) {
    const d = docs.find((x) => x.id === id);
    if (!d) throw new Error("gone");
    if (d.mode === "text") return { source: d.kind, pages: chosen(d).map((p) => ({ n: p.n, label: p.label, text: p.ta.value })) };
    const pics = chosen(d);
    const fits = (list) => list.every((x) => x.data.length <= IMAGE_LIMITS.pageChars) && list.reduce((s, x) => s + x.data.length, 0) <= IMAGE_LIMITS.totalChars;
    let images = await Promise.all(pics.map(async (p) => ({ n: p.n, ...(await p.editor.export()) })));
    for (const q of QUALITY_STEPS) {
      if (fits(images)) break;
      images = await Promise.all(pics.map(async (p) => ({ n: p.n, ...(await p.editor.export(q)) })));
    }
    if (!fits(images)) throw new Error("too_large");
    return { source: d.kind === "image" ? "photo" : "scan", images };
  }

  /** The documents as the check records them: what each is, never what it holds. `read` holds the ids that were read. */
  const documents = (read = new Set()) => docs.map((d) => ({ id: d.id, role: d.role, name: d.name, kind: d.kind, mode: d.mode, sha256: d.sha256, pages: READ.has(d.role) ? chosen(d).length : 0, read: read.has(d.id) }));

  ui.consent.addEventListener("change", update);
  return {
    add, remove, reset, selection, payload, documents,
    get count() { return docs.length; },
    name: (id) => (docs.find((d) => d.id === id) || {}).name || id,
    /** The text pages of a document as they would be sent, for finding the datasheet pages bound into an offer. */
    textOf: (id) => { const d = docs.find((x) => x.id === id); return d && d.mode === "text" ? chosen(d).map((p) => ({ n: p.n, label: p.label, text: p.ta.value })) : []; },
  };
}
