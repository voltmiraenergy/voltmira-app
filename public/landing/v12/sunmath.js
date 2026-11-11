// public/landing/v12/sunmath.js (the same code as v11's, kept beside the v12 pages so the old design can be removed without touching them; a test keeps the two equal): where the sun is, for any place and moment, and when it rises and sets.
// NOAA-style formulae: the sun's position to about 0.01 degree, sunrise and sunset to about a minute. Pure functions, no browser APIs, so the page and the tests share it.
// Time zone: Moldova, Romania and Ukraine keep EET (UTC+2) in winter and EEST (UTC+3) from the last Sunday of March to the last Sunday of October.
const RAD = Math.PI / 180;
const DAY_MS = 86400000;
const norm360 = (x) => ((x % 360) + 360) % 360;

/** The sun's elevation above the horizon and its azimuth (degrees clockwise from north) at an instant (ms since the epoch, UTC). */
export function sunPosition(ms, lat, lon) {
  const n = ms / DAY_MS + 2440587.5 - 2451545.0;                  // days since J2000.0
  const L = norm360(280.46 + 0.9856474 * n);                       // mean longitude
  const g = norm360(357.528 + 0.9856003 * n) * RAD;                // mean anomaly
  const lambda = (L + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) * RAD;   // ecliptic longitude
  const eps = (23.439 - 4e-7 * n) * RAD;                           // obliquity of the ecliptic
  const ra = Math.atan2(Math.cos(eps) * Math.sin(lambda), Math.cos(lambda));
  const dec = Math.asin(Math.sin(eps) * Math.sin(lambda));
  const gmst = norm360(280.46061837 + 360.98564736629 * n);       // Greenwich mean sidereal time, degrees
  const H = (gmst + lon) * RAD - ra;                               // hour angle
  const phi = lat * RAD;
  const elevation = Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H)) / RAD;
  // Meeus: the azimuth measured westward from the south; turned into clockwise from the north
  const A = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(dec) * Math.cos(phi));
  return { elevation, azimuth: norm360(A / RAD + 180), declination: dec / RAD };
}

/** The last Sunday of a month (1-12) of a year, as a day of the month. */
function lastSunday(y, month) {
  const last = new Date(Date.UTC(y, month, 0));                    // the last day of the month
  return last.getUTCDate() - last.getUTCDay();
}

/** Hours ahead of UTC on a calendar date (month 1-12) in Moldova, Romania and Ukraine: 3 in summer time, 2 in winter. */
export function utcOffsetHours(y, m, d) {
  const startMs = Date.UTC(y, 2, lastSunday(y, 3), 1);            // 01:00 UTC on the last Sunday of March
  const endMs = Date.UTC(y, 9, lastSunday(y, 10), 1);             // 01:00 UTC on the last Sunday of October
  const noonUtc = Date.UTC(y, m - 1, d, 9);                        // a moment well inside the day
  return noonUtc >= startMs && noonUtc < endMs ? 3 : 2;
}

/** The instant (ms, UTC) of a local clock time: minutes after local midnight on a calendar date (month 1-12). */
export function localToMs(y, m, d, minutes) {
  return Date.UTC(y, m - 1, d, 0, 0) - utcOffsetHours(y, m, d) * 3600000 + minutes * 60000;
}

/**
 * The sun's day at a place: sunrise and sunset (local minutes after midnight, the sun's centre 0.833 degree below the horizon, which allows for
 * refraction and the disc's radius), solar noon, the highest elevation, and the day's length. Scans the day in minutes: simple and exact enough.
 */
export function sunDay(y, m, d, lat, lon) {
  let rise = null, set = null, noon = 0, maxEl = -90, prev = null;
  for (let min = 0; min <= 1440; min++) {
    const p = sunPosition(localToMs(y, m, d, min), lat, lon);
    if (p.elevation > maxEl) { maxEl = p.elevation; noon = min; }
    if (prev != null) {
      if (prev < -0.833 && p.elevation >= -0.833 && rise == null) rise = min;
      if (prev >= -0.833 && p.elevation < -0.833 && set == null) set = min;
    }
    prev = p.elevation;
  }
  return { rise, set, noon, maxEl, length: rise != null && set != null ? set - rise : null, offset: utcOffsetHours(y, m, d) };
}

/** Local clock time as "H:MM" or "HH:MM" from minutes after midnight. */
export function clock(minutes) {
  const t = ((Math.round(minutes) % 1440) + 1440) % 1440;
  return String(Math.floor(t / 60)).padStart(2, "0") + ":" + String(t % 60).padStart(2, "0");
}

/** The local calendar date and minutes after midnight now, in Moldova's time zone, whatever the visitor's own zone is. */
export function nowInChisinau(dateObj = new Date()) {
  try {
    const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Chisinau", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", hourCycle: "h23" })
      .formatToParts(dateObj).reduce((o, p) => (p.type !== "literal" ? { ...o, [p.type]: Number(p.value) } : o), {});
    return { y: parts.year, m: parts.month, d: parts.day, minutes: parts.hour * 60 + parts.minute };
  } catch (e) {
    const off = utcOffsetHours(dateObj.getUTCFullYear(), dateObj.getUTCMonth() + 1, dateObj.getUTCDate());
    const t = new Date(dateObj.getTime() + off * 3600000);
    return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate(), minutes: t.getUTCHours() * 60 + t.getUTCMinutes() };
  }
}

/**
 * What a panel makes at a local time, from an hourly table: meanW[month 0-11][hour 0-23] is the average output in watts of a 1 kWp array over an hour that
 * starts at that UTC hour. The value is read between hour midpoints, so the curve is smooth. Returns watts per kWp.
 */
export function powerAt(meanW, y, m, d, minutes, scale = 1) {
  const utcMin = minutes - utcOffsetHours(y, m, d) * 60;
  const dayShift = Math.floor(utcMin / 1440);
  const t = (((utcMin % 1440) + 1440) % 1440) / 60 - 0.5;           // hour midpoints sit at .5
  const h0 = Math.floor(t), f = t - h0;
  const row = meanW[m - 1];
  const at = (h) => row[((h % 24) + 24) % 24];
  void dayShift;
  return (at(h0) * (1 - f) + at(h0 + 1) * f) * scale;
}

/** The energy of a whole local day in kWh per kWp, from the hourly table (sum of the hourly means), or just the part up to a local time. */
export function energyKwh(meanW, y, m, d, upToMinutes = 1440, scale = 1) {
  let wh = 0;
  for (let min = 0; min < upToMinutes; min += 5) wh += powerAt(meanW, y, m, d, min + 2.5, scale) * (Math.min(5, upToMinutes - min) / 60);
  return wh / 1000;
}
