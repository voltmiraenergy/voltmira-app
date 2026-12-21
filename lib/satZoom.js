// lib/satZoom.js — which aerial photograph a roof is drawn and shown on.
// Esri World Imagery stops at different zoom levels by place: zoom 19 over
// Chișinău, zoom 18 over most of the rest of Moldova. Asked for a level it does
// not have, it answers with a grey "no data" tile, which a picture stretched to
// zoom 20 would show as blur. With blankTile=false it answers 404 instead.
//
// Each level can also be a DIFFERENT photograph. Esri's own records (checked
// 2026-12-20): over Chișinău zoom 19 is a June 2018 WorldView-3 photo, stated
// accurate to ±10 m, while zoom 18 is a June 2025 photo, ±5 m; Iași the same
// (2018 against 2024); over București both levels are one September 2025 photo.
// So imageryLevel() picks the level: the deeper one only when it is the same
// photograph or a newer one than zoom 18, else zoom 18. The roof designer
// (components/SiteDesigner.jsx) shows that one level at every drawing zoom and
// the offer (lib/proposalSnapshot.js) stores it, so components/RoofSatellite.jsx
// shows the client the photograph the roof was drawn on.

export const SAT_TILES = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";

/** The slippy-map tile holding a point, at zoom z. */
export function tileAt(lat, lon, z) {
  const n = 2 ** z;
  const r = (lat * Math.PI) / 180;
  return {
    x: Math.floor(((lon + 180) / 360) * n),
    y: Math.floor(((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * n),
  };
}

// Esri's photo records per zoom level, on the same server as the tiles (the CSP's connect-src already allows it):
// layer 10 = the 60 cm level (zoom 18), 9 = 30 cm (zoom 19), 8 = 15 cm (zoom 20).
const META = "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer";
const META_LAYER = { 18: 10, 19: 9, 20: 8 };

/**
 * The date (YYYYMMDD) of the photograph Esri shows at a point and zoom level, from its own records; null when unknown.
 * @returns {Promise<number|null>}
 */
export async function photoDate(lat, lon, z, { fetchImpl = globalThis.fetch, timeoutMs = 2500 } = {}) {
  const layer = META_LAYER[z];
  if (!layer || !Number.isFinite(lat) || !Number.isFinite(lon) || typeof fetchImpl !== "function") return null;
  const url = `${META}/${layer}/query?geometry=${lon.toFixed(5)},${lat.toFixed(5)}&geometryType=esriGeometryPoint&inSR=4326`
    + "&spatialRel=esriSpatialRelIntersects&outFields=SRC_DATE&returnGeometry=false&f=json";
  try {
    const res = await fetchImpl(url, { signal: AbortSignal.timeout(timeoutMs), cache: "no-store" });
    if (!res.ok) return null;
    const d = Number((await res.json())?.features?.[0]?.attributes?.SRC_DATE);
    return Number.isInteger(d) && d > 19000101 ? d : null;
  } catch { return null; }
}

/**
 * The zoom level whose photograph a roof is drawn and shown on: the deepest real level only when its photograph is the
 * same as zoom 18's or newer, else 18. Esri's zoom 18 exists everywhere in Moldova and Romania and is its most recent
 * photograph there, so any failure (offline, slow, no record) answers 18.
 * @returns {Promise<number>}
 */
export async function imageryLevel(lat, lon, o = {}) {
  const deep = await deepestImageryZoom(lat, lon, o);
  if (deep <= 18) return 18;
  const base = await photoDate(lat, lon, 18, o);
  if (!base) return 18;
  for (let z = deep; z > 18; z--) {
    const d = await photoDate(lat, lon, z, o);
    if (d && d >= base) return z;
  }
  return 18;
}

/**
 * The deepest zoom with real imagery at a point: 18 (everywhere in Moldova),
 * else 19 or 20 when Esri has them. Any network failure keeps 18, the level
 * every place has, so a slow server never breaks sending an offer.
 * @param {number} lat
 * @param {number} lon
 * @param {{ fetchImpl?: typeof fetch, timeoutMs?: number }} [o]
 * @returns {Promise<number>}
 */
export async function deepestImageryZoom(lat, lon, { fetchImpl = globalThis.fetch, timeoutMs = 2500 } = {}) {
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || typeof fetchImpl !== "function") return 18;
  let best = 18;
  for (const z of [19, 20]) {
    const { x, y } = tileAt(lat, lon, z);
    const url = SAT_TILES.replace("{z}", z).replace("{y}", y).replace("{x}", x) + "?blankTile=false";
    try {
      const res = await fetchImpl(url, { method: "HEAD", signal: AbortSignal.timeout(timeoutMs), cache: "no-store" });
      if (!res.ok) break;
      best = z;
    } catch { break; }
  }
  return best;
}
