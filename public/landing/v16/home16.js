// public/landing/v16/home16.js: the homepage v16's own behaviour.
//  - The drop zones take the offer itself: the chosen or dropped file is kept in this browser's IndexedDB for one hop and the offer check
//    (/verify) opens with it already loaded (app/_verify/handoff.js reads it under the same names). Nothing is uploaded from here.
//    Where automatic reading is switched off (/api/offer-read), the zones say so and send the person to type the numbers instead.
//  - The eight questions: copy them, send them on WhatsApp from the person's own phone, or print them.
(function () {
  "use strict";
  var DB = "voltmira-handoff", STORE = "h", KEY = "offer";
  var OK_EXT = /\.(pdf|xlsx|csv|tsv)$/i, MAX_BYTES = 25 * 1024 * 1024;

  function put(file) {
    return new Promise(function (resolve) {
      try {
        if (!window.indexedDB) return resolve(false);
        var req = window.indexedDB.open(DB, 1);
        req.onupgradeneeded = function () { if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE); };
        req.onerror = function () { resolve(false); };
        req.onblocked = function () { resolve(false); };
        req.onsuccess = function () {
          try {
            var tx = req.result.transaction(STORE, "readwrite");
            tx.objectStore(STORE).put({ file: file, at: Date.now() }, KEY);
            tx.oncomplete = function () { resolve(true); };
            tx.onerror = function () { resolve(false); };
          } catch (e) { resolve(false); }
        };
      } catch (e) { resolve(false); }
    });
  }

  var zones = Array.prototype.slice.call(document.querySelectorAll("[data-drop]"));
  function take(zone, file) {
    var err = zone.querySelector("[data-err]");
    if (err) err.hidden = true;
    if (!file) return;
    if (!OK_EXT.test(file.name || "") || file.size > MAX_BYTES) { if (err) err.hidden = false; return; }
    put(file).then(function () { location.href = zone.getAttribute("data-verify"); });
  }
  zones.forEach(function (zone) {
    var input = zone.querySelector("[data-file]");
    if (input) input.addEventListener("change", function () { var f = input.files && input.files[0]; input.value = ""; take(zone, f); });
    ["dragenter", "dragover"].forEach(function (ev) { zone.addEventListener(ev, function (e) { e.preventDefault(); zone.classList.add("over"); }); });
    ["dragleave", "drop"].forEach(function (ev) { zone.addEventListener(ev, function () { zone.classList.remove("over"); }); });
    zone.addEventListener("drop", function (e) { e.preventDefault(); take(zone, e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]); });
  });
  // the whole first screen accepts a dropped file, not only the box
  var hero = document.getElementById("hero"), heroZone = hero && hero.querySelector("[data-drop]");
  if (hero && heroZone) {
    hero.addEventListener("dragover", function (e) { e.preventDefault(); heroZone.classList.add("over"); });
    hero.addEventListener("drop", function (e) { if (e.target.closest && e.target.closest("[data-drop]")) return; e.preventDefault(); heroZone.classList.remove("over"); take(heroZone, e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0]); });
  }
  // is automatic reading switched on here? If not, the zones send the person to type the numbers
  fetch("/api/offer-read", { headers: { Accept: "application/json" } })
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (j) {
      if (j && j.enabled) return;
      zones.forEach(function (zone) { zone.classList.add("reading-off"); var off = zone.querySelector("[data-off]"); if (off) off.hidden = false; });
    })
    .catch(function () {});

  // ---------- the eight questions
  var list = document.querySelector("[data-qlist]");
  if (!list) return;
  var introEl = document.querySelector("[data-qintro]");
  function text() {
    var qs = Array.prototype.slice.call(list.querySelectorAll("[data-q]")).map(function (n, i) { return (i + 1) + ". " + n.textContent.trim(); });
    return [introEl ? introEl.textContent.trim() : ""].concat(qs).join("\n");
  }
  var live = document.querySelector("[data-qlive]"), copied = document.querySelector("[data-qcopied]");
  var copyBtn = document.querySelector("[data-qcopy]");
  if (copyBtn) copyBtn.addEventListener("click", function () {
    var done = function () { if (live && copied) { live.textContent = copied.textContent; } copyBtn.blur(); };
    try { navigator.clipboard.writeText(text()).then(done, function () {}); } catch (e) { /* the list can be selected by hand */ }
  });
  var wa = document.querySelector("[data-qwa]");
  if (wa) {
    var setWa = function () { wa.href = "https://wa.me/?text=" + encodeURIComponent(text()); };
    setWa();
    ["focus", "mouseenter", "click"].forEach(function (ev) { wa.addEventListener(ev, setWa); });
  }
  var pr = document.querySelector("[data-qprint]");
  if (pr) pr.addEventListener("click", function () {
    var all = Array.prototype.slice.call(list.querySelectorAll("details"));
    var was = all.map(function (d) { return d.open; });
    all.forEach(function (d) { d.open = true; });
    window.print();
    all.forEach(function (d, i) { d.open = was[i]; });
  });
})();
