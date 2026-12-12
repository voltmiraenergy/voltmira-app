/* VoltMira: the address picker of the homepage, Discover and /verify (2026-12-06, map 2026-12-07). The same OpenStreetMap search as the
   offer editor (components/AddressField.jsx, /api/geocode-suggest): after three letters it lists real places in the country the page has
   chosen, and a pick fixes the exact coordinates, so the estimate and the check use the place the person chose instead of the geocoder's
   guess for the text. Typing past a pick drops it. When the search cannot answer, the field is a plain text box as before.

   After a pick, a map of the place opens under the field: satellite pictures by default (Esri, the same source as the editor's roof
   designer), street map on a switch, with a pin fixed in the middle. The person moves the map until the pin sits on their roof, and the
   point under the pin is the place from then on. Leaflet is loaded from this site (public/landing/vendor/leaflet, scripts/vendor-leaflet.mjs)
   only after a pick, so the first screen loads nothing extra; when it cannot load, a still picture of the place is shown instead.

   It wraps fields at run time, so their markup is unchanged: the page's #ckAddr, and any input marked data-addrpick
   (data-addrpick="nomap" for a field that only picks, like the homepage's, which hands the place to Discover).
   The pages read a pick with window.VMAddr.place(): { lat, lon, label, cc } while the field still says what was picked, else null.
   VMAddr.place(input) and VMAddr.set(place, input) name a field; without one they mean the page's main field. */
(function(){
  "use strict";
  if (!window.fetch) return;

  var lang = String(document.documentElement.lang || "ro").slice(0, 2);
  var EN = { list: "Addresses found", none: "No exact match. The estimate will look for the address as typed.", map: "Map of the chosen place",
    hint: "Move the map until the pin sits on your roof.", sat: "Satellite", street: "Map", layers: "Map type", zin: "Zoom in", zout: "Zoom out" };
  var W = ({
    ro: { list: "Adrese găsite", none: "Nicio potrivire exactă. Estimarea caută adresa așa cum e scrisă.", map: "Harta locului ales",
      hint: "Mută harta până când acul e pe acoperișul tău.", sat: "Satelit", street: "Hartă", layers: "Tipul hărții", zin: "Mărește", zout: "Micșorează" },
    en: EN,
    ru: { list: "Найденные адреса", none: "Точного совпадения нет. Расчёт найдёт адрес так, как он написан.", map: "Карта выбранного места",
      hint: "Двигайте карту, пока булавка не окажется на вашей крыше.", sat: "Спутник", street: "Карта", layers: "Тип карты", zin: "Приблизить", zout: "Отдалить" }
  })[lang] || EN;

  /* the map pictures: Esri World Imagery with its road and place names on top, or OpenStreetMap. Every page that shows the map lets these
     two hosts serve pictures (lib/csp.js); nothing is sent to them but the tile addresses. */
  var ESRI = "https://server.arcgisonline.com/ArcGIS/rest/services/";
  var SAT = ESRI + "World_Imagery/MapServer/tile/{z}/{y}/{x}";
  var SAT_ROADS = ESRI + "Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}";
  var SAT_NAMES = ESRI + "Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}";
  var OSM = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
  var SAT_CREDIT = 'Imagini © <a href="https://www.esri.com/" target="_blank" rel="noopener">Esri</a>, Maxar, Earthstar Geographics';
  var OSM_CREDIT = '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>';
  if (lang !== "ro") SAT_CREDIT = SAT_CREDIT.replace("Imagini", lang === "ru" ? "Снимки" : "Imagery");
  var LEAFLET = "/landing/vendor/leaflet/";

  /* Leaflet, once per page, only when a map is first needed. A failure is kept: the still picture stays and nothing is tried again. */
  var leafletP = null;
  function loadLeaflet(){
    if (window.L && window.L.map) return Promise.resolve(window.L);
    if (leafletP) return leafletP;
    leafletP = new Promise(function(resolve, reject){
      var left = 2, done = false;
      var timer = setTimeout(function(){ finish(new Error("timeout")); }, 12000);
      function finish(err){
        if (done) return;
        if (err) { done = true; clearTimeout(timer); reject(err); return; }
        if (--left) return;
        done = true; clearTimeout(timer);
        if (window.L && window.L.map) resolve(window.L); else reject(new Error("no leaflet"));
      }
      var css = document.createElement("link");
      css.rel = "stylesheet"; css.href = LEAFLET + "leaflet.css";
      css.onload = function(){ finish(); }; css.onerror = function(){ finish(new Error("css")); };
      document.head.appendChild(css);
      var js = document.createElement("script");
      js.src = LEAFLET + "leaflet.js"; js.async = true;
      js.onload = function(){ finish(); }; js.onerror = function(){ finish(new Error("js")); };
      document.head.appendChild(js);
    });
    return leafletP;
  }

  var SVG = "http://www.w3.org/2000/svg";
  function pinMark(){
    var svg = document.createElementNS(SVG, "svg");
    svg.setAttribute("class", "ac-mark");
    svg.setAttribute("width", "22"); svg.setAttribute("height", "28"); svg.setAttribute("viewBox", "0 0 22 28"); svg.setAttribute("aria-hidden", "true");
    var path = document.createElementNS(SVG, "path");
    path.setAttribute("d", "M11 27C11 27 20 16.5 20 10.5C20 5.26 15.97 1 11 1C6.03 1 2 5.26 2 10.5C2 16.5 11 27 11 27Z");
    path.setAttribute("fill", "#1E6B4E"); path.setAttribute("stroke", "#fff"); path.setAttribute("stroke-width", "1.6");
    var dot = document.createElementNS(SVG, "circle");
    dot.setAttribute("cx", "11"); dot.setAttribute("cy", "10.5"); dot.setAttribute("r", "3.6"); dot.setAttribute("fill", "#fff");
    svg.appendChild(path); svg.appendChild(dot);
    return svg;
  }
  var round6 = function(v){ return Math.round(v * 1e6) / 1e6; };

  var fields = [];
  function attach(inp, withMap){
    if (!inp || inp.getAttribute("data-ac")) return null;
    inp.setAttribute("data-ac", "1");
    var uid = inp.id || ("vmAddr" + fields.length);
    if (!inp.id) inp.id = uid;

    /* ---- markup: a wrapper for the list, the list, and the map under the field ---- */
    var wrap = document.createElement("div");
    wrap.className = "ac";
    inp.parentNode.insertBefore(wrap, inp);
    wrap.appendChild(inp);
    var list = document.createElement("ul");
    list.className = "ac-list";
    list.id = uid + "List";
    list.setAttribute("role", "listbox");
    list.setAttribute("aria-label", W.list);
    list.hidden = true;
    wrap.appendChild(list);
    inp.setAttribute("role", "combobox");
    inp.setAttribute("aria-autocomplete", "list");
    inp.setAttribute("aria-expanded", "false");
    inp.setAttribute("aria-controls", list.id);
    inp.spellcheck = false;   // street names are not dictionary words

    var box = null, canvas = null, foot = null, say = null, at = null, map = null, layers = null, switchBtns = [];
    if (withMap) {
      box = document.createElement("div");
      box.className = "ac-map";
      box.setAttribute("role", "group");
      box.setAttribute("aria-label", W.map);
      canvas = document.createElement("div");
      canvas.className = "ac-canvas";
      box.appendChild(canvas);
      box.appendChild(pinMark());
      foot = document.createElement("p");
      foot.className = "ac-hint";
      say = document.createElement("span");
      say.textContent = W.hint;
      at = document.createElement("span");
      at.className = "ac-at";
      foot.appendChild(say); foot.appendChild(at);
      box.hidden = true; foot.hidden = true;
      wrap.parentNode.insertBefore(foot, wrap.nextSibling);
      wrap.parentNode.insertBefore(box, wrap.nextSibling);
    }

    var results = [], active = -1, picked = null, timer = 0, seq = 0, cache = {};

    /* the country the page has chosen: Discover's switch, the check's select, or the field's own data-country; both when none says */
    function country(){
      var own = inp.getAttribute("data-country");
      if (own) return own.toLowerCase();
      if (inp.id !== "ckAddr") return "";
      var b = document.querySelector('#ckSeg [aria-checked="true"]');
      var c = b ? b.getAttribute("data-country") : (document.getElementById("ckCountry") || {}).value;
      return c === "RO" ? "ro" : c === "MD" ? "md" : "";
    }
    /* "Strada Ceucari 2/4, Chișinău": the street and number, and the town that tells two same-named streets apart */
    function label(r){
      var street = r.road ? r.road + (r.houseNumber ? " " + r.houseNumber : "") : String(r.display || "").split(",")[0].trim();
      var parts = [street, r.locality].filter(function(p, i, a){ return p && a.indexOf(p) === i; });
      return parts.join(", ") || String(r.display || "").split(",").slice(0, 2).join(",").trim();
    }
    function second(r){ return [r.region, r.country].filter(function(p, i, a){ return p && a.indexOf(p) === i && p !== r.locality; }).join(", "); }

    function open(on){
      list.hidden = !on;
      inp.setAttribute("aria-expanded", on ? "true" : "false");
      if (!on) { active = -1; inp.removeAttribute("aria-activedescendant"); }
    }
    function highlight(i){
      active = i;
      [].forEach.call(list.children, function(li, j){ li.setAttribute("aria-selected", j === i ? "true" : "false"); });
      if (i >= 0) {
        inp.setAttribute("aria-activedescendant", uid + "Opt" + i);
        var li = list.children[i];
        if (li && li.scrollIntoView) li.scrollIntoView({ block: "nearest" });
      } else inp.removeAttribute("aria-activedescendant");
    }
    function render(){
      list.innerHTML = "";
      active = -1;
      if (!results.length) {
        var none = document.createElement("li");
        none.className = "ac-none";
        none.setAttribute("aria-disabled", "true");
        none.textContent = W.none;
        list.appendChild(none);
        open(true);
        return;
      }
      results.forEach(function(r, i){
        var li = document.createElement("li");
        li.id = uid + "Opt" + i;
        li.setAttribute("role", "option");
        li.setAttribute("aria-selected", "false");
        var b = document.createElement("b"); b.textContent = label(r); li.appendChild(b);
        var s = second(r);
        if (s) { var sp = document.createElement("span"); sp.textContent = s; li.appendChild(sp); }
        // pointerdown keeps the focus in the field (no blur, so the list stays); the click, from a mouse or a finger, picks
        li.addEventListener("pointerdown", function(e){ e.preventDefault(); });
        li.addEventListener("mousedown", function(e){ e.preventDefault(); });
        li.addEventListener("click", function(){ choose(i); });
        li.addEventListener("mousemove", function(){ if (active !== i) highlight(i); });
        list.appendChild(li);
      });
      open(true);
    }
    function choose(i){
      var r = results[i];
      if (!r) return;
      picked = { lat: r.lat, lon: r.lon, label: label(r), cc: r.countryCode || "" };
      inp.value = picked.label;
      inp.removeAttribute("aria-invalid");
      open(false);
      show();
      tell();
    }
    function tell(){
      try { inp.dispatchEvent(new CustomEvent("vm:place", { bubbles: true, detail: picked })); } catch (e) { /* an old browser: the pages ask VMAddr.place() anyway */ }
    }

    function search(){
      var q = inp.value.trim();
      if (picked && q === picked.label) return;
      if (picked) { picked = null; show(); tell(); }
      if (q.length < 3) { results = []; open(false); return; }
      var c = country(), key = c + "|" + q.toLowerCase();
      if (cache[key]) { results = cache[key]; if (document.activeElement === inp) render(); return; }
      var mine = ++seq;
      fetch("/api/geocode-suggest?q=" + encodeURIComponent(q) + (c ? "&country=" + c : ""), { headers: { Accept: "application/json" } })
        .then(function(res){ return res.ok ? res.json() : null; })
        .then(function(body){
          if (mine !== seq) return;
          // a refusal (too many searches, the geocoder down) says nothing: the field works as a plain text box
          if (!body || !Array.isArray(body.results)) { results = []; open(false); return; }
          results = cache[key] = body.results.filter(function(r){ return isFinite(r.lat) && isFinite(r.lon); }).slice(0, 6);
          if (document.activeElement === inp) render();
        })
        .catch(function(){ if (mine === seq) { results = []; open(false); } });
    }

    inp.addEventListener("input", function(){
      clearTimeout(timer);
      if (picked && inp.value.trim() !== picked.label) { picked = null; show(); tell(); }
      timer = setTimeout(search, 500);   // a pause in typing, not every letter: the geocoder is a shared free service
    });
    inp.addEventListener("keydown", function(e){
      if (e.key === "Escape" && !list.hidden) { e.preventDefault(); open(false); return; }
      if (list.hidden || !results.length) return;
      if (e.key === "ArrowDown") { e.preventDefault(); highlight((active + 1) % results.length); }
      else if (e.key === "ArrowUp") { e.preventDefault(); highlight(active <= 0 ? results.length - 1 : active - 1); }
      else if (e.key === "Enter" && active >= 0) { e.preventDefault(); choose(active); }
    });
    inp.addEventListener("blur", function(){ setTimeout(function(){ if (document.activeElement !== inp) open(false); }, 120); });
    inp.addEventListener("focus", function(){ if (!picked && results.length && inp.value.trim().length >= 3) render(); });
    if (inp.id === "ckAddr") {
      // a new country means new places: forget the list (the pick stays only if the page keeps the same text)
      document.addEventListener("click", function(e){
        var t = e.target && e.target.closest ? e.target.closest("#ckSeg [role=radio]") : null;
        if (t) { results = []; open(false); }
      });
      var sel = document.getElementById("ckCountry");
      if (sel) sel.addEventListener("change", function(){ results = []; open(false); });
    }
    if (inp.form) inp.form.addEventListener("submit", function(){ clearTimeout(timer); seq++; open(false); });

    /* ---- the map ---- */
    function coords(){ if (at && picked) at.textContent = picked.lat.toFixed(5) + ", " + picked.lon.toFixed(5); }
    function show(){
      if (!box) return;
      if (!picked) { box.hidden = true; foot.hidden = true; return; }
      box.hidden = false; foot.hidden = false;
      say.hidden = !map;   // "move the map" only once it can move
      coords();
      if (map) { map.invalidateSize(); map.setView([picked.lat, picked.lon], Math.max(map.getZoom(), 18), { animate: false }); return; }
      still();
      loadLeaflet().then(function(L){ if (picked && !map) live(L); }, function(){ /* the still picture stays */ });
    }
    /* the still picture: satellite tiles at street level around the place, drawn at once, and kept if Leaflet cannot load */
    function still(){
      canvas.innerHTML = "";
      var z = 18, n = Math.pow(2, z);
      var x = (picked.lon + 180) / 360 * n;
      var rad = picked.lat * Math.PI / 180;
      var y = (1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2 * n;
      var px = x * 256, py = y * 256;                     // the place, in pixels of the whole map
      var w = box.clientWidth || 600, h = box.clientHeight || 320;
      var left = px - w / 2, top = py - h / 2;            // the box's corner, in the same pixels
      var tiles = document.createElement("div");
      tiles.className = "ac-tiles";
      for (var ty = Math.floor(top / 256); ty <= Math.floor((top + h) / 256); ty++) {
        for (var tx = Math.floor(left / 256); tx <= Math.floor((left + w) / 256); tx++) {
          var img = document.createElement("img");
          img.alt = "";
          img.width = 256; img.height = 256;
          img.decoding = "async";
          img.referrerPolicy = "strict-origin-when-cross-origin";
          img.src = SAT.replace("{z}", z).replace("{y}", ty).replace("{x}", ((tx % n) + n) % n);
          img.style.left = Math.round(tx * 256 - left) + "px";
          img.style.top = Math.round(ty * 256 - top) + "px";
          img.onerror = function(){ this.style.visibility = "hidden"; };
          tiles.appendChild(img);
        }
      }
      canvas.appendChild(tiles);
      var cr = document.createElement("div");
      cr.className = "ac-credit";
      cr.innerHTML = SAT_CREDIT;
      canvas.appendChild(cr);
    }
    /* the live map: the pin stays in the middle, the map moves under it, and the point under the pin becomes the place */
    function live(L){
      canvas.innerHTML = "";
      var tile = { maxZoom: 19, referrerPolicy: "strict-origin-when-cross-origin" };
      var ext = function(o){ var r = {}; for (var k in tile) r[k] = tile[k]; for (var j in o) r[j] = o[j]; return r; };
      var sat = L.layerGroup([
        L.tileLayer(SAT, ext({ maxNativeZoom: 18, attribution: SAT_CREDIT })),
        L.tileLayer(SAT_ROADS, ext({ maxNativeZoom: 18 })),
        L.tileLayer(SAT_NAMES, ext({ maxNativeZoom: 18 }))
      ]);
      var street = L.tileLayer(OSM, ext({ maxNativeZoom: 19, attribution: OSM_CREDIT }));
      map = L.map(canvas, {
        center: [picked.lat, picked.lon], zoom: 18, minZoom: 6, maxZoom: 19,
        zoomControl: false, attributionControl: true,
        scrollWheelZoom: false,          // the page scrolls past the map; the buttons, a pinch or a double tap zoom
        doubleClickZoom: "center", touchZoom: "center",   // zooming keeps the point under the pin
        keyboard: true, keyboardPanDelta: 60
      });
      map.attributionControl.setPrefix(false);
      L.control.zoom({ position: "topright", zoomInTitle: W.zin, zoomOutTitle: W.zout }).addTo(map);
      layers = { sat: sat, street: street, on: "sat" };
      sat.addTo(map);
      map.on("moveend", function(){
        if (!picked) return;
        var c = map.getCenter();
        var lat = round6(c.lat), lon = round6(c.wrap().lng);
        if (lat === picked.lat && lon === picked.lon) return;
        picked.lat = lat; picked.lon = lon; picked.moved = true;
        coords(); tell();
      });
      /* Satellite | Map: two buttons over the map's corner */
      var sw = document.createElement("div");
      sw.className = "ac-layers";
      sw.setAttribute("role", "group");
      sw.setAttribute("aria-label", W.layers);
      [["sat", W.sat], ["street", W.street]].forEach(function(o){
        var b = document.createElement("button");
        b.type = "button"; b.textContent = o[1];
        b.setAttribute("aria-pressed", o[0] === "sat" ? "true" : "false");
        b.addEventListener("click", function(){ setLayer(o[0]); });
        switchBtns.push([o[0], b]);
        sw.appendChild(b);
      });
      box.appendChild(sw);
      say.hidden = false;
      setTimeout(function(){ if (map) map.invalidateSize(); }, 0);
    }
    function setLayer(which){
      if (!map || !layers || layers.on === which) return;
      map.removeLayer(layers[layers.on]);
      layers[which].addTo(map);
      layers.on = which;
      switchBtns.forEach(function(p){ p[1].setAttribute("aria-pressed", p[0] === which ? "true" : "false"); });
    }

    var ctrl = {
      input: inp,
      /** the picked place while the field still says it, else null */
      place: function(){ return picked && inp.value.trim() === picked.label ? { lat: picked.lat, lon: picked.lon, label: picked.label, cc: picked.cc || "" } : null; },
      /** a place known already (a saved property with its pin, or the homepage's pick): shown as if it had been picked */
      set: function(p){
        if (!p || !isFinite(p.lat) || !isFinite(p.lon)) return;
        picked = { lat: Number(p.lat), lon: Number(p.lon), label: String(p.label || inp.value).trim(), cc: String(p.cc || "") };
        inp.value = picked.label;
        show();
      }
    };
    fields.push(ctrl);
    return ctrl;
  }

  attach(document.getElementById("ckAddr"), true);
  [].forEach.call(document.querySelectorAll("input[data-addrpick]"), function(inp){ attach(inp, inp.getAttribute("data-addrpick") !== "nomap"); });
  if (!fields.length) return;

  function ctrlFor(el){
    if (!el) return fields[0];
    for (var i = 0; i < fields.length; i++) if (fields[i].input === el) return fields[i];
    return null;
  }
  window.VMAddr = {
    place: function(el){ var c = ctrlFor(el); return c ? c.place() : null; },
    set: function(p, el){ var c = ctrlFor(el); if (c) c.set(p); }
  };
})();
