// lib/overpass.js: one query to OpenStreetMap's Overpass API, shared by the power grid lookup (lib/gridData.js) and the
// building outlines of the roof designer (lib/buildingOutline.js). The main instance gives each address two query slots
// with a cool-down after each query: when it answers "busy" (429), its status page says when a slot frees, and the query
// can wait for it once; the public mirrors are the last try. Overpass asks for an identifying User-Agent and light use.
// Server only.

const MAIN = "https://overpass-api.de/api";
// the public mirrors, tried in turn when the main instance cannot answer
const MIRRORS = ["https://overpass.private.coffee/api/interpreter", "https://overpass.kumi.systems/api/interpreter"];
const EMAIL = process.env.GEOCODER_EMAIL || "contact@voltmira.com";
const HEADERS = { "user-agent": `VoltMira/1.0 (${EMAIL})` };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Seconds until the main instance frees a slot for this address, from its status page; null when it cannot say. */
export function slotWait(statusText) {
  const t = String(statusText || "");
  const free = t.match(/(\d+) slots? available now/i);
  if (free && Number(free[1]) > 0) return 0;
  const m = t.match(/in (\d+) seconds/i);
  return m ? Number(m[1]) : null;
}

/**
 * One Overpass query, waiting for a slot when the main instance is busy, the mirrors last.
 * @param {string} query  Overpass QL
 * @param {(json:any)=>any} parse
 * @param {{mainMs?:number, mirrorMs?:number, maxWaitS?:number, fetchImpl?:typeof fetch}} [o]  maxWaitS 0: never wait for a slot
 */
export async function overpassAsk(query, parse, { mainMs = 30000, mirrorMs = 15000, maxWaitS = 25, fetchImpl = globalThis.fetch } = {}) {
  const body = "data=" + encodeURIComponent(query);
  const ask = (url, ms) => fetchImpl(url, {
    method: "POST", body, cache: "no-store", signal: AbortSignal.timeout(ms),
    headers: { ...HEADERS, "content-type": "application/x-www-form-urlencoded" },
  });
  const done = async (res) => parse(await res.json());
  let lastErr = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await ask(`${MAIN}/interpreter`, mainMs);
      if (res.ok) return await done(res);
      lastErr = new Error(`overpass_${res.status}`);
      // busy: wait for the slot the status page names, once
      if (attempt === 0 && maxWaitS > 0 && (res.status === 429 || res.status === 504)) {
        const st = await fetchImpl(`${MAIN}/status`, { headers: HEADERS, cache: "no-store", signal: AbortSignal.timeout(5000) }).then((r) => r.text()).catch(() => "");
        const wait = slotWait(st);
        await sleep(Math.min(maxWaitS, wait == null ? 8 : wait + 1) * 1000);
        continue;
      }
      break;
    } catch (e) {
      lastErr = e;
      break;
    }
  }
  for (const url of MIRRORS) {
    try {
      const res = await ask(url, mirrorMs);
      if (res.ok) return await done(res);
      lastErr = new Error(`overpass_mirror_${res.status}`);
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr || new Error("overpass_unavailable");
}
