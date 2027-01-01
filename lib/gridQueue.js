// lib/gridQueue.js: who already holds a connection approval or waits for one
// round a plant's site, from the snapshot of Moldelectrica's two lists
// (lib/data/mdGridQueue.js, through lib/gridQueueData.js on the server). Pure,
// with no data of its own, so the browser can use it on what the server sent.
//
// What it is not: a substation's free capacity. An approval is a right to
// connect, not a plant that runs; some lapse, and the operator alone knows what
// is left. A project stands at the middle of the village its location names, so
// a distance is good to a few kilometres.
import { kmBetween } from "./sitePick.js";

/** The distances offered round a site, km. */
export const QUEUE_KM = [15, 25, 40];
export const QUEUE_KM_DEFAULT = 25;
/** The most projects one answer carries. */
export const QUEUE_MAX = 60;
/** The lists come out about monthly; past this many days the copy in the app is called old. */
export const QUEUE_OLD_DAYS = 75;

const fold = (s) => String(s || "").toLowerCase().replace(/â/g, "î").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9а-я]+/g, " ").trim();
const r2 = (x) => Math.round(x * 100) / 100;
const sum = (rows) => ({ n: rows.length, mw: r2(rows.reduce((s, r) => s + (r.mw || 0), 0)) });
const days = (from, to) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000);

const AROUND = new Set(["pdc", "se", "st", "statia", "statie", "electrica", "de", "transformare", "postul", "подстанция", "пс", "fz", "kv", "raionala"]);

/**
 * A substation's name without what surrounds it: "PDC-191 „Olănești”",
 * "Stația electrică Hîncești 110/35/10 kV" and the lists' "Etulia 1" become
 * "olinesti"-style keys that can be compared.
 */
export function pointKey(name) {
  return fold(String(name || "").replace(/\d+(?:\s*\/\s*\d+)+(?:-\d+)?\s*(?:kV)?/gi, " "))
    .split(" ").filter((w) => !AROUND.has(w)).join(" ").replace(/\b\d+\b/g, " ").replace(/\s+/g, " ").trim();
}

/** Whether a register row joins the grid at this substation (a row that taps a line never does: the line's name has two ends). */
export const atPoint = (row, name) => { const k = pointKey(name); return !!k && row.ptKind === "sub" && pointKey(row.pt) === k; };

/**
 * The queue round a site.
 * @param {object} snap  the snapshot
 * @param {object} a
 * @param {number} a.lat @param {number} a.lon
 * @param {number} [a.km]
 * @param {string} a.today       YYYY-MM-DD: an approval past its printed date is counted apart
 * @returns {null | { km:number, asOf:string, waitAsOf:string, old:number|null, urls:{register:string, waitlist:string},
 *   total:{ approved:{n,mw}, waiting:{n,mw} }, approved:{n,mw}, lapsed:{n,mw}, waiting:{n,mw},
 *   rows: object[], more:number, overloaded:string[] }}
 */
export function queueNear(snap, { lat, lon, km = QUEUE_KM_DEFAULT, today }) {
  if (!snap || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;
  const at = { lat, lon };
  const placed = (list, state) => list.filter((r) => r.lat != null).map((r) => ({ ...r, state: typeof state === "function" ? state(r) : state, km: Math.round(kmBetween(at, r) * 10) / 10 }));
  const approved = placed(snap.approved, (r) => (today && r.until < today ? "lapsed" : "approved"));
  const waiting = placed(snap.waiting, "waiting");
  const all = [...approved, ...waiting].filter((r) => r.km <= km).sort((a, b) => a.km - b.km || b.mw - a.mw);
  const of = (s) => sum(all.filter((r) => r.state === s));
  const age = today ? Math.max(days(snap.register.asOf, today), 0) : null;
  return {
    km, asOf: snap.register.asOf, waitAsOf: snap.waitlist.asOf, old: age != null && age > QUEUE_OLD_DAYS ? age : null,
    urls: { register: snap.register.url, waitlist: snap.waitlist.url },
    total: { approved: sum(snap.approved.filter((r) => !today || r.until >= today)), waiting: sum(snap.waiting) },
    approved: of("approved"), lapsed: of("lapsed"), waiting: of("waiting"),
    rows: all.slice(0, QUEUE_MAX), more: Math.max(0, all.length - QUEUE_MAX),
    // what the operator itself names as overloaded in its reasons for the projects waiting here
    overloaded: [...new Set(all.filter((r) => r.state === "waiting").flatMap((r) => r.why || []))],
  };
}

/** The projects at one substation, wherever they stand: what the letter to the operator asks about. null when there are none. */
export function queueAt(snap, name, today) {
  if (!snap || !pointKey(name)) return null;
  const approved = snap.approved.filter((r) => atPoint(r, name) && (!today || r.until >= today));
  const waiting = snap.waiting.filter((r) => atPoint(r, name));
  if (!approved.length && !waiting.length) return null;
  return { approved: sum(approved), waiting: sum(waiting), asOf: snap.register.asOf, waitAsOf: snap.waitlist.asOf };
}
