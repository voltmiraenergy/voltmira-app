// lib/gridQueueSnapshot.js: from Moldelectrica's two lists (read by
// lib/gridQueueParse.js) to the snapshot the app keeps (lib/data/mdGridQueue.js):
// each project placed on the map at the middle of the village or town its
// location names, and the checks that stop a badly read list from replacing a
// good one. Used by scripts/build-grid-queue.mjs. Pure.
import { MD_TOWNS } from "./data/mdTowns.js";
import { fold, townOf } from "./mdTowns.js";
import { raionId } from "./mdRaions.js";

const r3 = (x) => Math.round(x * 1000) / 1000;
const TOWNS = MD_TOWNS.filter((t) => t[4] !== "s").map(([ro, , lat, lon, kind, raion, people]) => ({ ro, f: fold(ro), lat, lon, kind, raion, people }));

/** How many letters apart two names are, given up past 2. */
function apart(a, b) {
  if (Math.abs(a.length - b.length) > 2) return 3;
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}

/**
 * Where a location in the lists is: "sat. Cioburciu, r-nul Stefan Voda". The
 * village inside the district printed first; then the only one of that name
 * anywhere; then one spelled a letter or two apart in that district ("Gura
 * Galbena" for Gura Galbenei); then the substation's own name.
 * @returns {{ name:string, raion:string, lat:number, lon:number, how:"exact"|"elsewhere"|"spelling"|"point" } | null}
 */
export function placeOf(text, point = "") {
  const parts = String(text || "").replace(/["”“„]/g, "").split(/,|\s+și\s+|\s+si\s+/).map((x) => x.trim()).filter(Boolean);
  let raion = null;
  const names = [];
  for (const p of parts) {
    const d = p.match(/^(?:r-?nul|r-?l|rl|raionul)\.?\s+(.+)$/i) || (/^UTA/i.test(p) ? [p, p] : null);
    if (d && raionId(d[1])) { raion = raionId(d[1]); continue; }
    names.push({ f: fold(p.replace(/^(sat|com|or|mun|s|SCI)\.?\s+/i, "")), town: /^(mun|or)\./i.test(p) });
  }
  const give = (t, how) => ({ name: t.ro, raion: t.raion, lat: r3(t.lat), lon: r3(t.lon), how });
  const larger = (a, b) => b.people - a.people;
  for (const { f } of names) {
    const here = TOWNS.filter((t) => t.f === f && (!raion || t.raion === raion)).sort(larger);
    if (raion && here.length) return give(here[0], "exact");
  }
  for (const { f, town } of names) {
    const any = TOWNS.filter((t) => t.f === f);
    if (any.length === 1) return give(any[0], raion ? "elsewhere" : "exact");
    const towns = any.filter((t) => t.kind !== "v");
    if (town && towns.length === 1) return give(towns[0], raion ? "elsewhere" : "exact");
  }
  for (const { f } of names) {
    const close = TOWNS.filter((t) => t.raion === raion && f.length >= 5).map((t) => ({ t, d: apart(f, t.f) })).filter((x) => x.d <= 2).sort((a, b) => a.d - b.d);
    if (close.length && (close.length === 1 || close[0].d < close[1].d)) return give(close[0].t, "spelling");
  }
  const at = townOf({ address: point.replace(/\s+\d+$/, ""), district: raion || "" });
  return at ? { name: at.ro, raion: at.raion, lat: r3(at.lat), lon: r3(at.lon), how: "point" } : null;
}

/**
 * The snapshot from the rows read.
 * @param {object} a
 * @param {{asOf:string, url:string}} a.register  the register's own date and address
 * @param {{asOf:string, url:string}} a.waitlist
 * @param {object[]} a.approvals  readApproval() rows
 * @param {object[]} a.waiting    readWaiting() rows
 * @returns {{ snapshot:object, unplaced:string[], unsure:string[], bad:string[] }}
 */
export function buildSnapshot({ register, waitlist, approvals, waiting }) {
  const unplaced = [], unsure = [], bad = [];
  const place = (r, list) => {
    if (r.bad?.length) bad.push(`${list} ${r.no}: ${r.bad.join(", ")}`);
    const at = placeOf(r.place, r.pt);
    if (!at) { unplaced.push(`${list} ${r.no}: ${r.place}`); return { place: r.place, raion: null, lat: null, lon: null }; }
    if (at.how !== "exact") unsure.push(`${list} ${r.no}: "${r.place}" placed at ${at.name} (${at.raion}), ${at.how}`);
    return { place: at.name, raion: at.raion, lat: at.lat, lon: at.lon };
  };
  const strip = ({ bad: _b, place: _p, ...x }) => x;
  return {
    snapshot: {
      register, waitlist,
      approved: approvals.map((r) => ({ ...strip(r), ...place(r, "register") })),
      waiting: waiting.map((r) => ({ ...strip(r), ...place(r, "waiting list") })),
    },
    unplaced, unsure, bad,
  };
}

/** What stops a new snapshot from replacing the one in the app. Empty when it can. */
export function snapshotProblems(next, prev = null) {
  const out = [];
  const day = (k) => /^\d{4}-\d{2}-\d{2}$/.test(String(k || ""));
  if (!day(next.register?.asOf) || !day(next.waitlist?.asOf)) out.push("a list has no date");
  if (!(next.approved?.length >= 20)) out.push(`only ${next.approved?.length || 0} approvals read`);
  const nos = (next.approved || []).map((r) => r.no);
  if (nos.some((n, i) => i > 0 && n !== nos[i - 1] + 1)) out.push("the register's row numbers do not follow one another");
  const wnos = (next.waiting || []).map((r) => r.no);
  if (wnos.some((n, i) => i > 0 && n <= wnos[i - 1])) out.push("the waiting list's row numbers are out of order");
  if ((next.approved || []).some((r) => !(r.mw >= 0 && r.mw < 500))) out.push("an approval has no believable power");
  const lost = (next.approved || []).filter((r) => r.lat == null).length;
  if (lost > next.approved?.length * 0.1) out.push(`${lost} approvals could not be placed on the map`);
  if (prev) {
    if (next.register?.asOf < prev.register.asOf) out.push("the register is older than the one in the app");
    if (next.waitlist?.asOf < prev.waitlist.asOf) out.push("the waiting list is older than the one in the app");
    const was = prev.approved.length, now = next.approved.length;
    if (Math.abs(now - was) > was * 0.4) out.push(`${was} approvals became ${now}`);
  }
  return out;
}

/** What changed between two snapshots, by approval number and place: for the person who runs the update. */
export function snapshotDiff(next, prev) {
  const key = (r) => `${r.ref}|${r.place}|${r.mw}`;
  const a = new Set((prev?.approved || []).map(key)), b = new Set(next.approved.map(key));
  const wkey = (r) => `${r.asked}|${r.place}|${r.mw}`;
  const wa = new Set((prev?.waiting || []).map(wkey)), wb = new Set(next.waiting.map(wkey));
  return {
    added: next.approved.filter((r) => !a.has(key(r))), gone: (prev?.approved || []).filter((r) => !b.has(key(r))),
    waitAdded: next.waiting.filter((r) => !wa.has(wkey(r))), waitGone: (prev?.waiting || []).filter((r) => !wb.has(wkey(r))),
  };
}

/** The data file's text. */
export function snapshotFile(s) {
  const row = (r) => JSON.stringify(r);
  return `// lib/data/mdGridQueue.js: GENERATED by scripts/build-grid-queue.mjs; do not edit.
// Moldelectrica's register of connection approvals as of ${s.register.asOf} and its waiting list as of ${s.waitlist.asOf}
// (https://moldelectrica.md/ro/network/access). Applicants' names are left out on purpose. A project stands at the
// middle of the village or town its location names, from OpenStreetMap (© OpenStreetMap contributors, ODbL 1.0).
// Server only: lib/gridQueueData.js.
export const MD_GRID_QUEUE = {
  register: ${JSON.stringify(s.register)},
  waitlist: ${JSON.stringify(s.waitlist)},
  approved: [
${s.approved.map((r) => `    ${row(r)},`).join("\n")}
  ],
  waiting: [
${s.waiting.map((r) => `    ${row(r)},`).join("\n")}
  ],
};
`;
}
