// Drawing only. Idea 2: the cards of today at half the height, two beside each other; a press opens the contact at the side.
(() => {
  const { S, get, found, waiting, rest, tile, hot, ends, draw, after, press, submit, change, empty, summary, DOT, onPaint } = window.CT, { ico, esc, nb } = window.CLIENT, { say, small } = window.SHELL;
  const root = document.getElementById("c2"), MORE = 12, shown = { now: MORE, rest: MORE };
  root.innerHTML = `<div class="c2-page"><header class="c2-head"><div><h1>Contacte</h1><p></p></div><div class="c2-tools"><label class="cx-find">${ico("search", 17)}<input type="search" placeholder="Caută nume, telefon, e-mail" aria-label="Caută nume, telefon, e-mail" autocomplete="off"></label><button type="button" class="dx-btn c2-add" data-say="fereastra de contact nou" aria-label="Adaugă contact">${ico("plus", 17)}<span>Adaugă contact</span></button></div></header><div class="c2-body"></div></div><aside class="c2-side" inert></aside>`;
  const [wrap, side] = root.children, body = wrap.querySelector(".c2-body"), line = wrap.querySelector(".c2-head p"), find = wrap.querySelector("input");

  const b = (label, icon, act, cls = "") => `<button type="button" class="dx-btn ${cls}" data-act="${act}">${icon ? ico(icon, 16) : ""}${label}</button>`;
  /* the next step in green, one more way beside it, everything else a press away */
  const acts = (c) => {
    const wa = c.phone ? b("WhatsApp", "message-circle", "wa") : "", call = (cls) => (c.phone ? b("Sună", "phone", "call", cls) : b("Scrie-i", "mail", "mail", cls));
    if (c.kind === "visited") return b("Fă oferta", "file-text", "offer", "primary") + call("");
    if (c.kind === "offer") return b("Deschide oferta", "file-text", "open") + call("");
    if (c.kind === "visit") return b("Trimite confirmarea", "send", "confirm") + call("");
    return call(c.now ? "primary" : "") + wa;
  };
  const card = (c) => `<li><article class="cc k-${c.kind}${c.now ? " now" : ""}${c.id === S.open ? " on" : ""}" data-id="${c.id}"><div class="cc-top">${tile(c, 40)}<div><h3><button type="button" data-open="${c.id}">${esc(c.name)}</button>${hot(c)}</h3><p><span class="ct-src" style="--c:${DOT[c.src]}">${esc(c.src)}</span>${c.phone ? `<span>${esc(c.phone)}</span>` : ""}</p></div>${c.wait ? `<time class="${c.tier || ""}">${nb(c.wait)}</time>` : ""}</div>
    <p class="cc-line"><b>${c.tag}</b> ${nb(esc(c.more))}</p><div class="cc-acts">${acts(c)}<button type="button" class="dx-btn cc-dots" data-open="${c.id}" aria-label="Mai mult despre ${esc(c.name)}" title="Mai mult">${ico("ellipsis", 17)}</button></div></article></li>`;
  const group = (key, title, all) => (all.length ? `<section><h2>${title}<span>${all.length}</span></h2><ul class="cc-grid">${all.slice(0, shown[key]).map(card).join("")}</ul>${all.length > shown[key] ? `<button type="button" class="dx-btn cc-more" data-more="${key}">Arată încă ${Math.min(MORE, all.length - shown[key])}</button>` : ""}</section>` : "");

  function paintCards() {
    line.innerHTML = nb(summary()); wrap.querySelector(".c2-tools").hidden = !S.all.length;
    const w = waiting(), r = rest();
    body.innerHTML = !S.all.length ? empty() : !found().length ? `<p class="cx-zero">Nimeni cu „${esc(S.q.trim())}”.<button type="button" class="ct-link" data-clear>Șterge căutarea</button></p>`
      : `${group("now", "Te așteaptă", w)}${group("rest", w.length ? "Ceilalți" : "Toți", r)}${ends}`;
  }
  let gone;
  function paintSide(how = {}) {
    const c = get(S.open); clearTimeout(gone);
    root.classList.toggle("open", Boolean(c)); side.inert = !c; wrap.inert = Boolean(c) && small.matches;
    if (!c) { gone = setTimeout(() => { side.innerHTML = ""; }, 420); return; }
    const same = side.querySelector(".ct")?.dataset.id === c.id, keep = how.from && same ? side.querySelector(".ct-roll").scrollTop : 0;
    draw(side, c, small.matches ? { back: "Contacte", foot: after(c.id) } : { close: true, foot: after(c.id) });
    side.firstElementChild.classList.toggle("still", Boolean(how.from === "ask" || how.from === "edit")); side.querySelector(".ct-roll").scrollTop = keep;
    if (how.focus) side.querySelector(`[name="${how.focus}"]`)?.focus();
    else if (how.from === "record" || how.from === "undo") side.querySelector("h2")?.focus({ preventScroll: true });
    else if (how.from === "edit") side.querySelector("[data-act=edit]")?.focus({ preventScroll: true });
    else if (how.from === "ask") { side.querySelector(S.ask ? ".ct-pick button" : ".ct-next button")?.focus({ preventScroll: true }); side.querySelector(".ct-next")?.scrollIntoView({ block: "nearest" }); }
  }
  function open(id, push = true) { S.open = id; S.ask = null; S.edit = false; paintCards(); paintSide(); near(id); if (small.matches && push) history.pushState({ c: id }, "", `#${id}`); side.querySelector("h2")?.focus({ preventScroll: true }); }
  /* the cards make room for the panel, so the pressed one may move: keep it on the screen */
  function near(id) { if (!small.matches) body.querySelector(`.cc[data-id="${id}"]`)?.scrollIntoView({ block: "nearest" }); }
  const at = (id) => history.replaceState(id ? { c: id } : null, "", id ? `#${id}` : location.pathname + location.search);
  function close() { const was = S.open; if (small.matches && location.hash) at(null); S.open = null; S.ask = null; S.edit = false; paintCards(); paintSide(); near(was); body.querySelector(`[data-open="${was}"]`)?.focus({ preventScroll: true }); }

  onPaint((how) => { if (small.matches && how.from === "record" && !get(S.open) && history.state?.c) { history.back(); return; } if (small.matches && S.open && history.state?.c && history.state.c !== S.open) at(S.open); paintCards(); paintSide(how); });
  root.addEventListener("click", (e) => {
    const on = (s) => e.target.closest(s); let x;
    if (on("[data-act='back']")) { if (small.matches && history.state?.c) history.back(); else close(); return; }
    if ((x = on("[data-act='following']"))) { const n = after(x.closest("[data-id]").dataset.id); if (n) { open(n.id, false); if (small.matches) at(n.id); } return; }
    if (press(e, root)) { if (small.matches && S.open && !history.state?.c) history.pushState({ c: S.open }, "", `#${S.open}`); return; }
    if ((x = on("[data-open]"))) { open(x.dataset.open); return; }
    if ((x = on("[data-more]"))) { shown[x.dataset.more] += MORE; paintCards(); return; }
    if (on("[data-clear]")) { find.value = S.q = ""; paintCards(); find.focus(); return; }
    if ((x = on("[data-say]"))) { say(`În Studio, aici se deschide ${x.dataset.say}.`); return; }
    if ((x = on(".cc"))) open(x.dataset.id);
  });
  root.addEventListener("submit", submit); root.addEventListener("change", change);
  window.addEventListener("keydown", (e) => { if (e.key === "Escape" && S.open && !small.matches) close(); });
  find.addEventListener("input", () => { S.q = find.value; shown.now = shown.rest = MORE; paintCards(); });
  window.addEventListener("popstate", (e) => { if (!small.matches) return; const id = e.state?.c || decodeURIComponent(location.hash.slice(1)); if (get(id)) open(id, false); else close(); });
  small.addEventListener("change", () => { paintCards(); paintSide(); });

  window.SHELL.ready.then(() => { const h = decodeURIComponent(location.hash.slice(1)); if (get(h)) S.open = h; paintCards(); paintSide(); root.classList.add("ready"); });
})();
