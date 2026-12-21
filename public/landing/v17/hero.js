/* VoltMira: the homepage's first screen (Batch 14, 2026-12-07; the video gave way to a still photo in Batch 15, 2026-12-21).

   The address. The field is the shared picker (public/landing/v12/addrpick.js, data-addrpick="nomap"). "See your roof" opens Discover
   with the address and, when one was picked from the list, its exact point and country, in the #fragment of the link: a fragment never
   reaches a server log or the analytics, and Discover clears it once read (public/landing/v12/discover.js). */
(function(){
  "use strict";
  /* ---------- the address ---------- */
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
