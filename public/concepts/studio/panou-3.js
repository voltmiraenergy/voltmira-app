// Idea 3: the houses.
(async () => {
  const { clients, waiting } = window.DATA, { show, ico, esc, nb } = window.CLIENT, { C, top, weekStrip, nextVisit, newCompany, press } = window.PARTS, { say, small, still } = window.SHELL;
  await window.SHELL.ready;
  const root = document.getElementById("d3"), state = window.SHELL.day;
  if (state === "new") return newCompany(root);
  let left = state === "quiet" ? [] : [...waiting], open = null;

  const SHELVES = [
    ["Contacte", ["cebotari", "cazacu", "rosca", "ganea", "bivol", "vasilache"], ""],
    ["Oferte", ["popescu", "sirbu", "agro", "cricova", "verde", "hala", "ciobanu", "orhei", "complex"], "2.672.010 lei la clienți, 3 ciorne"],
    ["Lucrări", ["bejan", "munteanu", "butuceni", "damian"], "863.280 lei"],
    ["Case care produc", ["grosu", "andries", "rusu"], "24 kWp"],
  ];
  root.innerHTML = `${top}<section class="d3-hero" aria-label="Primul client"></section>${weekStrip}<div class="d3-shelves"></div><p class="d3-note">Fără punct exact, poza arată zona adresei, nu casa.</p>
    <aside class="d3-card" aria-label="Clientul deschis"><div class="d3-slot"></div><footer class="d3-foot"><button type="button" class="dx-btn" data-later>${ico("clock", 16)}Lasă pe mâine</button><button type="button" class="dx-btn" data-next>Următorul client</button></footer></aside><div class="d3-veil" data-shut></div>`;
  const $ = (s) => root.querySelector(s), hero = $(".d3-hero"), shelves = $(".d3-shelves"), card = $(".d3-card"), slot = $(".d3-slot");
  root.append(card, $(".d3-veil"));

  const poster = (id) => { const c = C(id), w = left.includes(id); return `<button type="button" class="ps${c.place ? "" : " none"}" data-open="${id}">${c.place ? `<span class="ps-pic" data-pic="${id}"></span>` : ico("house", 54)}${w ? `<span class="ps-do">${esc(c.main[0])}</span>` : ""}${c.age ? `<span class="ps-age">${nb(c.age)}</span>` : ""}<span class="ps-say"><b>${esc(c.full)}</b><small>${nb(esc(c.why))}</small></span></button>`; };
  const seen = new IntersectionObserver((all) => all.forEach((x) => { if (!x.isIntersecting) return; seen.unobserve(x.target); const c = C(x.target.dataset.pic), p = c.place; window.HOUSE.house(x.target, p, { fx: 0.5, fy: small.matches ? 0.46 : 0.4, ...(p.exact ? { scale: 1.9 } : p.from ? { z: 16, scale: 1 } : { z: 17, scale: 1.05 }) }); }), { rootMargin: "200px" });
  function draw() {
    show(hero, left.length ? C(left[0]) : nextVisit());
    shelves.innerHTML = SHELVES.map(([n, ids, sum]) => { const all = [...ids.filter((x) => left.includes(x)), ...ids.filter((x) => !left.includes(x))].filter((x) => x !== left[0]), w = all.filter((x) => left.includes(x)).length; return `<section class="sh"><header><h2>${n}<i>${ids.length}</i></h2><p>${[sum && nb(sum), w && `<b>${w === 1 ? "unul te așteaptă" : `${w} te așteaptă`}</b>`].filter(Boolean).join(", ")}</p><button type="button" data-say="${n}">Vezi lista</button></header><div class="sh-row">${all.map(poster).join("")}</div></section>`; }).join("");
    shelves.querySelectorAll("[data-pic]").forEach((x) => seen.observe(x));
  }
  const following = (id) => { const i = left.indexOf(id); return left[i < 0 ? 0 : (i + 1) % left.length]; };
  function openClient(id) {
    open = id; card.classList.add("open"); document.documentElement.classList.add("client-open"); const i = left.indexOf(id);
    show(slot, C(id), { back: true, count: i < 0 ? "" : `${i + 1} din ${left.length}` }); slot.scrollTop = 0; $("[data-later]").hidden = i < 0; $("[data-next]").hidden = left.length < 2;
    if (small.matches && !history.state?.c) history.pushState({ c: id }, "", `?c=${id}`);
  }
  function shut() { open = null; card.classList.remove("open"); document.documentElement.classList.remove("client-open"); }
  addEventListener("popstate", () => { if (!history.state?.c) shut(); });
  addEventListener("keydown", (e) => { if (e.key === "Escape") shut(); });
  function leave(id, text) { const n = following(id), was = open; left = left.filter((x) => x !== id); setTimeout(() => { draw(); say(text); if (was && left.length && n !== id) openClient(n); else shut(); }, still.matches ? 0 : 120); }

  root.addEventListener("click", (e) => {
    const at = (s) => e.target.closest(s); let b;
    if ((b = at("[data-open]"))) return openClient(b.dataset.open);
    if (at(".d3-hero h2")) return openClient(at(".cp").dataset.id);
    if (at("[data-shut], [data-back]")) return small.matches && history.state?.c ? history.back() : shut();
    if (at("[data-next]")) return openClient(following(open));
    if (at("[data-later]")) return leave(open, `${C(open).full}: pe mâine.`);
    press(e, root, { leave, reopen: (id, host) => (host.closest(".d3-hero") ? draw() : openClient(id)) });
  });
  draw(); const asked = new URLSearchParams(location.search).get("c"); if (clients[asked]) openClient(asked);
})();
