/* VoltMira: the address picker of Discover and /verify (2026-12-06). The same OpenStreetMap search as the offer editor
   (components/AddressField.jsx, /api/geocode-suggest): after three letters it lists real places in the country the page has chosen, and a pick
   fixes the exact coordinates, so the estimate and the check use the place the person chose instead of the geocoder's guess for the text.
   A small map tile then shows the pin. Typing past a pick drops it. When the search cannot answer, the field is a plain text box as before.

   It wraps the page's own #ckAddr input at run time, so the markup of the field is unchanged. The pages read the pick with
   window.VMAddr.place(): { lat, lon, label } while the field still says what was picked, else null. */
(function(){
  "use strict";
  var inp = document.getElementById("ckAddr");
  if (!inp || inp.getAttribute("data-ac") || !window.fetch) return;
  inp.setAttribute("data-ac", "1");

  var lang = String(document.documentElement.lang || "ro").slice(0, 2);
  var W = ({
    ro: { list: "Adrese găsite", none: "Nicio potrivire exactă. Estimarea caută adresa așa cum e scrisă.", map: "Locul ales pe hartă" },
    en: { list: "Addresses found", none: "No exact match. The estimate will look for the address as typed.", map: "The chosen place on the map" },
    ru: { list: "Найденные адреса", none: "Точного совпадения нет. Расчёт найдёт адрес так, как он написан.", map: "Выбранное место на карте" }
  })[lang] || null;
  if (!W) W = { list: "Addresses found", none: "No exact match. The estimate will look for the address as typed.", map: "The chosen place on the map" };

  /* ---- markup: a wrapper for the list, the list, and the map under the field ---- */
  var wrap = document.createElement("div");
  wrap.className = "ac";
  inp.parentNode.insertBefore(wrap, inp);
  wrap.appendChild(inp);
  var list = document.createElement("ul");
  list.className = "ac-list";
  list.id = "ckAddrList";
  list.setAttribute("role", "listbox");
  list.setAttribute("aria-label", W.list);
  list.hidden = true;
  wrap.appendChild(list);
  var pin = document.createElement("div");
  pin.className = "ac-pin";
  pin.setAttribute("role", "img");
  pin.setAttribute("aria-label", W.map);
  pin.hidden = true;
  wrap.parentNode.insertBefore(pin, wrap.nextSibling);
  inp.setAttribute("role", "combobox");
  inp.setAttribute("aria-autocomplete", "list");
  inp.setAttribute("aria-expanded", "false");
  inp.setAttribute("aria-controls", "ckAddrList");
  inp.spellcheck = false;   // street names are not dictionary words

  var results = [], active = -1, picked = null, timer = 0, seq = 0, cache = {};

  /* the country the page has chosen: Discover's switch or the check's select; both when neither is there */
  function country(){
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
      inp.setAttribute("aria-activedescendant", "ckAddrOpt" + i);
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
      li.id = "ckAddrOpt" + i;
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
    picked = { lat: r.lat, lon: r.lon, label: label(r) };
    inp.value = picked.label;
    inp.removeAttribute("aria-invalid");
    open(false);
    drawPin();
    tell();
  }
  function tell(){
    try { inp.dispatchEvent(new CustomEvent("vm:place", { bubbles: true, detail: picked })); } catch (e) { /* an old browser: the pages ask VMAddr.place() anyway */ }
  }

  function search(){
    var q = inp.value.trim();
    if (picked && q === picked.label) return;
    if (picked) { picked = null; drawPin(); tell(); }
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
    if (picked && inp.value.trim() !== picked.label) { picked = null; drawPin(); tell(); }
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
  // a new country means new places: forget the list (the pick stays only if the page keeps the same text)
  document.addEventListener("click", function(e){
    var t = e.target && e.target.closest ? e.target.closest("#ckSeg [role=radio]") : null;
    if (t) { results = []; open(false); }
  });
  if (inp.form) inp.form.addEventListener("submit", function(){ clearTimeout(timer); seq++; open(false); });
  var sel = document.getElementById("ckCountry");
  if (sel) sel.addEventListener("change", function(){ results = []; open(false); });

  /* ---- the map: OpenStreetMap tiles at street level with the pin in the middle (no key; credit shown) ---- */
  function drawPin(){
    pin.innerHTML = "";
    if (!picked) { pin.hidden = true; return; }
    pin.hidden = false;
    var z = 17, n = Math.pow(2, z);
    var x = (picked.lon + 180) / 360 * n;
    var rad = picked.lat * Math.PI / 180;
    var y = (1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2 * n;
    var px = x * 256, py = y * 256;                     // the place, in pixels of the whole map
    var w = pin.clientWidth || 320, h = pin.clientHeight || 120;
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
        img.src = "https://tile.openstreetmap.org/" + z + "/" + ((tx % n) + n) % n + "/" + ty + ".png";
        img.style.left = Math.round(tx * 256 - left) + "px";
        img.style.top = Math.round(ty * 256 - top) + "px";
        img.onerror = function(){ this.style.visibility = "hidden"; };
        tiles.appendChild(img);
      }
    }
    pin.appendChild(tiles);
    var svgNS = "http://www.w3.org/2000/svg";
    var svg = document.createElementNS(svgNS, "svg");
    svg.setAttribute("class", "ac-mark");
    svg.setAttribute("width", "22"); svg.setAttribute("height", "28"); svg.setAttribute("viewBox", "0 0 22 28"); svg.setAttribute("aria-hidden", "true");
    var path = document.createElementNS(svgNS, "path");
    path.setAttribute("d", "M11 27C11 27 20 16.5 20 10.5C20 5.26 15.97 1 11 1C6.03 1 2 5.26 2 10.5C2 16.5 11 27 11 27Z");
    path.setAttribute("fill", "#1E6B4E"); path.setAttribute("stroke", "#fff"); path.setAttribute("stroke-width", "1.6");
    var dot = document.createElementNS(svgNS, "circle");
    dot.setAttribute("cx", "11"); dot.setAttribute("cy", "10.5"); dot.setAttribute("r", "3.6"); dot.setAttribute("fill", "#fff");
    svg.appendChild(path); svg.appendChild(dot);
    pin.appendChild(svg);
    var foot = document.createElement("div");
    foot.className = "ac-foot";
    var at = document.createElement("span");
    at.textContent = picked.lat.toFixed(5) + ", " + picked.lon.toFixed(5);
    var cr = document.createElement("a");
    cr.href = "https://www.openstreetmap.org/copyright";
    cr.target = "_blank"; cr.rel = "noopener";
    cr.textContent = "© OpenStreetMap";
    foot.appendChild(at); foot.appendChild(cr);
    pin.appendChild(foot);
  }

  window.VMAddr = {
    /** the picked place while the field still says it, else null */
    place: function(){ return picked && inp.value.trim() === picked.label ? { lat: picked.lat, lon: picked.lon, label: picked.label } : null; },
    /** a place known already (a saved property with its pin): shown as if it had been picked */
    set: function(p){
      if (!p || !isFinite(p.lat) || !isFinite(p.lon)) return;
      picked = { lat: Number(p.lat), lon: Number(p.lon), label: String(p.label || inp.value).trim() };
      inp.value = picked.label;
      drawPin();
    }
  };
})();
