// Concept D, "Două uși": the live parts of the page. Everything here is an extra: without it the page reads complete.
//   1. the roof: Esri World Imagery tiles at zoom 19 (zoom 20 does not exist there) and the 15 panels drawn in roof coordinates,
//      the same mosaic and geometry as concept A (one pixel is about 0.20 m, so a 1.7 x 1.13 m panel is 8.4 x 5.6 px);
//   2. the sun over Chișinău right now, from the site's own sun maths (public/landing/v11/sunmath.js): the line on the seam,
//      the strength of the light in the seam, and today's path in the "Soarele" tile;
//   3. the address goes to Discover the way the homepage hands it over (address, and the picked point, in the #fragment);
//   4. a little light under the pointer, the header's key action after the doors, the phone menu, and the reveals as you scroll.
import { sunPosition, sunDay, nowInChisinau, clock } from "/landing/v11/sunmath.js";

const LAT = 47.0105, LON = 28.8638;                 // Chișinău
const $ = (s, r = document) => r.querySelector(s);
const mm = (q) => !!(window.matchMedia && window.matchMedia(q).matches);
const calm = mm("(prefers-reduced-motion: reduce)");

/* ---------- 1. the roof ---------- */
(function roof() {
  const g = $("#tiles"), pv = $("#pv");
  if (!g || !pv) return;
  const x0 = 304029, y0 = 184336;
  let html = "";
  for (let y = y0; y < y0 + 3; y++) for (let x = x0; x < x0 + 5; x++)
    html += `<img alt="" decoding="async" src="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/19/${y}/${x}">`;
  g.innerHTML = html;
  const W = 8.4, H = 5.6, gap = 0.45, cols = 3, rows = 5, s0 = 31, t0 = 20;
  let out = "", k = 0;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const s = s0 + c * (W + gap), t = t0 + r * (H + gap), mid = (s + W / 2).toFixed(2);
    out += `<rect x="${s.toFixed(2)}" y="${t.toFixed(2)}" width="${W}" height="${H}" rx=".35" style="animation-delay:${(1.25 + k++ * 0.07).toFixed(2)}s"/>`
      + `<line x1="${mid}" y1="${t.toFixed(2)}" x2="${mid}" y2="${(t + H).toFixed(2)}"/>`;
  }
  pv.innerHTML = out;
})();

/* ---------- 2. the sun now ---------- */
function nextDay(y, m, d) {
  const t = new Date(Date.UTC(y, m - 1, d + 1));
  return [t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()];
}
/** One line of text with the figure set apart: [before, figure, after]. */
function fill(el, parts) {
  if (!el) return;
  el.textContent = parts[0];
  const b = document.createElement("b");
  b.textContent = parts[1];
  el.append(b);
  if (parts[2]) el.append(parts[2]);
}
function sunNow() {
  const t = nowInChisinau();
  const p = sunPosition(Date.now(), LAT, LON);
  const day = sunDay(t.y, t.m, t.d, LAT, LON);
  let long, short;
  if (day.rise != null && t.minutes < day.rise) {
    long = ["Acum în Chișinău e noapte. Soarele răsare la ", clock(day.rise), "."];
    short = ["Chișinău: răsare la ", clock(day.rise), ""];
  } else if (day.set != null && t.minutes >= day.set) {
    const tm = sunDay(...nextDay(t.y, t.m, t.d), LAT, LON);
    long = ["Soarele a apus în Chișinău. Mâine răsare la ", clock(tm.rise), "."];
    short = ["Chișinău: răsare mâine la ", clock(tm.rise), ""];
  } else {
    const deg = Math.max(0, Math.round(p.elevation)) + "°";
    long = ["Acum în Chișinău, soarele e la ", deg, " deasupra orizontului."];
    short = ["Chișinău acum: soarele la ", deg, ""];
  }
  const a = $("#sunNow");
  if (a) {
    fill(a.querySelector(".s-long"), long);
    fill(a.querySelector(".s-short"), short);
    a.setAttribute("aria-label", long.join("") + " Deschide pagina Soarele.");
  }
  // the light in the seam: faint at night, full with a high sun (December's noon here is about 20 degrees, June's about 66)
  const k = Math.max(0, Math.min(1, (p.elevation + 6) / 36));
  document.documentElement.style.setProperty("--sunk", (0.3 + 0.7 * k).toFixed(3));
  dial(t, p, day);
}

/* today's path over Chișinău (and the longest day's, faint), with the sun where it is now */
const ax = (az) => 200 + (az - 180) * (103 / 90);   // east 97, south 200, west 303
const ay = (el) => 146 - el * 1.9;                  // the horizon at 146
function path(y, m, d) {
  const day = sunDay(y, m, d, LAT, LON);
  if (day.rise == null || day.set == null) return "";
  const from = Date.UTC(y, m - 1, d) - day.offset * 3600000;
  let s = "";
  for (let min = day.rise; min <= day.set; min += 6) {
    const q = sunPosition(from + min * 60000, LAT, LON);
    s += (s ? "L" : "M") + ax(q.azimuth).toFixed(1) + " " + ay(Math.max(-1, q.elevation)).toFixed(1);
  }
  const q = sunPosition(from + day.set * 60000, LAT, LON);
  return s + "L" + ax(q.azimuth).toFixed(1) + " " + ay(Math.max(-1, q.elevation)).toFixed(1);
}
function dial(t, p, day) {
  const svg = $("#dial");
  if (!svg) return;
  svg.querySelector(".d-today").setAttribute("d", path(t.y, t.m, t.d));
  svg.querySelector(".d-jun").setAttribute("d", path(t.y, 6, 21));
  // each path named at its highest point; near midsummer the two are one, so only "azi" stays
  const jun = sunDay(t.y, 6, 21, LAT, LON);
  const lt = svg.querySelector(".d-name-today"), lj = svg.querySelector(".d-name-jun");
  if (lt && day.maxEl != null) { lt.setAttribute("y", (ay(day.maxEl) - 9).toFixed(1)); lt.style.display = ""; }
  if (lj && jun.maxEl != null) {
    lj.setAttribute("y", (ay(jun.maxEl) - 9).toFixed(1));
    lj.style.display = day.maxEl != null && Math.abs(jun.maxEl - day.maxEl) < 9 ? "none" : "";
  }
  const up = p.elevation > -0.5;
  ["d-sun", "d-glow"].forEach((c) => {
    const el = svg.querySelector("." + c);
    el.style.display = up ? "" : "none";
    if (up) { el.setAttribute("cx", ax(p.azimuth).toFixed(1)); el.setAttribute("cy", ay(p.elevation).toFixed(1)); }
  });
  const cap = $("#dialCap");
  if (cap && day.rise != null && day.set != null) {
    cap.textContent = "";
    const parts = [["Azi la Chișinău: răsărit ", clock(day.rise)], [", apus ", clock(day.set)]];
    parts.forEach(([w, v]) => { cap.append(w); const b = document.createElement("b"); b.textContent = v; cap.append(b); });
    cap.append(up ? "." : ". Acum soarele e sub orizont.");
  }
}
sunNow();
setInterval(sunNow, 60000);

/* ---------- 3. the address, handed to Discover ---------- */
(function address() {
  const form = $("#roofForm"), inp = $("#roofAddr");
  if (!form || !inp) return;
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const text = inp.value.trim();
    if (!text) { inp.setAttribute("aria-invalid", "true"); inp.focus(); return; }
    inp.removeAttribute("aria-invalid");
    const place = window.VMAddr && window.VMAddr.place ? window.VMAddr.place(inp) : null;
    let frag = "addr=" + encodeURIComponent(text);
    if (place) {
      frag += "&lat=" + encodeURIComponent(place.lat) + "&lon=" + encodeURIComponent(place.lon);
      if (place.cc === "MD" || place.cc === "RO") frag += "&c=" + place.cc;
    }
    location.assign(form.getAttribute("action") + "#" + frag);
  });
  inp.addEventListener("input", () => inp.removeAttribute("aria-invalid"));
})();

/* ---------- 4a. a little light under the pointer ---------- */
if (mm("(hover: hover) and (pointer: fine)") && !calm) {
  document.querySelectorAll(".door, .tile, .end-door").forEach((el) => {
    let raf = 0, ev = null;
    el.addEventListener("pointermove", (e) => {
      ev = e;
      if (raf) return;
      raf = requestAnimationFrame(() => {
        raf = 0;
        const r = el.getBoundingClientRect();
        el.style.setProperty("--mx", (ev.clientX - r.left).toFixed(0) + "px");
        el.style.setProperty("--my", (ev.clientY - r.top).toFixed(0) + "px");
      });
    }, { passive: true });
  });
}

/* ---------- 4b. the header: the key action once the doors are behind you; the phone menu ---------- */
(function header() {
  const nav = $("#nav"), mark = $(".door-home .door-text");
  if (nav && mark && "IntersectionObserver" in window) {
    new IntersectionObserver(([e]) => nav.classList.toggle("past", !e.isIntersecting && e.boundingClientRect.top < 0)).observe(mark);
  }
  const burger = $("#burger"), menu = $("#menu");
  if (!burger || !menu) return;
  const set = (open) => {
    burger.setAttribute("aria-expanded", String(open));
    burger.setAttribute("aria-label", open ? "Închide meniul" : "Meniu");
    menu.hidden = !open;
    document.documentElement.classList.toggle("menu-open", open);
    if (open) { const a = menu.querySelector("a"); if (a) a.focus({ preventScroll: true }); }
  };
  burger.addEventListener("click", () => set(menu.hidden));
  menu.addEventListener("click", (e) => { if (e.target.closest("a")) set(false); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !menu.hidden) { set(false); burger.focus(); } });
  window.addEventListener("resize", () => { if (!menu.hidden && innerWidth > 1060) set(false); });
})();

/* ---------- 4c. reveals: only what starts below the first screen waits, so a first look is never empty ---------- */
(function reveal() {
  if (calm || !("IntersectionObserver" in window)) return;
  const io = new IntersectionObserver((es) => es.forEach((e) => {
    if (!e.isIntersecting) return;
    e.target.classList.add("rv-in");
    e.target.classList.remove("rv-pre");
    io.unobserve(e.target);
  }), { rootMargin: "0px 0px -10% 0px" });
  const fold = innerHeight * 0.95;
  document.querySelectorAll("[data-rv]").forEach((el) => {
    if (el.getBoundingClientRect().top > fold) { el.classList.add("rv-pre"); io.observe(el); }
  });
})();
