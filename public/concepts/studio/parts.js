// Drawing only. What the ideas share around the client's page: the top line, the coming days, a new company's first screen.
(() => {
  const { clients, week, figures, day, start } = window.DATA, { ico, esc, nb } = window.CLIENT;
  const C = (id) => clients[id];
  const adds = `<div class="d-new"><button type="button" class="d-plus" aria-label="Adaugă" aria-expanded="false">${ico("plus", 20)}</button><button type="button" class="dx-btn" data-say="Adaugă contact">${ico("user-plus", 16)}Adaugă contact</button><button type="button" class="dx-btn" data-say="Ofertă nouă">${ico("plus", 16)}Ofertă nouă</button></div>`;
  const hi = `<div class="d-hi"><h1>Bună dimineața, Andrei</h1><p>${day}</p></div>`;
  const figs = `<div class="d-figs">${figures.map(([k, v, s]) => `<button type="button" title="${esc(s)}" data-say="${esc(k)}"><span>${k}</span><b>${nb(v)}</b></button>`).join("")}</div>`;
  const top = `<header class="d-top">${hi}${figs}${adds}</header>`;
  const item = ([t, id, w]) => `<button type="button" class="wk-i${t ? "" : " no-t"}" data-open="${id}">${t ? `<time>${t}</time>` : ""}<b>${esc(C(id).name)}</b><small>${nb(w)}</small></button>`;
  const weekStrip = `<section class="wk" aria-label="Zilele următoare">${week.map((d) => `<div><h3>${d.day}</h3><div>${d.items.map(item).join("")}</div></div>`).join("")}</section>`;
  const heading = (n) => (n === 0 ? "Nu te așteaptă nimeni" : n === 1 ? "Te așteaptă un client" : `Te așteaptă ${n} clienți`);
  const row = (id, more = "") => `<button type="button" class="rw${more}" data-open="${id}">${window.HOUSE.rowTile(C(id))}<span><b>${esc(C(id).full)}</b><small>${nb(esc(C(id).why))}</small></span><time>${nb(C(id).age)}</time></button>`;

  /** The client as it reads when nobody waits: the next thing in the calendar. */
  const nextVisit = () => ({ ...C("butuceni"), stage: "Urmează, luni la 08:00" });

  function newCompany(root) {
    root.className = "main";
    root.innerHTML = `<section class="nw on-deep"><div class="nw-pic"><img src="/landing/v20/photo/street-1800.webp" alt=""></div><div class="nw-in"><p class="cp-stage">Primii pași</p><h1>Bun venit, Andrei</h1><p>Patru lucruri până la prima ofertă trimisă.</p><ol>${start.map(([h, p, b], i) => `<li><i>${i + 1}</i><span><b>${h}</b><small>${p}</small></span>${b ? `<div class="cp-acts"><button type="button" class="${i ? "cp-more" : "cp-main"}" data-say="${b}">${b}</button></div>` : ""}</li>`).join("")}</ol></div></section>`;
    root.onclick = (e) => { const b = e.target.closest("[data-say]"); if (b) window.SHELL.say(`În Studio, aici se deschide: ${b.dataset.say}.`); };
  }

  /** The presses that mean the same in every idea; true when it was one of them. `leave(id, text)` when a step is done. */
  function press(e, root, { leave, reopen }) {
    const at = (s) => e.target.closest(s), { say } = window.SHELL; let b;
    const plus = root.querySelector(".d-new");
    if (plus) { const was = plus.classList.contains("open"); plus.classList.toggle("open", Boolean(at(".d-plus")) && !was); plus.firstElementChild.setAttribute("aria-expanded", String(plus.classList.contains("open"))); }
    if ((b = at("[data-main]"))) {
      const host = b.closest("[data-id]"), id = host.dataset.id, c = C(id), kind = b.dataset.main;
      if (kind === "call") window.CLIENT.ask(host, c, (a) => (a === null ? reopen(id, host) : leave(id, `Notat la ${c.full}: ${a.toLowerCase()}.`)));
      else if (kind === "paid") leave(id, `${nb("22.374 lei")} înregistrați la ${c.full}.`);
      else if (kind === "send") leave(id, `Mesaj pregătit în WhatsApp pentru ${c.full}.`);
      else say(`În Studio, aici se deschide: ${c.main[0]}.`);
      return true;
    }
    if ((b = at("[data-copy]"))) { navigator.clipboard?.writeText(b.previousElementSibling.value).catch(() => {}); say("Mesajul e copiat."); return true; }
    if (at("[data-mark]")) { say("În Studio, aici se deschide harta ca să marchezi casa."); return true; }
    if ((b = at("[data-say]"))) { say(`În Studio, aici se deschide: ${b.dataset.say}.`); return true; }
    return false;
  }
  window.PARTS = { C, top, hi, figs, adds, weekStrip, week, heading, row, nextVisit, newCompany, press };
})();
