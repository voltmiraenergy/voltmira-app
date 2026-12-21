/* VoltMira homepage v18 (2026-12-20): the two tabs of the first screen, "I want panels" and "I got an offer".
   The page works without this script: both panels show, one under the other, each with its own small heading. Here they become real tabs
   (WAI-ARIA tabs pattern: arrow keys, Home and End move between them, Tab goes into the open panel). A link to #offer opens the second tab;
   the choice is not remembered, so the homepage always opens on "I want panels". */
(function(){
  "use strict";
  var box = document.getElementById("heroTabs");
  if (!box) return;
  var list = box.querySelector("[data-tablist]");
  var tabs = Array.prototype.slice.call(box.querySelectorAll("[data-tab]"));
  if (!list || tabs.length < 2) return;
  var panels = tabs.map(function(t){ return document.getElementById(t.getAttribute("data-tab")); });
  if (panels.some(function(p){ return !p; })) return;

  list.setAttribute("role", "tablist");
  list.hidden = false;
  box.classList.add("is-tabs");
  tabs.forEach(function(t, i){
    t.setAttribute("role", "tab");
    t.setAttribute("aria-controls", panels[i].id);
    panels[i].setAttribute("role", "tabpanel");
    panels[i].setAttribute("aria-labelledby", t.id);
    panels[i].tabIndex = -1;
  });

  function show(i, focus){
    tabs.forEach(function(t, j){
      var on = i === j;
      t.setAttribute("aria-selected", on ? "true" : "false");
      t.tabIndex = on ? 0 : -1;
      panels[j].hidden = !on;
    });
    if (focus) tabs[i].focus();
  }

  tabs.forEach(function(t, i){
    t.addEventListener("click", function(){ show(i, false); });
    t.addEventListener("keydown", function(e){
      var n = tabs.length, to = null;
      if (e.key === "ArrowRight") to = (i + 1) % n;
      else if (e.key === "ArrowLeft") to = (i - 1 + n) % n;
      else if (e.key === "Home") to = 0;
      else if (e.key === "End") to = n - 1;
      if (to === null) return;
      e.preventDefault();
      show(to, true);
    });
  });

  show(location.hash === "#offer" ? 1 : 0, false);
})();
