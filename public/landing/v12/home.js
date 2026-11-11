/* VoltMira v12 homepage: the X-ray of the sample offer. The findings are plain <details> (they work without this script, one open at a time by the
   name attribute); this only lights the line of the offer that the open finding, or the one pointed at, is about. */
(function(){
  "use strict";
  var root = document.getElementById("xr");
  if (!root) return;
  var finds = [].slice.call(root.querySelectorAll(".xr-f"));
  var lines = [].slice.call(root.querySelectorAll(".xr-line"));
  function show(n){
    lines.forEach(function(l){
      var on = n != null && (l.getAttribute("data-f") || "").split(" ").indexOf(String(n)) > -1;
      l.classList.toggle("on", on);
    });
  }
  function current(){
    for (var i = 0; i < finds.length; i++) if (finds[i].open) return finds[i].getAttribute("data-f");
    return null;
  }
  finds.forEach(function(f){
    var s = f.querySelector("summary");
    f.addEventListener("toggle", function(){ show(current()); });
    s.addEventListener("mouseenter", function(){ show(f.getAttribute("data-f")); });
    s.addEventListener("mouseleave", function(){ show(current()); });
  });
  lines.forEach(function(l){
    l.addEventListener("click", function(){
      var first = (l.getAttribute("data-f") || "").split(" ")[0];
      var f = finds.filter(function(x){ return x.getAttribute("data-f") === first; })[0];
      if (f) f.open = true;
    });
  });
  show(current());
})();
