/* VoltMira landing v7. The roof check, the three-scenario chart and the language switch are the v6 logic unchanged;
   new here: the product tour, the mobile menu, the hero toast and the photo band's slow parallax. */
(function(){
  "use strict";
  var doc = document.documentElement;
  var path = location.pathname.replace(/\/+$/, "");
  var LANG = window.__SSR_LANG || (path === "/ro" ? "ro" : path === "/ru" ? "ru" : path === "/uk" ? "uk" : "en");
  var LOCALE = { en: "en-IE", ro: "ro-RO", ru: "ru-RU", uk: "uk-UA" }[LANG] || "en-IE";
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var $ = function(s, r){ return (r || document).querySelector(s); };
  var $$ = function(s, r){ return [].slice.call((r || document).querySelectorAll(s)); };

  var T = {};
  $$("#jsStrings [data-k]").forEach(function(el){ T[el.getAttribute("data-k")] = el.textContent.trim(); });
  var DATA = JSON.parse($("#sampleData").textContent);

  /* ---------- locale-aware numbers ---------- */
  function num(v, d){ d = d || 0; return new Intl.NumberFormat(LOCALE, { minimumFractionDigits: d, maximumFractionDigits: d }).format(v); }
  function money(v, cur, signed){
    try {
      return new Intl.NumberFormat(LOCALE, { style: "currency", currency: cur || "EUR", currencyDisplay: cur === "EUR" || !cur || (cur === "RON" && LANG === "ro") ? "narrowSymbol" : "code", maximumFractionDigits: 0, minimumFractionDigits: 0, signDisplay: signed ? "exceptZero" : "auto" }).format(v);
    } catch (e) { return (signed && v > 0 ? "+" : "") + num(v) + " " + (cur || "EUR"); }
  }
  $$("[data-num]").forEach(function(el){ el.textContent = num(parseFloat(el.getAttribute("data-num")), parseInt(el.getAttribute("data-dec") || "0", 10)); });
  $$("[data-money]").forEach(function(el){ el.textContent = money(parseFloat(el.getAttribute("data-money")), el.getAttribute("data-cur") || "EUR", el.hasAttribute("data-signed")); });

  /* ---------- reveal on view, with a safety net ---------- */
  var rvEls = $$(".rv");
  function revealAll(){ rvEls.forEach(function(el){ el.classList.add("in"); }); }
  if (reduce || !("IntersectionObserver" in window)) { revealAll(); }
  else {
    var io = new IntersectionObserver(function(entries){
      entries.forEach(function(en){ if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); } });
    }, { threshold: 0.08, rootMargin: "0px 0px -6% 0px" });
    rvEls.forEach(function(el){ io.observe(el); });
    setTimeout(revealAll, 4000);
  }

  /* ---------- nav: elevation, current section, mobile menu ---------- */
  var nav = $("#siteNav"), burger = $("#burger");
  var navLinks = $$('.nav-links a[href^="#"]');
  var band = $(".band"), bandImg = $(".band-img");
  var ticking = false;
  function onScroll(){
    var y = window.scrollY || doc.scrollTop;
    nav.classList.toggle("scrolled", y > 8);
    if (bandImg && band && !reduce) {
      var r = band.getBoundingClientRect(), h = window.innerHeight;
      if (r.bottom > 0 && r.top < h) bandImg.style.transform = "translate3d(0," + ((r.top + r.height / 2 - h / 2) * -0.07).toFixed(1) + "px,0) scale(1.1)";
    }
    ticking = false;
  }
  window.addEventListener("scroll", function(){ if (!ticking) { requestAnimationFrame(onScroll); ticking = true; } }, { passive: true });
  onScroll();
  if (burger) {
    burger.addEventListener("click", function(){ var o = nav.classList.toggle("open"); burger.setAttribute("aria-expanded", o ? "true" : "false"); });
    $$("#navLinks a").forEach(function(a){ a.addEventListener("click", function(){ nav.classList.remove("open"); burger.setAttribute("aria-expanded", "false"); }); });
    document.addEventListener("keydown", function(e){ if (e.key === "Escape") { nav.classList.remove("open"); burger.setAttribute("aria-expanded", "false"); } });
  }
  if ("IntersectionObserver" in window) {
    var secIO = new IntersectionObserver(function(entries){
      entries.forEach(function(en){
        if (!en.isIntersecting) return;
        var id = en.target.id;
        navLinks.forEach(function(a){ a.setAttribute("aria-current", a.getAttribute("href") === "#" + id ? "true" : "false"); });
      });
    }, { rootMargin: "-45% 0px -50% 0px" });
    $$("#main > section[id]").forEach(function(sec){ secIO.observe(sec); });
  }

  /* ---------- hero: the notification arrives ---------- */
  var toast = $("#heroToast");
  if (toast) setTimeout(function(){ toast.classList.add("on"); }, reduce ? 0 : 1300);
  if (reduce) {
    $$(".phone-scroll").forEach(function(p){ p.style.animation = "none"; });
    // SMIL ignores prefers-reduced-motion: park the sun on its arc instead
    var sun = $(".sun"), mo = sun && sun.querySelector("animateMotion");
    if (mo) { mo.parentNode.removeChild(mo); sun.setAttribute("transform", "translate(388 224)"); }
  }

  /* ---------- the product tour: the stage follows the step nearest the middle of the screen ---------- */
  (function(){
    var steps = $$("#steps .step"), scenes = $$(".tour-stage .scene");
    if (!steps.length || !scenes.length) return;
    var wide = window.matchMedia("(min-width: 1000px)");
    var cur = 0, tk = false;
    function pick(){
      tk = false;
      if (!wide.matches) return;
      var mid = window.innerHeight * 0.5, best = 0, bd = 1e9;
      steps.forEach(function(s, i){
        var r = s.getBoundingClientRect(), d = Math.abs(r.top + r.height / 2 - mid);
        if (d < bd) { bd = d; best = i; }
      });
      if (best === cur) return;
      cur = best;
      steps.forEach(function(s, i){ s.classList.toggle("on", i === cur); });
      scenes.forEach(function(s){ s.classList.toggle("on", s.getAttribute("data-scene") === String(cur + 1)); });
    }
    window.addEventListener("scroll", function(){ if (!tk) { requestAnimationFrame(pick); tk = true; } }, { passive: true });
    window.addEventListener("resize", pick);
    pick();
  })();

  /* ---------- SVG helpers ---------- */
  var NS = "http://www.w3.org/2000/svg";
  function el(tag, attrs, parent){
    var n = document.createElementNS(NS, tag);
    for (var k in attrs) n.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(n);
    return n;
  }
  function pathD(rows, x, y){ return rows.map(function(v, i){ return (i ? "L" : "M") + x(i).toFixed(1) + " " + y(v).toFixed(1); }).join(" "); }
  function rangeD(rows, x, y){
    var up = rows.o.map(function(v, i){ return (i ? "L" : "M") + x(i).toFixed(1) + " " + y(v).toFixed(1); }).join(" ");
    var down = rows.p.slice().reverse().map(function(v, j){ var i = rows.p.length - 1 - j; return "L" + x(i).toFixed(1) + " " + y(v).toFixed(1); }).join(" ");
    return up + " " + down + " Z";
  }
  var BANDS = ["p", "e", "o"];

  /* ---------- the three-scenario chart ----------
     Drawn at one of two sizes: a wide 1000-unit canvas on desktop, a narrower
     600-unit one on phones, so axis text keeps a legible rendered size instead
     of shrinking with the viewBox. Rebuilt only when that breakpoint flips. */
  (function(){
    var box = $("#chart"), svg = $("#chartSvg"); if (!svg) return;
    var N = 25, lo = -6000, hi = 26500;
    var roYear = $("#roYear"), roV = { p: $("#roP"), e: $("#roE"), o: $("#roO") };
    var cur = N, mode = null, api = null, drawn = false;

    function build(narrow){
      while (svg.firstChild) svg.removeChild(svg.firstChild);
      var W = narrow ? 600 : 1000, H = narrow ? 460 : 470;
      var L = narrow ? 92 : 104, R = narrow ? 18 : 30, TP = 28, B = 50;
      svg.setAttribute("viewBox", "0 0 " + W + " " + H);
      var x = function(i){ return L + i / N * (W - L - R); };
      var y = function(v){ return TP + (hi - v) / (hi - lo) * (H - TP - B); };
      var ticks = narrow ? [-5000, 0, 10000, 20000] : [-5000, 0, 5000, 10000, 15000, 20000, 25000];
      el("rect", { x: L, y: y(0), width: W - L - R, height: y(lo) - y(0), class: "neg" }, svg);
      ticks.forEach(function(t){
        el("line", { x1: L, x2: W - R, y1: y(t), y2: y(t), class: t === 0 ? "zero" : "grid-l" }, svg);
        var tx = el("text", { x: L - 14, y: y(t) + 6, "text-anchor": "end", class: "ax" }, svg); tx.textContent = money(t, "EUR");
      });
      (narrow ? [0, 10, 20, 25] : [0, 5, 10, 15, 20, 25]).forEach(function(i){
        var tx = el("text", { x: x(i), y: H - 14, "text-anchor": i === 0 ? "start" : i === N ? "end" : "middle", class: "ax" }, svg);
        tx.textContent = num(i);
      });
      el("path", { d: rangeD(DATA.rows, x, y), class: "rng" }, svg);
      var lines = BANDS.map(function(b){ return el("path", { d: pathD(DATA.rows[b], x, y), class: "ln " + b }, svg); });

      var late = el("g", { class: "late" }, svg);
      BANDS.forEach(function(b){ el("circle", { cx: x(DATA.payback[b]), cy: y(0), r: narrow ? 8 : 7, class: "pb " + b }, late); });
      // One callout in the empty upper-left (every curve is still below zero
      // there), instead of three labels fighting over a 1.6-year gap.
      var cx0 = x(narrow ? 0.4 : 0.6), cyl = y(narrow ? 15500 : 12500);
      var l1 = el("text", { x: cx0, y: cyl, class: "co-l" }, late); l1.textContent = T.paid;
      var l2 = el("text", { x: cx0, y: cyl + 44, class: "co-n" }, late);
      ["o", "e", "p"].forEach(function(b, k){
        var ts = el("tspan", { class: "c-" + b, dx: k ? 16 : 0 }, l2); ts.textContent = num(DATA.payback[b], 1);
      });
      var un = el("tspan", { class: "co-u", dx: 8 }, l2); un.textContent = T.yrs;
      // The connector is measured from the rendered text, so it is placed again
      // once the display face has loaded (fallback metrics are narrower).
      var leader = el("path", { class: "lead-l" }, late);
      function placeLeader(){
        try {
          var bb = l2.getBBox();
          var sx = bb.x + bb.width + 12, sy = bb.y + bb.height * 0.6;
          var ex = x(DATA.payback.e) - 7, ey = y(0) - 8;
          if (ex < sx + 24) {
            // cluster sits under the callout (narrow layout): drop straight down
            leader.setAttribute("d", "M" + (ex + 7) + " " + (bb.y + bb.height + 8) + " L" + (ex + 7) + " " + (ey - 4));
          } else {
            var kx = Math.max(sx + 8, ex - 30);
            leader.setAttribute("d", "M" + sx + " " + sy + " L" + kx + " " + sy + " L" + ex + " " + ey);
          }
        } catch (e) {}
      }
      placeLeader();
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(placeLeader);
      if (!narrow) {
        BANDS.forEach(function(b){
          var v = DATA.rows[b][N];
          var t = el("text", { x: x(N) - 12, y: y(v) - 14, "text-anchor": "end", class: "endt pbt " + b }, late);
          t.textContent = money(v, "EUR", true);
        });
      }

      var vline = el("line", { x1: 0, x2: 0, y1: TP, y2: H - B, class: "vl" }, svg);
      var heads = BANDS.map(function(b){ return el("circle", { r: 7, class: "hd " + b }, svg); });
      var hit = el("rect", { x: L, y: 0, width: W - L - R, height: H - B, fill: "transparent" }, svg);
      function setYear(i){
        i = Math.max(0, Math.min(N, Math.round(i)));
        vline.setAttribute("x1", x(i)); vline.setAttribute("x2", x(i));
        BANDS.forEach(function(b, k){ heads[k].setAttribute("cx", x(i)); heads[k].setAttribute("cy", y(DATA.rows[b][i])); });
        roYear.textContent = T.year + " " + num(i);
        BANDS.forEach(function(b){ roV[b].textContent = money(DATA.rows[b][i], "EUR", true); });
        box.setAttribute("aria-valuenow", i);
        box.setAttribute("aria-valuetext", T.slider.replace("{y}", num(i)).replace("{p}", money(DATA.rows.p[i], "EUR")).replace("{e}", money(DATA.rows.e[i], "EUR")).replace("{o}", money(DATA.rows.o[i], "EUR")));
        cur = i;
      }
      function fromEvent(e){
        var r = svg.getBoundingClientRect();
        return ((e.clientX - r.left) / r.width * W - L) / (W - L - R) * N;
      }
      var dragging = false;
      hit.addEventListener("pointerdown", function(e){ dragging = true; try { hit.setPointerCapture(e.pointerId); } catch (x) {} setYear(fromEvent(e)); });
      hit.addEventListener("pointermove", function(e){ if (dragging || e.pointerType === "mouse") setYear(fromEvent(e)); });
      hit.addEventListener("pointerup", function(){ dragging = false; });
      hit.addEventListener("pointercancel", function(){ dragging = false; });
      setYear(cur);

      if (!drawn && !reduce && "IntersectionObserver" in window) {
        lines.forEach(function(p){ var len = p.getTotalLength(); p.style.strokeDasharray = len; p.style.strokeDashoffset = len; });
      }
      return { setYear: setYear, lines: lines };
    }

    function ensure(){
      var narrow = box.clientWidth < 560;
      if (narrow === mode) return;
      mode = narrow; api = build(narrow);
      if (drawn) box.classList.add("drawn");
    }
    ensure();
    var rt;
    window.addEventListener("resize", function(){ clearTimeout(rt); rt = setTimeout(ensure, 150); });
    box.addEventListener("keydown", function(e){
      var k = e.key;
      if (k === "ArrowRight" || k === "ArrowUp") { api.setYear(cur + 1); e.preventDefault(); }
      else if (k === "ArrowLeft" || k === "ArrowDown") { api.setYear(cur - 1); e.preventDefault(); }
      else if (k === "Home") { api.setYear(0); e.preventDefault(); }
      else if (k === "End") { api.setYear(N); e.preventDefault(); }
    });

    function draw(){
      if (drawn) return; drawn = true;
      box.classList.add("draw");
      api.lines.forEach(function(p, k){ p.style.transitionDelay = (k * 0.12) + "s"; p.style.strokeDashoffset = 0; });
      box.classList.add("drawn");
    }
    if (reduce || !("IntersectionObserver" in window)) { drawn = true; box.classList.add("drawn"); return; }
    var cio = new IntersectionObserver(function(en){ if (en[0].isIntersecting) { draw(); cio.disconnect(); } }, { threshold: 0.3 });
    cio.observe(box);
    setTimeout(draw, 4500);
  })();

  /* ---------- the fee calculator ----------
     The two prices and the free jobs are read from the markup (data-per, data-cap, data-free); lib/landingPrice.test.js
     keeps them equal to lib/jobFees.js. The sum is the app's own (feeFor): whole lei, at most the cap. */
  (function(){
    var box = $("#calc"); if (!box) return;
    var per = +box.getAttribute("data-per"), cap = +box.getAttribute("data-cap");
    var range = $("#calcRange"), kwOut = $("#calcKw b"), feeOut = $("#calcFee b"), note = $("#calcNote"), svg = $("#calcChart");
    var MAXKW = +box.getAttribute("data-max");
    var capKw = cap / per;
    function feeOf(kw){ return Math.min(cap, Math.round(kw * per)); }
    function fill(s, o){ return s.replace(/\{(\w+)\}/g, function(_, k){ return o[k] != null ? o[k] : ""; }); }
    var cur = T.calc_cur || "lei";
    var rateTxt = num(per) + " " + cur, capTxt = num(cap) + " " + cur;

    var W = 480, H = 196, L = 46, R = 14, TP = 18, B = 34, YMAX = 3200;
    var x = function(k){ return L + k / MAXKW * (W - L - R); };
    var y = function(v){ return TP + (YMAX - v) / YMAX * (H - TP - B); };
    [0, 1000, 2000, 3000].forEach(function(t){
      el("line", { x1: L, x2: W - R, y1: y(t), y2: y(t), class: t === 0 ? "cc-base" : "cc-grid" }, svg);
      var tx = el("text", { x: L - 8, y: y(t) + 4, "text-anchor": "end" }, svg); tx.textContent = num(t);
    });
    [0, 15, 30, 45, 60].forEach(function(k){
      if (k > MAXKW) return;
      var tx = el("text", { x: x(k), y: H - 10, "text-anchor": k === 0 ? "start" : k === MAXKW ? "end" : "middle" }, svg); tx.textContent = num(k);
    });
    el("path", { d: "M" + x(0) + " " + y(0) + " L" + x(capKw) + " " + y(cap), class: "cc-up" }, svg);
    el("path", { d: "M" + x(capKw) + " " + y(cap) + " L" + x(MAXKW) + " " + y(cap), class: "cc-cap" }, svg);
    var ct = el("text", { x: x(MAXKW), y: y(cap) - 10, "text-anchor": "end", class: "cc-capt" }, svg); ct.textContent = capTxt;
    var vl = el("line", { x1: 0, x2: 0, y1: TP, y2: y(0), class: "cc-v" }, svg);
    var dot = el("circle", { r: 7, class: "cc-dot" }, svg);

    function set(kw){
      kw = Math.max(+range.min, Math.min(MAXKW, kw));
      var fee = feeOf(kw), capped = kw * per >= cap;
      kwOut.textContent = num(kw, kw % 1 ? 1 : 0);
      feeOut.textContent = num(fee);
      note.textContent = fill(capped ? T.calc_cap : T.calc_f1, { kw: num(kw, kw % 1 ? 1 : 0), rate: rateTxt, cap: capTxt });
      vl.setAttribute("x1", x(kw)); vl.setAttribute("x2", x(kw));
      dot.setAttribute("cx", x(kw)); dot.setAttribute("cy", y(fee));
      dot.setAttribute("class", "cc-dot" + (capped ? " cap" : ""));
      range.style.setProperty("--f", (kw / MAXKW).toFixed(4));
      range.setAttribute("aria-valuetext", fill(T.calc_a11y, { kw: num(kw, kw % 1 ? 1 : 0), fee: num(fee) + " " + cur }));
    }
    range.addEventListener("input", function(){ set(parseFloat(range.value)); });
    set(parseFloat(range.value));
  })();

  /* ---------- fact-check instrument ---------- */
  (function(){
    var form = $("#ckForm"); if (!form) return;
    var sheet = $("#sheet"), err = $("#ckErr"), run = $("#ckRun");
    var addr = $("#ckAddr"), bill = $("#ckBill"), curEl = $("#ckCur");
    var segBtns = $$("#ckSeg [role=radio]");
    var DEFAULTS = {
      MD: { addr: "Bulevardul Ștefan cel Mare 1, Chișinău", bill: "1400", cur: "MDL" },
      RO: { addr: "Strada Lăpușneanu 14, Iași", bill: "450", cur: "RON" }
    };
    var country = "MD";
    function setCountry(c, focus){
      var prev = DEFAULTS[country];
      if (addr.value.trim() === prev.addr) addr.value = DEFAULTS[c].addr;
      if (bill.value.trim() === prev.bill) bill.value = DEFAULTS[c].bill;
      country = c; curEl.textContent = DEFAULTS[c].cur;
      segBtns.forEach(function(b){ var on = b.getAttribute("data-country") === c; b.setAttribute("aria-checked", on ? "true" : "false"); b.tabIndex = on ? 0 : -1; if (on && focus) b.focus(); });
    }
    segBtns.forEach(function(b, i){
      b.tabIndex = b.getAttribute("aria-checked") === "true" ? 0 : -1;
      b.addEventListener("click", function(){ setCountry(b.getAttribute("data-country")); });
      b.addEventListener("keydown", function(e){
        if (e.key === "ArrowRight" || e.key === "ArrowLeft" || e.key === "ArrowUp" || e.key === "ArrowDown") {
          e.preventDefault(); var next = segBtns[(i + 1) % segBtns.length]; setCountry(next.getAttribute("data-country"), true);
        }
      });
    });

    var scale = $("#shScale");
    function renderScale(pb){
      var vals = [pb.p, pb.e, pb.o].filter(function(v){ return v != null; });
      var worst = vals.length ? Math.max.apply(null, vals) : 10;
      var max = Math.min(25, Math.max(12, Math.ceil(worst) + 2));
      var step = max > 16 ? 5 : 2;
      var pos = function(v){ return (Math.min(v, max) / max * 100).toFixed(2) + "%"; };
      scale.innerHTML = "";
      var track = document.createElement("div"); track.className = "scale-track"; scale.appendChild(track);
      if (pb.o != null && pb.p != null) {
        var rg = document.createElement("div"); rg.className = "scale-range";
        rg.style.left = pos(pb.o); rg.style.width = "calc(" + pos(pb.p) + " - " + pos(pb.o) + ")"; scale.appendChild(rg);
      }
      for (var t = 0; t <= max; t += step) {
        var tk = document.createElement("span"); tk.className = "scale-tick"; tk.style.left = pos(t); tk.textContent = num(t); scale.appendChild(tk);
      }
      ["o", "p", "e"].forEach(function(b){
        if (pb[b] == null) return;
        var d = document.createElement("span"); d.className = "scale-dot " + b; d.style.left = pos(pb[b]); scale.appendChild(d);
      });
    }
    function fmtPb(v){ return v == null ? T.nopay : num(v, 1); }
    function render(r, live){
      var cur = r.currency;
      $("#shLoc").textContent = r.loc;
      $("#shKw").textContent = num(r.kw, r.kw % 1 ? 1 : 0);
      $("#shYield").textContent = num(r.yield);
      $("#shCost").textContent = money(r.costLocal, cur);
      $("#shCostEur").textContent = "≈ " + money(r.costEur, "EUR");
      $("#shSave").textContent = money(r.saveLocal, cur);
      $("#shSaveEur").textContent = "≈ " + money(r.saveEur, "EUR");
      $("#shExp").textContent = fmtPb(r.pb.e);
      $("#shP").textContent = fmtPb(r.pb.p);
      $("#shE").textContent = fmtPb(r.pb.e);
      $("#shO").textContent = fmtPb(r.pb.o);
      var tag = $("#shTag");
      tag.textContent = live ? T.live : T.example;
      tag.classList.toggle("live", !!live);
      renderScale(r.pb);
    }
    render({ currency: DATA.currency, loc: DATA.loc, kw: DATA.kw, yield: DATA.yield, costLocal: DATA.costLocal, costEur: DATA.costEur,
      saveLocal: DATA.saveLocal, saveEur: DATA.saveEur, pb: { p: 7.4, e: 6.4, o: 5.8 } }, false);

    function shortLoc(s){
      var parts = String(s || "").split(",").map(function(p){ return p.trim(); }).filter(Boolean);
      // OSM display names run long (house number, street, district, region,
      // postcode, country); the street and the town are what a person checks.
      var keep = parts.filter(function(p, i, all){
        return all.indexOf(p) === i && !/^\d{3,}|^MD-\d|^\d+(\/\d+)?$|sectorul|Zona Metropolitan|România|Romania|Moldova|Municipiul/i.test(p);
      });
      if (!keep.length) return parts.slice(0, 2).join(", ");
      // The place or street first, then the town, which OSM lists last.
      return (keep.length > 2 ? keep.slice(0, 2).concat(keep[keep.length - 1]) : keep).join(", ");
    }
    function setBusy(b){
      sheet.classList.toggle("loading", b);
      $$(".sk", sheet).forEach(function(n){ n.setAttribute("aria-busy", b ? "true" : "false"); });
      run.setAttribute("aria-busy", b ? "true" : "false");
      run.disabled = b;
    }
    function fail(msg, field){
      err.textContent = msg;
      addr.setAttribute("aria-invalid", field === "addr" ? "true" : "false");
      bill.setAttribute("aria-invalid", field === "bill" ? "true" : "false");
      if (field === "addr") addr.focus(); else if (field === "bill") bill.focus();
    }
    form.addEventListener("submit", function(e){
      e.preventDefault();
      err.textContent = ""; addr.removeAttribute("aria-invalid"); bill.removeAttribute("aria-invalid");
      var a = addr.value.trim(), bv = parseFloat(String(bill.value).replace(",", "."));
      if (!a) return fail(T.empty, "addr");
      if (!(bv > 0)) return fail(T.bill, "bill");
      setBusy(true);
      var ctrl = "AbortController" in window ? new AbortController() : null;
      var timer = setTimeout(function(){ if (ctrl) ctrl.abort(); }, 45000);
      fetch("/api/estimate?address=" + encodeURIComponent(a) + "&bill=" + encodeURIComponent(bv) + "&country=" + country, { signal: ctrl ? ctrl.signal : undefined, headers: { Accept: "application/json" } })
        .then(function(res){ return res.json().catch(function(){ return {}; }).then(function(body){ return { status: res.status, body: body }; }); })
        .then(function(out){
          clearTimeout(timer); setBusy(false);
          var b = out.body || {};
          if (out.status === 200 && b.payback) {
            render({ currency: b.currency, loc: shortLoc(b.location), kw: b.recommendedKw, yield: b.yieldPerKwp,
              costLocal: b.cost.local, costEur: b.cost.eur, saveLocal: b.annualSavings.local, saveEur: b.annualSavings.eur,
              pb: { p: b.payback.pess, e: b.payback.expc, o: b.payback.opti } }, true);
            if (window.innerWidth < 1000) sheet.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
            return;
          }
          if (b.error === "not_found" || b.error === "no_address") return fail(T.notfound, "addr");
          if (out.status === 429 || b.error === "rate") return fail(T.rate);
          fail(T.upstream);
        })
        .catch(function(){ clearTimeout(timer); setBusy(false); fail(navigator.onLine === false ? T.network : T.upstream); });
    });
  })();
})();

/* ---------- design preview: on localhost only, /?hero=sun|above|night compares first-screen treatments
   (explore.js and explore.css, deleted once one is chosen) ---------- */
(function(){
  if (!/^(localhost|127\.0\.0\.1)$/.test(location.hostname) || !/[?&]hero=/.test(location.search)) return;
  var s = document.createElement("script"); s.src = "/landing/v7/explore.js?v=1"; s.defer = true; document.head.appendChild(s);
})();

/* ---------- language switcher: the page is rendered per language on the
   server (lib/landing.js), so the control only navigates. ---------- */
(function(){
  var wrap = document.getElementById("langWrap"); if (!wrap) return;
  var btn = document.getElementById("langBtn"), menu = document.getElementById("langMenu"),
      code = document.getElementById("langCode"), flag = document.getElementById("langFlag"),
      opts = [].slice.call(menu.querySelectorAll(".lang-opt"));
  var path = location.pathname.replace(/\/+$/, "");
  var cur = path === "/ro" ? "ro" : path === "/ru" ? "ru" : path === "/uk" ? "uk" : "en";
  opts.forEach(function(o){
    var on = o.getAttribute("data-lang") === cur;
    o.setAttribute("aria-selected", String(on));
    if (on) {
      code.textContent = o.getAttribute("data-lang").toUpperCase();
      var lf = o.querySelector("svg.lf");
      flag.innerHTML = lf ? lf.outerHTML : "";
      btn.classList.toggle("no-flag", !lf);
    }
    o.addEventListener("click", function(){
      var target = o.getAttribute("data-path");
      try { localStorage.setItem("voltmira_lang", o.getAttribute("data-lang")); } catch (e) {}
      document.cookie = "voltmira_lang=" + o.getAttribute("data-lang") + "; path=/; max-age=31536000; samesite=lax";
      if (target !== (path || "/")) location.assign(target); else close();
    });
  });
  function open(){ wrap.classList.add("open"); btn.setAttribute("aria-expanded", "true"); }
  function close(){ wrap.classList.remove("open"); btn.setAttribute("aria-expanded", "false"); }
  btn.addEventListener("click", function(e){ e.stopPropagation(); wrap.classList.contains("open") ? close() : open(); });
  document.addEventListener("click", function(e){ if (!wrap.contains(e.target)) close(); });
  document.addEventListener("keydown", function(e){ if (e.key === "Escape") close(); });
})();
