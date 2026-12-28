// public/landing/v12/dial.js: the sun instrument of the /sun page. A day and a year of real output for 1 kWp in Chișinău: the sun on its path for today or a
// solstice or equinox, sunrise, sunset and the length of the day, what the panel makes now, so far and over the whole day, the day's curve and the twelve
// months. The sun's position is computed (sunmath.js, tested against independent formulae); the output is the baked PVGIS table inlined in the page (#sunData):
// hourly means for 2005 to 2020. An average over sixteen years: not a forecast, and not a live measurement of any installation.
import { sunPosition, sunDay, localToMs, clock, nowInChisinau, powerAt, energyKwh } from "./sunmath.js";

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const lang = document.documentElement.lang || "en";
const S = {};
$$("#sunStrings [data-s]").forEach((el) => { S[el.dataset.s] = el.textContent.trim(); });
const fill = (t, o) => String(t).replace(/\{(\w+)\}/g, (_, k) => (o[k] == null ? "" : o[k]));
const nf = (n, d = 0) => { try { return new Intl.NumberFormat(lang, { minimumFractionDigits: d, maximumFractionDigits: d }).format(n); } catch (e) { return n.toFixed(d); } };
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
let DATA = null;
try { DATA = JSON.parse($("#sunData").textContent); } catch (e) { DATA = null; }

/* ------------------------------------------------------------------ shared state: where on Earth, how much a roof makes, what day it is */
const place = { lat: DATA ? DATA.lat : 47.0105, lon: DATA ? DATA.lon : 28.8638 };
const TODAY = nowInChisinau();
const dayCache = new Map();
function dayOf(date) {
  const key = [date.y, date.m, date.d, place.lat.toFixed(3), place.lon.toFixed(3)].join("|");
  if (!dayCache.has(key)) dayCache.set(key, sunDay(date.y, date.m, date.d, place.lat, place.lon));
  return dayCache.get(key);
}
const posOf = (date, minutes) => sunPosition(localToMs(date.y, date.m, date.d, minutes), place.lat, place.lon);
const wattsAt = (date, minutes) => (DATA ? powerAt(DATA.meanW, date.y, date.m, date.d, minutes, 1) : 0);
const dayKwh = (date, upTo = 1440) => (DATA ? energyKwh(DATA.meanW, date.y, date.m, date.d, upTo, 1) : 0);
const hm = (minutes) => { const t = Math.round(minutes); return Math.floor(t / 60) + ":" + String(t % 60).padStart(2, "0"); };
// The sun's height in words. At the first and last minute of the day the sun's centre is a little under the geometric horizon (the air bends its light up),
// and the page draws it on the horizon, so there it says "on the horizon" rather than "below".
const heightWords = (elev, key) => (Math.round(elev) >= 1 ? fill(S[key], { el: Math.round(elev) }) : elev > -2 ? S.rd_edge : S.rd_below);

/* ==================================================================================== 2. the instrument */
(function dial() {
  const root = $("#dial"), svg = $("#dialSvg"), curve = $("#dialCurve"), chips = $("#dialChips"), slider = $("#dialT"), months = $("#dialMonths");
  if (!root || !svg || !DATA) return;
  const NS = "http://www.w3.org/2000/svg";
  const dates = [
    { id: "today", date: { y: TODAY.y, m: TODAY.m, d: TODAY.d }, label: S.today },
    { id: "dec", date: { y: TODAY.y, m: 12, d: 21 } }, { id: "mar", date: { y: TODAY.y, m: 3, d: 21 } },
    { id: "jun", date: { y: TODAY.y, m: 6, d: 21 } }, { id: "sep", date: { y: TODAY.y, m: 9, d: 23 } },
  ];
  dates.forEach((x) => { if (!x.label) x.label = new Date(Date.UTC(x.date.y, x.date.m - 1, x.date.d)).toLocaleDateString(lang, { day: "numeric", month: "long", timeZone: "UTC" }); });
  let cur = dates[0], minutes = clamp(TODAY.minutes, 0, 1439), fs = 13;
  const HZ = 440, CX = 500, KX = 460 / 125, KY = 5.9;
  const px = (az) => CX + (az - 180) * KX, py = (el) => HZ - el * KY;
  const el = (name, attrs, parent) => { const n = document.createElementNS(NS, name); for (const a in attrs) n.setAttribute(a, attrs[a]); if (parent) parent.appendChild(n); return n; };
  const monthName = (i) => new Date(Date.UTC(2026, i, 15)).toLocaleDateString(lang, { month: "short", timeZone: "UTC" }).replace(/\.$/, "");

  chips.innerHTML = "";
  dates.forEach((x, i) => {
    const b = document.createElement("button"); b.type = "button"; b.setAttribute("role", "radio"); b.setAttribute("aria-checked", i === 0 ? "true" : "false"); b.textContent = x.label; b.dataset.id = x.id;
    b.addEventListener("click", () => select(x)); chips.appendChild(b);
  });
  // the first letter apart from the rest: a phone shows the letter alone (app.css .mb u)
  const monthParts = (i) => { const [first, ...rest] = Array.from(monthName(i)); return first + "<u>" + rest.join("") + "</u>"; };
  months.innerHTML = Array.from({ length: 12 }, (_, i) => '<div class="mb" data-m="' + i + '"><b></b><i></i><span>' + monthParts(i) + "</span></div>").join("");

  function select(x) {
    const a = dayOf(cur.date), b = dayOf(x.date);
    const frac = a.rise != null && a.set > a.rise ? clamp((minutes - a.rise) / (a.set - a.rise), 0, 1) : 0.5;
    cur = x;
    minutes = b.rise + frac * (b.set - b.rise);
    $$("button", chips).forEach((btn) => btn.setAttribute("aria-checked", btn.dataset.id === x.id ? "true" : "false"));
    draw();
  }
  function fontSize() { const w = svg.getBoundingClientRect().width || 1000; return clamp(11 * (1000 / w), 13, 30); }

  function draw() {
    fs = fontSize();
    const date = cur.date, day = dayOf(date), rise = day.rise, set = day.set;
    if (rise == null) return;
    const m = clamp(minutes, rise, set), p = posOf(date, m);
    svg.innerHTML = "";
    const defs = el("defs", {}, svg);
    const rg = el("radialGradient", { id: "dlSun" }, defs);
    el("stop", { offset: "0", "stop-color": "#FFFDF2" }, rg); el("stop", { offset: ".55", "stop-color": "#FFE7A8" }, rg); el("stop", { offset: "1", "stop-color": "#F5A83A" }, rg);
    const glow = el("radialGradient", { id: "dlGlow" }, defs);
    el("stop", { offset: "0", "stop-color": "#FFD58A", "stop-opacity": ".55" }, glow); el("stop", { offset: "1", "stop-color": "#FFD58A", "stop-opacity": "0" }, glow);
    el("rect", { class: "dl-g", x: 0, y: HZ, width: 1000, height: 520 - HZ }, svg);
    el("line", { class: "dl-h", x1: 18, x2: 982, y1: HZ, y2: HZ }, svg);
    // the three reference arcs: midwinter, the equinox, midsummer
    for (const ref of [{ y: TODAY.y, m: 12, d: 21 }, { y: TODAY.y, m: 3, d: 21 }, { y: TODAY.y, m: 6, d: 21 }]) {
      const dd = dayOf(ref); let path = "";
      for (let t = dd.rise; t <= dd.set; t += 10) { const q = posOf(ref, t); path += (path ? "L" : "M") + px(q.azimuth).toFixed(1) + " " + py(Math.max(q.elevation, 0)).toFixed(1); }
      el("path", { class: "dl-arc", d: path }, svg);
    }
    // the selected day: its arc, and the part already travelled
    let all = "", done = "";
    for (let t = rise; t <= set; t += 4) { const q = posOf(date, t), pt = px(q.azimuth).toFixed(1) + " " + py(Math.max(q.elevation, 0)).toFixed(1); all += (all ? "L" : "M") + pt; if (t <= m) done += (done ? "L" : "M") + pt; }
    el("path", { class: "dl-sel", d: all }, svg);
    el("path", { class: "dl-done", d: done }, svg);
    // hours along the arc
    const every = fs > 18 ? 6 : 3;
    for (let h = Math.ceil(rise / 60); h * 60 <= set; h++) {
      const a = posOf(date, h * 60), b = posOf(date, h * 60 + 5);
      const cx = px(a.azimuth), cy = py(Math.max(a.elevation, 0)), dx = px(b.azimuth) - cx, dy = py(Math.max(b.elevation, 0)) - cy, len = Math.hypot(dx, dy) || 1, nx = dy / len, ny = -dx / len;
      el("line", { class: "dl-tick", x1: cx - nx * 6, y1: cy - ny * 6, x2: cx + nx * 6, y2: cy + ny * 6 }, svg);
      if (h % every === 0) { const t = el("text", { class: "dl-txt", "text-anchor": "middle", x: cx + nx * (14 + fs * 0.9), y: cy + ny * (14 + fs * 0.9) + fs * 0.35, style: "font-size:" + fs + "px" }, svg); t.textContent = String(h).padStart(2, "0"); }
    }
    // the cardinal points
    [[90, S.e], [180, S.s], [270, S.w]].forEach(([az, label]) => { const t = el("text", { class: "dl-txt b", "text-anchor": "middle", x: px(az), y: HZ + 24 + fs, style: "font-size:" + fs + "px" }, svg); t.textContent = label; });
    // the sun, with a line down to the ground
    const sx = px(p.azimuth), sy = py(Math.max(p.elevation, 0));
    el("line", { class: "dl-drop", x1: sx, y1: sy, x2: sx, y2: HZ }, svg);
    el("circle", { cx: sx, cy: sy, r: 54, fill: "url(#dlGlow)" }, svg);
    el("circle", { cx: sx, cy: sy, r: 17, fill: "url(#dlSun)" }, svg);
    if (Math.round(p.elevation) >= 1) {
      // beside the line down to the ground; when the sun is so low that the line is shorter than the label, above the sun instead
      const low = p.elevation < 9, t = el("text", { class: "dl-txt b", "text-anchor": low ? "middle" : "start", x: low ? sx : sx + 14, y: low ? sy - 30 - fs * 0.1 : (sy + HZ) / 2, style: "font-size:" + fs + "px" }, svg);
      t.textContent = Math.round(p.elevation) + "°";
    }
    el("rect", { class: "dl-hit", x: 0, y: 0, width: 1000, height: 520 }, svg);

    // the side: the clock and the day's facts
    $("#dlTime").textContent = clock(m);
    $("#dlEl").textContent = heightWords(p.elevation, "high") + ", " + fill(S.bearing, { az: Math.round(p.azimuth) });
    $("#dlRise").textContent = clock(rise); $("#dlSet").textContent = clock(set);
    $("#dlLen").textContent = hm(set - rise) + " " + S.h;
    const nowW = wattsAt(date, m) / 1000;
    $("#dlNow").innerHTML = nf(nowW, 2) + "<small>" + S.kw + "</small>";
    $("#dlSo").innerHTML = nf(dayKwh(date, m), 1) + "<small>" + S.kwh + "</small>";
    $("#dlDay").innerHTML = nf(dayKwh(date), 1) + "<small>" + S.kwh + "</small>";
    drawCurve(date, rise, set, m);
    // the year
    const vals = DATA.monthly, top = Math.max(...vals);
    $$(".mb", months).forEach((node, i) => { node.classList.toggle("on", i === date.m - 1); node.style.setProperty("--h", (vals[i] / top).toFixed(3)); $("b", node).textContent = nf(vals[i]); });
    slider.min = String(Math.round(rise)); slider.max = String(Math.round(set)); slider.value = String(Math.round(m));
    slider.style.setProperty("--p", clamp(((m - rise) / (set - rise)) * 100, 0, 100).toFixed(1) + "%");
    slider.setAttribute("aria-valuetext", clock(m) + ", " + nf(nowW, 2) + " " + S.kw);
  }

  function drawCurve(date, rise, set, m) {
    curve.innerHTML = "";
    const W = 520, H = 170, L = 34, R = 10, T = 14, B = 26, a = Math.max(0, rise - 25), b = Math.min(1440, set + 25);
    const pts = []; let peak = 0.05;
    for (let t = a; t <= b; t += 6) { const w = wattsAt(date, t) / 1000; pts.push([t, w]); peak = Math.max(peak, w); }
    const ymax = Math.ceil(peak * 5) / 5 || 0.2;
    const X = (t) => L + ((t - a) / (b - a)) * (W - L - R), Y = (w) => T + (1 - w / ymax) * (H - T - B);
    const defs = el("defs", {}, curve), lg = el("linearGradient", { id: "cvGrad", x1: 0, y1: 0, x2: 0, y2: 1 }, defs);
    el("stop", { offset: "0", "stop-color": "#F5A83A", "stop-opacity": ".55" }, lg); el("stop", { offset: "1", "stop-color": "#F5A83A", "stop-opacity": "0" }, lg);
    let line = pts.map((q, i) => (i ? "L" : "M") + X(q[0]).toFixed(1) + " " + Y(q[1]).toFixed(1)).join("");
    el("line", { class: "cv-ax", x1: L, x2: W - R, y1: H - B, y2: H - B }, curve);
    el("path", { class: "cv-a", d: line + "L" + X(b).toFixed(1) + " " + (H - B) + "L" + X(a).toFixed(1) + " " + (H - B) + "Z" }, curve);
    el("path", { class: "cv-l", d: line }, curve);
    for (let h = Math.ceil(a / 60); h * 60 <= b; h++) { if (h % 3) continue; const t = el("text", { class: "cv-t", "text-anchor": "middle", x: X(h * 60), y: H - 7 }, curve); t.textContent = String(h).padStart(2, "0"); }
    const top = el("text", { class: "cv-t", x: L - 6, y: T + 4, "text-anchor": "end" }, curve); top.textContent = nf(ymax, 1);
    const cx = X(clamp(m, a, b)), cy = Y(wattsAt(date, m) / 1000);
    el("line", { class: "cv-cur", x1: cx, x2: cx, y1: T, y2: H - B }, curve);
    el("circle", { class: "cv-dot", cx, cy, r: 5.5 }, curve);
  }

  // moving the sun in the figure, or the slider
  const toMinutes = (clientX) => {
    const r = svg.getBoundingClientRect(), x = ((clientX - r.left) / r.width) * 1000, day = dayOf(cur.date);
    let a = day.rise, b = day.set;
    for (let i = 0; i < 18; i++) { const mid = (a + b) / 2, p = posOf(cur.date, mid); if (px(p.azimuth) < x) a = mid; else b = mid; }
    return (a + b) / 2;
  };
  let drag = false;
  svg.addEventListener("pointerdown", (e) => { drag = true; try { svg.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ } minutes = toMinutes(e.clientX); draw(); });
  svg.addEventListener("pointermove", (e) => { if (drag) { minutes = toMinutes(e.clientX); draw(); } });
  const end = () => { drag = false; };
  svg.addEventListener("pointerup", end); svg.addEventListener("pointercancel", end);
  slider.addEventListener("input", () => { minutes = +slider.value; draw(); });

  draw();
  if ("ResizeObserver" in window) { let w0 = svg.getBoundingClientRect().width; new ResizeObserver(() => { const w = svg.getBoundingClientRect().width; if (Math.abs(w - w0) > 24) { w0 = w; draw(); } }).observe(svg); }
})();
