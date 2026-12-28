// Concept A: the tiles (Esri World Imagery, zoom 19, the 2018 photo; zoom 20 does not exist here) and the panels.
// The panel group is drawn in roof coordinates (s along the top edge, t down the side, in photo pixels): the SVG matrix
// in hero-a.html puts that frame on the roof found in the photo. At zoom 19 here one pixel is about 0.20 m, so a
// 1.7 x 1.13 m panel is 8.4 x 5.6 px. Three across, five down the sunlit plane: 15 panels.
(function () {
  var g = document.getElementById("tiles"), x0 = 304029, y0 = 184336, html = "";
  for (var y = y0; y < y0 + 3; y++) for (var x = x0; x < x0 + 5; x++)
    html += '<img alt="" decoding="async" src="https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/19/' + y + "/" + x + '">';
  g.innerHTML = html;
  var pv = document.getElementById("pv"), W = 8.4, H = 5.6, gap = .45, cols = 3, rows = 5, s0 = 31, t0 = 20, out = "", k = 0;
  for (var r = 0; r < rows; r++) for (var c = 0; c < cols; c++) {
    var s = s0 + c * (W + gap), t = t0 + r * (H + gap);
    out += '<rect x="' + s.toFixed(2) + '" y="' + t.toFixed(2) + '" width="' + W + '" height="' + H + '" rx=".35" style="animation-delay:' + (0.7 + k++ * 0.06).toFixed(2) + 's"/>'
      + '<line x1="' + (s + W / 2).toFixed(2) + '" y1="' + t.toFixed(2) + '" x2="' + (s + W / 2).toFixed(2) + '" y2="' + (t + H).toFixed(2) + '"/>';
  }
  pv.innerHTML = out;
})();
