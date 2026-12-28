// app/(app)/dashboard/map/mapView.js — the map under the client map's panels (ClientMap.jsx): the satellite photo, the
// country's outline and its towns from afar, the streets from close up, every client as a point with a name beside it, and
// the open client's roof. Leaflet, in the browser only and outside React: the page says what to show (`set`) and where to look
// (`look`), and hears what was pressed (`onClient`, `onGroup`).
//
// It has to be readable at a glance, so nothing on it ever covers anything else. From afar each town is one point with its
// name and how many clients it has; closer, every client has their own name. lib/labelPlaces.js gives each name the free place
// nearest its point, clear of the other names and points and of the panels over the map. When they don't all fit, the names
// lose their second line. One that still has no place is left out; its point still opens the client, and says the name on
// hover and to a screen reader.
//
// A place is never shown surer than it is: the house itself gets its roof, or a pin; an address found by a map service, a
// town or a district gets a dashed circle as large as the area is.
import { MD_OUTLINE } from "../../../../lib/data/mdOutline.js";
import { SAT_TILES } from "../../../../lib/satZoom.js";
import { placeLabels, stemOf, together } from "../../../../lib/labelPlaces.js";
import { dt } from "../../../../lib/dashText.js";

const STREETS = "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}";
const BY_TOWN = 10;      // below this zoom a town is one point
const LAND = 11;         // below it the country is outlined, and what is round it is dark
const CLOSE = 14;        // from here the towns' names are in the way, and a point that stands for an area is hollow
const STREETS_FROM = 17; // the streets have names only near a house: over a whole quarter they hide it
const HOUSE = 18.5, ROOF = 19.25;   // the photo ends at 18: a pin wants it sharp, a drawn roof wants it large
const DOT = 7, DOT_N = 13;   // the radius of a point, and of one with a number in it
const PIN = '<svg viewBox="-14 -40 28 41" width="28" height="41" aria-hidden="true"><path d="M0 0C-3-9-13-15-13-26a13 13 0 0 1 26 0C13-15 3-9 0 0Z"/><circle cy="-26" r="4.6"/></svg>';

/**
 * @param {HTMLElement} el
 * @param {object} o
 * @param {string} o.lang
 * @param {string} o.photo        the photo's credit
 * @param {[string, number, number, 0|1, number][]} o.towns  names for the map: name, lat, lon, city, importance (0 first)
 * @param {() => { l: number, r: number, t: number, b: number, above?: number, below?: number, boxes: { x0: number, y0: number, x1: number, y1: number }[] }} o.covers
 *   what stands over the map now, in its own pixels: how much of each side is covered whole, how far the bars above and below
 *   reach into the rest, and the smaller boxes
 * @param {(key: string, byKeyboard: boolean) => void} o.onClient
 * @param {(g: { keys: string[], name: string }, byKeyboard: boolean) => void} o.onGroup
 * @param {(whole: boolean) => void} o.onView  whether the whole country is in view
 * @param {() => boolean} o.gone  the page was left while the map was loading
 */
export async function openMap(el, { lang, photo, towns, covers, onClient, onGroup, onView, gone }) {
  const { default: L } = await import("leaflet");
  if (gone()) return null;
  const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const map = L.map(el, {
    zoomControl: false, minZoom: 5.5, maxZoom: 20, zoomSnap: 0.25, zoomDelta: 1, wheelPxPerZoomLevel: 90,
    zoomAnimation: !still, fadeAnimation: !still, markerZoomAnimation: !still, maxBounds: [[32, 0], [60, 58]], maxBoundsViscosity: 0.6,
  });
  map.attributionControl.setPrefix(false).setPosition("bottomleft");
  // a flight passes a dozen zoom levels: by default each one is fetched whole, 700 pictures to open one client. Two or three
  // on the way are enough to follow it
  const few = { updateWhenZooming: false, updateWhenIdle: false, updateInterval: 500, maxZoom: 20 };
  const sat = L.tileLayer(SAT_TILES + "?blankTile=false", { ...few, maxNativeZoom: 18, className: "cm-sat", attribution: photo }).addTo(map);
  L.tileLayer(STREETS, { ...few, minZoom: STREETS_FROM, maxNativeZoom: 19, className: "cm-streets" }).addTo(map);
  const land = L.layerGroup([
    L.polygon([[[75, -40], [75, 100], [15, 100], [15, -40]], MD_OUTLINE], { stroke: false, fillColor: "#06100B", fillOpacity: 0.78, interactive: false }),
    L.polygon(MD_OUTLINE, { color: "#fff", weight: 1.4, opacity: 0.75, fill: false, interactive: false }),
  ]);
  const names = L.layerGroup().addTo(map), house = L.layerGroup().addTo(map), points = L.layerGroup().addTo(map);

  let items = [], places = {}, view = "all", open = null;   // what the page asked for
  let aim = null, moved = false, ours = false;              // where it asked to look, and whether somebody has moved the map since
  let frame = 0, dead = false;
  let flying = false, landing = 0;                          // while the map moves by itself nothing is placed on it

  /* ---------------------------------------------------------------- names and their sizes */
  const node = (cls, html) => { const n = document.createElement("div"); n.className = cls; n.innerHTML = html; return n; };
  const ruler = el.appendChild(node("cm-ruler", ""));
  ruler.setAttribute("aria-hidden", "true");
  const sizes = new Map();
  const sizeKey = (x) => `${x.cls}\n${x.name}\n${x.small || ""}`;
  const fill = (n, x) => { n.querySelector("b").textContent = x.name; const s = n.querySelector("small"); s.textContent = x.small || ""; s.hidden = !x.small; };
  /** The size of every name about to be placed, measured together: one layout for all of them. */
  function measure(list) {
    const fresh = new Map(list.map((x) => [sizeKey(x), x]).filter(([k]) => !sizes.has(k)));
    const nodes = [...fresh].map(([k, x]) => { const n = node(x.cls, "<b></b><small></small>"); fill(n, x); ruler.append(n); return [k, n]; });
    for (const [k, n] of nodes) sizes.set(k, { w: Math.ceil(n.offsetWidth), h: Math.ceil(n.offsetHeight) });
    ruler.replaceChildren();
  }
  document.fonts?.ready.then(() => { if (!dead) { sizes.clear(); draw(); } });

  /* ---------------------------------------------------------------- who stands where, at this zoom */
  const count = (all) => {
    if (view === "visits") return dt("mp_n_v", lang, { n: all.reduce((n, c) => n + c.hours.length, 0) });
    const w = view === "all" ? all.filter((c) => c.waits).length : 0;
    return [dt("mp_n", lang, { n: all.length }), w && dt("mp_n_w", lang, { n: w })].filter(Boolean).join(", ");
  };
  /** What several towns in one point are called: the main town of the district most of the clients there are in. */
  const hub = (near) => {
    const n = new Map();
    for (const g of near) if (g.place) n.set(g.place.hub, (n.get(g.place.hub) || 0) + g.all.length);
    return [...n].sort((a, b) => b[1] - a[1])[0]?.[0];
  };
  function groups(z) {
    const px = (at) => map.project(at, z);
    // whoever is open speaks for the clients on the same spot
    const inOrder = open ? [...items].sort((a, b) => (b.key === open.key) - (a.key === open.key)) : items;
    if (z >= BY_TOWN) return together(inOrder, (c) => px(c.at), 17).map((all) => ({ all, at: all[0].at, name: all.length > 1 ? dt("mp_more", lang, { name: all[0].name, n: all.length - 1 }) : all[0].name, small: all.length === 1 && view === "visits" ? all[0].hours[0] : "" }));
    const by = new Map();
    for (const c of items) { const k = c.spot || c.key; if (!by.has(k)) by.set(k, { spot: c.spot, all: [] }); by.get(k).all.push(c); }
    const each = [...by.values()].map((g) => ({ ...g, place: g.spot ? places[g.spot] : null, at: g.spot && g.all.length > 1 ? places[g.spot].at : g.all[0].at }))
      .sort((a, b) => (a.place?.rank ?? 999) - (b.place?.rank ?? 999));
    return together(each, (g) => px(g.at), 42).map((near) => {
      const all = near.flatMap((g) => g.all), town = near.length > 1 ? hub(near) : near[0].place?.name;
      if (all.length === 1) return { all, at: near[0].at, name: all[0].name, small: view === "visits" ? all[0].hours[0] : all[0].town, spots: [near[0].spot] };
      return { all, at: near[0].at, name: !town ? dt("mp_more", lang, { name: all[0].name, n: all.length - 1 }) : near.length > 1 ? dt("mp_around", lang, { town }) : town, small: count(all), spots: near.map((g) => g.spot), town };
    });
  }

  /* ---------------------------------------------------------------- the points and their names */
  const marks = new Map();
  function mark(g) {
    const id = g.all.map((c) => c.key).sort().join(" ");
    let k = marks.get(id);
    if (!k) {
      const box = node("cm-mk", '<i class="cm-stem"></i><span class="cm-dot"></span><span class="cm-lab"><b></b><small></small></span>');
      k = { m: L.marker(g.at, { icon: L.divIcon({ className: "cm-ic", html: box, iconSize: [0, 0] }), keyboard: true, riseOnHover: true }), box, dot: box.querySelector(".cm-dot"), lab: box.querySelector(".cm-lab"), stem: box.querySelector(".cm-stem"), was: null };
      const press = (byKeyboard) => { const { all, name } = k.g; if (all.length > 1) onGroup({ keys: all.map((c) => c.key), name }, byKeyboard); else onClient(all[0].key, byKeyboard); };
      k.m.on("click", () => press(false)).addTo(points);
      k.m.getElement().addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); press(true); } });
      marks.set(id, k);
    }
    k.g = g;
    return k;
  }
  const town = new Map();   // the towns' names standing on the map
  const free = (a, taken) => !taken.some((r) => a.x0 < r.x1 + 3 && a.x1 > r.x0 - 3 && a.y0 < r.y1 + 1 && a.y1 > r.y0 - 1);

  function draw() {
    if (dead || flying || !map._loaded) return;
    const z = map.getZoom(), size = map.getSize(), cover = covers(), at = (p) => map.latLngToContainerPoint(p);
    if ((z < LAND) !== map.hasLayer(land)) { if (z < LAND) land.addTo(map); else land.remove(); }
    const box = { x0: cover.l + 6, y0: cover.t + 6, x1: size.x - cover.r - 6, y1: size.y - cover.b - 6 };

    // the open client first, then those who wait; a point drawn as the house itself needs no second one
    const all = groups(z).map((g) => ({ ...g, on: !!open && g.all.some((c) => c.key === open.key), waits: g.all.some((c) => c.waits), p: at(g.at) }))
      .filter((g) => !(g.on && g.all.length === 1 && shown(z)))
      .sort((a, b) => b.on - a.on || b.waits - a.waits || b.all.length - a.all.length);
    const seen = new Set();
    for (const g of all) {
      const many = g.all.length > 1, one = g.all[0], k = mark(g);
      g.k = k; g.r = many ? DOT_N : DOT; g.cls = "cm-lab" + (g.on ? " on" : g.waits ? " w" : "");
      seen.add(k);
      k.m.setLatLng(g.at).setZIndexOffset(g.on ? 3000 : g.waits ? 1000 : 0);
      // from close up a point that only stands for an area is hollow
      k.box.className = "cm-mk" + (g.on ? " on" : g.waits ? " w" : "") + (many ? " many" : "") + (z >= CLOSE && one.how !== "pin" ? " area" : "");
      k.dot.textContent = many ? g.all.length : "";
      k.lab.className = g.cls;
      fill(k.lab, g);
      const said = many ? [g.name, g.small].filter(Boolean).join(", ") : [one.full, view === "visits" ? one.hours.join(", ") : one.line].filter(Boolean).join(". ");
      k.m.getElement().setAttribute("aria-label", said);
      k.title = said;
    }
    for (const [id, k] of marks) if (!seen.has(k)) { k.m.remove(); marks.delete(id); }

    const near = all.filter((g) => g.p.x > box.x0 - 20 && g.p.x < box.x1 + 20 && g.p.y > box.y0 - 20 && g.p.y < box.y1 + 20);
    const lay = (list) => {
      measure(list);
      const asked = list.map((g) => ({ x: g.p.x, y: g.p.y, r: g.r, was: g.k.was, ...sizes.get(sizeKey(g)) }));
      return { list, asked, spots: placeLabels(asked, box, cover.boxes, { max: size.x < 620 ? 24 : 48 }) };
    };
    let { asked, spots } = lay(near);
    if (spots.includes(null) && near.some((g) => g.small)) {
      // how many clients there are stands in the point already; the hour of a visit is nowhere else
      const short = lay(near.map((g) => (g.all.length > 1 || view !== "visits" ? { ...g, small: "" } : g)));
      if (short.spots.filter(Boolean).length > spots.filter(Boolean).length) {
        ({ asked, spots } = short);
        for (const g of short.list) fill(g.k.lab, g);
      }
    }
    const taken = [...cover.boxes];
    for (const g of all) {
      const i = near.indexOf(g), s = i < 0 ? null : spots[i], { k } = g;
      k.was = s;
      k.lab.hidden = !s;
      const stem = s && stemOf(s, asked[i]);
      k.stem.hidden = !stem;
      if (s) k.lab.style.transform = `translate(${Math.round(s.dx)}px, ${Math.round(s.dy)}px)`;
      if (stem) { k.stem.style.width = `${stem.l.toFixed(1)}px`; k.stem.style.transform = `rotate(${stem.a.toFixed(4)}rad)`; }
      // the name on hover only where it cannot be read on the map
      k.m.getElement()[s ? "removeAttribute" : "setAttribute"]("title", k.title);
      taken.push({ x0: g.p.x - g.r - 2, y0: g.p.y - g.r - 2, x1: g.p.x + g.r + 2, y1: g.p.y + g.r + 2 });
      if (s) taken.push({ x0: g.p.x + s.dx, y0: g.p.y + s.dy, x1: g.p.x + s.dx + asked[i].w, y1: g.p.y + s.dy + asked[i].h });
    }

    // the towns' names, where there is room left: a town that has a point says its name there
    const said = new Set(all.flatMap((g) => [g.town, ...(g.spots || []).map((k) => places[k]?.name)]).filter(Boolean));
    const want = z >= CLOSE ? [] : towns.filter(([name, , , , rank]) => !said.has(name) && (rank < 2 || z >= 8.5)).map(([name, lat, lon, big]) => ({ name, at: [lat, lon], cls: "cm-tw" + (big ? " big" : "") }))
      .map((x) => ({ ...x, p: at(x.at) })).filter((x) => x.p.x > box.x0 && x.p.x < box.x1 && x.p.y > box.y0 && x.p.y < box.y1);
    measure(want);
    const kept = new Set();
    for (const x of want) {
      const { w, h } = sizes.get(sizeKey(x));
      const spot = [0, h + 3, -h - 3].map((dy) => ({ dy, x0: x.p.x - w / 2, x1: x.p.x + w / 2, y0: x.p.y - h / 2 + dy, y1: x.p.y + h / 2 + dy }))
        .find((a) => a.x0 > box.x0 && a.x1 < box.x1 && a.y0 > box.y0 && a.y1 < box.y1 && free(a, taken));
      if (!spot) continue;
      taken.push(spot);
      kept.add(x.name);
      let n = town.get(x.name);
      if (!n) {
        const box2 = node(x.cls, "<b></b><small hidden></small>");
        box2.firstChild.textContent = x.name;
        town.set(x.name, (n = { m: L.marker(x.at, { icon: L.divIcon({ className: "cm-ic", html: box2, iconSize: [0, 0] }), interactive: false, keyboard: false, zIndexOffset: -4000 }).addTo(names), box: box2 }));
      }
      n.box.style.transform = `translate(${Math.round(-w / 2)}px, ${Math.round(spot.dy - h / 2)}px)`;
    }
    for (const [name, n] of town) if (!kept.has(name)) { n.m.remove(); town.delete(name); }
    el.classList.remove("moving");
  }
  const later = () => { if (!frame) frame = requestAnimationFrame(() => { frame = 0; draw(); }); };

  /* ---------------------------------------------------------------- the open client's own place */
  const roofs = new Map();
  /** The roof the installer drew, asked for once per version of the offer; null when there is none to draw. */
  const roofOf = (c) => {
    const k = c.key + c.drawn;
    if (!roofs.has(k)) roofs.set(k, fetch(`/api/client-map?roof=${encodeURIComponent(c.id)}`).then((r) => (r.ok ? r.json() : null)).then((x) => x?.roof || null).catch(() => { roofs.delete(k); return null; }));
    return roofs.get(k);
  };
  /** Whether the open client's place is drawn as what it is (a roof, a pin, a circle) and is large enough to be seen. */
  const shown = (z) => !!open?.at && (open.how === "pin" ? z >= 16 : (2 * open.r) / metres(open.at[0], z) > 44);
  const metres = (lat, z) => (156543.034 * Math.cos((lat * Math.PI) / 180)) / 2 ** z;
  const level = (z) => { if (sat.options.maxNativeZoom !== z) { sat.options.maxNativeZoom = z; sat.redraw(); } };

  let drawn = "";
  async function mine() {
    const c = open, k = c?.at ? [c.key, c.at, c.how, c.r, c.drawn].join("|") : "";
    if (k === drawn) return;
    drawn = k;
    house.clearLayers();
    if (!c?.at) return level(18);
    if (c.how !== "pin") {
      level(18);
      L.circle(c.at, { radius: c.r, color: "#fff", weight: 1.75, dashArray: "5 6", fillColor: "#fff", fillOpacity: 0.07, interactive: false }).addTo(house);
      return;
    }
    const pin = L.marker(c.at, { interactive: false, keyboard: false, zIndexOffset: 2000, icon: L.divIcon({ className: "cm-pin", iconSize: [28, 41], iconAnchor: [14, 40], html: PIN }) }).addTo(house);
    const roof = c.drawn ? await roofOf(c) : null;
    if (dead || k !== drawn) return;
    level(roof?.z || 18);
    if (!roof?.sides?.length) return;
    pin.remove();
    for (const side of roof.sides) L.polygon(side, { color: "#FFD54A", weight: 2, fillColor: "#fff", fillOpacity: 0.1, interactive: false }).addTo(house);
    for (const p of roof.panels) L.polygon(p, { color: "#CFE3FF", weight: 0.7, opacity: 0.7, fillColor: "#1E3A5F", fillOpacity: 0.93, interactive: false }).addTo(house);
  }

  /* ---------------------------------------------------------------- where to look */
  /** The part of the map nothing stands over: what is looked at belongs between the bars, names may stand beside them. */
  const clear = () => { const c = covers(); return { l: c.l, r: c.r, t: c.t + (c.above || 0), b: c.b + (c.below || 0) }; };
  function go(center, z, seconds) {
    ours = true;
    if (still || !seconds) { map.setView(center, z, { animate: false }); return; }
    map.flyTo(center, z, { duration: seconds });
    takeOff();
    // a press on the map stops a flight without a word: whatever is in view by then is where it ends
    landing = setTimeout(() => { if (flying) { ours = false; landed(); if (!moved) { moved = true; onView(false); } } }, seconds * 1000 + 500);
  }
  /** Bounds in the part of the map nothing stands over. */
  function fit(bounds, { most, seconds, margin = 22 }) {
    const c = clear(), size = map.getSize();
    const l = c.l + margin, r = c.r + margin, t = c.t + margin, b = c.b + margin;
    // a window too small for its margins still shows something
    const room = L.point(Math.min(l + r, size.x - 80), Math.min(t + b, size.y - 80));
    const z = Math.min(most, map.getBoundsZoom(bounds, false, room));
    const mid = map.project(bounds.getSouthWest(), z).add(map.project(bounds.getNorthEast(), z)).divideBy(2);
    go(map.unproject(mid.add([(r - l) / 2, (b - t) / 2]), z), z, seconds);
  }
  const country = L.latLngBounds(MD_OUTLINE);
  /**
   * @param {{ type: "whole" }|{ type: "area", keys: string[] }|{ type: "client" }} to
   * @param {boolean} [now]  without a flight
   */
  function look(to, now = false) {
    // a client without a place: the map has nowhere to go, but the whole country moves out from under the card
    if (to.type === "client" && !open?.at) { if (aim?.type === "whole" && !moved) wholeCountry(now); return; }
    aim = to;
    moved = false;
    onView(to.type === "whole");
    if (to.type === "client" && open?.at) {
      const c = clear(), size = map.getSize(), tall = Math.max(160, size.y - c.t - c.b), wide = Math.max(160, size.x - c.l - c.r);
      // the house from right above; an area with some of what is round it
      const z = open.how === "pin" ? (open.drawn ? ROOF : HOUSE) : Math.min(16.75, Math.max(8, Math.log2((156543.034 * Math.cos((open.at[0] * Math.PI) / 180) * 0.44 * Math.min(tall, wide)) / (2 * open.r))));
      go(map.unproject(map.project(open.at, z).add([(c.r - c.l) / 2, (c.b - c.t) / 2]), z), z, now ? 0 : 1.5);
      return;
    }
    if (to.type === "area") {
      const keys = new Set(to.keys), them = items.filter((c) => keys.has(c.key));
      if (them.length) {
        const b = L.latLngBounds(them.map((c) => c.at));
        // people whose house is known stay in their street, those known by their town need all of it
        for (const c of them) if (c.r) b.extend(L.latLng(c.at).toBounds(Math.min(2 * c.r, 6000)));
        fit(b, { most: 16, seconds: now ? 0 : 1.1, margin: 56 });
        return;
      }
    }
    wholeCountry(now);
  }
  function wholeCountry(now) {
    const b = L.latLngBounds(country.getSouthWest(), country.getNorthEast());
    for (const c of items) b.extend(c.at);
    fit(b, { most: 9, seconds: now ? 0 : 1.1 });
  }

  /* ---------------------------------------------------------------- what the page and the hand do */
  function takeOff() { clearTimeout(landing); flying = true; el.classList.add("moving"); }
  function landed() { clearTimeout(landing); flying = false; later(); }
  map.on("zoomstart", takeOff);
  map.on("dragstart", () => { ours = false; });
  // every change of view ends in one moveend, a zoom's too
  map.on("moveend", () => {
    if (ours) ours = false; else if (aim && !moved) { moved = true; onView(false); }
    landed();
  });
  let last = "";
  const resized = new ResizeObserver(([e]) => {
    const k = `${Math.round(e.contentRect.width)}x${Math.round(e.contentRect.height)}`;
    if (k === last || !e.contentRect.width) return;
    const first = !last;
    last = k;
    if (first) return;
    // it says it has moved, there and then: that was the window, not a hand
    ours = true;
    map.invalidateSize({ pan: false, animate: false });
    ours = false;
    if (aim && !moved) look(aim, true); else later();
  });
  map.setView([47.1, 28.5], 7.5, { animate: false });
  resized.observe(el);

  return {
    /** @param {{ items: object[], places: object, view: "all"|"wait"|"visits", open: object|null }} x */
    set(x) { ({ items, places, view, open } = x); mine(); later(); },
    look,
    zoom(by) { map.setZoomAround(map.containerPointToLatLng(middle()), Math.min(20, Math.max(5.5, Math.round(map.getZoom() + by)))); },
    /** The panels have changed size. */
    refit() { if (aim && !moved) look(aim, true); else later(); },
    destroy() { dead = true; clearTimeout(landing); cancelAnimationFrame(frame); resized.disconnect(); map.remove(); ruler.remove(); },
  };

  /** The middle of what can be seen, so zooming stays on it. */
  function middle() {
    const c = covers(), size = map.getSize();
    return L.point((c.l + size.x - c.r) / 2, (c.t + size.y - c.b) / 2);
  }
}
