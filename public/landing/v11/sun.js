// public/landing/v11/sun.js: the sun on the homepage (design v11). Four things, all from real astronomy and real data:
//   1. the hero stage: the real sun on its real path over a real Moldovan dawn photograph, set behind the photograph's own treeline, draggable;
//   2. the instrument: a day and a year of PVGIS output for 1 kWp, for today or the solstices and equinoxes, moved by a slider or by the sun itself;
//   3. the Europe bars and the market figures, formatted in the page's language and brought in as they are scrolled to;
//   4. the X-ray: the notes of the offer check light up the lines of the example offer they are about.
// The sun's position is computed (sunmath.js, tested against independent formulae); the output is the baked PVGIS table inlined in the page (#sunData).
// When the visitor runs an estimate, the page announces it ("vm:estimate") and this file switches to their roof's own latitude, longitude and monthly output.
import { sunPosition, sunDay, localToMs, clock, nowInChisinau, powerAt, energyKwh } from "./sunmath.js";

const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const lang = document.documentElement.lang || "en";
const reduce = !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
const S = {};
$$("#sunStrings [data-s]").forEach((el) => { S[el.dataset.s] = el.textContent.trim(); });
const fill = (t, o) => String(t).replace(/\{(\w+)\}/g, (_, k) => (o[k] == null ? "" : o[k]));
const nf = (n, d = 0) => { try { return new Intl.NumberFormat(lang, { minimumFractionDigits: d, maximumFractionDigits: d }).format(n); } catch (e) { return n.toFixed(d); } };
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const ease = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 4);
let DATA = null;
try { DATA = JSON.parse($("#sunData").textContent); } catch (e) { DATA = null; }

/* ------------------------------------------------------------------ shared state: where on Earth, how much a roof makes, what day it is */
const place = { lat: DATA ? DATA.lat : 47.0105, lon: DATA ? DATA.lon : 28.8638, yours: false };
const kscale = Array(12).fill(1);        // each month of the baked table scaled to a roof's own figure (1 for the Chișinău table itself)
const TODAY = nowInChisinau();
const dayCache = new Map();
function dayOf(date) {
  const key = [date.y, date.m, date.d, place.lat.toFixed(3), place.lon.toFixed(3)].join("|");
  if (!dayCache.has(key)) dayCache.set(key, sunDay(date.y, date.m, date.d, place.lat, place.lon));
  return dayCache.get(key);
}
const posOf = (date, minutes) => sunPosition(localToMs(date.y, date.m, date.d, minutes), place.lat, place.lon);
const wattsAt = (date, minutes) => (DATA ? powerAt(DATA.meanW, date.y, date.m, date.d, minutes, kscale[date.m - 1]) : 0);
const dayKwh = (date, upTo = 1440) => (DATA ? energyKwh(DATA.meanW, date.y, date.m, date.d, upTo, kscale[date.m - 1]) : 0);
const hm = (minutes) => { const t = Math.round(minutes); return Math.floor(t / 60) + ":" + String(t % 60).padStart(2, "0"); };
// The sun's height in words. At the first and last minute of the day the sun's centre is a little under the geometric horizon (the air bends its light up),
// and the page draws it on the horizon, so there it says "on the horizon" rather than "below".
const heightWords = (elev, key) => (Math.round(elev) >= 1 ? fill(S[key], { el: Math.round(elev) }) : elev > -2 ? S.rd_edge : S.rd_below);

/* ==================================================================================== 1. the hero stage */
// where the treeline begins, as a fraction of the photograph's height, in 96 columns left to right (measured from the photograph, make_cutout)
const RIDGE = [0.491,0.49,0.481,0.496,0.498,0.5,0.506,0.506,0.506,0.511,0.51,0.514,0.526,0.521,0.519,0.52,0.506,0.508,0.513,0.514,0.514,0.527,0.53,0.53,0.53,0.53,0.531,0.532,0.532,0.534,0.535,0.534,0.535,0.535,0.535,0.535,0.534,0.537,0.537,0.537,0.537,0.537,0.538,0.537,0.538,0.539,0.539,0.54,0.541,0.54,0.54,0.54,0.541,0.543,0.543,0.544,0.544,0.543,0.545,0.546,0.546,0.546,0.548,0.548,0.547,0.55,0.545,0.545,0.549,0.546,0.541,0.545,0.546,0.545,0.544,0.548,0.545,0.546,0.545,0.546,0.546,0.546,0.546,0.546,0.545,0.546,0.546,0.545,0.532,0.538,0.546,0.547,0.534,0.53,0.53,0.527];
// the horizon the sun's path is drawn against: the straight line that best fits the treeline (so the arc is smooth; the sun still sets behind the real trees)
const FIT = (() => { const n = RIDGE.length; let sx = 0, sy = 0, sxx = 0, sxy = 0; RIDGE.forEach((y, i) => { const x = (i + 0.5) / n; sx += x; sy += y; sxx += x * x; sxy += x * y; }); const b = (n * sxy - sx * sy) / (n * sxx - sx * sx); return { a: (sy - b * sx) / n, b }; })();
const SHORE = 0.645;                       // where the water begins, as a fraction of the photograph's height
const IW = 1600, IH = 1067;                // the photograph's proportions
const AZSPAN = 125;                        // degrees of azimuth either side of south that the stage's width shows

(function stage() {
  const stageEl = $("#discover"), bg = $("#stageBg"), sun = $("#stageSun"), inner = $(".stage-in");
  if (!stageEl || !bg || !sun || !DATA) return;
  const glowEl = $("#stageGlow"), refl = $("#stageRefl"), arcAll = $("#arcAll"), arcDone = $("#arcDone"), ticks = $("#arcTicks"), hint = $("#stageHint");
  const rdPlace = $("#rdPlace"), rdTime = $("#rdTime"), rdEl = $("#rdEl");
  const date = { y: TODAY.y, m: TODAY.m, d: TODAY.d };
  let minutes = TODAY.minutes, userTouched = false, lift = reduce ? 0 : 1, g = null, k = 2, r = 22, boxTop = 0, pyNow = 0.55;

  function geometry() {
    const W = bg.clientWidth, H = bg.clientHeight;
    const sc = Math.max(W / IW, H / IH), dw = IW * sc, dh = IH * sc;
    const px = W < 700 ? 0.64 : 0.5, py = pyNow;
    return { W, H, dw, dh, ox: (W - dw) * px, oy: (H - dh) * py, px, py, top: boxTop };
  }
  const ridgeAt = (G, x) => G.oy + (FIT.a + FIT.b * clamp((x - G.ox) / G.dw, 0, 1)) * G.dh;
  const xOfAz = (G, az) => G.W / 2 + ((az - 180) / AZSPAN) * (G.W / 2) * 0.96;

  // The picture box. The treeline must sit above the copy and the form, so that the first screen holds the question; the sky above it needs room for the sun.
  // Wide screens: the whole copy and form are on the first screen. Phones: only the estimate button must be on it (the rest may continue below), which leaves
  // the sky as large as the button allows. The stage's required height is computed from the content and the window only, never from the stage's own height,
  // so setting it cannot change what it was computed from: the resize observer settles instead of looping.
  function fit() {
    const W = stageEl.clientWidth, V = window.innerHeight || 800;
    const wide = W >= 1000, natural = Math.max(V, 660);
    const copyH = inner ? inner.offsetHeight : 0;
    const minSky = clamp(Math.round(V * 0.3), 170, 270);
    let hy;
    if (wide) hy = Math.max(minSky, natural - copyH - 14);
    else {
      const btn = $("#ckRun");
      const btnOff = btn && inner ? btn.getBoundingClientRect().bottom - inner.getBoundingClientRect().top : copyH;
      hy = Math.max(minSky, V - 34 - btnOff);   // the button ends 20px above the bottom edge (the copy starts 14px below the treeline)
    }
    stageEl.style.setProperty("--need", Math.round(hy + copyH + 14) + "px");
    const H0 = stageEl.clientHeight;
    hy = clamp(hy, minSky, H0 * 0.66);
    // The picture always covers the stage from its top edge down (a band of bare ground above it would show as a seam). The treeline (about 0.535 of the photograph)
    // should land on hy. If it is lower than that when the picture just covers the stage, grow the picture (the line moves up as it grows); if it is higher (wide
    // screens), slide the picture down inside its box instead, as far as the picture's own height allows.
    const ridgeFor = (boxH, py) => { const sc = Math.max(W / IW, boxH / IH), dh = IH * sc, oy = (boxH - dh) * py; return (H0 - boxH) + oy + 0.535 * dh; };
    let boxH = H0;
    pyNow = 0.55;
    if (ridgeFor(H0, 0.55) > hy) {
      let lo = H0, hi = H0 * 2.6;
      for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (ridgeFor(mid, 0.55) > hy) lo = mid; else hi = mid; }
      boxH = (lo + hi) / 2;
    } else {
      const dh = IH * Math.max(W / IW, H0 / IH);
      if (dh > H0 + 1) pyNow = clamp((hy - 0.535 * dh) / (H0 - dh), 0, 1);
    }
    boxTop = H0 - boxH;                                               // where the box's top edge sits relative to the stage; set by transform, never by layout
    bg.style.setProperty("--bgh", Math.round(boxH) + "px");
    bg.style.setProperty("--bgy", boxTop.toFixed(1) + "px");
    bg.style.setProperty("--px", (W < 700 ? 64 : 50) + "%");
    bg.style.setProperty("--py", (pyNow * 100).toFixed(1) + "%");
    stageEl.style.setProperty("--st", clamp(((hy - 30) / H0) * 100, 20, 60).toFixed(1) + "%");
    g = geometry();
    r = clamp(W * 0.02, 17, 27);
    bg.style.setProperty("--r", r.toFixed(1) + "px");
    const yTop = (W < 700 ? 150 : 116) - g.top, yMid = ridgeAt(g, g.W / 2);     // where midsummer noon should reach, in the box's own coordinates
    const apex = Math.max(yMid - yTop, 90);
    k = apex / 66.5;
    render();
  }

  // the sun's place on the stage for an azimuth and an elevation
  function xy(az, el) { const x = xOfAz(g, az); return { x, y: ridgeAt(g, x) - el * k }; }

  function drawPath(d0, rise, set, upTo) {
    let all = "", done = "";
    for (let t = rise; t <= set; t += 6) {
      const p = posOf(d0, t), q = xy(p.azimuth, Math.max(p.elevation, 0));
      all += (all ? "L" : "M") + q.x.toFixed(1) + " " + q.y.toFixed(1);
      if (t <= upTo) done += (done ? "L" : "M") + q.x.toFixed(1) + " " + q.y.toFixed(1);
    }
    arcAll.setAttribute("d", all);
    arcDone.setAttribute("d", done);
    arcAll.parentNode.setAttribute("viewBox", "0 0 " + g.W + " " + g.H);
  }
  function drawTicks(d0, rise, set) {
    const wide = g.W >= 900, step = wide ? 3 : 6;
    let out = "";
    for (let h = Math.ceil(rise / 60); h * 60 <= set; h++) {
      const a = posOf(d0, h * 60), b = posOf(d0, h * 60 + 6), c = xy(a.azimuth, Math.max(a.elevation, 0)), n = xy(b.azimuth, Math.max(b.elevation, 0));
      const tx = n.x - c.x, ty = n.y - c.y, len = Math.hypot(tx, ty) || 1, nx = ty / len, ny = -tx / len;     // the normal, pointing out of the arc
      out += '<line class="arc-tick" x1="' + (c.x - nx * 5).toFixed(1) + '" y1="' + (c.y - ny * 5).toFixed(1) + '" x2="' + (c.x + nx * 5).toFixed(1) + '" y2="' + (c.y + ny * 5).toFixed(1) + '"/>';
      const lx = c.x + nx * 20;     // an hour label that would be cut by the screen's edge is left out
      if (h % step === 0 && lx > 26 && lx < g.W - 26) out += '<text class="arc-lbl" text-anchor="middle" x="' + lx.toFixed(1) + '" y="' + (c.y + ny * 20 + 4).toFixed(1) + '">' + String(h).padStart(2, "0") + "</text>";
    }
    ticks.innerHTML = out;
  }

  let pending = false;
  function render() {
    pending = false;
    if (!g) return;
    const day = dayOf(date), rise = day.rise, set = day.set;
    if (rise == null || set == null) return;
    const night = TODAY.minutes < rise || TODAY.minutes > set;
    const lo = rise, hi = set;
    const m = clamp(minutes, lo, hi);
    const p = posOf(date, m);
    const el = Math.max(p.elevation, 0);
    const q = xy(p.azimuth, el);
    const e = ease(1 - lift);                                  // the sun rises into place at the start
    const sy = q.y + lift * (r * 5 + 70);
    const t = clamp(el / 26, 0, 1);
    const sr = r * (1 + 0.5 * (1 - clamp(el / 22, 0, 1)));
    bg.style.setProperty("--r", sr.toFixed(1) + "px");
    sun.style.transform = "translate3d(" + q.x.toFixed(1) + "px," + sy.toFixed(1) + "px,0)";
    bg.style.setProperty("--sx", q.x.toFixed(1) + "px");
    bg.style.setProperty("--sy", sy.toFixed(1) + "px");
    bg.style.setProperty("--glow", (e * (0.72 + 0.2 * (1 - t))).toFixed(2));
    bg.style.setProperty("--bleach", (clamp((el - 6) / 40, 0, 1) * 0.26).toFixed(2));
    bg.style.setProperty("--dusk", (clamp(1 - (p.elevation + 3) / 12, 0, 1) * 0.3).toFixed(2));
    const c2 = [255, Math.round(138 + 44 * t), Math.round(40 + 40 * t)];
    sun.style.setProperty("--sun-c2", "rgb(" + c2.join(",") + ")");
    sun.style.setProperty("--sun-c1", "rgb(255," + Math.round(214 + 18 * t) + "," + Math.round(140 + 34 * t) + ")");
    // the reflection in the water, strongest when the sun is low
    const shoreY = g.oy + SHORE * g.dh;
    const ro = clamp(1 - el / 30, 0, 1) * 0.9 * e;
    refl.style.setProperty("--ro", ro.toFixed(2));
    refl.style.setProperty("--rx", q.x.toFixed(1) + "px");
    refl.style.setProperty("--ry", (shoreY + 1).toFixed(1) + "px");
    refl.style.setProperty("--rh", Math.round(clamp(g.dh * 0.26, 90, 240)) + "px");
    drawPath(date, rise, set, m);
    if (!ticks.dataset.k || ticks.dataset.k !== g.W + "x" + g.H) { drawTicks(date, rise, set); ticks.dataset.k = g.W + "x" + g.H; }
    // the readout and the slider's words
    rdPlace.textContent = place.yours ? S.place_yours : S.place_chi;
    rdTime.textContent = clock(m);
    rdEl.textContent = night && !userTouched ? fill(S.night, { time: clock(rise) }) : heightWords(p.elevation, "rd_high");
    sun.setAttribute("aria-valuemin", String(Math.round(lo)));
    sun.setAttribute("aria-valuemax", String(Math.round(hi)));
    sun.setAttribute("aria-valuenow", String(Math.round(m)));
    sun.setAttribute("aria-valuetext", clock(m) + ", " + heightWords(p.elevation, "rd_high"));
    // the hint, beside the sun until the first touch
    if (hint) {
      const above = sy - sr * 2.1 - 46, hy = above + g.top > 132 ? above : sy + sr * 2.1 + 16;   // above the sun, unless that runs into the readout
      hint.style.transform = "translate3d(" + clamp(q.x, 70, g.W - 70).toFixed(1) + "px," + (hy + g.top).toFixed(1) + "px,0) translateX(-50%)";
    }
  }
  const schedule = () => { if (!pending) { pending = true; requestAnimationFrame(render); } };

  // ---- the sun is moved by dragging anywhere in the sky, or with the keyboard
  function minutesForX(clientX) {
    const x = clientX - bg.getBoundingClientRect().left, day = dayOf(date);
    let a = day.rise, b = day.set;
    for (let i = 0; i < 18; i++) { const mid = (a + b) / 2, p = posOf(date, mid); if (xOfAz(g, p.azimuth) < x) a = mid; else b = mid; }
    return (a + b) / 2;
  }
  function touched() { if (!userTouched) { userTouched = true; if (hint) hint.classList.remove("on"); } }
  let dragging = false;
  bg.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    dragging = true; bg.classList.add("drag");
    try { bg.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    touched(); minutes = minutesForX(e.clientX); schedule();
  });
  bg.addEventListener("pointermove", (e) => { if (!dragging) return; minutes = minutesForX(e.clientX); schedule(); });
  const stop = () => { dragging = false; bg.classList.remove("drag"); };
  bg.addEventListener("pointerup", stop); bg.addEventListener("pointercancel", stop); bg.addEventListener("lostpointercapture", stop);
  sun.addEventListener("keydown", (e) => {
    const day = dayOf(date); let m = null;
    if (e.key === "ArrowRight" || e.key === "ArrowUp") m = minutes + 10;
    else if (e.key === "ArrowLeft" || e.key === "ArrowDown") m = minutes - 10;
    else if (e.key === "PageUp") m = minutes + 60;
    else if (e.key === "PageDown") m = minutes - 60;
    else if (e.key === "Home") m = day.rise;
    else if (e.key === "End") m = day.set;
    if (m == null) return;
    e.preventDefault(); touched(); minutes = clamp(m, day.rise, day.set); schedule();
  });

  // ---- start: the sun where it really is in Moldova now (or at the edge of the day if it is night), rising into place
  (function start() {
    const day = dayOf(date);
    if (day.rise == null) return;
    minutes = clamp(minutes, day.rise + (TODAY.minutes < day.rise ? 28 : 0), day.set - (TODAY.minutes > day.set ? 28 : 0));
    if (TODAY.minutes < day.rise) minutes = day.rise + 28; else if (TODAY.minutes > day.set) minutes = day.set - 28;
    fit();
    const reveal = () => { fit(); requestAnimationFrame(() => stageEl.classList.add("ready")); };
    let revealed = false;
    const once = () => { if (!revealed) { revealed = true; reveal(); } };
    // the faces the hero is set in, for exactly the characters it uses (Romanian's own letters live in a separate face)
    if (document.fonts && document.fonts.load) {
      const text = (inner ? inner.textContent : "").replace(/s+/g, " ").slice(0, 500) || "Ag";
      Promise.all(["600 1em 'Inter Tight'", "500 1em 'Inter Tight'", "400 1em Inter", "600 1em Inter"].map((face) => document.fonts.load(face, text))).then(once, once);
      setTimeout(once, 1200);
    } else once();
    if (!reduce) {
      const t0 = performance.now(), dur = 1700;
      const tick = (now) => { lift = 1 - ease((now - t0) / dur); render(); if (now - t0 < dur) requestAnimationFrame(tick); else { lift = 0; render(); } };
      lift = 1; requestAnimationFrame(tick);
    } else lift = 0;
    setTimeout(() => { if (hint && !userTouched) hint.classList.add("on"); }, reduce ? 300 : 1800);
    setTimeout(() => { if (hint) hint.classList.remove("on"); }, 11000);
  })();

  if ("ResizeObserver" in window) { const ro = new ResizeObserver(() => { ticks.dataset.k = ""; fit(); }); ro.observe(stageEl); if (inner) ro.observe(inner); } else window.addEventListener("resize", () => { ticks.dataset.k = ""; fit(); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { ticks.dataset.k = ""; fit(); });

  // the visitor's own roof
  document.addEventListener("vm:estimate", (ev) => {
    const d = ev && ev.detail; if (!d || !isFinite(+d.lat) || !isFinite(+d.lon)) return;
    place.lat = +d.lat; place.lon = +d.lon; place.yours = true; ticks.dataset.k = "";
    const day = dayOf(date); if (day.rise != null) minutes = clamp(minutes, day.rise, day.set);
    render();
  });
  window.__vmStage = { fit, render };
})();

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
  months.innerHTML = Array.from({ length: 12 }, (_, i) => '<div class="mb" data-m="' + i + '"><b></b><i></i><span>' + monthName(i) + "</span></div>").join("");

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
    const vals = DATA.monthly.map((v, i) => v * kscale[i]), top = Math.max(...vals);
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
  document.addEventListener("vm:estimate", (ev) => {
    const d = ev && ev.detail; if (!d || !isFinite(+d.lat) || !isFinite(+d.lon)) return;
    place.lat = +d.lat; place.lon = +d.lon; place.yours = true;
    if (Array.isArray(d.monthlyKwh) && d.monthlyKwh.length === 12 && +d.recommendedKw > 0) d.monthlyKwh.forEach((v, i) => { const s = (+v / +d.recommendedKw) / DATA.monthly[i]; kscale[i] = isFinite(s) ? clamp(s, 0.3, 2.5) : 1; });
    const note = $("#dialNote"); if (note && S.yours) note.textContent = S.yours;
    draw();
  });
})();

/* ==================================================================================== 3. Europe and the market */
(function numbers() {
  const bars = $("#euBars");
  if (bars) {
    $$(".eu-row", bars).forEach((row, i) => { row.style.setProperty("--i", i); const v = $(".eu-v", row); if (v) v.textContent = nf(+v.dataset.n); });
    if (!("IntersectionObserver" in window)) bars.classList.add("in");
  }
  const market = $("#market");
  if (market) {
    const spans = $$("[data-n]", market);
    const fmt = (n, el) => nf(n, String(el.dataset.n).includes(".") ? 1 : 0);
    spans.forEach((el) => { el.textContent = fmt(+el.dataset.n, el); });
    const run = () => {
      if (reduce) return;
      spans.forEach((el) => {
        const target = +el.dataset.n, t0 = performance.now(), dur = 1300;
        const step = (now) => { const f = ease((now - t0) / dur); el.textContent = fmt(target * f, el); if (now - t0 < dur) requestAnimationFrame(step); else el.textContent = fmt(target, el); };
        el.textContent = fmt(0, el); requestAnimationFrame(step);
      });
    };
    if ("IntersectionObserver" in window) { const io = new IntersectionObserver((en) => { if (en[0].isIntersecting) { run(); io.disconnect(); } }, { threshold: 0.35 }); io.observe($(".mstats", market)); }
  }
})();

/* ==================================================================================== 4. the X-ray */
(function xray() {
  const root = $("#xray"); if (!root) return;
  const notes = $$(".xr-note", root), lines = $$(".xr-line", root);
  const show = (n) => {
    notes.forEach((x) => x.classList.toggle("on", String(x.dataset.f) === String(n)));
    lines.forEach((l) => l.classList.toggle("on", (l.dataset.f || "").split(" ").includes(String(n))));
  };
  const clear = () => show(null);
  let auto = null;
  const stopAuto = () => { if (auto) { clearTimeout(auto); auto = null; } };
  notes.forEach((n) => { n.addEventListener("mouseenter", () => { stopAuto(); show(n.dataset.f); }); n.addEventListener("focus", () => { stopAuto(); show(n.dataset.f); }); n.addEventListener("mouseleave", clear); n.addEventListener("blur", clear); n.addEventListener("click", () => { stopAuto(); show(n.dataset.f); }); });
  lines.forEach((l) => { const first = (l.dataset.f || "").split(" ")[0]; l.addEventListener("mouseenter", () => { stopAuto(); show(first); }); l.addEventListener("mouseleave", clear); l.addEventListener("click", () => { stopAuto(); show(first); }); });
  if (reduce || !("IntersectionObserver" in window)) return;
  const io = new IntersectionObserver((en) => {
    if (!en[0].isIntersecting) return;
    io.disconnect();
    let n = 1;
    const step = () => { if (n > notes.length) { clear(); auto = null; return; } show(n); n++; auto = setTimeout(step, 1900); };
    auto = setTimeout(step, 900);
  }, { threshold: 0.4 });
  io.observe(root);
})();
