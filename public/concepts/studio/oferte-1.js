// Drawing only. Idea 1: the stages side by side, each with its sum on top and its offers under it, the ones waiting for
// the installer first. A press keeps that stage on the left and opens the offer beside it; on a phone the stages are tabs.
(() => {
  const { S, found, order, tile, by, line, head, ends, empty, summary, oferte, sumOf, get, mount } = window.OF, { ico, esc, nb } = window.CLIENT, { small } = window.SHELL;
  const root = document.getElementById("o1"), FIRST = 12, STEP = 12, shown = {};
  const COLS = [["draft", "Ciorne", (o) => o.stage === "draft"], ["unread", "Nedeschise", (o) => o.stage === "sent" && !o.opens], ["read", "Deschise de client", (o) => o.stage === "sent" && o.opens > 0], ["won", "Semnate", (o) => o.stage === "won"]];
  const LOST = ["lost", "Pierdute", (o) => o.stage === "lost"], of = (o) => [...COLS, LOST].find(([, , is]) => is(o))[0];
  let tab = "read", lost = false;
  root.innerHTML = `<div class="o1-list">${head}<div class="o1-board"></div></div><aside class="o1-page" inert></aside>`;
  const [wrap, side] = root.children, board = wrap.querySelector(".o1-board"), say1 = wrap.querySelector(".c2-head p");

  /* one step, one button: the word is in the line above it, so the button is the picture of it, with its name for a screen reader */
  const act = (o) => {
    const b = (label, icon, a) => `<button type="button" class="dx-btn primary bc-do" data-act="${a}" aria-label="${label}, ${esc(o.full)}" title="${label}">${ico(icon, 18)}</button>`;
    if (!o.now) return "";
    if (o.kind === "draft") return b("Termină oferta", "pencil", "edit");
    return o.kind === "unread" || !o.phone ? b(o.over ? "Retrimite cu termen nou" : "Retrimite linkul", "send", "send") : b("Sună", "phone", "call");
  };
  const card = (o) => `<li><article class="cc bc k-${o.kind}${o.now ? " now" : ""}${o.id === S.open ? " on" : ""}" data-id="${o.id}"><div class="bc-top">${tile(o, 38)}<div><h3><button type="button" data-open="${o.id}">${esc(o.full)}</button></h3><p>${esc(o.who)}</p></div>${by(o)}</div>
    <div class="bc-low"><div><p class="bc-sum"><b>${nb(o.sum)}</b><span>${nb(o.sys)}</span></p>${line(o, o.brief)}</div>${act(o)}</div></article></li>`;
  const col = ([k, name, is], all, { title = false } = {}) => {
    const a = all.filter(is), n = shown[k] || FIRST;
    return `<section class="o1-col" data-col="${k}" aria-label="${name}">${title ? `<h2>${name}<span>${a.length}</span></h2>` : ""}${a.length ? `<ul>${a.slice(0, n).map(card).join("")}</ul>` : `<p class="o1-nil">${S.q ? "Nimic cu acest nume." : k === "draft" ? "Nicio ofertă începută." : k === "unread" ? "Toate ofertele trimise au fost deschise." : k === "read" ? "Nicio ofertă deschisă încă." : "Nicio ofertă semnată încă."}</p>`}${a.length > n ? `<button type="button" class="dx-btn cc-more" data-more="${k}">Arată încă ${Math.min(STEP, a.length - n)}</button>` : ""}</section>`;
  };
  const top = (list, press) => `<div class="of-band" role="${press ? "group" : "presentation"}"${press ? ` aria-label="Etapele ofertelor"` : ""}>${list.map(([k, name, is]) => { const l = S.all.filter(is), w = l.filter((o) => o.now).length, t = press ? "button" : "div"; return `<${t} class="of-st"${press ? ` type="button" data-tab="${k}" aria-pressed="${tab === k}"` : ""}><span>${name}</span><b>${nb(sumOf(l))}</b><small>${l.length ? oferte(l.length) : "nicio ofertă"}${!w ? "" : w < l.length ? `, ${w} te așteaptă` : w === 1 ? ", te așteaptă" : ", toate te așteaptă"}</small></${t}>`; }).join("")}</div>`;

  function list() {
    say1.textContent = summary(); wrap.querySelector(".c2-tools").hidden = !S.all.length;
    const all = found(), o = get(S.open), at = new Map([...board.querySelectorAll(".o1-col")].map((c) => [c.dataset.col, c.scrollTop]));
    root.classList.toggle("none", !S.all.length);
    if (!S.all.length) { board.innerHTML = empty(); return; }
    if (small.matches) board.innerHTML = `${top(COLS, true)}<div class="o1-cols">${col(lost ? LOST : COLS.find(([k]) => k === tab), all, { title: lost })}</div>${foot()}`;
    else if (o) { const c = [...COLS, LOST].find(([k]) => k === of(o)); board.innerHTML = `<button type="button" class="o1-all" data-act="back">${ico("chevron-left", 19)}Toate ofertele</button>${top([c], false)}<div class="o1-cols">${col(c, all.some((x) => x.id === o.id) ? all : order(S.all))}</div>`; }
    else board.innerHTML = `${top(COLS, false)}<div class="o1-cols">${(lost ? [...COLS.slice(0, 3), LOST] : COLS).map((c) => col(c, all, { title: lost && c === LOST })).join("")}</div>${foot()}`;
    for (const c of board.querySelectorAll(".o1-col")) if (at.has(c.dataset.col)) c.scrollTop = at.get(c.dataset.col);
  }
  const foot = () => { const n = S.all.filter(LOST[2]).length; return ends.replace("<p class=\"cx-ends\">", `<p class="cx-ends">${n ? `<button type="button" class="ct-link" data-lost aria-pressed="${lost}">${lost ? "Înapoi la semnate" : `Pierdute, ${oferte(n)}`}</button>` : ""}`); };
  root.addEventListener("click", (e) => {
    const on = (s) => e.target.closest(s); let x;
    if ((x = on("[data-tab]"))) { tab = x.dataset.tab; lost = false; list(); root.querySelector(`[data-tab="${tab}"]`)?.focus({ preventScroll: true }); }
    else if (on("[data-lost]")) { lost = !lost; list(); root.querySelector("[data-lost]")?.focus({ preventScroll: true }); if (small.matches) board.querySelector(".o1-cols").scrollIntoView({ block: "nearest" }); }
    else if ((x = on("[data-more]"))) { const k = x.dataset.more, n = shown[k] || FIRST; shown[k] = n + STEP; list(); board.querySelector(`[data-col="${k}"] li:nth-child(${n + 1}) [data-open]`)?.focus({ preventScroll: true }); }
  });
  mount({ root, wrap, side, list, wide: {} });
})();
