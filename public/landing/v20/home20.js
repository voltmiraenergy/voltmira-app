// public/landing/v20/home20.js: the homepage v20's small motions. Sections rise in once as they scroll into view, charts grow, and the three
// offers' chart answers the pointer and the keys. Nothing here is needed to read or use the page:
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

  // the bar, its menus and the language menu are the site's own since 2026-12-23 (app/_landing/partial-nav.html, public/landing/v12/site.js)
  // the three offers (2026-12-24): one still line drawn by lib/landing.js from the offer check's own record of the roof. It needs no script;
  // the chart and Offer D that were here went with it (the user: "this is also horrible").
  var pageLang = document.documentElement.lang;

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
          else rg.hidden = true;   // the example's own range is not this estimate's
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
  // VoltMira today (2026-12-24) is one still picture now: it needs no script.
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
