// app/_verify/pickers.js: the visual answers of step 3 (the compass of the roof, the roof tilts, the supplier, the kind of property, the home
// in the daytime, and kWh or the monthly bill). Each is a group of real radio buttons, so the keyboard and screen readers work as in any form;
// the chosen value goes into the hidden input the step's script reads (check.js), with a change event, so nothing else needs to know.
import { $, el } from "./dom.js";

/** Bind every `fieldset[data-for]` of `form` to its hidden input. Returns refresh() (after a prefill) and billMode(). */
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

  // kWh a year or the monthly bill: one box at a time. The other keeps what was typed but is not sent (check.js asks billMode()).
  const seg = $("#useMode"), kwhFld = $("#useKwhFld"), billFld = $("#useBillFld"), use = $("#ckUse"), bill = $("#ckBill");
  const modes = [...seg.querySelectorAll("[data-mode]")];
  function setMode(mode, { focus = null } = {}) {
    for (const b of modes) {
      const on = b.dataset.mode === mode;
      b.setAttribute("aria-checked", String(on));
      b.tabIndex = on ? 0 : -1;
    }
    kwhFld.hidden = mode !== "kwh";
    billFld.hidden = mode !== "bill";
    if (focus === "box") (mode === "kwh" ? use : bill).focus();
    if (focus === "radio") modes.find((b) => b.dataset.mode === mode).focus();
  }
  seg.addEventListener("click", (e) => { const b = e.target.closest("[data-mode]"); if (b) setMode(b.dataset.mode, { focus: "box" }); });
  // the arrow keys move between the two, as in any group of radio buttons
  seg.addEventListener("keydown", (e) => {
    if (!["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(e.key)) return;
    e.preventDefault();
    const now = modes.findIndex((b) => b.getAttribute("aria-checked") === "true");
    setMode(modes[(now + 1) % modes.length].dataset.mode, { focus: "radio" });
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
    setMode(bill.value.trim() && !use.value.trim() ? "bill" : "kwh");
  }

  refresh();
  return { refresh, billMode: () => !billFld.hidden };
}
