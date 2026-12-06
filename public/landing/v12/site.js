/* VoltMira v12: what every page needs, and nothing else. Reveal on view (with a safety net), the phone menu, the language menu and the My VoltMira links.
   No page needs this script to be readable: the content is in the HTML, and a link is a link. */
(function(){
  "use strict";
  var $ = function(s, r){ return (r || document).querySelector(s); };
  var $$ = function(s, r){ return [].slice.call((r || document).querySelectorAll(s)); };
  var reduce = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var lang = (document.documentElement.getAttribute("lang") || "ro").slice(0, 2);

  /* ---------- reveal on view, with a safety net ---------- */
  var rv = $$(".rv");
  function revealAll(){ rv.forEach(function(n){ n.classList.add("in"); }); }
  if (reduce || !("IntersectionObserver" in window)) revealAll();
  else {
    var io = new IntersectionObserver(function(entries){
      entries.forEach(function(en){ if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); } });
    }, { threshold: 0.08, rootMargin: "0px 0px -6% 0px" });
    rv.forEach(function(n){ io.observe(n); });
    setTimeout(revealAll, 4000);
  }

  /* ---------- the phone menu ---------- */
  var nav = $("#siteNav"), burger = $("#burger");
  if (nav && burger) {
    var shut = function(){ nav.classList.remove("open"); burger.setAttribute("aria-expanded", "false"); };
    burger.addEventListener("click", function(){ var o = nav.classList.toggle("open"); burger.setAttribute("aria-expanded", o ? "true" : "false"); });
    $$("#navLinks a").forEach(function(a){ a.addEventListener("click", shut); });
    document.addEventListener("keydown", function(e){ if (e.key === "Escape") shut(); });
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
