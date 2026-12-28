// Idea 2: the map.
(async () => {
  const L = window.L, { clients, waiting } = window.DATA, { show, ico, esc, nb } = window.CLIENT, { C, hi, figs, adds, week, heading, row, newCompany, press } = window.PARTS, { say, small, still } = window.SHELL;
  await window.SHELL.ready;
  const root = document.getElementById("d2"), state = window.SHELL.day;
  if (state === "new") return newCompany(root);
  let left = state === "quiet" ? [] : [...waiting], later = [], open = null, tab = state === "quiet" ? 0 : -1;

  root.innerHTML = `<div class="d2-map" role="application" aria-label="Harta clienților"></div>
    <section class="d2-side" aria-label="Clienți">${hi}<div class="d2-tabs"></div><div class="d2-rows"></div></section>
    <div class="d2-top on-deep">${figs}${adds}</div>
    <aside class="d2-card" aria-label="Clientul deschis"><button type="button" class="d2-x" data-shut aria-label="Închide">${ico("x", 20)}</button><div class="d2-slot"></div><footer class="d2-foot"><button type="button" class="dx-btn" data-later>${ico("clock", 16)}Lasă pe mâine</button><button type="button" class="dx-btn" data-next>Următorul client</button></footer></aside>`;
  const $ = (s) => root.querySelector(s), el = $(".d2-map"), rows = $(".d2-rows"), tabs = $(".d2-tabs"), card = $(".d2-card"), slot = $(".d2-slot");

  const ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services";
  const map = L.map(el, { zoomControl: false, maxZoom: 20, zoomSnap: 0.25, wheelPxPerZoomLevel: 90, zoomAnimation: !still.matches, fadeAnimation: !still.matches });
  map.attributionControl.setPrefix(false).setPosition("bottomleft");
  L.tileLayer(`${ESRI}/World_Imagery/MapServer/tile/{z}/{y}/{x}?blankTile=false`, { maxNativeZoom: 18, maxZoom: 20, className: "sat", attribution: "Imagini Esri, Maxar" }).addTo(map);
  // from afar: Moldova in the light, everything round it in the dark, its towns by their own names
  const land = L.layerGroup([
    L.polygon([[[70, -10], [70, 70], [30, 70], [30, -10]], window.MD.ring], { stroke: false, fillColor: "#06100B", fillOpacity: 0.78, interactive: false }),
    L.polygon(window.MD.ring, { color: "#fff", weight: 1.4, opacity: 0.75, fill: false, interactive: false, attribution: "contur geoBoundaries" }),
    ...window.MD.towns.map(([n, lat, lon, big]) => L.marker([lat, lon], { interactive: false, keyboard: false, zIndexOffset: -500, icon: L.divIcon({ className: "tw" + (big ? " big" : ""), html: n, iconSize: [0, 0] }) })),
  ]);
  const pins = L.layerGroup().addTo(map), house = L.layerGroup().addTo(map);

  /** Who is on the map now: those who wait, or one day's visits with their hours. */
  const shown = () => (tab < 0 ? left.map((id) => ({ id })) : week[tab].items.filter(([t]) => t).map(([t, id]) => ({ id, t }))).filter((x) => C(x.id).place);
  const pad = () => (small.matches ? { l: 0, r: 0, t: 0, b: 14 } : { l: el.clientWidth > 1100 ? 350 : 300, r: open ? 400 : 0, t: 70, b: 0 });

  function draw() {
    pins.clearLayers(); const far = map.getZoom() < 11; el.classList.toggle("far", far); if (far !== map.hasLayer(land)) map[far ? "addLayer" : "removeLayer"](land);
    const z = map.getZoom(), groups = [];
    for (const x of shown()) {
      const p = map.project([C(x.id).place.lat, C(x.id).place.lon], z), g = groups.find((q) => q.p.distanceTo(p) < (tab < 0 ? 46 : 34));
      if (g) g.all.push(x); else groups.push({ p, all: [x] });
    }
    for (const g of groups) {
      const same = g.all.length > 1 && z >= 16;
      if (g.all.length > 1 && !same) {
        const m = L.marker(map.unproject(g.p, z), { icon: L.divIcon({ className: "", html: `<div class="pn many">${g.all.length}</div>`, iconSize: [46, 46] }), keyboard: true, title: g.all.map((x) => C(x.id).name).join(", ") }).addTo(pins);
        m.on("click", () => { const q = pad(); map.flyToBounds(L.latLngBounds(g.all.map((x) => [C(x.id).place.lat, C(x.id).place.lon])).pad(0.2), { paddingTopLeft: [q.l + 40, q.t + 40], paddingBottomRight: [q.r + 40, q.b + 40], maxZoom: 16.5, duration: 0.9, animate: !still.matches }); });
        continue;
      }
      g.all.forEach((x, i) => {
        const c = C(x.id), at = map.unproject(g.p.add([i * 46, 0]), z);
        if (x.id === open && z >= 17 && c.place.exact) return; // its own roof is drawn there
        L.marker(at, { icon: L.divIcon({ className: "", html: x.t ? `<div class="pn at${x.id === open ? " sel" : ""}">${x.t} ${esc(c.name)}</div>` : `<div class="pn${c.when === "azi" ? "" : " later"}${x.id === open ? " sel" : ""}">${c.ini}</div>`, iconSize: [38, 38] }), title: c.full, zIndexOffset: x.id === open ? 900 : 0 }).on("click", () => openClient(x.id)).addTo(pins);
      });
    }
  }
  /** A town's name gives way to a pin, to the list and to the figures. */
  function clearTowns() {
    const m = el.getBoundingClientRect(), taken = [...el.querySelectorAll(".pn"), $(".d2-side"), $(".d2-top"), ...(open ? [card] : []), el.querySelector(".leaflet-control-attribution")].map((x) => x.getBoundingClientRect()).filter((r) => r.width);
    el.querySelectorAll(".tw").forEach((t) => { t.style.visibility = ""; const a = t.getBoundingClientRect(); t.style.visibility = a.top < m.top + 4 || a.left < m.left + 4 || a.right > m.right - 4 || a.bottom > m.bottom - 4 || taken.some((r) => a.left < r.right + 2 && a.right > r.left - 2 && a.top < r.bottom - 1 && a.bottom > r.top + 1) ? "hidden" : ""; });
  }
  function drawHouse(c) {
    house.clearLayers(); if (!c?.place) return;
    const r = c.place.roof && window.HOUSE.roof(c.place.roof);
    if (r) { L.polygon(r.ring, { color: "#FFD54A", weight: 2, fillColor: "#fff", fillOpacity: 0.1, interactive: false }).addTo(house); r.panels.forEach((p) => L.polygon(p, { color: "#CFE3FF", weight: 0.7, opacity: 0.7, fillColor: "#1E3A5F", fillOpacity: 0.93, interactive: false }).addTo(house)); }
    else if (c.place.exact) L.marker([c.place.lat, c.place.lon], { interactive: false, icon: L.divIcon({ className: "", iconSize: [26, 34], iconAnchor: [13, 34], html: `<svg class="hs-pin" width="28" height="36" viewBox="-14 -40 28 41"><path d="M0 0C-3-9-13-15-13-26a13 13 0 0 1 26 0C13-15 3-9 0 0Z"/><circle cy="-26" r="4.6"/></svg>` }) }).addTo(house);
    else L.circle([c.place.lat, c.place.lon], { radius: c.place.from ? 420 : 130, color: "#fff", weight: 1.5, dashArray: "5 6", fillColor: "#fff", fillOpacity: 0.07, interactive: false }).addTo(house);
  }
  function wide(anim = true) {
    const pts = shown().map((x) => [C(x.id).place.lat, C(x.id).place.lon]), q = pad();
    const b = pts.length ? L.latLngBounds(pts) : L.latLngBounds([[45.9, 27.6], [48.2, 29]]);
    map[anim && !still.matches ? "flyToBounds" : "fitBounds"](b, { paddingTopLeft: [q.l + (tab < 0 ? 60 : 105), q.t + 30], paddingBottomRight: [q.r + (tab < 0 ? 60 : 105), q.b + 40], maxZoom: 13, duration: 1.1 });
  }
  function goTo(c) {
    if (!c.place) return wide();
    const z = c.place.exact ? 19.25 : c.place.from ? 15 : 16.75, q = pad(), p = map.project([c.place.lat, c.place.lon], z).add([(q.r - q.l) / 2, (q.b - q.t) / 2 + (small.matches ? 20 : 0)]);
    map[still.matches ? "setView" : "flyTo"](map.unproject(p, z), z, { duration: 1.5 });
  }

  function drawList() {
    tabs.innerHTML = [[-1, left.length ? `Te așteaptă ${left.length}` : "Te așteaptă"], ...week.map((d, i) => [i, `${i ? `${d.short} ${d.n}` : "Mâine"}`])].map(([i, n]) => `<button type="button" data-tab="${i}" aria-pressed="${i === tab}">${n}</button>`).join("");
    rows.innerHTML = tab < 0 ? (left.length ? left.map((id) => row(id)).join("") : `<p class="d2-none">${heading(0)}. Deschiderile, contactele și pașii de montaj noi apar aici imediat ce se întâmplă.</p>`)
      : `<p class="rw-h">${week[tab].day}</p>${week[tab].items.map(([t, id, w]) => `<button type="button" class="rw" data-open="${id}">${window.HOUSE.rowTile(C(id))}<span><b>${esc(C(id).full)}</b><small>${nb(w)}</small></span><time>${t}</time></button>`).join("")}`;
    mark();
  }
  const mark = () => rows.querySelectorAll(".rw").forEach((r) => (r.dataset.open === open ? (r.setAttribute("aria-current", "true"), small.matches || r.scrollIntoView({ block: "nearest" })) : r.removeAttribute("aria-current")));
  const following = (id) => { const i = left.indexOf(id); return left[i < 0 ? 0 : (i + 1) % left.length]; };

  function openClient(id) {
    if (!id) return; const c = C(id); open = id; show(slot, c); slot.scrollTop = 0; card.classList.add("open");
    $("[data-later]").hidden = !left.includes(id); $("[data-next]").hidden = left.length < 2; mark(); drawHouse(c); draw(); goTo(c);
    if (small.matches && !history.state?.c) history.pushState({ c: id }, "", `?c=${id}`);
  }
  function shut(anim = true) { open = null; card.classList.remove("open"); house.clearLayers(); mark(); draw(); wide(anim); }
  addEventListener("popstate", () => { if (!history.state?.c && open) shut(); });
  function leave(id, text) { const n = following(id); rows.querySelector(`.rw[data-open="${id}"]`)?.classList.add("gone"); setTimeout(() => { left = left.filter((x) => x !== id); drawList(); say(text); if (left.length && n !== id) openClient(n); else shut(); }, 190); }

  root.addEventListener("click", (e) => {
    const at = (s) => e.target.closest(s); let b;
    if ((b = at("[data-tab]"))) { tab = Number(b.dataset.tab); drawList(); return shut(); }
    if ((b = at("[data-open]"))) return openClient(b.dataset.open);
    if (at("[data-shut]")) return small.matches && history.state?.c ? history.back() : shut();
    if (at("[data-next]")) return openClient(following(open));
    if (at("[data-later]")) { later.push(open); return leave(open, `${C(open).full}: pe mâine.`); }
    press(e, root, { leave, reopen: (id) => { show(slot, C(id)); } });
  });
  map.on("zoomend", draw); map.on("moveend", clearTowns);
  drawList(); map.setView([47.1, 28.5], 8); await new Promise((r) => requestAnimationFrame(r)); map.invalidateSize(); wide(false); draw(); clearTowns();
  const asked = new URLSearchParams(location.search).get("c"); if (clients[asked]) openClient(asked);
  new ResizeObserver(() => map.invalidateSize()).observe(el);
})();
