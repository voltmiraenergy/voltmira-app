// public/landing/v20/home20.js: the homepage v20's small motions. Sections rise in once as they scroll into view, charts grow, the bar under
// the navigation appears once the page moves, and the link of the section in view is marked. Nothing here is needed to read or use the page:
// without this file every section is simply shown (the hiding classes apply only under html.js), and prefers-reduced-motion turns it all off.
(function () {
  "use strict";
  var root = document.documentElement;
  var still = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // the order of each bar, list row and step inside its section, for the stagger
  ["chart", "mbars", "ebars"].forEach(function (c) {
    document.querySelectorAll("." + c).forEach(function (g) { Array.prototype.forEach.call(g.children, function (b, i) { b.style.setProperty("--n", i); }); });
  });
  document.querySelectorAll(".och, .areas, .finds").forEach(function (g) {
    g.querySelectorAll(".orow .bar i, li").forEach(function (b, i) { b.style.setProperty("--n", i); });
  });

  var items = Array.prototype.slice.call(document.querySelectorAll(".rv"));
  function show(el) { el.classList.add("in"); }
  if (still || !("IntersectionObserver" in window)) {
    items.forEach(show);
  } else {
    // siblings that arrive together are staggered by 70 ms
    items.forEach(function (el) {
      var sib = Array.prototype.filter.call(el.parentElement.children, function (c) { return c.classList.contains("rv"); });
      el.style.setProperty("--d", Math.min(sib.indexOf(el), 5) * 70 + "ms");
    });
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) { if (e.isIntersecting) { show(e.target); io.unobserve(e.target); } });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.08 });
    items.forEach(function (el) { io.observe(el); });
  }

  // the navigation: a hairline once the page has moved, and the link of the section being read
  var nav = document.getElementById("nav");
  var ticking = false;
  function onScroll() {
    ticking = false;
    if (nav) nav.classList.toggle("stuck", window.scrollY > 4);
  }
  window.addEventListener("scroll", function () { if (!ticking) { ticking = true; window.requestAnimationFrame(onScroll); } }, { passive: true });
  onScroll();

  var links = Array.prototype.slice.call(document.querySelectorAll(".links a[href^='#']"));
  var marks = document.querySelectorAll("[data-nav]");
  if (links.length && marks.length && "IntersectionObserver" in window) {
    var so = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        var id = e.target.getAttribute("data-nav");
        links.forEach(function (a) {
          var on = id !== "" && a.getAttribute("href") === "#" + id;
          a.classList.toggle("on", on);
          if (on) a.setAttribute("aria-current", "true"); else a.removeAttribute("aria-current");
        });
      });
    }, { rootMargin: "-45% 0px -50% 0px" });
    Array.prototype.forEach.call(marks, function (s) { so.observe(s); });
  }
  // the two menus in the bar (sign in, language): open and close by click or keyboard, close on Escape or a click elsewhere
  var menu = function (wrap, btn) {
    if (!wrap || !btn) return;
    var setOpen = function (on) { wrap.classList.toggle("open", on); btn.setAttribute("aria-expanded", on ? "true" : "false"); };
    btn.addEventListener("click", function (e) { e.stopPropagation(); setOpen(!wrap.classList.contains("open")); });
    document.addEventListener("click", function (e) { if (!wrap.contains(e.target)) setOpen(false); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && wrap.classList.contains("open")) { setOpen(false); btn.focus(); } });
  };
  var acct = document.querySelector(".acct"), lgm = document.querySelector(".lgm");
  menu(acct, acct && acct.querySelector(".nv-acct-btn"));
  menu(lgm, lgm && lgm.querySelector(".lgm-btn"));
  if (lgm) Array.prototype.forEach.call(lgm.querySelectorAll("a[hreflang]"), function (a) {
    if (a.getAttribute("hreflang") === document.documentElement.lang) a.setAttribute("aria-current", "true");
  });
  // the Studio account card: two tabs (sign in, create an account), arrow keys move between them
  var seg = document.querySelector(".acc-seg");
  if (seg) {
    var tabs = seg.querySelectorAll('[role="tab"]');
    var pick = function (i, focus) {
      Array.prototype.forEach.call(tabs, function (t, j) {
        var on = i === j, panel = document.getElementById(t.getAttribute("aria-controls"));
        t.setAttribute("aria-selected", on ? "true" : "false");
        t.tabIndex = on ? 0 : -1;
        if (panel) panel.hidden = !on;
      });
      seg.classList.toggle("up", i === 1);
      var gi = document.querySelector(".acc-go-in"), gu = document.querySelector(".acc-go-up");
      if (gi && gu) { gi.hidden = i === 1; gu.hidden = i !== 1; }
      if (focus) tabs[i].focus();
    };
    Array.prototype.forEach.call(tabs, function (t, i) {
      t.addEventListener("click", function () { pick(i); });
      t.addEventListener("keydown", function (e) {
        if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); pick(i === 0 ? 1 : 0, true); }
      });
    });
  }
  // the Studio card's email goes to the sign-in in the #fragment (never in a server log); the sign-in fills it in and clears the fragment
  var accF = document.getElementById("accForm");
  if (accF) accF.addEventListener("submit", function (e) {
    e.preventDefault();
    var up = !!(seg && seg.classList.contains("up")), em = String(document.getElementById("accEmail").value || "").trim().slice(0, 254);
    remember(lang);
    location.href = "/login?lang=" + encodeURIComponent(lang) + (up ? "&mode=signup" : "") + (em ? "#email=" + encodeURIComponent(em) : "");
  });
  // ---- the three offers' chart: a year under the pointer (or the arrow keys) shows what each offer has promised by then (2026-12-22)
  var pageLang = document.documentElement.lang;
  var chs = Array.prototype.slice.call(document.querySelectorAll(".ch-svg"));
  var ch = chs[0] || null;
  if (ch) {
    var X0, X1, Y0, Y1, YM, VW, VH;
    // the wide chart on a laptop, the tall one on a phone: the one on screen is drawn on
    var pick = function () {
      ch = chs.filter(function (x) { return x.getBoundingClientRect().width > 0; })[0] || chs[0];
      X0 = +ch.getAttribute("data-x0"); X1 = +ch.getAttribute("data-x1"); Y0 = +ch.getAttribute("data-y0"); Y1 = +ch.getAttribute("data-y1");
      YM = +ch.getAttribute("data-ymax"); VW = +ch.getAttribute("data-w"); VH = +ch.getAttribute("data-h");
    };
    pick();
    var PER = { c: 9200, a: 8300, b: 7100 }, fig = ch.parentNode, tip = fig.querySelector(".ch-tip");
    var nf = new Intl.NumberFormat(pageLang === "ru" ? "ru-RU" : pageLang === "ro" ? "ro-RO" : "en-GB", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    var xAt = function (yr) { return X0 + (X1 - X0) * yr / 25; }, yAt = function (v) { return Y1 - (Y1 - Y0) * v / YM; };
    var cur = 18;
    var showYear = function (yr) {
      cur = Math.max(1, Math.min(25, yr));
      var x = xAt(cur), vl = ch.querySelector(".ch-vl");
      vl.setAttribute("x1", x); vl.setAttribute("x2", x);
      ["c", "a", "b"].forEach(function (k) {
        var d = ch.querySelector(".ch-d" + k); d.setAttribute("cx", x); d.setAttribute("cy", yAt(PER[k] * cur));
        tip.querySelector(".ch-v" + k).textContent = nf.format(PER[k] * cur / 1000);
      });
      tip.querySelector(".ch-vr").textContent = nf.format(6750 * cur / 1000) + " \u2192 " + nf.format(7920 * cur / 1000);
      tip.querySelector(".ch-ty").textContent = String(cur);
      // the box sits beside the line, on the side with room, in the figure's own pixels
      var r = ch.getBoundingClientRect(), px = (x / VW) * r.width;
      var left = px + 16, w = tip.offsetWidth || 220;
      if (left + w > r.width) left = px - 16 - w;
      tip.style.left = Math.max(0, left) + "px";
      // under the lowest line, where the chart is empty, so it never covers a line or its dot
      var below = (yAt(6750 * cur) / VH) * r.height + 22, h = tip.offsetHeight || 130;
      tip.style.top = Math.min(below, r.height - h) + "px";
    };
    var fromEvent = function (e) {
      var r = ch.getBoundingClientRect(), vx = ((e.clientX - r.left) / r.width) * VW;
      showYear(Math.round(((vx - X0) / (X1 - X0)) * 25));
    };
    chs.forEach(function (c) {
      c.addEventListener("pointermove", fromEvent);
      c.addEventListener("pointerdown", fromEvent);
      c.addEventListener("keydown", function (e) {
        if (e.key === "ArrowRight" || e.key === "ArrowLeft") { e.preventDefault(); showYear(cur + (e.key === "ArrowRight" ? 1 : -1)); }
      });
    });
    window.addEventListener("resize", function () { pick(); showYear(cur); });
    showYear(cur);
  }

  // ---- Discover's estimate, worked out here on the real engine (/api/estimate), so the answer is where it was asked (2026-12-22). "See
  // the full calculation" opens Discover, which runs the same estimate at once; "Check an offer" finds the address and the year's use
  // already in the offer check (kept in this tab, as Discover keeps them).
  var dxF = document.getElementById("dxForm");
  if (dxF) {
    var S = {};
    Array.prototype.forEach.call(document.querySelectorAll("#dxStr [data-k]"), function (x) { S[x.getAttribute("data-k")] = x.textContent.trim(); });
    var dxC = "MD", dxAddr = document.getElementById("dxAddr"), dxBill = document.getElementById("dxBill"), dxCur = document.getElementById("dxCur");
    var dxGo = document.getElementById("dxGo"), dxErr = document.getElementById("dxErr"), goLabel = dxGo.innerHTML;
    var EX = { MD: { addr: "Bulevardul Ștefan cel Mare 1, Chișinău", cur: "MDL" }, RO: { addr: "Strada Lăpușneanu 14, Iași", cur: "RON" } };
    Array.prototype.forEach.call(dxF.querySelectorAll(".dxf-seg button"), function (b) {
      b.addEventListener("click", function () {
        var c = b.getAttribute("data-c"); if (c === dxC) return;
        var was = EX[dxC]; dxC = c;
        Array.prototype.forEach.call(dxF.querySelectorAll(".dxf-seg button"), function (x) { x.setAttribute("aria-checked", x === b ? "true" : "false"); });
        if (dxAddr.value.trim() === was.addr) dxAddr.value = EX[c].addr;
        dxCur.textContent = EX[c].cur;
      });
    });
    var loc = pageLang === "ru" ? "ru-RU" : pageLang === "ro" ? "ro-RO" : "en-GB";
    var n = function (v, d) { return new Intl.NumberFormat(loc, { minimumFractionDigits: d || 0, maximumFractionDigits: d || 0 }).format(v); };
    var fill = function (tpl, v) { return String(tpl || "").replace("{n}", v); };
    var setText = function (id, v) { var x = document.getElementById(id); if (x) x.textContent = v; };
    var fail = function (msg, el) { dxErr.textContent = msg; if (el) { el.setAttribute("aria-invalid", "true"); el.focus(); } };
    dxF.addEventListener("submit", function (e) {
      e.preventDefault();
      dxErr.textContent = ""; dxAddr.removeAttribute("aria-invalid"); dxBill.removeAttribute("aria-invalid");
      var a = String(dxAddr.value || "").trim().slice(0, 200), bv = parseFloat(String(dxBill.value || "").replace(",", "."));
      if (!a) return fail(S.e_addr, dxAddr);
      if (!(bv > 0)) return fail(S.e_bill, dxBill);
      dxGo.disabled = true; dxGo.textContent = S.busy;
      var q = "address=" + encodeURIComponent(a) + "&bill=" + encodeURIComponent(Math.round(bv)) + "&country=" + dxC;
      fetch("/api/estimate?" + q, { headers: { Accept: "application/json" } })
        .then(function (res) { return res.json().catch(function () { return {}; }).then(function (b) { return { status: res.status, b: b }; }); })
        .then(function (o) {
          dxGo.disabled = false; dxGo.innerHTML = goLabel;
          var r = o.b || {};
          if (o.status !== 200 || !r.payback) {
            if (r.error === "not_found" || r.error === "no_address") return fail(S.e_nf, dxAddr);
            return fail(S.e_up);
          }
          var cur = r.currency || EX[dxC].cur, money = function (v) { return fill(S[cur] || "{n} " + cur, n(Math.round(v))); };
          var yrs = function (v) { return v == null ? "25+" : fill(S.yrs, n(v, 1)); };
          setText("dxLoc", a);
          setText("dxTag", S.live);
          document.getElementById("dxTag").classList.add("live");
          setText("dxKw", n(r.recommendedKw, r.recommendedKw % 1 ? 1 : 0) + " kWp");
          setText("dxProd", fill(S.kwh, n(r.prodKwh)));
          setText("dxSave", money(r.annualSavings.local));
          setText("dxPay", yrs(r.payback.expc));
          var rg = document.getElementById("dxRange");
          if (r.payback.opti != null && r.payback.pess != null) { rg.textContent = S.range.replace("{a}", yrs(r.payback.opti)).replace("{b}", yrs(r.payback.pess)); rg.hidden = false; }
          document.getElementById("dxNote").hidden = true;
          document.getElementById("dxAct").hidden = false;
          var full = document.getElementById("dxFull");
          full.setAttribute("href", full.getAttribute("href").split("#")[0] + "#addr=" + encodeURIComponent(a) + "&c=" + dxC + "&bill=" + Math.round(bv) + "&run=1");
          // the offer check finds the address and the year's use in this tab (app/_verify/check.js restore)
          try {
            var K = "vm.verify.home.v1", v = {};
            try { v = JSON.parse(sessionStorage.getItem(K) || "{}") || {}; } catch (x) { v = {}; }
            v.addr = a; v.use = String(Math.round(r.annualConsKwh)); delete v.bill;
            sessionStorage.setItem(K, JSON.stringify(v));
          } catch (x) { /* storage off: the check asks again */ }
        })
        .catch(function () { dxGo.disabled = false; dxGo.innerHTML = goLabel; fail(S.e_up); });
    });
  }
  // My VoltMira entry points, as on the other pages (public/landing/v12/site.js): signed in, they open the workspace itself; a click
  // carries the language being read, so the sign-in page opens in it; a language link remembers the choice the same way
  var lang = document.documentElement.lang;
  var remember = function (l) { if (l === "ro" || l === "en" || l === "ru") document.cookie = "voltmira_lang=" + l + "; path=/; max-age=31536000; samesite=lax"; };
  var signedIn = /(?:^|;\s*)vm_my=1(?:;|$)/.test(document.cookie);   // a plain marker cookie (no identity in it): the server decides who anyone is
  Array.prototype.forEach.call(document.querySelectorAll('a[href="/my/login"]'), function (a) {
    if (signedIn) a.setAttribute("href", "/my");
    a.addEventListener("click", function () { remember(lang); });
  });
  Array.prototype.forEach.call(document.querySelectorAll('a[href^="/login"]'), function (a) {
    a.addEventListener("click", function () { remember(lang); });
  });
  Array.prototype.forEach.call(document.querySelectorAll("a[hreflang]"), function (a) {
    a.addEventListener("click", function () { remember(a.getAttribute("hreflang")); });
  });
  root.classList.add("v20-ready");
})();
