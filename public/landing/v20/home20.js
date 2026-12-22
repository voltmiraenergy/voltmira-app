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
  // Discover's small form: the country, then the address and the bill go to Discover in the #fragment, as the old homepage's field did
  var dxF = document.getElementById("dxForm");
  if (dxF) {
    var dxC = "MD", dxAddr = document.getElementById("dxAddr"), dxBill = document.getElementById("dxBill"), dxCur = document.getElementById("dxCur");
    var EX = { MD: { addr: "Bulevardul Ștefan cel Mare 1, Chișinău", bill: "1400", cur: "MDL" }, RO: { addr: "Strada Lăpușneanu 14, Iași", bill: "450", cur: "RON" } };
    Array.prototype.forEach.call(dxF.querySelectorAll(".dxf-seg button"), function (b) {
      b.addEventListener("click", function () {
        var c = b.getAttribute("data-c"); if (c === dxC) return;
        var was = EX[dxC]; dxC = c;
        Array.prototype.forEach.call(dxF.querySelectorAll(".dxf-seg button"), function (x) { x.setAttribute("aria-checked", x === b ? "true" : "false"); });
        if (dxAddr.value.trim() === was.addr) dxAddr.value = EX[c].addr;
        if (dxBill.value.trim() === was.bill) dxBill.value = EX[c].bill;
        dxCur.textContent = EX[c].cur;
      });
    });
    dxF.addEventListener("submit", function (e) {
      e.preventDefault();
      var a = String(dxAddr.value || "").trim().slice(0, 200), bv = parseFloat(dxBill.value);
      var frag = a ? "#addr=" + encodeURIComponent(a) + "&c=" + dxC + (isFinite(bv) && bv >= 1 ? "&bill=" + Math.round(bv) : "") : "";
      location.href = dxF.getAttribute("action") + frag;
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
