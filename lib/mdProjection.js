// lib/mdProjection.js: latitude and longitude as metres on the map grid a
// surveyor draws in. In Moldova that is the national one, MOLDREF99 / Moldova TM
// (EPSG:4026: transverse Mercator, central meridian 28.4° E, scale 0.99994,
// false easting 200,000 m, false northing -5,000,000 m, GRS 80); elsewhere the
// UTM zone the site is in (WGS 84). Krüger's series to the fourth order of n,
// good to well under a millimetre this close to the meridian. ETRS89 and WGS 84
// are taken as one, which is right to under a metre. lib/mdProjection.test.js
// holds points worked out with PROJ. Pure.

const rad = Math.PI / 180;
const ELL = { grs80: [6378137, 1 / 298.257222101], wgs84: [6378137, 1 / 298.257223563] };
export const MOLDREF = { id: "MOLDREF99", name: "MOLDREF99 / Moldova TM", epsg: 4026, lon0: 28.4, k0: 0.99994, fe: 200000, fn: -5000000, ell: "grs80" };

/** The grid for a place. The country's outline decides only which grid is usual there, so a box is enough. */
export function gridFor(lat, lon) {
  if (lat >= 45.4 && lat <= 48.55 && lon >= 26.55 && lon <= 30.25) return MOLDREF;
  const zone = Math.min(60, Math.max(1, Math.floor((lon + 180) / 6) + 1));
  const south = lat < 0;
  return { id: `UTM${zone}${south ? "S" : "N"}`, name: `WGS 84 / UTM ${zone}${south ? "S" : "N"}`, epsg: (south ? 32700 : 32600) + zone, lon0: zone * 6 - 183, k0: 0.9996, fe: 500000, fn: south ? 10000000 : 0, ell: "wgs84" };
}

/** @returns {[number, number]} easting and northing, m */
export function project(lat, lon, g) {
  const [a, f] = ELL[g.ell];
  const n = f / (2 - f), n2 = n * n, n3 = n2 * n, n4 = n3 * n;
  const A = (a / (1 + n)) * (1 + n2 / 4 + n4 / 64);
  const al = [n / 2 - (2 / 3) * n2 + (5 / 16) * n3 + (41 / 180) * n4, (13 / 48) * n2 - (3 / 5) * n3 + (557 / 1440) * n4, (61 / 240) * n3 - (103 / 140) * n4, (49561 / 161280) * n4];
  const e = Math.sqrt(f * (2 - f));
  const s = Math.sin(lat * rad);
  const t = Math.sinh(Math.atanh(s) - e * Math.atanh(e * s));
  const dl = (lon - g.lon0) * rad;
  const xi = Math.atan2(t, Math.cos(dl)), eta = Math.atanh(Math.sin(dl) / Math.sqrt(1 + t * t));
  let E = eta, N = xi;
  al.forEach((c, j) => { const k = 2 * (j + 1); E += c * Math.cos(k * xi) * Math.sinh(k * eta); N += c * Math.sin(k * xi) * Math.cosh(k * eta); });
  return [g.fe + g.k0 * A * E, g.fn + g.k0 * A * N];
}
