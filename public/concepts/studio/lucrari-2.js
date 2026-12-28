// Drawing only. Idea 2: the board Studio has, with the empty steps folded to a thin strip, and the crews' week under it.
// A job opens at the side, so the board stays in sight. Below 900 px the steps stand under each other.
(() => {
  const { S, turn, line, tile, live, ended, crews, mount, nameOf, record, ask, bills, forward, get, full } = window.LU, { ico, esc } = window.CLIENT, { STEPS, zile } = window.JOBS;
  const root = document.getElementById("l2"); root.innerHTML = `<div class="lu-wrap"></div><aside class="lu-side" aria-label="Lucrarea deschisă"></aside>`;
  const ORDER = STEPS.map((s) => s[0]).slice(1), more = {};
  const card = ({ j, t }) => `<li><article class="cc bd${t.hot ? " hot" : ""}${S.open === j.id ? " on" : ""}" data-id="${j.id}" data-card="${j.id}" draggable="true"><div class="cc-top">${tile(j, 36)}<div><h3><button type="button" data-open="${j.id}">${esc(j.name)}</button></h3><p>${esc(j.town || j.who)}, <time class="${t.hot ? "warn" : ""}" title="de ${zile(j.since)} la acest pas">${zile(j.since)}</time></p></div></div>${line(j, t)}${t.acts ? `<div class="lu-acts">${t.acts.split("</button>")[0]}</button></div>` : ""}</article></li>`;
  const list = () => {
    const all = live().map((j) => ({ j, t: turn(j) })).sort((a, z) => (a.t.rank ?? 9) - (z.t.rank ?? 9) || z.j.since - a.j.since), of = (k) => all.filter((x) => x.j.step === k), none = ORDER.filter((k) => !of(k).length), e = ended().length;
    return `<section class="bd-wrap"><div class="bd-cols" style="grid-template-columns:${ORDER.map((k) => (of(k).length ? "minmax(0, 1fr)" : "44px")).join(" ")}">${ORDER.map((k) => { const l = of(k), n = more[k] ? l.length : 4; return l.length ? `<div class="bd-col" data-col="${k}"><h2>${nameOf(k)}<span>${l.length}</span></h2><ul>${l.slice(0, n).map(card).join("")}</ul>${l.length > n ? `<button type="button" class="dx-btn cc-more" data-more="${k}">Încă ${l.length - n}</button>` : ""}</div>` : `<div class="bd-col thin" data-col="${k}" title="Nicio lucrare la ${nameOf(k).toLowerCase()}"><h2>${nameOf(k)}</h2></div>`; }).join("")}</div>
      <p class="bd-foot">${none.length ? `<span class="bd-none">Nimic la: ${none.map((k) => nameOf(k).toLowerCase()).join(", ")}.</span>` : ""}<span class="bd-tip">Trage o lucrare la pasul următor sau deschide-o.</span>${e ? `<button type="button" class="ct-link" data-say="lucrările terminate">${e === 1 ? "O lucrare terminată" : `${e} lucrări terminate`}</button>` : ""}</p></section>${crews()}`;
  };
  const m = mount({ root, wrap: root.children[0], side: root.children[1], list, inSide: true });
  root.addEventListener("click", (e) => { const x = e.target.closest("[data-more]"); if (x) { more[x.dataset.more] = true; m.paint(); } });
  let held = null;
  root.addEventListener("dragstart", (e) => { const c = e.target.closest?.("[draggable]"); if (!c) return; held = c.dataset.id; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", held); requestAnimationFrame(() => { c.classList.add("held"); root.classList.add("dragging"); }); });
  root.addEventListener("dragend", () => { held = null; root.classList.remove("dragging"); root.querySelectorAll(".held, .over").forEach((x) => x.classList.remove("held", "over")); });
  root.addEventListener("dragover", (e) => { const c = e.target.closest?.("[data-col]"); if (!held || !c) return; e.preventDefault(); if (!c.classList.contains("over")) { root.querySelector(".over")?.classList.remove("over"); c.classList.add("over"); } });
  root.addEventListener("drop", (e) => {
    const c = e.target.closest?.("[data-col]"), j = held && get(held); if (!c || !j) return; e.preventDefault(); const k = c.dataset.col; if (k === j.step) return;
    if (ORDER.indexOf(k) > ORDER.indexOf(j.step)) { if (bills(j)) { ask({ kind: "bill", id: j.id }); return; } if (ORDER.indexOf(k) === ORDER.indexOf(j.step) + 1 && !j.at[k]) { forward(j); return; } }
    record(`${full(j)} e la ${nameOf(k).toLowerCase()}.`, () => { ORDER.forEach((s, i) => { if (i < ORDER.indexOf(k)) j.at[s] ||= "28 dec."; else delete j.at[s]; }); j.step = k; j.since = 0; S.step = null; });
  });
})();
