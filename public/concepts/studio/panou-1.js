// Idea 1: one client at a time.
(async () => {
  const { clients, waiting } = window.DATA, { show, ico, esc, nb } = window.CLIENT, { C, top, weekStrip, heading, row, nextVisit, newCompany, press } = window.PARTS, { say, small, still } = window.SHELL;
  await window.SHELL.ready;
  const root = document.getElementById("d1"), state = window.SHELL.day;
  if (state === "new") return newCompany(root);
  let left = state === "quiet" ? [] : [...waiting], later = [], open = null;

  root.innerHTML = `${top}<section class="d1-list" aria-label="Clienții care te așteaptă"></section>
    <section class="d1-client" aria-label="Clientul deschis"><div class="d1-slot"></div><footer class="d1-foot"><button type="button" class="dx-btn" data-later>${ico("clock", 16)}Lasă pe mâine</button><button type="button" class="dx-btn d1-go"></button><span></span><button type="button" class="dx-btn" data-next></button></footer></section>
    ${weekStrip}`;
  const list = root.querySelector(".d1-list"), panel = root.querySelector(".d1-client"), slot = root.querySelector(".d1-slot"), count = root.querySelector(".d1-foot > span"), goto = root.querySelector(".d1-go"), next = root.querySelector("[data-next]"), wait = root.querySelector("[data-later]");

  function drawList() {
    const today = left.filter((id) => C(id).when === "azi"), rest = left.filter((id) => C(id).when !== "azi");
    list.innerHTML = `<h2>${heading(left.length)}</h2>${left.length ? `<div class="d1-first"></div><div class="d1-mark"></div>` : `<p class="d1-none">Deschiderile, contactele și pașii de montaj noi apar aici imediat ce se întâmplă.</p>`}
      ${today.length ? `<p class="rw-h">Astăzi<span>${today.length}</span></p>${today.map((id) => row(id, id === left[0] ? " is-first" : "")).join("")}` : ""}
      ${rest.length ? `<p class="rw-h">Când ai timp<span>${rest.length}</span></p>${rest.map((id) => row(id, id === left[0] ? " is-first" : "")).join("")}` : ""}
      ${later.length ? `<p class="d1-later">${later.length === 1 ? "Unul lăsat" : `${later.length} lăsați`} pentru mâine<button type="button" data-back-all>Adu înapoi</button></p>` : ""}`;
    if (small.matches && left.length) {
      const f = list.querySelector(".d1-first"), c = C(left[0]); show(f, c);
      f.querySelector(".cp-acts").insertAdjacentHTML("beforeend", `<button type="button" class="cp-more cp-open" data-open="${c.id}" style="display:inline-flex">Vezi clientul</button>`);
    }
    mark(false);
  }
  function mark(slide = true) {
    const m = list.querySelector(".d1-mark"); if (!m) return;
    list.querySelectorAll(".rw").forEach((r) => (r.dataset.open === open ? r.setAttribute("aria-current", "true") : r.removeAttribute("aria-current")));
    const r = list.querySelector(".rw[aria-current]"); m.style.opacity = r ? 1 : 0; if (!r) return;
    if (!slide) m.style.transition = "none";
    m.style.height = `${r.offsetHeight}px`; m.style.transform = `translateY(${r.offsetTop}px)`;
    if (!slide) requestAnimationFrame(() => { m.style.transition = ""; });
    const y = r.offsetTop, h = list.clientHeight, head = 52;
    if (!small.matches && (y - head < list.scrollTop || y + r.offsetHeight > list.scrollTop + h)) list.scrollTo({ top: Math.max(0, y - h / 2 + 31), behavior: still.matches ? "auto" : "smooth" });
  }
  const following = (id) => { const i = left.indexOf(id); return left[i < 0 ? 0 : (i + 1) % left.length]; };

  function openClient(id, { full = false } = {}) {
    if (!id) return;
    open = id; const i = left.indexOf(id), n = following(id), c = i < 0 && !left.length && id === "butuceni" ? nextVisit() : C(id);
    show(slot, c, { back: small.matches, count: i < 0 ? "" : `${i + 1} din ${left.length}` }); slot.scrollTop = 0;
    count.textContent = i < 0 ? "" : `${i + 1} din ${left.length}`;
    wait.hidden = i < 0; next.hidden = !n || n === id;
    if (n) next.innerHTML = `<span class="wide">Următorul:</span><b class="wide">${esc(C(n).full)}</b><b class="tight">Următorul client</b>`;
    goto.hidden = !c.go; if (c.go) { goto.innerHTML = `${ico(c.go[1], 16)}${c.go[0]}`; goto.dataset.say = c.go[0]; }
    mark();
    if (full && small.matches) { panel.classList.add("open"); document.documentElement.classList.add("client-open"); if (history.state?.c !== id) history[history.state?.c ? "replaceState" : "pushState"]({ c: id }, "", `?c=${id}`); }
    else if (!small.matches) history.replaceState(history.state, "", `?${new URLSearchParams({ ...(state ? { day: state } : {}), c: id })}`);
  }
  const shut = () => { panel.classList.remove("open"); document.documentElement.classList.remove("client-open"); };
  addEventListener("popstate", () => { if (small.matches && !history.state?.c) shut(); });

  function leave(id, text, undo) {
    const n = following(id), r = list.querySelector(`.rw[data-open="${id}"]`); r?.classList.add("gone");
    setTimeout(() => {
      left = left.filter((x) => x !== id); drawList(); say(text, undo);
      if (left.length) openClient(n === id ? left[0] : n, { full: panel.classList.contains("open") });
      else { shut(); quiet(); }
    }, still.matches ? 0 : 190);
  }
  function quiet() { openClient("butuceni"); drawList(); }

  root.addEventListener("click", (e) => {
    const at = (s) => e.target.closest(s); let b;
    if ((b = at("[data-open]"))) return openClient(b.dataset.open, { full: true });
    if (at("[data-back]")) return small.matches && history.state?.c ? history.back() : shut();
    if (at("[data-next]")) return openClient(following(open), { full: true });
    if (at("[data-back-all]")) { left = waiting.filter((id) => left.includes(id) || later.includes(id)); later = []; drawList(); return openClient(open === "butuceni" ? left[0] : open); }
    if (at("[data-later]")) { const id = open; later.push(id); return leave(id, `${C(id).full}: pe mâine.`, () => { later = later.filter((x) => x !== id); left = waiting.filter((x) => left.includes(x) || x === id); drawList(); openClient(id, { full: panel.classList.contains("open") }); }); }
    press(e, root, { leave, reopen: (id, host) => (host.closest(".d1-first") ? drawList() : openClient(id, { full: panel.classList.contains("open") })) });
  });
  addEventListener("keydown", (e) => {
    if (/TEXTAREA|INPUT/.test(e.target.tagName) || small.matches || !left.length) return;
    if (e.key === "ArrowDown") { e.preventDefault(); openClient(following(open)); }
    if (e.key === "ArrowUp") { e.preventDefault(); openClient(left[(left.indexOf(open) - 1 + left.length) % left.length]); }
  });
  let was = small.matches; addEventListener("resize", () => { if (was !== small.matches) { was = small.matches; shut(); drawList(); openClient(open); } else mark(false); });

  const asked = new URLSearchParams(location.search).get("c");
  drawList();
  if (!left.length) quiet(); else openClient(clients[asked] ? asked : left[0], { full: Boolean(clients[asked]) });
})();
