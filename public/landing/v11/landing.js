/* VoltMira landing v11. Two live tools run on the real engine: the estimate (/api/estimate) and the quote check (/api/quote-check).
   Both render their results here from codes and numbers, in the language the page was served in; the sentences come from the
   #jsStrings block (translated on the server like every other string) and the example results from #sampleData, which are the
   real code's output for an example roof and an example offer. Nothing on the page needs this script to be readable. */
(function(){
  "use strict";
  var path = location.pathname.replace(/\/+$/, "");
  var LANG = window.__SSR_LANG || (path === "/en" ? "en" : path === "/ru" ? "ru" : path === "/uk" ? "uk" : "ro");
  var LOCALE = { en: "en-IE", ro: "ro-RO", ru: "ru-RU", uk: "uk-UA" }[LANG] || "en-IE";
  var reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var $ = function(s, r){ return (r || document).querySelector(s); };
  var $$ = function(s, r){ return [].slice.call((r || document).querySelectorAll(s)); };

  var T = {};
  $$("#jsStrings [data-k]").forEach(function(el){ T[el.getAttribute("data-k")] = el.textContent.trim(); });
  var DATA = JSON.parse($("#sampleData").textContent);

  /* ---------- locale-aware numbers ---------- */
  function num(v, d){ d = d || 0; return new Intl.NumberFormat(LOCALE, { minimumFractionDigits: d, maximumFractionDigits: d }).format(v); }
  function money(v, cur, signed){
    try {
      return new Intl.NumberFormat(LOCALE, { style: "currency", currency: cur || "EUR", currencyDisplay: cur === "EUR" || !cur || (cur === "RON" && LANG === "ro") ? "narrowSymbol" : "code", maximumFractionDigits: 0, minimumFractionDigits: 0, signDisplay: signed ? "exceptZero" : "auto" }).format(v);
    } catch (e) { return (signed && v > 0 ? "+" : "") + num(v) + " " + (cur || "EUR"); }
  }
  function fill(s, o){ return String(s || "").replace(/\{(\w+)\}/g, function(_, k){ return o[k] != null ? o[k] : ""; }); }
  function el(tag, cls, parent, text){
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    if (parent) parent.appendChild(n);
    return n;
  }
  /* A number typed by a person: spaces and a decimal comma are fine. Blank is null, nonsense is NaN. */
  function readNum(v){
    var s = String(v == null ? "" : v).replace(/\s/g, "").replace(",", ".");
    if (s === "") return null;
    var n = Number(s);
    return isFinite(n) ? n : NaN;
  }
  function shortLoc(s){
    var parts = String(s || "").split(",").map(function(p){ return p.trim(); }).filter(Boolean);
    // OSM display names run long (house number, street, district, region, postcode, country); the street and the town are what a person checks.
    var keep = parts.filter(function(p, i, all){
      return all.indexOf(p) === i && !/^\d{3,}|^MD-\d|^\d+(\/\d+)?$|sectorul|Zona Metropolitan|România|Romania|Moldova|Municipiul/i.test(p);
    });
    if (!keep.length) return parts.slice(0, 2).join(", ");
    return (keep.length > 2 ? keep.slice(0, 2).concat(keep[keep.length - 1]) : keep).join(", ");
  }

  /* ---------- reveal on view, with a safety net ---------- */
  var rvEls = $$(".rv");
  function revealAll(){ rvEls.forEach(function(el){ el.classList.add("in"); }); }
  if (reduce || !("IntersectionObserver" in window)) { revealAll(); }
  else {
    var io = new IntersectionObserver(function(entries){
      entries.forEach(function(en){ if (en.isIntersecting) { en.target.classList.add("in"); io.unobserve(en.target); } });
    }, { threshold: 0.08, rootMargin: "0px 0px -6% 0px" });
    rvEls.forEach(function(el){ io.observe(el); });
    setTimeout(revealAll, 4000);
  }

  /* ---------- nav: elevation, current section, mobile menu. No scroll listener: a sentinel at the top of the page tells the nav when it has left ---------- */
  var nav = $("#siteNav"), burger = $("#burger");
  var navLinks = $$('.nav-links a[href^="#"]');
  var topMark = $("#top");
  if (topMark && "IntersectionObserver" in window) {
    new IntersectionObserver(function(en){ nav.classList.toggle("scrolled", !en[0].isIntersecting); }).observe(topMark);
  }
  if (burger) {
    burger.addEventListener("click", function(){ var o = nav.classList.toggle("open"); burger.setAttribute("aria-expanded", o ? "true" : "false"); });
    $$("#navLinks a").forEach(function(a){ a.addEventListener("click", function(){ nav.classList.remove("open"); burger.setAttribute("aria-expanded", "false"); }); });
    document.addEventListener("keydown", function(e){ if (e.key === "Escape") { nav.classList.remove("open"); burger.setAttribute("aria-expanded", "false"); } });
  }
  if ("IntersectionObserver" in window) {
    var secIO = new IntersectionObserver(function(entries){
      entries.forEach(function(en){
        if (!en.isIntersecting) return;
        var id = en.target.id;
        navLinks.forEach(function(a){ a.setAttribute("aria-current", a.getAttribute("href") === "#" + id ? "true" : "false"); });
      });
    }, { rootMargin: "-45% 0px -50% 0px" });
    $$("#main > section[id]").forEach(function(sec){ secIO.observe(sec); });
  }
  /* ---------- shared pieces: the country switch, a share of what the last estimate found out ---------- */
  var DEFAULTS = {
    MD: { addr: "Bulevardul Ștefan cel Mare 1, Chișinău", bill: "1400", cur: "MDL" },
    RO: { addr: "Strada Lăpușneanu 14, Iași", bill: "450", cur: "RON" }
  };
  var lastPlace = null;   // { address, lat, lon } of the last estimate, so the quote check does not look the same address up twice
  function segGroup(seg, onChange){
    var btns = $$("[role=radio]", seg);
    function set(c, focus){
      btns.forEach(function(b){ var on = b.getAttribute("data-country") === c; b.setAttribute("aria-checked", on ? "true" : "false"); b.tabIndex = on ? 0 : -1; if (on && focus) b.focus(); });
      onChange(c);
    }
    btns.forEach(function(b, i){
      b.tabIndex = b.getAttribute("aria-checked") === "true" ? 0 : -1;
      b.addEventListener("click", function(){ set(b.getAttribute("data-country")); });
      b.addEventListener("keydown", function(e){
        if (e.key === "ArrowRight" || e.key === "ArrowLeft" || e.key === "ArrowUp" || e.key === "ArrowDown") {
          e.preventDefault(); set(btns[(i + 1) % btns.length].getAttribute("data-country"), true);
        }
      });
    });
    return set;
  }
  function dirName(aspect){
    var k = { "0": "s", "-45": "se", "45": "sw", "-90": "e", "90": "w", "180": "n" }[String(aspect)];
    return k ? T["dirn_" + k] : num(aspect) + "°";
  }
  function orient(dirEl, tiltEl){
    var o = {};
    if (dirEl.value !== "") o.aspect = dirEl.value;
    if (tiltEl.value !== "") o.angle = tiltEl.value;
    return o;
  }
  /* "an estimated consumption profile and one electricity bill": what a confidence level rests on, in words */
  function basisText(c){
    var parts = (c.basis || []).map(function(k){ return fill(T["cb_" + k], { n: c.billMonths }); });
    return parts.length === 2 ? fill(T.cb_join, { a: parts[0], b: parts[1] }) : parts.join("");
  }
  function renderConf(box, c, showBasis){
    box.innerHTML = "";
    if (!c) return;
    var level = ["insufficient", "low", "moderate", "high"].indexOf(c.level);
    var m = el("span", "meter", box);
    m.setAttribute("aria-hidden", "true");
    for (var i = 1; i <= 3; i++) el("i", i <= level ? "on" : "", m);
    el("b", "", box, T["conf_" + c.level]);
    if (showBasis !== false && c.basis && c.basis.length) el("span", "", box, fill(T.conf_based, { basis: basisText(c) }));
    var items = (c.improve || []).map(function(k){ return T["ci_" + k]; }).filter(Boolean).slice(0, 4);
    if (items.length) el("span", "", box, fill(T.conf_raise, { items: items.join(", ") }));
  }

  /* ---------- discover: the estimate ---------- */
  (function(){
    var form = $("#ckForm"); if (!form) return;
    var sheet = $("#sheet"), err = $("#ckErr"), run = $("#ckRun");
    var addr = $("#ckAddr"), bill = $("#ckBill"), curEl = $("#ckCur"), dirEl = $("#ckDir"), tiltEl = $("#ckTilt");
    var country = "MD";
    var confirmed = null;   // the bills the person confirmed, "start:end:kWh;..." (set by the bill reader below)
    var prefillKwh = null;  // the yearly use of a property chosen in My VoltMira (?property=), used when no bill is typed
    var setCountry = segGroup($("#ckSeg"), function(c){
      var prev = DEFAULTS[country];
      if (addr.value.trim() === prev.addr) addr.value = DEFAULTS[c].addr;
      if (bill.value.trim() === prev.bill) bill.value = DEFAULTS[c].bill;
      country = c; curEl.textContent = DEFAULTS[c].cur;
    });

    /* the form starts with an example so the page is never empty; focusing a field that still holds the example selects it, so typing replaces it */
    [addr, bill].forEach(function(inp){
      inp.addEventListener("focus", function(){
        var d = DEFAULTS[country];
        if (inp.value.trim() === (inp === addr ? d.addr : d.bill)) setTimeout(function(){ try { inp.select(); } catch (e) {} }, 0);   // after the click has placed its caret
      });
    });

    var scale = $("#shScale");
    function renderScale(pb){
      var vals = [pb.pess, pb.expc, pb.opti].filter(function(v){ return v != null; });
      var worst = vals.length ? Math.max.apply(null, vals) : 10;
      var max = Math.min(25, Math.max(12, Math.ceil(worst) + 2));
      var step = max > 16 ? 5 : 2;
      var pos = function(v){ return (Math.min(v, max) / max * 100).toFixed(2) + "%"; };
      scale.innerHTML = "";
      el("div", "scale-track", scale);
      if (pb.opti != null && pb.pess != null) {
        var rg = el("div", "scale-range", scale);
        rg.style.left = pos(pb.opti); rg.style.width = "calc(" + pos(pb.pess) + " - " + pos(pb.opti) + ")";
      }
      for (var t = 0; t <= max; t += step) { var tk = el("span", "scale-tick", scale, num(t)); tk.style.left = pos(t); }
      [["opti", "o"], ["pess", "p"], ["expc", "e"]].forEach(function(b){
        if (pb[b[0]] == null) return;
        var d = el("span", "scale-dot " + b[1], scale); d.style.left = pos(pb[b[0]]);
      });
    }
    function fmtPb(v){ return v == null ? T.nopay : num(v, 1); }

    function renderOptions(r){
      var t = $("#shOpts"), cur = r.currency;
      $$(".opt-r:not(.opt-head)", t).forEach(function(n){ n.remove(); });
      (r.options || []).forEach(function(o){
        var row = el("div", "opt-r" + (o.role === "recommended" ? " is-rec" : ""), t);
        row.setAttribute("role", "row");
        var c1 = el("span", "", row); c1.setAttribute("role", "cell");
        el("b", "", c1, num(o.kw, o.kw % 1 ? 1 : 0)); c1.appendChild(document.createTextNode(" " + T.kw)); el("em", "", c1, T["op_" + o.role]);
        var c2 = el("span", "", row); c2.setAttribute("role", "cell");
        el("b", "", c2, num(o.prodKwh)); c2.appendChild(document.createTextNode(" " + T.kwh)); el("small", "", c2, fill(T.op_grid, { n: num(o.exportKwh) }));
        el("span", "", row, money(o.cost.local, cur)).setAttribute("role", "cell");
        var c4 = el("span", "", row); c4.setAttribute("role", "cell");
        el("b", "", c4, fmtPb(o.payback.expc)); c4.appendChild(document.createTextNode(" " + T.yrs));
      });
      var none = el("div", "opt-r opt-none", t); none.setAttribute("role", "row");
      el("span", "", none, T.op_none).setAttribute("role", "cell");
      el("span", "opt-none-t", none, fill(T.op_none_t, { amount: money(r.baseline.annualLocal, cur) })).setAttribute("role", "cell");
    }

    function renderEvidence(r){
      var ev = r.evidence, dl = $("#shEv"), s = ev.sun, cur = ev.tariff.currency, b = ev.bands;
      dl.innerHTML = "";
      var yieldTxt = fill(T.ev_yield_v, { yield: num(s.yieldPerKwp), angle: s.angle, dir: dirName(s.aspect), loss: s.systemLossPct }) + (s.sdPct != null ? " " + fill(T.ev_sd, { sd: num(s.sdPct, 1) }) : "");
      var cb = ev.consumption.basis, ck = num(ev.consumption.annualKwh);
      var useTxt = cb === "bill" ? fill(T.ev_use_bill, { kwh: ck, price: num(ev.tariff.retail, 2), cur: cur })
        : cb === "kwh" ? fill(T.ev_use_kwh, { kwh: ck })
        : cb === "bills_year" ? fill(T.ev_use_bills_year, { kwh: ck })
        : cb === "bills_estimated" ? fill(T.ev_use_bills_est, { kwh: ck, months: ev.consumption.months })
        : fill(T.ev_use_default, { kwh: ck });
      var pc = function(x){ return num(Math.round(x * 100)); };
      var rows = [
        [T.ev_sun_l, s.db ? fill(T.ev_sun_v, { api: s.api, db: s.db, years: s.years }) : fill(T.ev_sun_v2, { api: s.api })],
        [T.ev_yield_l, yieldTxt],
        [T.ev_roof_l, r.orientation && r.orientation.given ? T.ev_roof_given : T.ev_roof_assumed],
        [T.ev_use_l, useTxt],
        ev.selfUse ? [T.ev_self_l, ev.selfUse.model === "flows" && ev.selfUse.range && ev.selfUse.useShares
          ? fill(T.ev_self_flows_v, { pct: num(ev.selfUse.pct), lo: num(ev.selfUse.range[0]), hi: num(ev.selfUse.range[1]), s1: num(ev.selfUse.useShares[0]), s2: num(ev.selfUse.useShares[1]), s3: num(ev.selfUse.useShares[2]) })
          : fill(T.ev_self_v, { pct: num(ev.selfUse.pct) })] : null,
        ev.sizing && ev.sizing.capped ? [T.ev_size_l, fill(T.ev_size_capped, { kw: num(ev.sizing.uncappedKw, ev.sizing.uncappedKw % 1 ? 1 : 0) })] : null,
        [T.ev_range_l, fill(T.ev_range_v, { p: pc(b.pess.yield), e: pc(b.expc.yield), o: pc(b.opti.yield), dp: num(b.pess.degradationPct, 1), de: num(b.expc.degradationPct, 1), "do": num(b.opti.degradationPct, 1), gp: num(b.pess.tariffGrowthPct), ge: num(b.expc.tariffGrowthPct), go: num(b.opti.tariffGrowthPct) })],
        [T.ev_tariff_l, fill(T.ev_tariff_v, { scheme: r.market === "RO" ? T.scheme_ro : T.scheme_md, retail: num(ev.tariff.retail, 2), "export": num(ev.tariff.export, 2), cur: cur })],
        [T.ev_cost_l, fill(T.ev_cost_v, { eur: num(ev.cost.eurPerKw) })],
        [T.ev_date_l, ev.asOf]
      ];
      rows.filter(Boolean).forEach(function(rw){ var d = el("div", "", dl); el("dt", "", d, rw[0]); el("dd", "", d, rw[1]); });
    }

    function render(r, live){
      var cur = r.currency;
      $("#shLoc").textContent = shortLoc(r.location);
      $("#shKw").textContent = num(r.recommendedKw, r.recommendedKw % 1 ? 1 : 0);
      $("#shProd").textContent = num(r.prodKwh);
      $("#shUse").textContent = num(r.annualConsKwh);
      $("#shYield").textContent = num(r.yieldPerKwp);
      $("#shCost").textContent = money(r.cost.local, cur);
      $("#shCostEur").textContent = T.about + " " + money(r.cost.eur, "EUR");
      $("#shSave").textContent = money(r.annualSavings.local, cur);
      $("#shSaveEur").textContent = T.about + " " + money(r.annualSavings.eur, "EUR");
      var pb = r.payback;
      $("#shExp").textContent = fmtPb(pb.expc);
      $("#shP").textContent = fmtPb(pb.pess);
      $("#shE").textContent = fmtPb(pb.expc);
      $("#shO").textContent = fmtPb(pb.opti);
      var tag = $("#shTag");
      tag.textContent = live ? T.live : T.example;
      tag.classList.toggle("live", !!live);
      // the small card over the hero photo shows the same three figures, so what the person typed is answered where they typed it
      $("#pkKw").textContent = num(r.recommendedKw, r.recommendedKw % 1 ? 1 : 0);
      $("#pkProd").textContent = num(r.prodKwh);
      $("#pkPay").textContent = fmtPb(pb.expc);
      var pk = $("#pkTag"); pk.textContent = live ? T.live : T.example; pk.classList.toggle("live", !!live);
      var note = $("#esNote"); if (note) note.hidden = !!live;   // "this is an example" is true only until the person's own roof is shown
      renderScale(pb);
      renderOptions(r);
      renderEvidence(r);
      renderConf($("#shConf"), r.confidence);
    }
    render(DATA.estimate, false);

    function setBusy(b){
      sheet.classList.toggle("loading", b);
      $$(".sk", sheet).forEach(function(n){ n.setAttribute("aria-busy", b ? "true" : "false"); });
      run.setAttribute("aria-busy", b ? "true" : "false");
      run.disabled = b;
    }
    function fail(msg, field){
      err.textContent = msg;
      addr.setAttribute("aria-invalid", field === "addr" ? "true" : "false");
      bill.setAttribute("aria-invalid", field === "bill" ? "true" : "false");
      if (field === "addr") addr.focus(); else if (field === "bill") bill.focus();
    }
    /* "Save this analysis" (public/vm/save.js): offered under a LIVE result, and only when the engine signed it and saving works in this environment */
    function offerSave(b){
      var box = $("#saveBox"); if (!box) return;
      if (!window.VoltMiraSave || !b.attest) { box.hidden = true; return; }
      var result = {}; for (var k in b) if (k !== "attest") result[k] = b[k];
      window.VoltMiraSave.mount(box, { kind: "discover", attest: b.attest, result: result });
    }
    /* a property chosen in My VoltMira (?property=<id>): its address, roof and yearly use start the estimate. Only the opaque id is in the address;
       save.js asks for the details as the signed-in person. */
    window.addEventListener("load", function(){
      if (!window.VoltMiraSave) return;
      window.VoltMiraSave.prefill(function(p){
        var ch = p.characteristics || {};
        if (p.location) addr.value = p.location;
        if (ch.roofAspect != null && dirEl) dirEl.value = String(ch.roofAspect);
        if (ch.roofAngle != null && tiltEl) tiltEl.value = String(ch.roofAngle);
        if (ch.roofAspect != null || ch.roofAngle != null) { var more = $("#ckMore"); if (more) more.open = true; }   // what came from the property is shown, not hidden
        // the estimate's kwh is a MONTH's consumption (lib/estimateCore.js: kwh x tariff = the monthly bill); a property keeps a year's
        if (p.annualKwh) { prefillKwh = Math.max(1, Math.round(p.annualKwh / 12)); bill.value = ""; }
        var note = $("#propNote");
        if (note) { note.textContent = window.VoltMiraSave.text("using_property", { name: p.name }); note.hidden = false; }
      });
    });
    bill.addEventListener("input", function(){ prefillKwh = null; });
    form.addEventListener("submit", function(e){
      e.preventDefault();
      err.textContent = ""; addr.removeAttribute("aria-invalid"); bill.removeAttribute("aria-invalid");
      var a = addr.value.trim(), bv = readNum(bill.value);
      if (!a) return fail(T.empty, "addr");
      if (!confirmed && !prefillKwh && !(bv > 0)) return fail(T.bill, "bill");
      setBusy(true);
      var q = "address=" + encodeURIComponent(a) + (bv > 0 ? "&bill=" + encodeURIComponent(bv) : "") + "&country=" + country;
      if (confirmed) q += "&periods=" + encodeURIComponent(confirmed);
      else if (prefillKwh && !(bv > 0)) q += "&kwh=" + prefillKwh;
      var o = orient(dirEl, tiltEl);
      if (o.aspect != null) q += "&aspect=" + o.aspect;
      if (o.angle != null) q += "&angle=" + o.angle;
      var ctrl = "AbortController" in window ? new AbortController() : null;
      var timer = setTimeout(function(){ if (ctrl) ctrl.abort(); }, 45000);
      fetch("/api/estimate?" + q, { signal: ctrl ? ctrl.signal : undefined, headers: { Accept: "application/json" } })
        .then(function(res){ return res.json().catch(function(){ return {}; }).then(function(body){ return { status: res.status, body: body }; }); })
        .then(function(out){
          clearTimeout(timer); setBusy(false);
          var b = out.body || {};
          if (out.status === 200 && b.payback) {
            lastPlace = { address: a, lat: b.lat, lon: b.lon, country: country, aspect: o.aspect, angle: o.angle };
            render(b, true);
            try { document.dispatchEvent(new CustomEvent("vm:estimate", { detail: b })); } catch (e) {}   // the sun instrument takes the roof's own place and months from the result
            offerSave(b);
            var est = $("#estimate"); if (est) est.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });   // the answer is the next thing to read
            return;
          }
          if (b.error === "not_found" || b.error === "no_address") return fail(T.notfound, "addr");
          if (/^period/.test(b.error || "")) return fail(b.error === "periods_overlap" ? T.be_overlap : T.be_periods);
          if (out.status === 429 || b.error === "rate") return fail(T.rate);
          fail(T.upstream);
        })
        .catch(function(){ clearTimeout(timer); setBusy(false); fail(navigator.onLine === false ? T.network : T.upstream); });
    });

    /* ---- reading electricity bills: only when the server says it is on (BILL_READ), one file at a time, nothing stored.
       Every value the reader finds is shown here to be checked and corrected; nothing reaches the estimate until it is confirmed. ---- */
    (function(){
      var box = $("#billBox"); if (!box) return;
      var consent = $("#billConsent"), files = $("#billFiles"), list = $("#billList"), review = $("#billReview"),
          cards = $("#billCards"), checked = $("#billChecked"), useBtn = $("#billUse"), clearBtn = $("#billClear"), berr = $("#billErr");
      var MAXB = 4 * 1024 * 1024, MAXF = 3, bills = [], busy = 0, probed = false, usingLi = null;

      /* ask once, when the estimate comes into view, whether reading bills is switched on; the upload is drawn only if it is */
      function probe(){
        if (probed) return; probed = true;
        fetch("/api/bill-read", { headers: { Accept: "application/json" } })
          .then(function(r){ return r.ok ? r.json() : null; })
          .then(function(j){ if (j && j.enabled) { MAXB = j.maxBytes || MAXB; MAXF = j.maxFiles || MAXF; box.hidden = false; } })
          .catch(function(){});
      }
      if ("IntersectionObserver" in window) {
        var po = new IntersectionObserver(function(en){ if (en[0].isIntersecting) { probe(); po.disconnect(); } }, { rootMargin: "300px" });
        po.observe($("#discover"));
      } else probe();

      consent.addEventListener("change", function(){ files.disabled = !consent.checked; });
      function say(msg, cls){ var li = el("li", cls || "", list); li.textContent = msg; return li; }
      var CODES = { consent_required: "be_consent", too_large: "be_too_large", bad_type: "be_bad_type", empty: "be_bad_type", scan_pdf: "be_scan_pdf", not_bill: "be_not_bill",
        rate: "be_rate", unavailable: "be_unavailable", too_many_pages: "be_too_many_pages", unreadable_pdf: "be_unreadable_pdf" };
      var msgFor = function(code){ return T[CODES[code] || "be_failed"]; };

      /* a photo is shrunk and re-encoded here before it is sent: it fits the platform's request size, and the picture's own
         metadata (where it was taken, with what) is not sent along */
      function shrink(file){
        return new Promise(function(resolve){
          if (!window.createImageBitmap) return resolve(file);
          createImageBitmap(file).then(function(bm){
            var k = Math.min(1, 2000 / Math.max(bm.width, bm.height)), c = document.createElement("canvas");
            c.width = Math.round(bm.width * k); c.height = Math.round(bm.height * k);
            c.getContext("2d").drawImage(bm, 0, 0, c.width, c.height);
            if (bm.close) bm.close();
            c.toBlob(function(b){ resolve(b || null); }, "image/jpeg", 0.85);
          }).catch(function(){ resolve(null); });
        });
      }
      function readOne(file){
        var li = say(fill(T.bl_reading, { name: file.name }));
        var bad = function(msg){ li.textContent = file.name + ": " + msg; li.className = "bad"; };
        var isImg = /^image\//.test(file.type), isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
        if (!isImg && !isPdf) { bad(T.be_bad_type); return Promise.resolve(); }
        return (isImg ? shrink(file) : Promise.resolve(file)).then(function(blob){
          if (!blob) return bad(T.be_bad_type);
          if (blob.size > MAXB) return bad(T.be_too_large);
          var fd = new FormData();
          fd.append("file", blob, isImg ? "bill.jpg" : "bill.pdf");
          fd.append("consent", "yes");
          return fetch("/api/bill-read", { method: "POST", body: fd, headers: { Accept: "application/json" } })
            .then(function(res){ return res.json().catch(function(){ return {}; }).then(function(b){ return { status: res.status, body: b }; }); })
            .then(function(out){
              var b = out.body || {};
              if (out.status === 200 && b.bill) { bills.push({ name: file.name, bill: b.bill }); li.textContent = fill(T.bl_done, { name: file.name }); li.className = "ok"; }
              else bad(msgFor(b.error));
            });
        }).catch(function(){ bad(T.be_failed); });
      }
      files.addEventListener("change", function(){
        var chosen = [].slice.call(files.files || []);
        files.value = ""; berr.textContent = "";
        var room = MAXF - bills.length;
        if (chosen.length > room) { say(T.be_max_files, "bad"); chosen = chosen.slice(0, Math.max(0, room)); }
        if (!chosen.length) return;
        busy++; sync();
        chosen.reduce(function(p, f){ return p.then(function(){ return readOne(f); }); }, Promise.resolve()).then(function(){ busy--; renderReview(); });
      });

      function sync(){ useBtn.disabled = !(bills.length && checked.checked && !busy); }
      checked.addEventListener("change", sync);
      function inp(type, value, mode){
        var i = document.createElement("input");
        i.className = "inp"; i.type = type; i.value = value == null ? "" : value;
        if (mode) i.setAttribute("inputmode", mode);
        i.addEventListener("input", function(){ checked.checked = false; sync(); });
        return i;
      }
      function lab(text, input, parent){ var l = el("label", "bfield", parent); el("span", "", l, text); l.appendChild(input); return l; }
      var SEVERE = { unverified: 3, quote_only: 2, image: 1, verified: 0 };

      function renderReview(){
        cards.innerHTML = ""; review.hidden = !bills.length; sync();
        bills.forEach(function(it, idx){
          var b = it.bill, c = el("div", "bcard", cards), top = el("div", "bcard-top", c);
          el("b", "", top, (b.supplier && b.supplier.value) || fill(T.bl_bill, { n: idx + 1 }));
          el("span", "bsrc", top, b.source === "image" ? T.bl_src_image : T.bl_src_text);
          var rm = el("button", "blink", top, T.bl_remove); rm.type = "button";
          rm.addEventListener("click", function(){ bills.splice(idx, 1); checked.checked = false; renderReview(); });
          var g = el("div", "bgrid", c);
          it.inStart = inp("date", b.period.start && b.period.start.value);
          it.inEnd = inp("date", b.period.end && b.period.end.value);
          it.inKwh = inp("text", b.consumption ? b.consumption.value : "", "decimal");
          lab(T.bl_from, it.inStart, g); lab(T.bl_to, it.inEnd, g); lab(T.bl_kwh, it.inKwh, g);

          // what is printed on the bill, word for word, and how far each value could be checked against it
          var fields = [b.consumption, b.period.start, b.period.end].filter(Boolean), quotes = [];
          fields.forEach(function(f){ if (f.quote && quotes.indexOf(f.quote) < 0) quotes.push(f.quote); });
          var money = [];
          if (b.tariff) money.push(T.bl_tariff + ": " + num(b.tariff.value, 2) + " " + (b.tariff.currency || ""));
          if (b.amountDue) money.push(T.bl_amount + ": " + num(b.amountDue.value, 2) + " " + (b.amountDue.currency || ""));
          if (quotes.length || money.length) {
            var q = el("div", "bq", c);
            el("span", "bq-l", q, T.bl_quote);
            quotes.forEach(function(t){ el("code", "", q, t); });
            if (money.length) el("span", "bq-m", q, money.join(", "));
          }
          var worst = fields.reduce(function(a, f){ return SEVERE[f.check] > SEVERE[a] ? f.check : a; }, "verified");
          var notes = el("ul", "bflags", c);
          if (fields.length) { var cl = el("li", worst === "verified" ? "ok" : worst === "image" ? "v-gray" : "v-orange", notes); if (worst !== "verified") el("i", "vm", cl); cl.appendChild(document.createTextNode(T["bc_" + worst])); }
          (b.flags || []).forEach(function(f){
            var t = T["bf_" + f.code]; if (!t) return;
            var li = el("li", /suspicious/.test(f.code) ? "v-red" : "v-orange", notes);
            el("i", "vm", li);
            li.appendChild(document.createTextNode(fill(t, { kwh: f.expectedKwh != null ? num(f.expectedKwh, f.expectedKwh % 1 ? 1 : 0) : "", days: f.days != null ? f.days : "" })));
          });
          if (b.suggestedKwh != null && !b.consumption) {
            var sg = el("li", "v-gray", notes); el("i", "vm", sg);
            sg.appendChild(document.createTextNode(fill(T.bl_suggest, { kwh: num(b.suggestedKwh, b.suggestedKwh % 1 ? 1 : 0) }) + " "));
            var sb = el("button", "blink", sg, T.bl_suggest_btn); sb.type = "button";
            sb.addEventListener("click", function(){ it.inKwh.value = b.suggestedKwh; checked.checked = false; sync(); });
          }
        });
      }

      useBtn.addEventListener("click", function(){
        berr.textContent = "";
        var parts = [], iso = /^\d{4}-\d{2}-\d{2}$/;
        for (var i = 0; i < bills.length; i++) {
          var it = bills[i], s = it.inStart.value, e = it.inEnd.value, k = readNum(it.inKwh.value);
          [it.inStart, it.inEnd, it.inKwh].forEach(function(n){ n.removeAttribute("aria-invalid"); });
          if (!iso.test(s) || !iso.test(e) || !(k > 0)) {
            (!iso.test(s) ? it.inStart : !iso.test(e) ? it.inEnd : it.inKwh).setAttribute("aria-invalid", "true");
            berr.textContent = T.be_fill; return;
          }
          parts.push(s + ":" + e + ":" + k);
        }
        confirmed = parts.join(";");
        if (!usingLi) usingLi = say(T.bl_using, "ok");
        if (form.requestSubmit) form.requestSubmit(); else run.click();
      });
      function clearAll(){ bills = []; confirmed = null; checked.checked = false; list.innerHTML = ""; usingLi = null; berr.textContent = ""; renderReview(); }
      clearBtn.addEventListener("click", clearAll);
      // typing a monthly bill again means the typed figure is wanted instead
      bill.addEventListener("input", function(){ if (confirmed) { confirmed = null; if (usingLi) { usingLi.remove(); usingLi = null; } } });
    })();
  })();

  /* ---------- verify: the quote check ---------- */
  (function(){
    var form = $("#vfForm"); if (!form) return;
    var box = $("#vfResult"), err = $("#vfErr"), run = $("#vfRun");
    var f = {
      addr: $("#vfAddr"), dir: $("#vfDir"), tilt: $("#vfTilt"), kw: $("#vfKw"), price: $("#vfPrice"), cur: $("#vfCur"),
      prod: $("#vfProd"), save: $("#vfSave"), use: $("#vfUse"), bill: $("#vfBill"), kind: $("#vfKind")
    };
    var ITEMS = ["panel", "inverter", "warranty", "itemised", "assumptions", "scope"];
    var country = "MD";
    var curLbls = $$(".vfCurLbl");
    function setCur(c){ curLbls.forEach(function(n){ n.textContent = c; }); }
    var setCountry = segGroup($("#vfSeg"), function(c){
      var prev = DEFAULTS[country];
      if (f.addr.value.trim() === prev.addr) f.addr.value = DEFAULTS[c].addr;
      country = c; f.cur.value = DEFAULTS[c].cur; setCur(DEFAULTS[c].cur);
    });
    f.cur.addEventListener("change", function(){ setCur(f.cur.value); });

    var VT = { green: "vl_g", orange: "vl_o", red: "vl_r", gray: "vl_x" };
    function pill(parent, verdict){
      var p = el("span", "pill v-" + verdict, parent);
      el("i", "vm", p);
      el("span", "", p, T[VT[verdict]]);
      return p;
    }
    var N = function(v, d){ return num(v, d || 0); };

    function renderResult(r, live){
      var cur = r.currency, d = r.dimensions, pr = r.production, sz = r.sizing, fin = r.financial;
      $("#vfLoc").textContent = shortLoc(r.location || DATA.quote.location);
      var tag = $("#vfTag");
      tag.textContent = live ? T.liveoffer : T.exoffer;
      tag.classList.toggle("live", !!live);

      var cards = $("#vfCards"); cards.innerHTML = "";
      function card(title, verdict){
        var c = el("div", "vc", cards);
        el("h3", "", c, title);
        pill(c, verdict);
        return c;
      }
      // 1 technical compatibility: never claimed without datasheets
      var c1 = card(T.dm1, d.technical.verdict);
      el("p", "", c1, T[d.technical.code === "tech_not_assessed" ? "tech_not_assessed" : "tech_not_assessed"]);
      // 2 energy
      var c2 = card(T.dm2, d.energy.verdict);
      el("p", "", c2, fill(T[pr.code], { claimed: N(pr.claimedKwh), low: N(pr.lowKwh), high: N(pr.highKwh), expected: N(pr.expectedKwh), pct: N(Math.abs(pr.vsExpectedPct || 0)) }));
      el("p", "", c2, fill(T[sz.code], { pct: N(sz.coveragePct), use: N(sz.consumptionKwh) }));
      // 3 financial
      var c3 = card(T.dm3, d.financial.verdict);
      var pbp = fin.paybackAtPrice || {};
      var range = fin.valueRange || [];
      var finVals = {
        saving: N(fin.claimedSavings), cur: cur, per: N(fin.impliedPerKwh, 2), retail: N(fin.retailPerKwh, 2), claimed: N(fin.claimedPaybackYears, 1), p: N(pbp.pess, 1), e: N(pbp.expc, 1), o: N(pbp.opti, 1),
        // what our illustrative scenarios give for the production that was promised, and the most the whole of it could be worth at the highest retail price considered
        lo: N(range[0]), hi: N(range[1]), ceiling: N(fin.ceilingValue)
      };
      if (!fin.checks || !fin.checks.length) el("p", "", c3, T.fin_no_claim);
      else fin.checks.forEach(function(ck){ el("p", "", c3, fill(T[ck.code], finVals)); });
      var sub = el("div", "vc-sub", c3);
      // what the figures stand on: a crediting rule nobody has verified, and how much of the value is the money for the surplus
      if (fin.basis && fin.checks && fin.checks.length) el("p", "", sub, fill(fin.basis.surplusPct != null && fin.basis.surplusPct > 50 ? T.fin_basis_heavy : T.fin_basis, { pct: N(fin.basis.surplusPct) }));
      var pc = r.price;
      el("p", "", sub, pc.priceLocal != null ? fill(T.price_no_reference, { price: N(pc.priceLocal), cur: cur, perkw: N(pc.perKwLocal), pereur: N(pc.perKwEur) }) : T.price_none);
      // 4 evidence
      var c4 = card(T.dm4, d.evidence.verdict);
      var evx = r.evidence;
      el("p", "", c4, evx.code === "ev_missing" ? fill(T.ev_missing, { items: evx.missing.map(function(k){ return String(T["it_" + k]).toLocaleLowerCase(LOCALE); }).join(", ") }) : T[evx.code]);

      // how sure, and what this quick check did not look at
      var side = $("#vfSide"); side.innerHTML = "";
      var s1 = el("div", "", side);
      el("h4", "", s1, T.conf_head);
      var cf = el("div", "conf", s1);
      renderConf(cf, r.confidence, false);
      el("p", "", s1, T.conf_note).style.marginTop = "10px";
      var s2 = el("div", "", side);
      el("h4", "", s2, T.na_head);
      var ul = el("ul", "", s2);
      (r.notAssessed || []).forEach(function(k){ el("li", "", ul, T["na_" + k]); });

      // what to ask
      var qs = $("#vfQ"); qs.innerHTML = "";
      var qText = [];
      (r.questions || []).forEach(function(q){
        var line = fill(T[q.code], { claimed: N(q.claimed, q.code === "q_payback_basis" ? 1 : 0), savings: money(q.savings || 0, cur), opti: N(q.opti, 1), coveragePct: N(q.coveragePct) });
        qText.push(line);
        el("li", "", qs, line);
      });
      box._qText = qText;
    }
    renderResult(DATA.quote, false);

    $("#vfCopy").addEventListener("click", function(){
      var btn = this, list = box._qText || [];
      var txt = T.vq_head + "\n\n" + list.map(function(q, i){ return (i + 1) + ". " + q; }).join("\n");
      function done(){ var old = btn.textContent; btn.textContent = T.vq_copied; setTimeout(function(){ btn.textContent = old; }, 1800); }
      if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(txt).then(done, function(){});
      else { var ta = el("textarea", "sr", document.body); ta.value = txt; ta.select(); try { document.execCommand("copy"); done(); } catch (e) {} ta.remove(); }
    });

    $("#vfClear").addEventListener("click", function(){
      [f.kw, f.price, f.prod, f.save, f.use, f.bill].forEach(function(i){ i.value = ""; });
      ITEMS.forEach(function(k){ $("#vfS_" + k).checked = false; });
      f.kw.focus();
    });

    function setBusy(b){
      box.classList.toggle("loading", b);
      run.setAttribute("aria-busy", b ? "true" : "false");
      run.disabled = b;
    }
    function fail(msg, field){
      err.textContent = msg;
      [f.addr, f.kw, f.price, f.prod, f.save, f.use, f.bill].forEach(function(i){ i.removeAttribute("aria-invalid"); });
      if (field && f[field]) { f[field].setAttribute("aria-invalid", "true"); f[field].focus(); }
    }
    form.addEventListener("submit", function(e){
      e.preventDefault();
      fail("");
      var a = f.addr.value.trim();
      if (!a) return fail(T.empty, "addr");
      var kw = readNum(f.kw.value);
      if (kw == null || isNaN(kw) || !(kw > 0)) return fail(T.err_kw, "kw");
      var nums = { price: readNum(f.price.value), claimedKwh: readNum(f.prod.value), claimedSavings: readNum(f.save.value), kwhYear: readNum(f.use.value), bill: readNum(f.bill.value) };
      var bad = null;
      [["price", "price"], ["claimedKwh", "prod"], ["claimedSavings", "save"], ["kwhYear", "use"], ["bill", "bill"]].forEach(function(k){
        var v = nums[k[0]]; if (v != null && (isNaN(v) || v <= 0) && !bad) bad = k[1];
      });
      if (bad) return fail(T.err_num, bad);
      var body = { country: country, address: a, currency: f.cur.value, kw: kw, kind: f.kind.value, stated: {} };
      Object.keys(nums).forEach(function(k){ if (nums[k] != null) body[k] = nums[k]; });
      ITEMS.forEach(function(k){ body.stated[k] = $("#vfS_" + k).checked; });
      var o = orient(f.dir, f.tilt);
      if (o.aspect != null) body.aspect = o.aspect;
      if (o.angle != null) body.angle = o.angle;
      // the same address as the estimate just looked up: reuse its place instead of asking the geocoder again
      if (lastPlace && lastPlace.address === a && lastPlace.country === country) { body.lat = lastPlace.lat; body.lon = lastPlace.lon; }
      setBusy(true);
      var ctrl = "AbortController" in window ? new AbortController() : null;
      var timer = setTimeout(function(){ if (ctrl) ctrl.abort(); }, 45000);
      fetch("/api/quote-check", { method: "POST", signal: ctrl ? ctrl.signal : undefined, headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(body) })
        .then(function(res){ return res.json().catch(function(){ return {}; }).then(function(b){ return { status: res.status, body: b }; }); })
        .then(function(out){
          clearTimeout(timer); setBusy(false);
          var b = out.body || {};
          if (out.status === 200 && b.dimensions) {
            lastPlace = lastPlace && lastPlace.address === a ? lastPlace : { address: a, lat: b.lat, lon: b.lon, country: country };
            renderResult(b, true);
            box.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
            return;
          }
          if (b.error === "invalid" && b.fields) return fail(b.fields.kw ? T.err_kw : T.err_num, b.fields.kw ? "kw" : null);
          if (b.error === "not_found" || b.error === "no_address") return fail(T.notfound, "addr");
          if (out.status === 429 || b.error === "rate") return fail(T.rate);
          fail(T.upstream);
        })
        .catch(function(){ clearTimeout(timer); setBusy(false); fail(navigator.onLine === false ? T.network : T.upstream); });
    });
  })();

})();

/* ---------- language switcher: the page is rendered per language on the server (lib/landing.js), so the control only navigates. ---------- */
(function(){
  var wrap = document.getElementById("langWrap"); if (!wrap) return;
  var btn = document.getElementById("langBtn"), menu = document.getElementById("langMenu"),
      code = document.getElementById("langCode"), flag = document.getElementById("langFlag"),
      opts = [].slice.call(menu.querySelectorAll(".lang-opt"));
  var path = location.pathname.replace(/\/+$/, "");
  var cur = window.__SSR_LANG || (path === "/en" ? "en" : path === "/ru" ? "ru" : path === "/uk" ? "uk" : "ro");
  // Ukrainian is not in the menu (the page at /uk is kept for old links): show its code, without a flag
  if (!opts.some(function(o){ return o.getAttribute("data-lang") === cur; })) { code.textContent = cur.toUpperCase(); btn.classList.add("no-flag"); }
  opts.forEach(function(o){
    var on = o.getAttribute("data-lang") === cur;
    o.setAttribute("aria-selected", String(on));
    if (on) {
      code.textContent = o.getAttribute("data-lang").toUpperCase();
      var lf = o.querySelector("svg.lf");
      flag.innerHTML = lf ? lf.outerHTML : "";
      btn.classList.toggle("no-flag", !lf);
    }
    o.addEventListener("click", function(){
      var target = o.getAttribute("data-path");
      try { localStorage.setItem("voltmira_lang", o.getAttribute("data-lang")); } catch (e) {}
      document.cookie = "voltmira_lang=" + o.getAttribute("data-lang") + "; path=/; max-age=31536000; samesite=lax";
      if (target !== (path || "/")) location.assign(target); else close();
    });
  });
  function open(){ wrap.classList.add("open"); btn.setAttribute("aria-expanded", "true"); }
  function close(){ wrap.classList.remove("open"); btn.setAttribute("aria-expanded", "false"); }
  btn.addEventListener("click", function(e){ e.stopPropagation(); wrap.classList.contains("open") ? close() : open(); });
  document.addEventListener("click", function(e){ if (!wrap.contains(e.target)) close(); });
  document.addEventListener("keydown", function(e){ if (e.key === "Escape") close(); });
})();

/* ---------- My VoltMira entry points: signed in or not, and the language the visitor is reading ---------- */
(function(){
  var links = [].slice.call(document.querySelectorAll(".nav-account")); if (!links.length) return;
  var lang = (document.documentElement.getAttribute("lang") || "").slice(0, 2);
  var signedIn = /(?:^|;\s*)vm_my=1(?:;|$)/.test(document.cookie);   // a plain marker cookie (no identity in it): the server decides who anyone is
  links.forEach(function(a){
    if (signedIn) { a.setAttribute("href", "/my"); if (a.classList.contains("nav-signin") || a.classList.contains("only-m") || a.classList.contains("keep-link") || a.closest("footer")) a.textContent = "My VoltMira"; }
    a.addEventListener("click", function(){
      if (lang === "ro" || lang === "en" || lang === "ru") document.cookie = "voltmira_lang=" + lang + "; path=/; max-age=31536000; samesite=lax";
    });
  });
})();
