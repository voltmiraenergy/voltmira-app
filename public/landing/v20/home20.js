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
  root.classList.add("v20-ready");
})();
