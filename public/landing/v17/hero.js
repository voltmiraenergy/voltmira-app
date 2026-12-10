/* VoltMira: the homepage's first screen (Batch 14, 2026-12-07).

   1. The video. The page is served with the still frame only (the first frame of the video, in AVIF and WebP), so it is complete without this
      script. The video's files are added here, and only when the visitor's settings allow moving pictures: not with "reduce motion", not with
      data saving on, not on a 2G connection. A phone gets the 960 px files (1.2 MB), a larger screen the 1280 px ones (1.9 MB); WebM first,
      MP4 for the browsers that cannot play it. It plays muted, in a loop, and stops while it is scrolled out of view. The Pause button stays
      (moving pictures longer than five seconds need one), and the choice is remembered.
   2. The address. The field is the shared picker (public/landing/v12/addrpick.js, data-addrpick="nomap"). "See your roof" opens Discover
      with the address and, when one was picked from the list, its exact point and country, in the #fragment of the link: a fragment never
      reaches a server log or the analytics, and Discover clears it once read (public/landing/v12/discover.js). */
(function(){
  "use strict";
  var mm = function(q){ return !!(window.matchMedia && window.matchMedia(q).matches); };

  /* ---------- 1. the video ---------- */
  var video = document.getElementById("heroVideo"), btn = document.getElementById("heroPause");
  var KEY = "vm_hero_paused";
  var stored = function(){ try { return localStorage.getItem(KEY) === "1"; } catch (e) { return false; } };
  var conn = navigator.connection || {};
  var allowed = video && !mm("(prefers-reduced-motion: reduce)") && !conn.saveData && !/(^|-)2g$/.test(String(conn.effectiveType || ""));
  if (allowed) {
    var base = video.getAttribute(mm("(max-width: 700px)") ? "data-narrow" : "data-wide");
    [["webm", "video/webm"], ["mp4", "video/mp4"]].forEach(function(f){
      var s = document.createElement("source");
      s.src = base + "." + f[0]; s.type = f[1];
      video.appendChild(s);
    });
    video.muted = true;                 // set as a property too: some browsers autoplay only what they see is muted
    video.preload = "auto";
    var paused = stored(), inView = true;
    var show = function(){ video.classList.add("on"); };
    video.addEventListener("playing", show);
    var label = function(){
      btn.setAttribute("aria-pressed", paused ? "true" : "false");
      btn.classList.toggle("is-paused", paused);
    };
    var run = function(){
      if (paused || !inView || document.hidden) { video.pause(); return; }
      var p = video.play();
      if (p && p.catch) p.catch(function(){ /* autoplay refused (a power saver): the still frame stays, and Play starts it */ paused = true; label(); });
    };
    video.load();
    if (btn) {
      btn.hidden = false;
      label();
      btn.addEventListener("click", function(){
        paused = !paused;
        try { localStorage.setItem(KEY, paused ? "1" : "0"); } catch (e) { /* private window: remembered for this page only */ }
        label(); run();
      });
    }
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function(es){ inView = es[0].isIntersecting; run(); }, { threshold: 0.05 }).observe(video);
    }
    document.addEventListener("visibilitychange", run);
    run();
  }

  /* ---------- 2. the address ---------- */
  var form = document.getElementById("heroForm"), inp = document.getElementById("heroAddr");
  if (form && inp) {
    form.addEventListener("submit", function(e){
      e.preventDefault();
      var text = inp.value.trim();
      if (!text) { inp.setAttribute("aria-invalid", "true"); inp.focus(); return; }
      inp.removeAttribute("aria-invalid");
      var place = window.VMAddr && window.VMAddr.place ? window.VMAddr.place(inp) : null;
      var frag = "addr=" + encodeURIComponent(text);
      if (place) {
        frag += "&lat=" + encodeURIComponent(place.lat) + "&lon=" + encodeURIComponent(place.lon);
        if (place.cc === "MD" || place.cc === "RO") frag += "&c=" + place.cc;
      }
      location.assign(form.getAttribute("action") + "#" + frag);
    });
    inp.addEventListener("input", function(){ inp.removeAttribute("aria-invalid"); });
  }
})();
