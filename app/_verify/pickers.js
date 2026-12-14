// app/_verify/pickers.js: the visual answers of step 3 (the compass of the roof, the roof tilts, the supplier, the kind of property, the home
// in the daytime, and how the use is given: kWh a year, the monthly bill, twelve months, or a smart meter's file). Each is a group of real
// radio buttons, so the keyboard and screen readers work as in any form;
// the chosen value goes into the hidden input the step's script reads (check.js), with a change event, so nothing else needs to know.
import { $, el } from "./dom.js";

/** Bind every `fieldset[data-for]` of `form` to its hidden input. Returns refresh() (after a prefill), mode() and billMode(). */
export function bindPickers(form) {
  const groups = [...form.querySelectorAll("fieldset[data-for]")]
    .map((fs) => ({ fs, input: document.getElementById(fs.dataset.for) }))
    .filter((g) => g.input);

  for (const g of groups) {
    g.fs.addEventListener("change", (e) => {
      const r = e.target;
      if (!r || r.type !== "radio") return;
      g.input.value = r.value;
      g.input.dispatchEvent(new Event("change", { bubbles: true }));
    });
  }

  // how the use is given: one way at a time. The others keep what was typed but are not sent (check.js asks mode()).
  const seg = $("#useMode"), use = $("#ckUse"), bill = $("#ckBill");
  const fields = { kwh: $("#useKwhFld"), bill: $("#useBillFld"), months: $("#useMonthsFld"), meter: $("#useMeterFld") };
  const modes = [...seg.querySelectorAll("[data-mode]")];
  // the twelve month boxes, named in the page's language by the browser (no month name is in the page's words)
  const grid = $("#useMonths");
  if (grid && !grid.children.length) {
    const lang = (document.documentElement.lang || "en").slice(0, 2);
    let name;
    try { const f = new Intl.DateTimeFormat(lang, { month: "short", timeZone: "UTC" }); name = (i) => f.format(new Date(Date.UTC(2021, i, 15))); } catch { name = (i) => String(i + 1); }
    for (let i = 0; i < 12; i++) {
      const cell = el("div", "mcell", grid), id = `ckMonth${i + 1}`;
      const lb = el("label", "", cell, name(i)); lb.htmlFor = id;
      const box = el("input", "inp", cell); box.id = id; box.type = "text"; box.inputMode = "decimal"; box.autocomplete = "off"; box.dataset.month = String(i + 1);
    }
  }
  const current = () => (modes.find((b) => b.getAttribute("aria-checked") === "true") || modes[0]).dataset.mode;
  function setMode(mode, { focus = null } = {}) {
    for (const b of modes) {
      const on = b.dataset.mode === mode;
      b.setAttribute("aria-checked", String(on));
      b.tabIndex = on ? 0 : -1;
    }
    for (const [k, fld] of Object.entries(fields)) if (fld) fld.hidden = k !== mode;
    if (focus === "box") { const first = mode === "kwh" ? use : mode === "bill" ? bill : fields[mode] && fields[mode].querySelector("input"); if (first) first.focus(); }
    if (focus === "radio") modes.find((b) => b.dataset.mode === mode).focus();
  }
  seg.addEventListener("click", (e) => { const b = e.target.closest("[data-mode]"); if (b) setMode(b.dataset.mode, { focus: "box" }); });
  // the arrow keys move between them, as in any group of radio buttons: forwards with right and down, backwards with left and up
  seg.addEventListener("keydown", (e) => {
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) return;
    e.preventDefault();
    const now = modes.findIndex((b) => b.getAttribute("aria-checked") === "true");
    const step = e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 1;
    setMode(modes[(now + step + modes.length) % modes.length].dataset.mode, { focus: "radio" });
  });

  /** Show the hidden inputs' values as chosen tiles (after a demonstration or a saved property filled them). An empty answer means "not known"
   *  and shows no tile chosen: "I do not know" is chosen only when the person picks it (the value sent is the same). */
  function refresh() {
    for (const g of groups) {
      const v = g.input.value;
      const radios = [...g.fs.querySelectorAll('input[type="radio"]')];
      let hit = false;
      for (const r of radios) if (!r.dataset.extra) { r.checked = v !== "" && r.value === v; hit = hit || r.checked; }
      // a value no tile names (a direction saved in My VoltMira as 30 degrees east of south): it gets its own tile, so what is used is what is shown
      let extra = g.fs.querySelector("label.pk-extra");
      if (!hit && v !== "" && g.fs.hasAttribute("data-free")) {
        if (!extra) {
          extra = el("label", "pk pk-extra", g.fs);
          const r = el("input", "sr", extra);
          r.type = "radio"; r.name = radios[0] ? radios[0].name : g.fs.dataset.for; r.dataset.extra = "1";
          el("span", "", extra);
        }
        const r = extra.querySelector("input");
        r.value = v; r.checked = true;
        extra.querySelector("span").textContent = `${v}°`;
      } else if (extra) extra.remove();
    }
    // a prefill gives a yearly figure or a bill; a way the person chose themselves (twelve months, a meter file) is kept
    const m = current();
    if (m !== "months" && m !== "meter") setMode(bill.value.trim() && !use.value.trim() ? "bill" : "kwh");
  }

  refresh();
  return { refresh, mode: current, billMode: () => current() === "bill" };
}
