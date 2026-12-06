/* DESIGN PREVIEW, not part of the live page. Loaded only on localhost with ?hero=sun|above|night (landing.js decides).
   It swaps the first screen between three treatments so they can be compared in the browser. Once one is chosen, its CSS
   moves into landing.css and this file, explore.css and the aerial photo are deleted. */
(function(){
  "use strict";
  var q = (/[?&]hero=([a-z]+)/.exec(location.search) || [])[1] || "sun";
  var NAMES = { sun: "Sun path", above: "From above", night: "Night" };
  if (!NAMES[q]) q = "sun";
  var root = document.documentElement;
  var link = document.createElement("link");
  link.rel = "stylesheet"; link.href = "/landing/v7/explore.css?v=1";
  document.head.appendChild(link);
  root.classList.add("hero-" + q);

  /* ---- the switcher */
  var bar = document.createElement("nav");
  bar.className = "xp"; bar.setAttribute("aria-label", "Hero preview");
  var html = "<b>Hero</b>";
  Object.keys(NAMES).forEach(function(k){
    html += '<a href="?hero=' + k + '"' + (k === q ? ' aria-current="true"' : "") + ">" + NAMES[k] + "</a>";
  });
  bar.innerHTML = html;
  document.body.appendChild(bar);

  if (q !== "above") return;

  /* ---- "from above": a real roof, outlined, then the panels placed around its obstacles (all in a 1000 x 1000 space) */
  var NS = "http://www.w3.org/2000/svg";
  var stage = document.getElementById("heroStage");
  var win = stage && stage.querySelector(".win-main");
  if (!stage || !win) return;
  var exEl = document.querySelector('#jsStrings [data-k="example"]');
  var tag = exEl ? exEl.textContent.trim() : "Example roof";

  var POLY = [[265,292],[362,268],[540,258],[703,262],[704,395],[747,397],[747,752],[556,766],[358,748],[200,748],[153,722],[150,458],[163,398],[262,398]];
  var VENTS = [[668,347,17],[665,483,17],[664,653,17]];
  var SHADE = [618, 640, 746, 752];                  /* the chimney's shadow: no panels there */
  var PLANE = { x: 560, y: 266, w: 186, h: 484 };    /* the big plane on the right */
  var PW = 50, PH = 36, GAP = 4, COLS = 3;
  var x0 = PLANE.x + (PLANE.w - (COLS * PW + (COLS - 1) * GAP)) / 2;
  var cells = [];
  for (var r = 0; r < 12; r++) {
    for (var c = 0; c < COLS; c++) {
      var rx = x0 + c * (PW + GAP), ry = PLANE.y + 6 + r * (PH + GAP);
      if (ry + PH > PLANE.y + PLANE.h - 4) continue;
      var hit = VENTS.some(function(v){
        var nx = Math.max(rx, Math.min(v[0], rx + PW)), ny = Math.max(ry, Math.min(v[1], ry + PH));
        return Math.pow(v[0] - nx, 2) + Math.pow(v[1] - ny, 2) < Math.pow(v[2] + 7, 2);
      }) || (rx + PW > SHADE[0] && rx < SHADE[2] && ry + PH > SHADE[1] && ry < SHADE[3]);
      if (!hit) cells.push([rx, ry]);
    }
  }

  function n(tagName, attrs, parent){
    var e = document.createElementNS(NS, tagName);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  var fig = document.createElement("figure");
  fig.className = "x-photo";
  fig.innerHTML = '<img src="/landing/v7/photo/aerial-1600.webp" srcset="/landing/v7/photo/aerial-1000.webp 1000w, /landing/v7/photo/aerial-1600.webp 1600w" sizes="(min-width:1020px) 48vw, 94vw" width="1600" height="1600" alt="" decoding="async">';
  var svg = n("svg", { class: "x-ov", viewBox: "0 0 1000 1000", "aria-hidden": "true", focusable: "false" }, fig);
  var d = "M" + POLY.map(function(p){ return p[0] + " " + p[1]; }).join(" L") + " Z";
  n("path", { d: d, class: "x-fill" }, svg);
  var panels = n("g", { class: "x-panels" }, svg);
  cells.forEach(function(p, i){
    var g = n("g", { class: "x-p", style: "--i:" + i, transform: "translate(" + p[0] + " " + p[1] + ")" }, panels);
    n("rect", { width: PW, height: PH, rx: 2.5, class: "x-pr" }, g);
    n("path", { d: "M" + PW / 3 + " 0V" + PH + "M" + PW * 2 / 3 + " 0V" + PH + "M0 " + PH / 2 + "H" + PW, class: "x-pl" }, g);
  });
  n("path", { d: d, class: "x-line", pathLength: "1" }, svg);
  var hs = n("g", { class: "x-hs" }, svg);
  POLY.forEach(function(p){ n("circle", { cx: p[0], cy: p[1], r: 6.5 }, hs); });
  var t = document.createElement("span");
  t.className = "x-tag"; t.textContent = tag;
  fig.appendChild(t);
  stage.replaceChild(fig, win);
})();
