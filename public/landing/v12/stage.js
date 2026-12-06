// public/landing/v12/stage.js: the sun in the first screen of the homepage. A real dawn photograph over the Dniester, and the sun where it really is over
// Chișinău right now (computed in sunmath.js, with Moldova's clock whatever the visitor's own time zone), on its real path for today, setting behind the
// photograph's own treeline. It is a picture first: nothing asks to be touched. It can be dragged, or moved with the arrow keys, Home and End, and the full
// instrument (a day and a year of real output) is one link away. Nothing here is a measurement of solar production.
import { sunPosition, sunDay, localToMs, clock, nowInChisinau } from "./sunmath.js";

(function stage() {
  const $ = (s, r = document) => r.querySelector(s);
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const ease = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 4);
  const reduce = !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches);
  const S = {};
  [...document.querySelectorAll("#sunStrings [data-s]")].forEach((el) => { S[el.dataset.s] = el.textContent.trim(); });
  const fill = (t, o) => String(t).replace(/\{(\w+)\}/g, (_, k) => (o[k] == null ? "" : o[k]));

  const stageEl = $("#stage"), bg = $("#stageBg"), sun = $("#stageSun"), inner = $(".stage-in");
  if (!stageEl || !bg || !sun) return;
  const refl = $("#stageRefl"), arcAll = $("#arcAll"), arcDone = $("#arcDone");

  // Chișinău
  const place = { lat: 47.0105, lon: 28.8638 };
  const TODAY = nowInChisinau();
  const date = { y: TODAY.y, m: TODAY.m, d: TODAY.d };
  const dayCache = new Map();
  const dayOf = (d) => { const key = [d.y, d.m, d.d].join("|"); if (!dayCache.has(key)) dayCache.set(key, sunDay(d.y, d.m, d.d, place.lat, place.lon)); return dayCache.get(key); };
  const posOf = (d, minutes) => sunPosition(localToMs(d.y, d.m, d.d, minutes), place.lat, place.lon);

  // where the treeline begins, as a fraction of the photograph's height, in 96 columns left to right (measured from the photograph)
  const RIDGE = [0.491,0.49,0.481,0.496,0.498,0.5,0.506,0.506,0.506,0.511,0.51,0.514,0.526,0.521,0.519,0.52,0.506,0.508,0.513,0.514,0.514,0.527,0.53,0.53,0.53,0.53,0.531,0.532,0.532,0.534,0.535,0.534,0.535,0.535,0.535,0.535,0.534,0.537,0.537,0.537,0.537,0.537,0.538,0.537,0.538,0.539,0.539,0.54,0.541,0.54,0.54,0.54,0.541,0.543,0.543,0.544,0.544,0.543,0.545,0.546,0.546,0.546,0.548,0.548,0.547,0.55,0.545,0.545,0.549,0.546,0.541,0.545,0.546,0.545,0.544,0.548,0.545,0.546,0.545,0.546,0.546,0.546,0.546,0.546,0.545,0.546,0.546,0.545,0.532,0.538,0.546,0.547,0.534,0.53,0.53,0.527];
  // the horizon the sun's path is drawn against: the straight line that best fits the treeline (so the arc is smooth; the sun still sets behind the real trees)
  const FIT = (() => { const n = RIDGE.length; let sx = 0, sy = 0, sxx = 0, sxy = 0; RIDGE.forEach((y, i) => { const x = (i + 0.5) / n; sx += x; sy += y; sxx += x * x; sxy += x * y; }); const b = (n * sxy - sx * sy) / (n * sxx - sx * sx); return { a: (sy - b * sx) / n, b }; })();
  const SHORE = 0.645;                       // where the water begins, as a fraction of the photograph's height
  const IW = 1600, IH = 1067;                // the photograph's proportions
  const AZSPAN = 125;                        // degrees of azimuth either side of south that the stage's width shows

  let minutes = TODAY.minutes, lift = reduce ? 0 : 1, g = null, k = 2, r = 22, boxTop = 0, pyNow = 0.55;

  function geometry() {
    const W = bg.clientWidth, H = bg.clientHeight;
    const sc = Math.max(W / IW, H / IH), dw = IW * sc, dh = IH * sc;
    const px = W < 700 ? 0.64 : 0.5, py = pyNow;
    return { W, H, dw, dh, ox: (W - dw) * px, oy: (H - dh) * py, px, py, top: boxTop };
  }
  const ridgeAt = (G, x) => G.oy + (FIT.a + FIT.b * clamp((x - G.ox) / G.dw, 0, 1)) * G.dh;
  const xOfAz = (G, az) => G.W / 2 + ((az - 180) / AZSPAN) * (G.W / 2) * 0.96;

  // The picture box. The treeline must sit above the copy, so that both doors are on the first screen; the sky above it needs room for the sun. The stage's
  // required height comes from the content and the window only, never from the stage's own height, so setting it cannot change what it was computed from:
  // the resize observer settles instead of looping. The picture always covers the stage from its top edge (a band of bare ground above it would show as a seam).
  function fit() {
    const W = stageEl.clientWidth, V = window.innerHeight || 800;
    if (!W) { g = null; return; }           // the picture is not shown at this width (the sign-in page hides it on phones): nothing to place
    const copyH = inner ? inner.offsetHeight : 0;
    const minSky = clamp(Math.round(V * 0.3), 170, 260);
    stageEl.style.setProperty("--need", Math.round(minSky + copyH + 18) + "px");
    const H0 = stageEl.clientHeight;
    const hy = clamp(H0 - copyH - 18, minSky, H0 * 0.72);          // where the treeline (about 0.535 of the photograph) should land
    const ridgeFor = (boxH, py) => { const sc = Math.max(W / IW, boxH / IH), dh = IH * sc, oy = (boxH - dh) * py; return (H0 - boxH) + oy + 0.535 * dh; };
    let boxH = H0;
    pyNow = 0.55;
    if (ridgeFor(H0, 0.55) > hy) {          // the treeline is lower than wanted when the picture just covers the stage: grow it (the line moves up as it grows)
      let lo = H0, hi = H0 * 2.6;
      for (let i = 0; i < 40; i++) { const mid = (lo + hi) / 2; if (ridgeFor(mid, 0.55) > hy) lo = mid; else hi = mid; }
      boxH = (lo + hi) / 2;
    } else {                                // it is higher (wide screens): slide the picture down inside its box instead, as far as its own height allows
      const dh = IH * Math.max(W / IW, H0 / IH);
      if (dh > H0 + 1) pyNow = clamp((hy - 0.535 * dh) / (H0 - dh), 0, 1);
    }
    boxTop = H0 - boxH;                                              // where the box's top edge sits relative to the stage; set by transform, never by layout
    bg.style.setProperty("--bgh", Math.round(boxH) + "px");
    bg.style.setProperty("--bgy", boxTop.toFixed(1) + "px");
    bg.style.setProperty("--px", (W < 700 ? 64 : 50) + "%");
    bg.style.setProperty("--py", (pyNow * 100).toFixed(1) + "%");
    stageEl.style.setProperty("--st", clamp(((hy - 30) / H0) * 100, 20, 60).toFixed(1) + "%");
    g = geometry();
    r = clamp(W * 0.02, 17, 27);
    bg.style.setProperty("--r", r.toFixed(1) + "px");
    const yTop = (W < 700 ? 130 : 116) - g.top, yMid = ridgeAt(g, g.W / 2);     // where midsummer noon should reach, in the box's own coordinates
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

  // The sun's height in words, for a screen reader. At the first and last minute of the day the sun's centre is a little under the geometric horizon (the air
  // bends its light up), and the page draws it on the horizon, so it says "on the horizon" there rather than "below".
  const heightWords = (elev) => (Math.round(elev) >= 1 ? fill(S.rd_high || "{el}", { el: Math.round(elev) }) : elev > -2 ? (S.rd_edge || "") : (S.rd_below || ""));

  let pending = false;
  function render() {
    pending = false;
    if (!g) return;
    const day = dayOf(date), rise = day.rise, set = day.set;
    if (rise == null || set == null) return;
    const m = clamp(minutes, rise, set);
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
    sun.setAttribute("aria-valuemin", String(Math.round(rise)));
    sun.setAttribute("aria-valuemax", String(Math.round(set)));
    sun.setAttribute("aria-valuenow", String(Math.round(m)));
    sun.setAttribute("aria-valuetext", clock(m) + ", " + heightWords(p.elevation));
  }
  const schedule = () => { if (!pending) { pending = true; requestAnimationFrame(render); } };

  // ---- the sun is moved by dragging anywhere in the sky, or with the keyboard
  function minutesForX(clientX) {
    const x = clientX - bg.getBoundingClientRect().left, day = dayOf(date);
    let a = day.rise, b = day.set;
    for (let i = 0; i < 18; i++) { const mid = (a + b) / 2, p = posOf(date, mid); if (xOfAz(g, p.azimuth) < x) a = mid; else b = mid; }
    return (a + b) / 2;
  }
  let dragging = false;
  bg.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    dragging = true; bg.classList.add("drag");
    try { bg.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
    minutes = minutesForX(e.clientX); schedule();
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
    e.preventDefault(); minutes = clamp(m, day.rise, day.set); schedule();
  });

  // ---- start: the sun where it really is in Moldova now (or at the edge of the day if it is night), rising into place
  (function start() {
    const day = dayOf(date);
    if (day.rise == null) return;
    if (TODAY.minutes < day.rise) minutes = day.rise + 28; else if (TODAY.minutes > day.set) minutes = day.set - 28;
    minutes = clamp(minutes, day.rise, day.set);
    fit();
    // the copy and the picture appear once the faces the headline is set in have loaded, for exactly the characters it uses (Romanian's own letters live in a
    // separate face), so nothing moves after it is seen
    let revealed = false;
    const reveal = () => { if (revealed) return; revealed = true; fit(); requestAnimationFrame(() => stageEl.classList.add("ready")); };
    if (document.fonts && document.fonts.load) {
      const text = (inner ? inner.textContent : "").replace(/\s+/g, " ").slice(0, 500) || "Ag";
      Promise.all(["600 1em 'Inter Tight'", "500 1em 'Inter Tight'", "400 1em Inter", "600 1em Inter"].map((face) => document.fonts.load(face, text))).then(reveal, reveal);
      setTimeout(reveal, 1200);
    } else reveal();
    if (!reduce) {
      const t0 = performance.now(), dur = 1700;
      const tick = (now) => { lift = 1 - ease((now - t0) / dur); render(); if (now - t0 < dur) requestAnimationFrame(tick); else { lift = 0; render(); } };
      lift = 1; requestAnimationFrame(tick);
    } else lift = 0;
  })();

  if ("ResizeObserver" in window) { const ro = new ResizeObserver(() => fit()); ro.observe(stageEl); if (inner) ro.observe(inner); } else window.addEventListener("resize", fit);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => fit());
})();
