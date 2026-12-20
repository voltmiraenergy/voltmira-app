// lib/gridData.js — the power grid around a point, from OpenStreetMap through
// the Overpass API: substations inside Moldova at 35 kV and above (or marked
// transmission) within 40 km, and the lines at 35 kV and above within 20 km
// with their routes. The main instance gives each address two query slots
// with a cool-down after each query: when it answers "busy" (429), its status
// page says when a slot frees, and the query waits for it (up to 25 s) and
// runs once more; the public kumi.systems mirror is the last try. Overpass asks
// for an identifying User-Agent and light use; one query per click,
// rate-limited per user (lib/plantActions.js). Server-only.
//
// For a point in Moldova the grid comes first from the copy kept in the app
// (lib/data/mdGridOsm.js, built by scripts/build-md-grid.mjs): the public
// Overpass servers are often too busy to answer, and a lookup that fails
// leaves the plant without its connection. The live query is used outside
// Moldova, and for what a route crosses.
import { parseGrid, keepGrid } from "./gridNear.js";
import { crossingsQuery, parseCrossings, routeKey } from "./gridCrossings.js";
import { MD_GRID_ELEMENTS, MD_GRID_AS_OF } from "./data/mdGridOsm.js";
import { overpassAsk } from "./overpass.js";

// the query itself, its slot wait and its mirrors: lib/overpass.js (shared with the roof designer's building outlines)
export { slotWait } from "./overpass.js";
const overpass = (query, parse) => overpassAsk(query, parse);

/** The Overpass query: Moldova's substations at 35 kV and above near the point, and the lines near it. */
export function gridQuery(lat, lon, { subsKm = 40, linesKm = 20 } = {}) {
  const at = `${Number(lat).toFixed(5)},${Number(lon).toFixed(5)}`;
  return `[out:json][timeout:30];
area["ISO3166-1"="MD"][admin_level=2]->.md;
(
  nwr["power"="substation"]["voltage"~"(35|110|150|220|330|400|750)000"](area.md)(around:${subsKm * 1000},${at});
  nwr["power"="substation"]["substation"="transmission"](area.md)(around:${subsKm * 1000},${at});
);
out tags center qt;
way["power"="line"]["voltage"~"(35|110|150|220|330|400|750)000"](around:${linesKm * 1000},${at});
out tags geom qt;
node["place"~"^(city|town|village)$"](area.md)(around:${subsKm * 1000},${at});
out qt;`;
}

/**
 * The grid around a point.
 * @returns {Promise<{ grid: object, paths: object[] }>} the record kept on the plant, and the lines' full routes for the map
 */
export async function fetchGridNear(lat, lon) {
  const at = { lat: Number(lat), lon: Number(lon) };
  if (inMoldova(at)) {
    const parsed = parseGrid({ elements: localGridNear(at) }, at);
    if (parsed.substations.length || parsed.lines.length) {
      return { grid: { ...keepGrid(parsed, at, new Date().toISOString().slice(0, 10)), source: "osm_copy", osmAsOf: MD_GRID_AS_OF }, paths: parsed.paths };
    }
  }
  const parsed = await overpass(gridQuery(at.lat, at.lon), (json) => parseGrid(json, at));
  return { grid: keepGrid(parsed, at, new Date().toISOString().slice(0, 10)), paths: parsed.paths };
}

/** Moldova and a margin around it: where the kept copy of the grid answers. */
export const inMoldova = (p) => p.lat >= 45.4 && p.lat <= 48.55 && p.lon >= 26.55 && p.lon <= 30.25;

const KM_LAT = 111.32;
/** Roughly how far, in km, two points are (good to a few per cent at this size, for a first cut). */
function kmApprox(a, b) {
  const x = (b.lon - a.lon) * KM_LAT * Math.cos(((a.lat + b.lat) / 2) * Math.PI / 180);
  const y = (b.lat - a.lat) * KM_LAT;
  return Math.hypot(x, y);
}

/**
 * The kept copy, cut to what the live query would return: substations and
 * towns within subsKm, lines with a point within linesKm (plus a margin, so a
 * long straight span between two far points is not missed; parseGrid measures
 * the exact distance). Pure.
 */
export function localGridNear(at, { subsKm = 40, linesKm = 20 } = {}, elements = MD_GRID_ELEMENTS) {
  const out = [];
  for (const e of elements) {
    const t = e.tags || {};
    if (t.power === "substation") { if (e.center && kmApprox(at, e.center) <= subsKm) out.push(e); }
    else if (t.place) { if (kmApprox(at, e) <= subsKm) out.push(e); }
    else if (t.power === "line" && Array.isArray(e.geometry)) { if (e.geometry.some((g) => kmApprox(at, g) <= linesKm + 8)) out.push(e); }
  }
  return out;
}

/** What a route crosses (lib/gridCrossings.js), with the route's key and the date. */
export async function fetchCrossings(points) {
  const items = await overpass(crossingsQuery(points), parseCrossings);
  return { key: routeKey(points), fetched: new Date().toISOString().slice(0, 10), items };
}
