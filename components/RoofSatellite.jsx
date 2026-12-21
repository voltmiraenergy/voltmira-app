// components/RoofSatellite.jsx — the client's real roof from above, for the
// offer page and its PDF: aerial tiles framed on the roof the installer drew
// (lib/portfolioMap.js fitView, the same static-tile method the plant site
// plan prints with) and, drawn on top, the roof outline, the panels the quote
// sells and any obstacles. One SVG (tiles as <image>), so it scales with the
// page and renders in the PDF, where scripts are blocked. Server-renderable;
// nothing without a roof.
import { fitView } from "../lib/portfolioMap.js";
import { SAT_TILES as SAT } from "../lib/satZoom.js";

/**
 * @param {object} p
 * @param {{ planes: {outline:number[][], panels:number[][][]}[], obstacles?: number[][][], center?: {lat:number, lon:number}, tileZoom?: number }} p.roof
 *   rings of [lat, lon]; with no roof drawn, `center` frames the property with a pin instead
 * @param {number} [p.width]
 * @param {number} [p.height]
 * @param {string} [p.credit]  the imagery credit line
 * @param {number} [p.boost]   how many levels past the deepest real photo it may zoom: 1, or 1.5 for the offer's cover, where the house
 *   must fill the picture (the drawn roof and panels stay sharp; 2 levels made the photograph under them too soft to read)
 * @param {boolean} [p.fill]   fill the box it sits in and crop the edges, rather than leave bands (the PDF cover, whose height is
 *   whatever the page has left); the roof stays in the middle, so only the surroundings are cropped
 */
export default function RoofSatellite({ roof, width = 680, height = 380, credit = "Imagery © Esri, Maxar", boost = 1, fill = false }) {
  const outlines = (roof?.planes || []).map((pl) => pl.outline).filter((r) => Array.isArray(r) && r.length >= 3);
  const center = roof?.center && Number.isFinite(Number(roof.center.lat)) && Number.isFinite(Number(roof.center.lon))
    ? { lat: Number(roof.center.lat), lon: Number(roof.center.lon), approx: !!roof.center.approx } : null;
  if (!outlines.length && !center) return null;
  // with a roof, the view is framed on it; with only the place, it is framed on the place at the sharpest zoom
  const pts = outlines.length ? outlines.flat().map(([lat, lon]) => ({ lat, lon })) : [center];
  // a little of the street around the roof, so the client recognises the house;
  // at most one level past the deepest real imagery here (lib/satZoom.js), as
  // stretching zoom-18 tiles four times over shows only blur. The tiles always
  // come from that deepest level, the photograph the installer drew the roof on
  // (components/SiteDesigner.jsx): a shallower level is another photograph,
  // metres off, and would show the outline beside the house.
  const tz = [18, 19, 20].includes(roof.tileZoom) ? roof.tileZoom : 18;
  const v = fitView(pts, { width, height, pad: Math.round(Math.min(width, height) * 0.22), maxZoom: tz + (boost === 1.5 ? 1.5 : 1), maxTileZoom: tz, minTileZoom: tz, tiles: { base: SAT, ref: SAT } });
  if (!v) return null;
  const ring = (r) => r.map(([lat, lon]) => v.xy(lat, lon).map((n) => n.toFixed(1)).join(",")).join(" ");
  return (
    <svg className={fill ? "roof-sat is-fill" : "roof-sat"} viewBox={`0 0 ${width} ${height}`} width="100%" role="img" aria-label={credit}
      preserveAspectRatio={fill ? "xMidYMid slice" : undefined}
      style={{ display: "block", maxWidth: width, borderRadius: 8, background: "#20261F" }} xmlns="http://www.w3.org/2000/svg">
      <defs><clipPath id="roof-sat-clip"><rect width={width} height={height} rx="10" /></clipPath></defs>
      <g clipPath="url(#roof-sat-clip)">
        {v.tiles.map((t) => (
          <image key={t.key} href={t.src} x={t.left.toFixed(1)} y={t.top.toFixed(1)} width={(t.size + 0.6).toFixed(1)} height={(t.size + 0.6).toFixed(1)} preserveAspectRatio="none" />
        ))}
        {/* a pin only where the installer pinned the place; a place found from the address could be the street */}
        {!outlines.length && !center.approx && (() => {
          const [cx, cy] = v.xy(center.lat, center.lon);
          return (
            <g>
              <circle cx={cx.toFixed(1)} cy={cy.toFixed(1)} r="17" fill="rgba(232,155,45,.28)" />
              <circle cx={cx.toFixed(1)} cy={cy.toFixed(1)} r="8" fill="#E89B2D" stroke="#fff" strokeWidth="3" />
            </g>
          );
        })()}
        {(roof.planes || []).map((pl, i) => (
          <g key={i}>
            <polygon points={ring(pl.outline)} fill="rgba(255,255,255,.10)" stroke="#FFD54A" strokeWidth="2" />
            {(pl.panels || []).map((r, j) => (
              <polygon key={j} points={ring(r)} fill="#1E3A5F" fillOpacity="0.88" stroke="#CFE3FF" strokeWidth="0.6" />
            ))}
          </g>
        ))}
        {(roof.obstacles || []).map((r, j) => (
          <polygon key={j} points={ring(r)} fill="rgba(229,72,77,.35)" stroke="#E5484D" strokeWidth="1.2" strokeDasharray="3 2" />
        ))}
        {/* filled and cropped, the corner may fall outside the box: the caption under the cover carries the credit there */}
        {!fill && <text x={width - 8} y={height - 7} textAnchor="end" fontSize="10" fill="#fff" stroke="rgba(0,0,0,.65)" strokeWidth="2.4" paintOrder="stroke" fontFamily="sans-serif">{credit}</text>}
      </g>
    </svg>
  );
}
