// app/(app)/dashboard/map/asked.js — which addresses this browser has already asked the map service about, for the client map
// (ClientMap.jsx) and for Contacte and Oferte (components/side/page.js): one that was not found is not asked about again for two
// weeks. Only a mark of the address is kept (lib/clientMap.js markOf), never the address.
const ASKED = "vm_map_asked", KEEP_DAYS = 14;
export function askedBefore() {
  try { return Object.fromEntries(Object.entries(JSON.parse(localStorage.getItem(ASKED) || "{}")).filter(([, at]) => Date.now() - at < KEEP_DAYS * 864e5)); } catch { return {}; }
}
export function rememberAsked(marks) {
  try { localStorage.setItem(ASKED, JSON.stringify({ ...askedBefore(), ...Object.fromEntries(marks.map((k) => [k, Date.now()])) })); } catch { /* asked again next time */ }
}
