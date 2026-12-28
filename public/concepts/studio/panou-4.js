// The new dashboard: a simple page with what matters now, and the whole map of clients behind its own button.
(async () => {
  const L = window.L, { clients, waiting } = window.DATA, { show, far, ico, esc, nb } = window.CLIENT, { C, hi, adds, newCompany, press } = window.PARTS, { say, small, still } = window.SHELL;
  await window.SHELL.ready;
  const root = document.getElementById("d4"), day = window.SHELL.day, query = new URLSearchParams(location.search), phone = window.matchMedia("(max-width: 768px)");
  if (day === "new") return newCompany(root);

  // the job in Orhei runs today and tomorrow
  Object.assign(clients.butuceni, { age: "azi", why: "Montaj azi și mâine, Echipa A", say: "Montajul e <b>azi și mâine, de la 08:00</b>, cu Echipa A. Țiglă, schela e la client." });
  clients.butuceni.step.rows[1] = ["Când", "azi și mâine, de la 08:00"];
  const AGENDA = [
    ["Astăzi", [["08:00", "butuceni", "Montaj, Echipa A"]]],
    ["Mâine, luni 28", [["08:00", "butuceni", "Montaj, ziua a doua"], ["09:00", "bivol", "Vizită"], ["10:00", "vasilache", "Vizită"], ["10:00", "popescu", "Vizită, Echipa B"]]],
    ["Marți 29", [["09:00", "damian", "Montaj, Echipa B"]]],
    ["Miercuri 30", [["13:00", "bejan", "Service, Echipa A"]]],
  ];
  const OWED = [["bejan", 22374, "dovadă trimisă ieri"], ["damian", 62370, "termen până mâine"]], lei = (n) => nb(`${String(n).replace(/\B(?=(\d{3})+$)/g, ".")} lei`);

  let few = 4, left = day === "quiet" ? [] : [...waiting], every = false, filter = "all", photo = false, paid = [];
  let at = { view: query.get("view") === "harta" ? "harta" : "lista", c: clients[query.get("c")] ? query.get("c") : null, town: null, d: 0 };

  root.innerHTML = `<header class="d-top">${hi}<div class="d4-sw" role="group" aria-label="Cum arată panoul"><button type="button" data-view="lista">${ico("layout-list", 18)}Listă</button><button type="button" data-view="harta">${ico("map", 18)}Hartă</button></div>${adds}</header>
    <div class="d4-body"><div class="d4-list"></div>
      <section class="d4-map" aria-label="Harta clienților"><div class="d4-f" role="group" aria-label="Pe hartă"></div><div class="d4-canvas"></div>
        <div class="d4-tools"><button type="button" data-whole>${ico("maximize-2", 16)}Toată țara</button><button type="button" data-photo aria-pressed="false">${ico("satellite", 16)}Satelit</button><span><button type="button" data-zoom="1" aria-label="Mai aproape">${ico("plus", 18)}</button><button type="button" data-zoom="-1" aria-label="Mai departe">${ico("minus", 18)}</button></span></div></section>
      <aside class="d4-card" aria-label="Clientul deschis"><header class="d4-bar"><button type="button" data-back></button></header><div class="d4-slot"></div><footer class="d4-foot"><button type="button" class="dx-btn" data-later>${ico("clock", 16)}Lasă pe mâine</button><button type="button" class="dx-btn" data-next>Următorul client</button></footer></aside></div>`;
  const $ = (s) => root.querySelector(s), $$ = (s) => [...root.querySelectorAll(s)], list = $(".d4-list"), mapBox = $(".d4-map"), el = $(".d4-canvas"), card = $(".d4-card"), slot = $(".d4-slot"), foot = $(".d4-foot"), back = $(".d4-bar button");

  // ---- where we are: the list or the map, a town, a client. Back undoes the last press
  const address = (a) => { const p = new URLSearchParams(); for (const k of ["day", "theme"]) if (query.get(k)) p.set(k, query.get(k)); if (a.view === "harta") p.set("view", "harta"); if (a.c) p.set("c", a.c); const s = p.toString(); return s ? `?${s}` : location.pathname; };
  function go(next) { at = { ...at, d: at.d + 1, ...next }; history.pushState({ at }, "", address(at)); render(); }
  const shut = () => { if (at.d && (at.c || at.town)) history.back(); else if (at.c || at.town) { at = { ...at, c: null, town: null }; history.replaceState({ at }, "", address(at)); render(); } };
  addEventListener("popstate", (e) => { at = e.state?.at || { view: "lista", c: null, town: null, d: 0 }; render(); });

  // ---- the simple page
  const next = (id) => { const i = left.indexOf(id); return left[i < 0 ? 0 : (i + 1) % left.length]; };
  const picture = (c) => `<div class="d4-pic${c.place ? "" : " none"}"><div class="d4-cut">${c.place ? '<div class="d4-sat"></div>' : ico("house", 64)}</div>${c.place ? `<small>${c.place.exact ? "" : "Zona adresei. "}Imagini Esri, Maxar</small>` : ""}</div>`;
  function first(c, quiet) {
    return `<article class="d4-first" data-id="${c.id}">${picture(c)}<div class="d4-say"><p class="cp-stage${c.live ? " live" : ""}">${quiet ? "Azi, de la 08:00" : nb(c.live ? "Chiar acum" : `De ${c.age}`)}</p>
      <h3><button type="button" data-open="${c.id}">${esc(c.full)}</button></h3><p class="d4-why">${nb(esc(quiet ? "Montaj, Echipa A" : c.live ? c.why.replace(/ acum$/, "") : c.why))}</p>
      <div class="cp-do"><div class="cp-acts"><button type="button" class="cp-main" data-main="${c.main[2]}">${ico(c.main[1], 18)}${esc(c.main[0])}</button>${c.more[0] ? `<button type="button" class="cp-more" data-say="${esc(c.more[0][0])}">${esc(c.more[0][0])}</button>` : ""}</div></div></div></article>`;
  }
  const line = (id) => { const c = C(id); return `<article class="d4-row" data-id="${id}"><button type="button" class="d4-nm" data-open="${id}">${window.HOUSE.rowTile(c)}<span><b>${esc(c.full)}</b><small>${nb(esc(c.why))}</small></span></button><div class="cp-do"><button type="button" class="cp-more" data-main="${c.main[2]}">${esc(c.main[0])}</button></div></article>`; };
  /** How many more clients fit under the first one, without scrolling. */
  function room() { if (small.matches) return 4; const k = Number(getComputedStyle(root).getPropertyValue("--app-zoom")) || 1, H = root.clientHeight - $(".d-top").offsetHeight, low = innerHeight <= 760; return Math.max(3, Math.min(8, Math.floor((H - (low ? 266 : 326) - 62) / (low ? 70 : 80)))); }
  function drawList(again) {
    few = room(); const key = JSON.stringify([left, every, few, paid]); if (!again && list.dataset.key === key) return; list.dataset.key = key;
    const owed = OWED.filter(([id]) => !paid.includes(id));
    const n = left.length, lead = n ? C(left[0]) : C("butuceni"), rest = left.slice(1, every ? undefined : few + 1), more = n - 1 - rest.length;
    list.innerHTML = `<section class="d4-who on-deep${n ? "" : " calm"}"><h2>${n === 0 ? "Nu te așteaptă nimeni" : n === 1 ? "Te așteaptă un client" : `Te așteaptă ${n} clienți`}</h2>${first(lead, !n)}${rest.length ? `<div class="d4-rows">${rest.map(line).join("")}</div>` : ""}${more > 0 ? `<button type="button" class="d4-all" data-every>${more === 1 ? "Arată încă unul" : `Arată încă ${more}`}</button>` : ""}${n ? "" : '<p class="d4-calm">Când cineva îți deschide oferta sau îți scrie, apare aici.</p>'}</section>
      <section class="d4-when" aria-label="Programul">${AGENDA.map(([d, items], i) => `<div class="${i < 2 ? "near" : "later"}"><h2>${d}</h2>${items.map(([t, id, w]) => `<button type="button" data-open="${id}"><time>${t}</time><span><b>${esc(C(id).full)}</b><small>${w}</small></span></button>`).join("")}</div>`).join("")}</section>
      <section class="d4-money" aria-label="Banii"><div><h2>De încasat</h2><p>${lei(owed.reduce((s, o) => s + o[1], 0))}</p>${owed.map(([id, sum, when]) => `<button type="button" data-open="${id}"><b>${esc(C(id).name)}</b><span>${lei(sum)}</span><small>${when}</small></button>`).join("")}</div><div><h2>La clienți acum</h2><p>${nb("2.672.010 lei")}</p><small>6 oferte trimise, una încă nedeschisă</small></div></section>`;
    const sat = list.querySelector(".d4-sat"); if (sat) window.HOUSE.house(sat, lead.place, { fx: 0.52, fy: 0.5, ...far(lead, true) });
  }

  // ---- the map
  const ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services", CITY = 10, STREETS = 10.5, HOUSE = 16;
  let map, pins, house, land, city, sat, seen = "";
  const pad = () => { const open = at.c || at.town; return small.matches ? { l: 0, r: 0, t: 0, b: open ? Math.max(0, el.getBoundingClientRect().bottom - innerHeight * 0.46) : 0 } : { l: 0, r: open ? 420 : 0, t: 0, b: 0 }; };
  function build() {
    map = L.map(el, { zoomControl: false, minZoom: 6, maxZoom: 20, zoomSnap: 0.1, wheelPxPerZoomLevel: 90, zoomAnimation: !still.matches, fadeAnimation: !still.matches, maxBounds: [[44, 23], [50, 34]] });
    map.attributionControl.setPrefix(false).setPosition("bottomright");
    city = L.tileLayer(`${ESRI}/World_Topo_Map/MapServer/tile/{z}/{y}/{x}`, { maxNativeZoom: 16, maxZoom: 20, opacity: 0.8, className: "city", attribution: "Hartă Esri, HERE, Garmin, © OpenStreetMap" });
    sat = L.tileLayer(`${ESRI}/World_Imagery/MapServer/tile/{z}/{y}/{x}?blankTile=false`, { maxNativeZoom: 18, maxZoom: 20, className: "sat", attribution: "Imagini Esri, Maxar" });
    const outer = L.polygon([[[70, -10], [70, 70], [30, 70], [30, -10]], window.MD.ring], { stroke: false, interactive: false, className: "outer", attribution: "Contur geoBoundaries" });
    land = L.layerGroup([L.polygon(window.MD.ring, { interactive: false, smoothFactor: 2, className: "land" }), outer, L.polyline(window.MD.lines, { interactive: false, fill: false, smoothFactor: 2.4, className: "lines" }), L.polygon(window.MD.ring, { interactive: false, fill: false, smoothFactor: 2, className: "edge" }),
      ...window.MD.towns.map(([n, lat, lon]) => L.marker([lat, lon], { interactive: false, keyboard: false, zIndexOffset: -900, icon: L.divIcon({ className: `town${["Soroca", "Tiraspol"].includes(n) ? " west" : ["Ungheni", "Cahul"].includes(n) ? " east" : ""}`, html: n, iconSize: [0, 0] }) }))]).addTo(map);
    pins = L.layerGroup().addTo(map); house = L.layerGroup().addTo(map);
    map.setView([47, 28.5], 7); map.on("zoom", layers); map.on("moveend zoomend", () => { layers(); draw(); });
    new ResizeObserver(() => { map.invalidateSize(); }).observe(el);
  }
  /** Far away the country is drawn; closer come the streets; at the house, the photo from above. */
  function layers() {
    const z = map.getZoom(), set = (l, on) => { if (on !== map.hasLayer(l)) map[on ? "addLayer" : "removeLayer"](l); };
    set(sat, photo || z >= HOUSE); set(city, !photo && z >= STREETS && z < HOUSE + 0.6);
    el.classList.toggle("near", z >= STREETS); el.classList.toggle("photo", photo);
    $("[data-whole]").hidden = z < 9;
  }
  const withPlace = (ids) => ids.filter((id) => C(id).place);
  /** Who is on the map now, each with the hour when it is the visits that show. */
  function shown() {
    if (filter === "wait") return withPlace(left).map((id) => ({ id }));
    if (filter === "all") return withPlace(Object.keys(clients)).map((id) => ({ id }));
    const m = new Map(); for (const [d, items] of AGENDA) for (const [t, id, w] of items) if (!m.has(id) && C(id).place) m.set(id, { id, t, w: `${d.split(",")[0]}, ${w.split(",")[0].toLowerCase()}` }); return [...m.values()];
  }
  const mean = (a, k) => a.reduce((s, x) => s + C(x.id).place[k], 0) / a.length;
  const big = (town) => Object.values(clients).filter((c) => c.town === town).length;
  function groups() {
    const z = map.getZoom(), near = z >= CITY, by = new Map(), out = [];
    for (const x of shown()) { const k = near ? x.id : C(x.id).town; (by.get(k) || by.set(k, []).get(k)).push(x); }
    for (const all of [...by.values()].sort((a, b) => b.length - a.length)) {
      const g = { all, name: C(all[0].id).town, lat: mean(all, "lat"), lon: mean(all, "lon") }; g.p = map.project([g.lat, g.lon], z);
      const to = out.find((o) => o.p.distanceTo(g.p) < (near ? 17 : 42)); if (to) { to.all.push(...all); if (to.name !== g.name) to.wide = true; if (big(g.name) > big(to.name)) to.name = g.name; } else out.push(g);
    }
    return out;
  }
  const waits = (all) => all.filter((x) => left.includes(x.id)).length, tell = (n) => (n === 1 ? "unul te așteaptă" : `${n} te așteaptă`);
  function chip(g) {
    const n = g.all.length, w = filter === "visits" ? 1 : waits(g.all), near = map.getZoom() >= CITY, x = g.all[0], c = C(x.id), open = g.all.some((y) => y.id === at.c);
    const head = n > 1 ? n : x.t || ico("house", 18), title = n === 1 ? c.name : !near ? g.name : n === 2 ? `${c.name} și ${C(g.all[1].id).name}` : `${c.name} și încă ${n - 1}`;
    const sub = near && !x.t ? "" : n > 1 ? (filter === "visits" ? "vizite" : w ? tell(w) : "clienți") : x.t ? x.w : c.town;
    return `<div class="ch${w ? "" : " calm"}${open ? " sel" : ""}${sub ? "" : " one"}"><i>${head}</i><span><b>${esc(title)}${n > 1 && g.wide && !near ? "<em> și în jur</em>" : ""}</b>${sub ? `<small>${sub}</small>` : ""}</span></div>`;
  }
  /** Each label finds the free place nearest its point: never over another label or point, never off the map, never closer to someone else's point. */
  function settle(items) {
    const box = map.getPixelBounds(), q = pad(), W = { x0: box.min.x + q.l + 8, y0: box.min.y + q.t + 8, x1: box.max.x - q.r - 8, y1: box.max.y - q.b - (small.matches ? 8 : 26) };
    const both = (a, b, m = 0) => Math.max(0, Math.min(a.x1, b.x1) - Math.max(a.x0, b.x0) + m) * Math.max(0, Math.min(a.y1, b.y1) - Math.max(a.y0, b.y0) + m), away = (r, p) => Math.hypot(Math.max(r.x0 - p.x, 0, p.x - r.x1), Math.max(r.y0 - p.y, 0, p.y - r.y1));
    const fixed = []; const cover = (s) => { const n = $(s); if (!n || n.hidden || small.matches) return; const t = n.getBoundingClientRect(), m = el.getBoundingClientRect(), k = el.clientWidth / m.width; fixed.push({ x0: box.min.x + (t.left - m.left) * k, y0: box.min.y + (t.top - m.top) * k, x1: box.min.x + (t.right - m.left) * k, y1: box.min.y + (t.bottom - m.top) * k }); }; cover(".d4-f"); cover(".d4-tools");
    const spots = items.map(({ w, h, p }) => [13, 24, 38, 56].flatMap((d) => [...[-0.5, -0.85, -0.15, -1.25, 0.25].flatMap((y) => [[d, h * y], [-d - w, h * y]]), ...[-0.5, -0.15, -0.85].flatMap((x) => [[w * x, -d - h], [w * x, d]])]).map(([x, y], k) => {
      const r = { x, y, p, x0: p.x + x, y0: p.y + y, x1: p.x + x + w, y1: p.y + y + h }, own = away(r, p); r.own = own;
      r.cost = (w * h - both(r, W)) * 6 + Math.max(0, own - 13) * 9 + k * 0.6 + fixed.reduce((s, f) => s + both(r, f, 8) * 6, 0) + items.reduce((s, o) => { if (o.p === p) return s; const f = away(r, o.p); return s + (f < 10 ? 900 : 0) + (f < own + 9 ? 220 : 0); }, 0); return r; }));
    const clash = (a, b) => both(a, b, 7) * 6 + (crosses(a, a.p, b) || crosses(b, b.p, a) ? 500 : 0); let best = null;
    for (let start = 0; start < Math.max(1, items.length); start++) {
      const at = spots.map((s) => s.reduce((m, r) => (r.cost < m.cost ? r : m))), order = items.map((_, i) => (i + start) % items.length);
      for (let turn = 0, moved = true; moved && turn < 9; turn++) { moved = false; for (const i of order) { let pick = null, low = Infinity; for (const r of spots[i]) { if (r.cost >= low) continue; let c = r.cost; for (let j = 0; j < at.length && c < low; j++) if (j !== i) c += clash(r, at[j]); if (c < low) { low = c; pick = r; } } if (pick !== at[i]) { at[i] = pick; moved = true; } } }
      const total = at.reduce((s, r, i) => s + r.cost + at.slice(i + 1).reduce((t, o) => t + clash(r, o), 0), 0); if (!best || total < best.total) best = { total, at };
    }
    if (!best) return; const kept = [], rank = items.map((g, i) => i).sort((a, b) => (items[b].all.some((x) => x.id === at.c) - items[a].all.some((x) => x.id === at.c)) || waits(items[b].all) - waits(items[a].all) || items[b].all.length - items[a].all.length);
    for (const i of rank) { const g = items[i], r = best.at[i]; g.x = r.x; g.y = r.y; g.free = both(r, W) > g.w * g.h - 1 && !kept.some((o) => both(r, o, 2) > 0 || crosses(r, g.p, o) || crosses(o, o.p, r)) && !fixed.some((f) => both(r, f) > 0) && !items.some((o) => o !== g && away(r, o.p) < 7); if (g.free) kept.push(Object.assign(r, { p: g.p })); }
  }
  const tie = (r, p) => ({ x: Math.min(Math.max(p.x, r.x0), r.x1), y: Math.min(Math.max(p.y, r.y0), r.y1) });
  const crosses = (r, p, box) => { const e = tie(r, p); for (let i = 0; i <= 12; i++) { const x = p.x + ((e.x - p.x) * i) / 12, y = p.y + ((e.y - p.y) * i) / 12; if (x > box.x0 - 2 && x < box.x1 + 2 && y > box.y0 - 2 && y < box.y1 + 2) return true; } return false; };
  /** A thin line from the point to its label, once the label had to step aside. */
  function stem(g) { const x = Math.min(Math.max(0, g.x), g.x + g.w), y = Math.min(Math.max(0, g.y), g.y + g.h), l = Math.hypot(x, y); return l > 15 ? `<s style="width:${l.toFixed(1)}px;transform:rotate(${Math.atan2(y, x).toFixed(3)}rad)"></s>` : ""; }
  function draw() {
    if (!map || at.view !== "harta") return; const z = map.getZoom();
    pins.clearLayers(); const gs = groups().filter((g) => !(at.c && z >= HOUSE && g.all.length === 1 && g.all[0].id === at.c && C(at.c).place.exact));
    const ruler = document.createElement("div"); ruler.className = "mk"; ruler.style.cssText = "position:absolute;visibility:hidden"; el.append(ruler);
    const seen4 = map.getPixelBounds(), q = pad(), inSight = (g) => g.p.x > seen4.min.x + q.l + 14 && g.p.x < seen4.max.x - q.r - 14 && g.p.y > seen4.min.y + q.t + 14 && g.p.y < seen4.max.y - q.b - 14;
    for (const g of gs) { ruler.innerHTML = chip(g); const c = ruler.firstElementChild; g.w = c.offsetWidth; g.h = c.offsetHeight; g.html = c; } ruler.remove(); settle(gs.filter(inSight));
    const enter = (g) => (g.all.length > 1 ? go({ town: { name: `${g.name}${g.wide && z < CITY ? " și în jur" : ""}`, ids: g.all.map((x) => x.id) }, c: null }) : go({ c: g.all[0].id }));
    for (const g of gs) {
      const h = g.html; h.style.left = `${g.x}px`; h.style.top = `${g.y}px`; const names = g.all.map((x) => C(x.id).full).join(", ");
      L.marker([g.lat, g.lon], { title: names, alt: names, zIndexOffset: g.all.some((x) => x.id === at.c) ? 900 : 0, icon: L.divIcon({ className: "mk", iconSize: [0, 0], html: `${g.free ? stem(g) : ""}<span class="dot${filter === "visits" || waits(g.all) ? "" : " calm"}${g.all.some((x) => x.id === at.c) ? " sel" : ""}"></span>${g.free ? h.outerHTML : ""}` }) }).on("click", () => enter(g)).on("keydown", ({ originalEvent: k }) => { if (k.key === "Enter" || k.key === " ") { k.preventDefault(); enter(g); back.focus(); } }).addTo(pins);
    }
    const taken = $$(".d4-canvas .ch, .d4-canvas .dot").map((x) => x.getBoundingClientRect()), m = el.getBoundingClientRect(); if (!small.matches) taken.push($(".d4-f").getBoundingClientRect());
    el.querySelectorAll(".town").forEach((t) => { t.style.visibility = ""; const a = t.getBoundingClientRect(); t.style.visibility = a.top < m.top + 4 || a.left < m.left + 4 || a.right > m.right - 4 || a.bottom > m.bottom - 4 || taken.some((r) => a.left < r.right + 3 && a.right > r.left - 3 && a.top < r.bottom + 1 && a.bottom > r.top - 1) ? "hidden" : ""; });
  }
  function drawHouse(c) {
    house.clearLayers(); if (!c?.place) return; const r = c.place.roof && window.HOUSE.roof(c.place.roof);
    if (r) { L.polygon(r.ring, { color: "#FFD54A", weight: 2, fillColor: "#fff", fillOpacity: 0.1, interactive: false }).addTo(house); r.panels.forEach((p) => L.polygon(p, { color: "#CFE3FF", weight: 0.7, opacity: 0.7, fillColor: "#1E3A5F", fillOpacity: 0.93, interactive: false }).addTo(house)); }
    else if (c.place.exact) L.marker([c.place.lat, c.place.lon], { interactive: false, icon: L.divIcon({ className: "", iconSize: [28, 36], iconAnchor: [14, 36], html: `<svg class="hs-pin" width="28" height="36" viewBox="-14 -40 28 41"><path d="M0 0C-3-9-13-15-13-26a13 13 0 0 1 26 0C13-15 3-9 0 0Z"/><circle cy="-26" r="4.6"/></svg>` }) }).addTo(house);
    else L.circle([c.place.lat, c.place.lon], { radius: c.place.from ? 420 : 130, interactive: false, className: `zone${c.place.from ? "" : " on-photo"}` }).addTo(house);
  }
  function look(bounds, max, side = 24) { const q = pad(); map[still.matches || !seen ? "fitBounds" : "flyToBounds"](bounds, { paddingTopLeft: [q.l + side, q.t + 18], paddingBottomRight: [q.r + side, q.b + 26], maxZoom: max, duration: 1.1 }); }
  function showMap() {
    filters(); if (!map) build(); map.invalidateSize({ pan: false });
    const c = at.c && C(at.c), key = JSON.stringify([at.c, at.town?.ids, at.c || at.town ? "" : filter]); drawHouse(c);
    if (key !== seen) {
      if (c?.place) { const z = c.place.exact ? 19.2 : c.place.from ? 15 : 16.8, q = pad(), p = map.project([c.place.lat, c.place.lon], z).add([(q.r - q.l) / 2, (q.b - q.t) / 2]); map[still.matches || !seen ? "setView" : "flyTo"](map.unproject(p, z), z, { duration: 1.5 }); }
      else if (at.town) look(L.latLngBounds(at.town.ids.map((id) => [C(id).place.lat, C(id).place.lon])).pad(0.12), 13, small.matches ? 34 : 130);
      else if (!c) look(L.latLngBounds(window.MD.ring), 9);
      seen = key;
    }
    layers(); draw();
  }
  function filters() {
    const visits = new Set(AGENDA.flatMap(([, i]) => i.map(([, id]) => id))).size, none = Object.keys(clients).filter((id) => !C(id).place && (filter === "all" || (filter === "wait" && left.includes(id))));
    $(".d4-f").innerHTML = `<div>${[["all", `Toți ${Object.keys(clients).length}`], ["wait", `<i></i>Te așteaptă ${left.length}`], ["visits", `Vizite ${visits}`]].map(([k, n]) => `<button type="button" data-filter="${k}" aria-pressed="${k === filter}">${n}</button>`).join("")}</div>${none.length && !at.c && !at.town ? `<p>Fără adresă: ${none.map((id) => `<button type="button" data-open="${id}">${esc(C(id).name)}</button>`).join(", ")}</p>` : ""}`;
  }

  // ---- the panel at the side: a client, or the clients of one place
  function drawCard(again) {
    list.querySelectorAll("[data-id]").forEach((x) => x.classList.toggle("sel", x.dataset.id === at.c));
    const c = at.c && C(at.c), t = at.town, on = Boolean(c || t); card.classList.toggle("open", on); root.classList.toggle("has-card", on); document.documentElement.classList.toggle("client-open", on && at.view === "lista"); if (!on) { slot.dataset.c = ""; return; }
    const from = c && t ? t.name : at.view === "harta" ? "Toată harta" : "Panou"; back.innerHTML = `${ico("chevron-left", 20)}${esc(from)}`;
    if (c) { if (again || slot.dataset.c !== c.id || slot.dataset.v !== at.view) { slot.scrollTop = 0; show(slot, c); slot.dataset.c = c.id; slot.dataset.v = at.view; } }
    else { slot.dataset.c = ""; slot.scrollTop = 0; const ids = [...t.ids].sort((a, b) => (left.includes(b) - left.includes(a)) || left.indexOf(a) - left.indexOf(b)), w = ids.filter((id) => left.includes(id)).length; slot.innerHTML = `<div class="d4-town on-deep"><h2>${esc(t.name)}</h2><p>${ids.length === 1 ? "Un client" : `${ids.length} clienți`}${w ? `, ${tell(w)}` : ""}</p></div>${ids.map((id) => `<button type="button" class="rw${left.includes(id) ? " w" : ""}" data-open="${id}">${window.HOUSE.rowTile(C(id))}<span><b>${esc(C(id).name)}</b><small>${nb(esc(C(id).why))}</small></span><time>${nb(C(id).age)}</time></button>`).join("")}`; }
    const waitsNow = c && left.includes(c.id); foot.hidden = !waitsNow; $("[data-next]").hidden = at.view === "harta" || left.length < 2;
  }

  function render(again) {
    root.dataset.view = at.view; $$("button[data-view]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.view === at.view)));
    list.hidden = at.view !== "lista"; mapBox.hidden = at.view !== "harta"; if (at.view === "lista") drawList(again === true); drawCard(again === true); if (at.view === "harta") showMap();
  }

  function leave(id, text) {
    const was = [...left], had = [...paid], r = list.querySelector(`[data-id="${id}"]`); left = left.filter((x) => x !== id); if (/înregistrați/.test(text)) paid.push(id); if (r && !at.c) r.classList.add("gone");
    setTimeout(() => { if (at.c || at.town) shut(); else render(); say(text, () => { left = was; paid = had; render(); }); }, still.matches || at.c ? 0 : 190);
  }

  root.addEventListener("click", (e) => {
    const on = (s) => e.target.closest(s); let b;
    if ((b = on("button[data-view]"))) { if (b.dataset.view !== at.view) go({ view: b.dataset.view, c: null, town: null }); return; }
    if ((b = on("[data-filter]"))) { filter = b.dataset.filter; if (at.c || at.town) { at = { ...at, c: null, town: null }; history.replaceState({ at }, "", address(at)); } return render(); }
    if (on("[data-whole]")) { if (at.c || at.town) { at = { ...at, c: null, town: null }; history.replaceState({ at }, "", address(at)); } seen = "x"; return render(); }
    if ((b = on("[data-photo]"))) { photo = !photo; b.setAttribute("aria-pressed", String(photo)); return layers(); }
    if ((b = on("[data-zoom]"))) return map.setZoom(map.getZoom() + Number(b.dataset.zoom));
    if ((b = on("[data-open]"))) { if (at.c === b.dataset.open) return; if (at.view === "lista" && at.c) { at = { ...at, c: b.dataset.open }; history.replaceState({ at }, "", address(at)); return render(); } return go({ c: b.dataset.open }); }
    if (on("[data-every]")) { every = true; return render(); }
    if (on("[data-back]")) return shut();
    if (on("[data-next]")) { at = { ...at, c: next(at.c) }; history.replaceState({ at }, "", address(at)); return render(); }
    if (on("[data-later]")) return leave(at.c, `${C(at.c).full}: pe mâine.`);
    press(e, root, { leave, reopen: () => render(true) });
  });
  addEventListener("keydown", (e) => { if (e.key === "Escape" && (at.c || at.town)) shut(); });
  let was = phone.matches; addEventListener("resize", () => { if (was !== phone.matches || (at.view === "lista" && !every && few !== room())) { was = phone.matches; seen = ""; render(); } });
  history.replaceState({ at }, "", address(at)); render();
})();
