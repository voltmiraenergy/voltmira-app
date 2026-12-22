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
  // the account menu: open and close it by click or keyboard, close it on Escape or a click elsewhere
  var acct = document.querySelector(".acct"), ab = acct && acct.querySelector(".nv-acct-btn");
  if (ab) {
    var setOpen = function (on) { acct.classList.toggle("open", on); ab.setAttribute("aria-expanded", on ? "true" : "false"); };
    ab.addEventListener("click", function (e) { e.stopPropagation(); setOpen(!acct.classList.contains("open")); });
    document.addEventListener("click", function (e) { if (!acct.contains(e.target)) setOpen(false); });
    document.addEventListener("keydown", function (e) { if (e.key === "Escape" && acct.classList.contains("open")) { setOpen(false); ab.focus(); } });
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
  Array.prototype.forEach.call(document.querySelectorAll("a[hreflang]"), function (a) {
    a.addEventListener("click", function () { remember(a.getAttribute("hreflang")); });
  });
  root.classList.add("v20-ready");
})();
