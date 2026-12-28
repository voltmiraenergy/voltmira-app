// Drawing only. Idea 1: one line per contact, and the open one beside the list. On a phone the contact opens over the list.
(() => {
  const { S, get, found, waiting, rest, tile, flame, ends, draw, after, press, submit, change, empty, summary, onPaint } = window.CT, { ico, esc, nb } = window.CLIENT, { say, small } = window.SHELL;
  const root = document.getElementById("c1"), MORE = 20, shown = { now: MORE, rest: MORE };
  root.innerHTML = `<section class="cx" aria-label="Contacte"><header class="cx-head"><h1>Contacte</h1><button type="button" class="dx-btn" data-say="fereastra de contact nou">${ico("plus", 17)}Adaugă contact</button><p></p></header>
    <label class="cx-find">${ico("search", 17)}<input type="search" placeholder="Caută nume, telefon, e-mail" aria-label="Caută nume, telefon, e-mail" autocomplete="off"></label><div class="cx-rows"></div></section><section class="cx-page" tabindex="-1"></section>`;
  const [side, page] = root.children, rows = side.querySelector(".cx-rows"), line = side.querySelector(".cx-head p"), find = side.querySelector("input");

  const row = (c) => `<li><button type="button" class="cx-row${c.now ? " now" : ""}" data-open="${c.id}"${c.id === S.open ? ' aria-current="true"' : ""}>${tile(c, 42)}<span><b>${esc(c.name)}${flame(c)}</b><small>${nb(c.line)}</small></span>${c.wait ? `<time class="${c.tier || ""}">${nb(c.wait)}</time>` : ""}</button></li>`;
  const group = (key, title, all) => (all.length ? `<h2>${title}<span>${all.length}</span></h2><ul>${all.slice(0, shown[key]).map(row).join("")}</ul>${all.length > shown[key] ? `<button type="button" class="ct-link cx-more" data-more="${key}">Arată încă ${Math.min(MORE, all.length - shown[key])}</button>` : ""}` : "");

  function paintList() {
    line.innerHTML = nb(summary()); side.querySelector(".cx-find").hidden = side.querySelector(".cx-head .dx-btn").hidden = !S.all.length; root.classList.toggle("none", !S.all.length);
    const w = waiting(), r = rest();
    rows.innerHTML = !S.all.length ? "" : !found().length ? `<p class="cx-zero">Nimeni cu „${esc(S.q.trim())}”.<button type="button" class="ct-link" data-clear>Șterge căutarea</button></p>`
      : `${group("now", "Te așteaptă", w)}${group("rest", w.length ? "Ceilalți" : "Toți", r)}${ends}`;
  }
  function paintPage(how = {}) {
    const c = get(S.open), phone = small.matches, over = phone && Boolean(c);
    root.classList.toggle("open", over); side.inert = over;
    if (!S.all.length) { page.innerHTML = empty(); return; }
    if (!c) { page.innerHTML = ""; return; }
    const roll = page.querySelector(".ct-roll"), keep = how.from && page.querySelector(".ct")?.dataset.id === c.id ? roll.scrollTop : 0, still = keep || (how.from === "ask" || how.from === "edit");
    draw(page, c, phone ? { back: "Contacte", foot: after(c.id) } : {});
    page.firstElementChild.classList.toggle("still", Boolean(still)); page.querySelector(".ct-roll").scrollTop = keep;
    if (how.focus) page.querySelector(`[name="${how.focus}"]`)?.focus();
    else if (how.from === "record" || how.from === "undo") page.querySelector("h2")?.focus({ preventScroll: true });
    else if (how.from === "edit") page.querySelector("[data-act=edit]")?.focus({ preventScroll: true });
    else if (how.from === "ask") page.querySelector(S.ask ? ".ct-pick button" : ".ct-next button")?.focus({ preventScroll: true });
    if (how.from === "ask" && phone) page.querySelector(".ct-next")?.scrollIntoView({ block: "nearest", behavior: window.SHELL.still.matches ? "auto" : "smooth" });
  }
  function open(id, push = true) {
    if (S.open === id && !small.matches) return;
    S.open = id; S.ask = null; S.edit = false; paintList(); paintPage();
    if (small.matches) { if (push) history.pushState({ c: id }, "", `#${id}`); page.querySelector("h2")?.focus({ preventScroll: true }); }
    else rows.querySelector(`[data-open="${id}"]`)?.focus({ preventScroll: true });
  }
  /* the address follows the open contact: after "Nu mai vrea" the next one is on the screen, after a pasted link the list */
  const at = (id) => history.replaceState(id ? { c: id } : null, "", id ? `#${id}` : location.pathname + location.search);
  function close() { const was = S.open; if (small.matches && location.hash) at(null); S.open = null; S.ask = null; S.edit = false; paintList(); paintPage(); rows.querySelector(`[data-open="${was}"]`)?.focus({ preventScroll: true }); }

  onPaint((how) => { if (!small.matches && !get(S.open)) S.open = (waiting()[0] || rest()[0])?.id || null; if (small.matches && how.from === "record" && !get(S.open) && history.state?.c) { history.back(); return; } if (small.matches && S.open && history.state?.c && history.state.c !== S.open) at(S.open); paintList(); paintPage(how); });
  root.addEventListener("click", (e) => {
    const on = (s) => e.target.closest(s); let b;
    if ((b = on("[data-act='back']"))) { if (history.state?.c) history.back(); else close(); return; }
    if ((b = on("[data-act='following']"))) { const n = after(b.closest("[data-id]").dataset.id); if (n) { open(n.id, false); at(n.id); } return; }
    if (press(e, root)) return;
    if ((b = on("[data-open]"))) { open(b.dataset.open); return; }
    if ((b = on("[data-more]"))) { shown[b.dataset.more] += MORE; paintList(); return; }
    if (on("[data-clear]")) { find.value = S.q = ""; paintList(); find.focus(); return; }
    if ((b = on("[data-say]"))) say(`În Studio, aici se deschide ${b.dataset.say}.`);
  });
  root.addEventListener("submit", submit); root.addEventListener("change", change);
  find.addEventListener("input", () => { S.q = find.value; shown.now = shown.rest = MORE; paintList(); });
  window.addEventListener("popstate", (e) => { if (!small.matches) return; const id = e.state?.c || decodeURIComponent(location.hash.slice(1)); if (get(id)) open(id, false); else close(); });
  small.addEventListener("change", () => { if (!small.matches && !S.open) S.open = (waiting()[0] || rest()[0])?.id || null; paintList(); paintPage(); });

  window.SHELL.ready.then(() => { const h = decodeURIComponent(location.hash.slice(1)); S.open = get(h) ? h : small.matches ? null : (waiting()[0] || rest()[0])?.id || null; paintList(); paintPage(); root.classList.add("ready"); });
})();
