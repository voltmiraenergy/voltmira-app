/* VoltMira v12: what every page needs, and nothing else. Reveal on view (with a safety net), the phone menu, the language menu and the My VoltMira links.
   No page needs this script to be readable: the content is in the HTML, and a link is a link. */
(function(){
  "use strict";
  var $ = function(s, r){ return (r || document).querySelector(s); };
  var $$ = function(s, r){ return [].slice.call((r || document).querySelectorAll(s)); };
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var lang = (document.documentElement.getAttribute("lang") || "ro").slice(0, 2);

  /* ---------- reveal on view, with a safety net ---------- */
  // a page that brings its own motion (the homepage v20, <body data-own-motion>) reveals its sections itself, with its own timing
  var rv = document.body && document.body.hasAttribute("data-own-motion") ? [] : $$(".rv");
  function revealAll(){ rv.forEach(function(n){ n.classList.add("in"); }); }
  if (reduce || !("IntersectionObserver" in window)) revealAll();
  else {
    var io = new IntersectionObserver(function(entries){
      entries.forEach(function(en){ if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); } });
    }, { threshold: 0.08, rootMargin: "0px 0px -6% 0px" });
    rv.forEach(function(n){ io.observe(n); });
    setTimeout(revealAll, 4000);
  }

  /* ---------- the header's three menus (Batch 14): a click, Enter or Space opens one; Escape, a click outside or tabbing out closes it;
     the arrow keys move between its entries. With a mouse, resting on a name opens it too. ---------- */
  var groups = $$(".nv-group");
  var hoverable = window.matchMedia && window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  var wide = function(){ return !window.matchMedia || window.matchMedia("(min-width: 1020px)").matches; };
  function setGroup(g, on){
    var b = $(".nv-btn", g);
    g.classList.toggle("open", on);
    if (b) b.setAttribute("aria-expanded", on ? "true" : "false");
  }
  function closeGroups(except){ groups.forEach(function(g){ if (g !== except && g.classList.contains("open")) setGroup(g, false); }); }
  groups.forEach(function(g){
    var b = $(".nv-btn", g), items = $$(".nv-item", g), opened = 0, hoverT = 0;
    if (!b) return;
    if ($('.nv-item[aria-current="page"]', g)) g.classList.add("has-cur");   // the menu that holds this page shows it
    b.addEventListener("click", function(){
      if (g.classList.contains("open") && Date.now() - opened < 450) return;   // just opened by the pointer resting on it: a click keeps it open
      var on = !g.classList.contains("open");
      closeGroups(g); setGroup(g, on);
    });
    b.addEventListener("keydown", function(e){
      // stopPropagation: the group's own handler below would see the first entry focused and move on to the second
      if (e.key === "ArrowDown" && items.length) { e.preventDefault(); e.stopPropagation(); closeGroups(g); setGroup(g, true); items[0].focus(); }
    });
    g.addEventListener("keydown", function(e){
      var i = items.indexOf(document.activeElement);
      if (e.key === "Escape" && g.classList.contains("open")) { e.preventDefault(); setGroup(g, false); b.focus(); return; }
      if (i < 0) return;
      if (e.key === "ArrowDown") { e.preventDefault(); items[(i + 1) % items.length].focus(); }
      else if (e.key === "ArrowUp") { e.preventDefault(); if (i === 0) b.focus(); else items[i - 1].focus(); }
      else if (e.key === "Home") { e.preventDefault(); items[0].focus(); }
      else if (e.key === "End") { e.preventDefault(); items[items.length - 1].focus(); }
    });
    g.addEventListener("focusout", function(e){ if (wide() && (!e.relatedTarget || !g.contains(e.relatedTarget))) setGroup(g, false); });
    if (hoverable) {
      g.addEventListener("mouseenter", function(){ if (!wide()) return; clearTimeout(hoverT); hoverT = setTimeout(function(){ if (!g.classList.contains("open")) { closeGroups(g); setGroup(g, true); opened = Date.now(); } }, 90); });
      g.addEventListener("mouseleave", function(){ if (!wide()) return; clearTimeout(hoverT); hoverT = setTimeout(function(){ if (!g.contains(document.activeElement)) setGroup(g, false); }, 260); });
    }
  });
  document.addEventListener("click", function(e){ if (wide() && !(e.target.closest && e.target.closest(".nv-group"))) closeGroups(null); });

  /* ---------- the phone menu: a sheet with the three groups open; the page behind it does not scroll, and Tab stays inside ---------- */
  var nav = $("#siteNav"), burger = $("#burger");
  if (nav && burger) {
    var shut = function(back){
      if (!nav.classList.contains("open")) return;
      nav.classList.remove("open"); burger.setAttribute("aria-expanded", "false");
      document.documentElement.classList.remove("nav-lock");
      if (back) burger.focus();
    };
    burger.addEventListener("click", function(){
      var o = nav.classList.toggle("open");
      burger.setAttribute("aria-expanded", o ? "true" : "false");
      document.documentElement.classList.toggle("nav-lock", o);
    });
    $$("#navLinks a").forEach(function(a){ a.addEventListener("click", function(){ shut(false); closeGroups(null); }); });
    document.addEventListener("keydown", function(e){
      if (e.key === "Escape") { shut(true); closeGroups(null); return; }
      if (e.key !== "Tab" || !nav.classList.contains("open") || wide()) return;
      var f = [burger].concat($$("#navLinks a")).filter(function(x){ return x.offsetParent !== null; });
      var i = f.indexOf(document.activeElement);
      if (e.shiftKey && i <= 0) { e.preventDefault(); f[f.length - 1].focus(); }
      else if (!e.shiftKey && (i === f.length - 1 || i < 0)) { e.preventDefault(); f[0].focus(); }
    });
    // turning a phone sideways past the desktop width leaves no sheet behind
    window.addEventListener("resize", function(){ if (wide()) shut(false); });
  }

  /* ---------- the language menu: every language is its own server-rendered page, so the control only navigates ---------- */
  var wrap = $("#langWrap");
  if (wrap) {
    var btn = $("#langBtn"), menu = $("#langMenu"), code = $("#langCode"), flag = $("#langFlag");
    var opts = $$(".lang-opt", menu);
    var here = location.pathname.replace(/\/+$/, "") || "/";
    // Ukrainian is not in the menu (its pages are kept for old links): show its code, without a flag
    if (!opts.some(function(o){ return o.getAttribute("data-lang") === lang; })) { code.textContent = lang.toUpperCase(); btn.classList.add("no-flag"); }
    var close = function(){ wrap.classList.remove("open"); btn.setAttribute("aria-expanded", "false"); };
    var open = function(){ wrap.classList.add("open"); btn.setAttribute("aria-expanded", "true"); };
    opts.forEach(function(o){
      var on = o.getAttribute("data-lang") === lang;
      o.setAttribute("aria-selected", String(on));
      if (on) {
        code.textContent = lang.toUpperCase();
        var lf = $("svg.lf", o);
        flag.innerHTML = lf ? lf.outerHTML : "";
        btn.classList.toggle("no-flag", !lf);
      }
      o.addEventListener("click", function(){
        var target = o.getAttribute("data-path");
        try { localStorage.setItem("voltmira_lang", o.getAttribute("data-lang")); } catch (e) {}
        document.cookie = "voltmira_lang=" + o.getAttribute("data-lang") + "; path=/; max-age=31536000; samesite=lax";
        if (target !== here) location.assign(target); else close();
      });
    });
    btn.addEventListener("click", function(e){ e.stopPropagation(); wrap.classList.contains("open") ? close() : open(); });
    document.addEventListener("click", function(e){ if (!wrap.contains(e.target)) close(); });
    document.addEventListener("keydown", function(e){ if (e.key === "Escape") close(); });
  }

  /* ---------- My VoltMira entry points: signed in or not, and the language the visitor is reading ---------- */
  var mine = $$(".nav-account");
  if (mine.length) {
    var signedIn = /(?:^|;\s*)vm_my=1(?:;|$)/.test(document.cookie);   // a plain marker cookie (no identity in it): the server decides who anyone is
    mine.forEach(function(a){
      if (signedIn) { a.setAttribute("href", "/my"); if (a.classList.contains("nav-signin") || a.classList.contains("only-m") || a.classList.contains("keep-link") || (a.closest && a.closest("footer"))) a.textContent = "My VoltMira"; }
      a.addEventListener("click", function(){
        if (lang === "ro" || lang === "en" || lang === "ru") document.cookie = "voltmira_lang=" + lang + "; path=/; max-age=31536000; samesite=lax";
      });
    });
  }
})();
