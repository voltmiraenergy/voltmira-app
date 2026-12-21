"use client";
// components/PipelineMap.jsx — the Projects page as a map (2026-12-20, the Glint review: "a pipeline map"): every
// quote and job with a pinned place, coloured AND shaped by its phase, so the installer sees where the work is and
// where it is waiting. Offers are a hollow ring, signed jobs a dot, jobs being built a diamond, running systems a
// square: blue and green are hard to tell apart for some readers, the shapes never are.
//
// The row of phase buttons above the map is its legend and its filter (each says how many). A marker shows its name
// on hover or keyboard focus and opens a card on click, tap or Enter: the stage, the value, the size and a link to
// the quote. Quiet grey base map (Esri Canvas, light or dark with the app), Leaflet loaded in the browser only, as in
// components/portfolio/AssetMap.jsx. The list view of the same page is the table view of this map.
import { useEffect, useRef, useState } from "react";
import "leaflet/dist/leaflet.css";
import { TILES, TILE_ATTRIBUTION } from "../lib/portfolioMap.js";
import { spread } from "../lib/geoPlace.js";

const PHASES = ["sell", "close", "build", "run"];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

/** Frame the shown markers in the map's current size; Moldova when there are none. */
function frame(st) {
  const { map, group, count } = st;
  if (!map) return;
  map.invalidateSize();
  if (group && count === 1) map.setView(group.getBounds().getCenter(), 13);
  else if (group && count > 1) map.fitBounds(group.getBounds(), { padding: [40, 40], maxZoom: 13 });
  else map.setView([47.2, 28.6], 7);
}

function draw(st, points, hidden, labels) {
  const { map, L } = st;
  if (!map || !L) return;
  st.group?.remove();
  const shown = spread(points.filter((p) => !hidden.includes(p.phase)));
  const group = L.featureGroup();
  for (const p of shown) {
    const phaseName = labels.phases[p.phase] || p.phase;
    const icon = L.divIcon({ className: "pm-pin-wrap", html: `<span class="pm-pin pm-${p.phase}"></span>`, iconSize: [18, 18], iconAnchor: [9, 9] });
    const m = L.marker([p.lat, p.lon], { icon, keyboard: true, title: p.title, alt: p.title, riseOnHover: true });
    m.bindTooltip(`<b>${esc(p.title)}</b><span>${esc(phaseName)}</span>`, { direction: "top", offset: [0, -10], opacity: 1, className: "pm-tip" });
    const rows = [[labels.stage, p.stage], [labels.value, p.value], [labels.system, p.kw]]
      .filter(([, v]) => v)
      .map(([k, v]) => `<tr><th scope="row">${esc(k)}</th><td>${esc(v)}</td></tr>`).join("");
    m.bindPopup(
      `<div class="pm-pop"><b>${esc(p.title)}</b>${p.sub ? `<span>${esc(p.sub)}</span>` : ""}`
      + `<i class="pm-pop-ph"><span class="pm-pin pm-${p.phase}" aria-hidden="true"></span>${esc(phaseName)}</i>`
      + (rows ? `<table>${rows}</table>` : "")
      + `<a href="${esc(p.href)}">${esc(labels.open)}</a></div>`,
      { className: "pm-pop-wrap", maxWidth: 280, offset: [0, -6] },
    );
    m.on("add", () => {
      const node = m.getElement();
      if (!node) return;
      node.setAttribute("aria-label", `${p.title}: ${phaseName}${p.stage ? ", " + p.stage : ""}`);
      node.addEventListener("focus", () => m.openTooltip());
      node.addEventListener("blur", () => m.closeTooltip());
    });
    group.addLayer(m);
  }
  group.addTo(map);
  st.group = group;
  st.count = shown.length;
  frame(st);
}

/**
 * @param {object} props
 * @param {Array<{ id: string, lat: number, lon: number, phase: string, title: string, sub?: string, stage?: string, value?: string, kw?: string, href: string }>} props.points
 * @param {Record<string, number>} props.counts  located quotes per phase
 * @param {{ phases: Record<string,string>, legend: string, aria: string, open: string, stage: string, value: string, system: string }} props.labels
 */
export default function PipelineMap({ points, counts, labels }) {
  const el = useRef(null);
  const st = useRef({ map: null, L: null, layers: [], group: null, count: 0 });
  const [hidden, setHidden] = useState([]);
  const now = useRef({ points, hidden, labels });
  const key = JSON.stringify(points.map((p) => [p.id, p.lat, p.lon, p.phase, p.stage, p.value])) + hidden.join(",");

  useEffect(() => {
    let cancelled = false;
    let observer = null;
    let sizer = null;
    const s = st.current;
    (async () => {
      const { default: L } = await import("leaflet");
      if (cancelled || !el.current) return;
      const map = L.map(el.current, { zoomControl: true, scrollWheelZoom: false, attributionControl: true, maxZoom: 17, zoomSnap: 0.25, zoomDelta: 0.5 });
      map.attributionControl.setPrefix(false);
      s.map = map; s.L = L;
      const setTiles = () => {
        const dark = document.documentElement.getAttribute("data-theme") === "dark";
        const set = dark ? TILES.dark : TILES.light;
        s.layers.forEach((l) => l.remove());
        s.layers = [
          L.tileLayer(set.base, { maxZoom: 16, maxNativeZoom: 16, attribution: TILE_ATTRIBUTION }).addTo(map),
          L.tileLayer(set.ref, { maxZoom: 16, maxNativeZoom: 16 }).addTo(map),
        ];
      };
      setTiles();
      observer = new MutationObserver(setTiles);
      observer.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
      if (typeof ResizeObserver !== "undefined") {
        let last = "";
        sizer = new ResizeObserver(([e]) => {
          const k = `${Math.round(e.contentRect.width)}x${Math.round(e.contentRect.height)}`;
          if (k === last || !e.contentRect.width) return;
          last = k;
          frame(s);
        });
        sizer.observe(el.current);
      }
      draw(s, now.current.points, now.current.hidden, now.current.labels);
    })();
    return () => {
      cancelled = true;
      observer?.disconnect();
      sizer?.disconnect();
      s.map?.remove();
      Object.assign(s, { map: null, L: null, layers: [], group: null, count: 0 });
    };
  }, []);

  // redraw only when what is drawn changes, not on every parent render
  useEffect(() => {
    now.current = { points, hidden, labels };
    draw(st.current, points, hidden, labels);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const toggle = (ph) => setHidden((h) => (h.includes(ph) ? h.filter((x) => x !== ph) : [...h, ph]));

  return (
    <div className="pm-wrap">
      <div className="pm-keys" role="group" aria-label={labels.legend}>
        {PHASES.map((ph) => (
          <button key={ph} type="button" className="pm-key" aria-pressed={!hidden.includes(ph)} onClick={() => toggle(ph)} disabled={!counts[ph]}>
            <span className={"pm-pin pm-" + ph} aria-hidden="true" />
            {labels.phases[ph]}
            <b>{counts[ph] || 0}</b>
          </button>
        ))}
      </div>
      <div ref={el} className="pm-map" role="region" aria-label={labels.aria} />
    </div>
  );
}
