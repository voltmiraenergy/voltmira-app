// Drawing only. Idea 1: the crews' week on top, then the jobs as short cards, grouped by who has to do the next thing.
(() => {
  const { S, turn, line, track, tile, live, ended, full, week, mount, nameOf } = window.LU, { ico, esc, nb } = window.CLIENT, { lei } = window.JOBS;
  const root = document.getElementById("l1"); root.innerHTML = `<div class="lu-wrap"></div><aside class="lu-side" aria-label="Lucrarea deschisă"></aside>`;
  const GROUPS = [["you", "E rândul tău"], ["operator", "La operator"], ["client", "La client"], ["plan", "Planificate"]], more = {};
  const card = ({ j, t }) => `<li><article class="cc lc${t.hot ? " hot" : ""}" data-id="${j.id}" data-card="${j.id}"><div class="cc-top">${tile(j)}<div><h3><button type="button" data-open="${j.id}">${esc(full(j))}</button></h3><p>${esc(j.who)}</p></div><div class="lc-at"><b>${nameOf(j.step)}</b>${track(j)}</div></div>${line(j, t)}${t.acts ? `<div class="lu-acts">${t.acts}</div>` : ""}</article></li>`;
  const list = () => {
    const all = live().map((j) => ({ j, t: turn(j) })).sort((a, z) => (a.t.rank ?? 9) - (z.t.rank ?? 9) || z.j.since - a.j.since), e = ended();
    return `${week()}<div class="lu-groups">${GROUPS.map(([k, name]) => { const l = all.filter((x) => x.t.who === k), n = more[k] ? l.length : 6; return !l.length ? (k === "you" ? `<section class="wide"><h2>E rândul tău</h2><p class="lu-nil">Nimic de făcut acum.</p></section>` : "") : `<section class="${l.length > 1 || k === "you" ? "wide" : ""}"><h2>${name}<span>${l.length}</span></h2><ul class="cc-grid">${l.slice(0, n).map(card).join("")}</ul>${l.length > n ? `<button type="button" class="dx-btn cc-more" data-more="${k}">Arată încă ${l.length - n}</button>` : ""}</section>`; }).join("")}</div>
    ${e.length ? `<section class="lu-end"><button type="button" class="ct-link" data-ended aria-expanded="${S.ended}">${e.length === 1 ? "O lucrare terminată" : `${e.length} lucrări terminate`}${ico("chevron-down", 16)}</button>${S.ended ? `<ul>${e.map((j) => `<li>${tile(j, 32)}<b>${esc(full(j))}</b><span>${nb(lei(j.price))}</span><button type="button" class="ct-link" data-say="sistemul, în Service">Service</button></li>`).join("")}</ul>` : ""}</section>` : ""}`;
  };
  const m = mount({ root, wrap: root.children[0], side: root.children[1], list });
  root.addEventListener("click", (e) => { const x = e.target.closest("[data-more]"); if (x) { more[x.dataset.more] = true; m.paint(); } });
})();
