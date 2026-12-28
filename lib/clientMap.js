// lib/clientMap.js — the clients on the dashboard's map (app/(app)/dashboard/map): every open contact, offer, signed job and
// running system once, those who wait for the installer first, each with its visits to come and with the place where it is.
//
// The place is as good as what is on record, and it says so: the house only when somebody pointed at it; the area of the
// address when a map service found it; the middle of the town, or of the district, when that is all that is known; and
// none rather than a guess. Pure: no I/O, no clock, no words. (The town list is large: server only.)
import { CENTRES } from "./data/mdRaionShapes.js";
import { raionId } from "./mdRaions.js";
import { fold, hasStreet, inTown, townAt, townOf, townRadius } from "./mdTowns.js";
import { geoKey } from "./roofSite.js";
import { mdDayKey } from "./tz.js";

const HOUR = 36e5;

/** What a client is called in the address bar and in the to-do rows: "l:<id>" a contact, "p:<id>" an offer or a job. */
export const leadKey = (id) => "l:" + id;
export const projectKey = (id) => "p:" + id;

/**
 * @param {object} a
 * @param {object[]} a.projects     the offers and jobs the person sees, most recently changed first
 * @param {object[]} a.leads        contacts without an offer
 * @param {object[]} a.linkedLeads  the contacts offers came from
 * @param {object[]} a.moves        lib/dashboardMoves.js buildMoves(), most urgent first; `client` says whose each is
 * @param {object[]} a.visits       crew_visits rows
 * @param {(p: object) => boolean} a.isLive  a signed job that is finished and running
 * @param {number} a.now
 * @returns {{ key: string, kind: "lead"|"offer"|"job"|"system", row: object, lead: object|null, move: object|null,
 *             visits: { at: string, day: string, kind: string, crew: string|null }[] }[]}
 */
export function mapClients({ projects = [], leads = [], linkedLeads = [], moves = [], visits = [], isLive, now }) {
  const moveOf = new Map();
  moves.forEach((m, i) => { if (m.client && !moveOf.has(m.client)) moveOf.set(m.client, { m, i }); });
  const from = new Map();
  for (const l of linkedLeads) if (l.project_id && !from.has(l.project_id)) from.set(l.project_id, l);

  // a visit under way still counts, until three hours after its hour for a contact and until its end for a crew
  const siteVisit = (l) => {
    const at = Date.parse(l?.visit_at);
    return Number.isFinite(at) && at >= now - 3 * HOUR ? [{ at: l.visit_at, day: mdDayKey(at), kind: "visit", crew: null }] : [];
  };
  const crewVisits = new Map();
  for (const v of visits) {
    const start = Date.parse(v.starts_at), end = Date.parse(v.ends_at || v.starts_at);
    if (!Number.isFinite(start) || Math.max(start, end) < now) continue;
    if (!crewVisits.has(v.project_id)) crewVisits.set(v.project_id, []);
    crewVisits.get(v.project_id).push({ at: v.starts_at, day: mdDayKey(start), kind: v.kind, crew: v.crew_id || null });
  }
  const byHour = (a, b) => Date.parse(a.at) - Date.parse(b.at);

  const rows = [];
  for (const p of projects) {
    if (p.status === "lost") continue;
    const kind = p.status !== "won" ? "offer" : isLive(p) ? "system" : "job", lead = from.get(p.id) || null;
    rows.push({ key: projectKey(p.id), kind, row: p, lead, visits: [...siteVisit(lead), ...(crewVisits.get(p.id) || [])].sort(byHour), at: p.updated_at || p.created_at });
  }
  for (const l of leads) {
    if (l.status === "converted" || l.status === "archived") continue;
    rows.push({ key: leadKey(l.id), kind: "lead", row: l, lead: l, visits: siteVisit(l), at: l.created_at });
  }
  const place = (r) => moveOf.get(r.key)?.i ?? Infinity;
  return rows
    .sort((a, b) => (place(a) === place(b) ? String(b.at || "").localeCompare(String(a.at || "")) : place(a) - place(b)))
    .map(({ at, ...r }) => ({ ...r, move: moveOf.get(r.key)?.m || null }));
}

/** The visits to come, by day, each day's hours in order: [{ day, items: [{ key, at, kind, crew }] }]. */
export function visitDays(clients) {
  const by = new Map();
  for (const c of clients) for (const v of c.visits) {
    if (!by.has(v.day)) by.set(v.day, []);
    by.get(v.day).push({ key: c.key, ...v });
  }
  return [...by].sort(([a], [b]) => (a < b ? -1 : 1)).map(([day, items]) => ({ day, items: items.sort((a, b) => Date.parse(a.at) - Date.parse(b.at)) }));
}

const given = (v) => v !== null && v !== undefined && v !== "" && Number.isFinite(Number(v));
/** A row's own position as [lat, lon], when it has a usable one. */
function point(row) {
  if (!row || !given(row.lat) || !given(row.lon)) return null;
  const lat = Number(row.lat), lon = Number(row.lon);
  return Math.abs(lat) <= 85 && Math.abs(lon) <= 180 && !(lat === 0 && lon === 0) ? [lat, lon] : null;
}
const same = (a, b) => !!a && !!b && Math.abs(a[0] - b[0]) < 2e-6 && Math.abs(a[1] - b[1]) < 2e-6;

/** A few letters that stand for a text, so the browser can remember what it has asked without keeping an address. */
export function markOf(s) {
  let h = 0x811c9dc5;
  for (const ch of s) { h ^= ch.codePointAt(0); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(36);
}

/**
 * What to look an address up as: as it is written when it names its town, with the town from the offer's title when it does
 * not. "" when a lookup would say nothing new: no street in it, or no town to check the answer against.
 */
export function lookupText({ address, title = "", market = "MD" } = {}) {
  const a = String(address || "").trim().replace(/\s+/g, " ").slice(0, 160);
  if (a.length < 6 || !hasStreet(a)) return "";
  const after = a.split(",").slice(1).map((x) => fold(x)).filter((x) => x.length > 2);
  if ((market || "MD") !== "MD") return after.length ? a : "";
  const t = townOf({ address: a, title });
  if (!t) return "";
  return after.includes(fold(t.ro)) || after.includes(fold(t.ru)) ? a : `${a}, ${t.ro}`;
}

/**
 * Where a client is.
 * @param {{ kind: string, row: object, lead?: object|null }} c  as mapClients() gives them
 * @param {Map<string, [number, number]>} [looked]  the addresses already looked up (lib/roofSiteServer.js lookedUp)
 * @returns {{ at: [number, number], how: "pin"|"street"|"estimate"|"town"|"district", town: object|null }|null}
 *   how sure it is: "pin" the house itself, "street" the area of the address, "estimate" the area the visitor asked an
 *   estimate for, "town" and "district" the middle of it. `town` is the one the client is counted in
 */
export function placeOf({ kind, row, lead = null }, looked = new Map()) {
  const contact = kind === "lead", address = row.address || "", title = contact ? "" : row.title || "", market = row.market || "MD";
  const town = market === "MD" ? townOf({ address, title, district: (contact ? row : lead)?.district || "" }) : null;
  const text = lookupText({ address, title, market }), found = text ? looked.get(geoKey(text)) || null : null;
  const own = point(row);
  // a contact's position came from the address they typed; so did an offer's when it is still the contact's own, or
  // exactly what the address was found at. Only a place somebody pointed at is the house
  const guess = contact || same(own, point(lead)) || same(own, point(lead?.estimate)) || same(own, found) || same(own, looked.get(geoKey(address)));
  if (own && !guess) return { at: own, how: "pin", town: town || townAt(own[0], own[1]) };
  const asked = point((contact ? row : lead)?.estimate);
  for (const at of [own, found, asked]) {
    if (!at || (town && !inTown(town, at[0], at[1]))) continue;
    return { at, how: hasStreet(address) ? "street" : "estimate", town: town || townAt(at[0], at[1]) };
  }
  if (town) return { at: [town.lat, town.lon], how: "town", town };
  const c = market === "MD" ? CENTRES[raionId((contact ? row : lead)?.district)] : null;
  return c ? { at: c, how: "district", town: null } : null;
}

const AREA = { street: 130, estimate: 420, district: 9000 };
/** How big a circle a place stands for, in metres: 0 for the house itself. */
export const areaOf = (place) => (place?.how === "town" ? townRadius(place.town) : AREA[place?.how] || 0);
