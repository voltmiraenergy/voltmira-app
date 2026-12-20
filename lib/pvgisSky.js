// lib/pvgisSky.js: the sunlight at a place, month by month, and how much of it is diffuse (from the sky rather than straight
// from the sun), from PVGIS's monthly radiation service (MRcalc, the same JRC service lib/sideYield.js and the engine already
// call). One answer per place: it does not depend on a roof's pitch or facing (lib/skyShare.js works those out). Server only.
//
// MRcalc gives, for each month of each year in its radiation database, H(h)_m (kWh/m² on level ground, with the terrain's
// horizon) and Kd (the diffuse share of it). The month's values here are the averages over the years: H the plain mean, Kd
// weighted by each year's H, so a dull year counts for the light it actually had.

const MRCALC = "https://re.jrc.ec.europa.eu/api/v5_2/MRcalc";

/** The cache key of a place's answer (pvgis_cache). */
export const skyKey = (lat, lon) => `sky|${Number(lat).toFixed(3)},${Number(lon).toFixed(3)}`;

/**
 * Twelve months of averages from MRcalc's rows.
 * @param {object} json  MRcalc's answer (outputformat=json)
 * @returns {{hh:number[], kd:number[], db:string, years:string}|null}  null when a month is missing
 */
export function skyFromMrcalc(json) {
  const rows = json?.outputs?.monthly;
  if (!Array.isArray(rows)) return null;
  const h = new Array(12).fill(0), hk = new Array(12).fill(0), n = new Array(12).fill(0);
  for (const r of rows) {
    const m = Number(r?.month), hv = Number(r?.["H(h)_m"]), kd = Number(r?.Kd);
    if (!Number.isInteger(m) || m < 1 || m > 12 || !(hv >= 0) || !(kd >= 0 && kd <= 1)) continue;
    h[m - 1] += hv; hk[m - 1] += hv * kd; n[m - 1] += 1;
  }
  if (n.some((c) => c === 0)) return null;
  const meteo = json?.inputs?.meteo_data || {};
  return {
    hh: h.map((v, m) => Math.round((v / n[m]) * 100) / 100),
    kd: h.map((v, m) => (v > 0 ? Math.round((hk[m] / v) * 1000) / 1000 : 1)),
    db: String(meteo.radiation_db || "").slice(0, 40),
    years: meteo.year_min && meteo.year_max ? `${meteo.year_min}-${meteo.year_max}` : "",
  };
}

/**
 * The sky at a place: twelve months of sunlight on level ground (kWh/m²) and its diffuse share.
 * @param {number} lat
 * @param {number} lon
 * @param {{fetchImpl?:typeof fetch, cache?:{get:Function, set:Function}|null, timeoutMs?:number}} [o]
 * @returns {Promise<{hh:number[], kd:number[], db:string, years:string, source:string}>}  throws when PVGIS fails
 */
export async function getSky(lat, lon, { fetchImpl = globalThis.fetch, cache = null, timeoutMs = 12000 } = {}) {
  if (typeof lat !== "number" || typeof lon !== "number" || !(lat >= -90 && lat <= 90) || !(lon >= -180 && lon <= 180)) throw new Error("Invalid coordinates");
  const key = skyKey(lat, lon);
  if (cache) {
    const hit = await cache.get(key);
    if (hit && Array.isArray(hit.hh) && Array.isArray(hit.kd)) return { ...hit, source: "cache" };
  }
  const url = `${MRCALC}?lat=${lat.toFixed(4)}&lon=${lon.toFixed(4)}&horirrad=1&d2g=1&outputformat=json`;
  const res = await fetchImpl(url, { signal: AbortSignal.timeout(timeoutMs) });
  if (!res.ok) throw new Error(`PVGIS HTTP ${res.status}`);
  const value = skyFromMrcalc(await res.json());
  if (!value) throw new Error("Unexpected PVGIS response shape");
  if (cache) await cache.set(key, value);
  return { ...value, source: "pvgis" };
}
