// app/_verify/preview.js: step 2, "check what will be sent". The text of the pages the reader found, masked as far as it could (lib/redact.js),
// in boxes the person can edit: what is in a box is exactly what is sent. Pages that look like brochure are off by default. The send
// button needs the consent box and a sane selection. Nothing leaves the browser from here: the page sends when the person clicks.
import { redact, unmaskItem, summarize } from "../../lib/redact.js";
import { DOC_LIMITS } from "../../lib/docLimits.js";
import { el, clear, formatter } from "./dom.js";

export function createPreview(ui, t, lang) {
  const f = formatter(lang);
  const state = { kind: "", fileName: "", pages: [] };
  let onChange = () => {};

  const title = (p) => (state.kind === "pdf" ? t("pv_page", { n: p.n }) : state.kind === "csv" ? "CSV" : t("pv_sheet", { name: p.label }));

  /** What would be sent right now. `reason` is "none" or "over" when it must not be. */
  function selection() {
    const chosen = state.pages.filter((p) => p.box.checked);
    const chars = chosen.reduce((s, p) => s + p.ta.value.length, 0);
    let reason = null;
    if (!chosen.length || chars < 20) reason = "none";
    else if (chosen.length > DOC_LIMITS.pagesSent || chars > DOC_LIMITS.charsSent) reason = "over";
    return { pages: chosen.map((p) => ({ n: p.n, label: p.label, text: p.ta.value })), chars, count: chosen.length, reason, ok: !reason };
  }

  function update() {
    const s = selection();
    ui.total.className = "pv-total" + (s.ok ? "" : " bad");
    ui.total.textContent = s.reason === "none" ? t("pv_none")
      : t("pv_total", { pages: s.count, chars: f(s.chars), max: f(DOC_LIMITS.charsSent) }) + (s.reason === "over" ? " " + t("pv_over") : "");
    ui.go.disabled = !(s.ok && ui.consent.checked);
    for (const p of state.pages) {
      p.card.classList.toggle("off", !p.box.checked);
      p.count.textContent = t("pv_chars", { n: f(p.ta.value.length) });
    }
    onChange(s);
  }

  function renderMasked() {
    clear(ui.masked);
    const all = state.pages.flatMap((p) => p.items.map((it) => ({ p, it })));
    el("p", "masked-h", ui.masked, t("pv_masked_h"));
    if (!all.length) el("p", "fine", ui.masked, t("pv_masked_none"));
    else {
      const counts = summarize(all.map((x) => x.it));
      el("p", "fine", ui.masked, Object.entries(counts).map(([k, n]) => `${t("mk_" + k)}: ${n}`).join(", "));
      const ul = el("ul", "mk-list", ui.masked);
      for (const { p, it } of all) {
        const li = el("li", "", ul);
        el("code", "tok", li, it.token);
        el("code", "", li, it.original.length > 60 ? it.original.slice(0, 60) + "..." : it.original);
        el("span", "fine", li, title(p));
        const b = el("button", "blink", li, t("pv_unmask"));
        b.type = "button";
        b.addEventListener("click", () => { p.ta.value = unmaskItem(p.ta.value, it); p.items = p.items.filter((x) => x !== it); renderMasked(); update(); });
      }
    }
    el("p", "fine", ui.masked, t("pv_masked_note"));
  }

  function show(result, fileName) {
    state.kind = result.kind; state.fileName = fileName; state.pages = [];
    clear(ui.pages); clear(ui.notes);
    const n = result.pages.length;
    ui.file.textContent = t("pv_file", { name: fileName, kind: t("pv_kind_" + result.kind), pages: result.kind === "xlsx" ? t("pv_sheets_n", { n }) : t("pv_pages_n", { n }) });
    const names = (reason) => (result.skipped || []).filter((s) => s.reason === reason).map((s) => s.sheet).join(", ");
    if (names("hidden")) el("p", "vnote", ui.notes, t("pv_skipped_hidden", { names: names("hidden") }));
    if (names("empty")) el("p", "vnote", ui.notes, t("pv_skipped_empty", { names: names("empty") }));
    if (names("too_many_sheets")) el("p", "vnote", ui.notes, t("pv_skipped_many", { names: names("too_many_sheets") }));
    if (result.kind === "pdf" && result.totalPages > n) el("p", "vnote", ui.notes, t("pv_more_pages", { total: result.totalPages, read: n }));
    if (result.pages.some((p) => !p.selected)) el("p", "vnote", ui.notes, t("pv_unselected"));

    for (const p of result.pages) {
      const r = redact(p.text);
      const card = el("div", "pvp", ui.pages);
      const head = el("div", "pvp-head", card);
      const lab = el("label", "chk", head);
      const box = el("input", "", lab);
      box.type = "checkbox"; box.checked = !!p.selected;
      const name = el("span", "", lab);
      el("b", "", name, title(p));
      name.appendChild(document.createTextNode(", " + t("pv_send_page").toLowerCase()));
      const count = el("span", "pvp-chars", head);
      const ta = el("textarea", "", card);
      ta.value = r.text; ta.spellcheck = false; ta.maxLength = DOC_LIMITS.charsPerPage;
      ta.setAttribute("aria-label", title(p));
      el("p", "pvp-hint", card, t("pv_edit_hint"));
      const page = { n: p.n, label: p.label || "", card, box, ta, count, items: r.items };
      state.pages.push(page);
      box.addEventListener("change", update);
      ta.addEventListener("input", update);
    }
    renderMasked();
    ui.consent.checked = false;
    ui.err.textContent = "";
    update();
  }

  ui.consent.addEventListener("change", update);
  return { show, selection, get kind() { return state.kind; }, get fileName() { return state.fileName; }, set onChange(fn) { onChange = fn; } };
}
