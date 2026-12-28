// Concept B: each note sits level with the label row it describes (found here, not hard-coded, so the notes follow the label).
(function () {
  var box = document.getElementById("lbl");
  if (!box) return;
  var ranges = box.querySelectorAll(".lb-range"), rows = box.querySelectorAll(".lb > .lb-row");
  var targets = { 1: ranges[0], 2: ranges[1], 3: rows[rows.length - 1] };
  function place() {
    box.querySelectorAll(".b-note").forEach(function (n, i) {
      var t = targets[n.getAttribute("data-row")];
      if (!t) return;
      n.style.top = (t.offsetTop + 4) + "px";
      n.style.setProperty("--reach", "40px");
      n.style.animationDelay = (0.9 + i * 0.25) + "s";
    });
  }
  place();
  window.addEventListener("resize", place);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(place);
})();
