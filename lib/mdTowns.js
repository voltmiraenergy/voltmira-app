// lib/mdTowns.js — which town an address or an offer's title names: "Str. Alba Iulia 75, Chișinău", "Casa Bejan, Ungheni",
// "с. Костешты, Яловены". Read from the list of Moldova's towns and villages kept in the app (lib/data/mdTowns.js), so the
// client map puts every client near home at once, with nothing asked of a map service. A town is never shown as the house:
// whoever uses this says the place is approximate.
//
// 156 names belong to more than one village. The rest of the address decides (the town or the district named beside it);
// without that, a district's main town is meant, or the only town of that name when no large village shares it. When it
// still could be two places, the answer is null: no place is better than the wrong one.
//
// Pure, but the list is 120 kB: server only.
import { MD_TOWNS } from "./data/mdTowns.js";
import { RAION, raionId } from "./mdRaions.js";

/** One spelling for every way a name is typed: no accents, no capitals, î and â alike, ё as е. */
export const fold = (s) => String(s || "").toLowerCase().replace(/â/g, "î").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
  .replace(/[^\p{L}\p{N}]+/gu, " ").trim();

const TOWNS = MD_TOWNS.map(([ro, ru, lat, lon, kind, raion, people]) => ({ ro, ru, lat, lon, kind, raion, people }));
const SIZE = { v: 0, s: 1, t: 2, c: 3 };
const byName = new Map();
const keep = (name, town) => {
  const k = fold(name);
  if (!k) return;
  if (!byName.has(k)) byName.set(k, []);
  if (!byName.get(k).includes(town)) byName.get(k).push(town);
};
for (const x of TOWNS) {
  keep(x.ro, x);
  // "Hîncești" typed without accents, in the spelling with â
  if (/[îâ]/i.test(x.ro)) keep(x.ro.replace(/[îâ]/g, "a").replace(/[ÎÂ]/g, "A"), x);
  if (x.ru) keep(x.ru, x);
}
const isSeat = (x) => SIZE[x.kind] >= SIZE.t && fold(RAION[x.raion]?.name.ro) === fold(x.ro);
// a district's main town under the district's own Russian name ("Унгень" beside "Унгены")
for (const x of TOWNS) if (isSeat(x)) keep(RAION[x.raion].name.ru, x);

const km = (a, b) => Math.hypot((a.lat - b.lat) * 111.2, (a.lon - b.lon) * 111.2 * Math.cos((a.lat * Math.PI) / 180));
const larger = (a, b) => (SIZE[b.kind] - SIZE[a.kind]) || (b.people - a.people);

/** The one place meant when a name stands on its own; null when it could be two. */
function alone(list, district, hint) {
  if (district) {
    const there = list.filter((x) => x.raion === district).sort(larger);
    if (there.length) return there[0];
  }
  if (list.length === 1) return list[0];
  const fit = hint ? list.filter((x) => (hint === "town" ? SIZE[x.kind] >= SIZE.t : x.kind === "v")) : [];
  if (fit.length === 1) return fit[0];
  const homes = (fit.length ? fit : list).filter((x) => x.kind !== "s");
  if (!homes.length) return null;
  const seat = homes.find(isSeat);
  if (seat) return seat;
  const order = [...homes].sort(larger), first = order[0];
  // a town and the village beside it that shares its name are one place for a map
  if (order.every((x) => km(first, x) <= 8)) return first;
  const towns = homes.filter((x) => SIZE[x.kind] >= SIZE.t);
  if (towns.length === 1 && !homes.some((x) => x.kind === "v" && x.people >= 3000)) return towns[0];
  return null;
}

const STREET = /^(str|strada|stradela|stradel|bd|bul|bulevardul|sos|soseaua|aleea|calea|piata|ul|ulita|ulitsa|ул|улица|пр|просп|проспект|бул|бульвар|пер|переулок|ш|шоссе|пл)\b/u;
const TOWN = /^(mun|municipiul|municipiu|or|oras|orasul|loc|localitatea|г|гор|город|мун)\s+/u;
const VILLAGE = /^(s|sat|satul|com|comuna|с|село|сел|пос|поселок|ком|коммуна)\s+/u;
const SECTOR = /^(sec|sect|sector|sectorul|сек|сектор)\s+|\s+(sector|сектор)$/u;
const DISTRICT = /^(r nul|r n|rn|raionul|raion|rl|р н|район|рн)\s+|\s+(р н|район|рн)$/u;
const COUNTRY = /(^|\s+)(republica moldova|r moldova|rep moldova|moldova|md|республика молдова|р молдова|молдова)$/u;
// "Chișinău str. Alba Iulia 75": the town in front of the street, without a comma
const BEFORE_STREET = /^(.+?)\s+(str|strada|stradela|bd|bul|bulevardul|sos|soseaua|aleea|calea|ul|ulita|ул|улица|пр|проспект|бул|бульвар|пер|переулок|шоссе)\s/u;

/** The words of one part of an address, as names to look up: [{ name, hint }], and the district it names. */
function readPart(part) {
  // the postal code says nothing the town does not
  let s = fold(part).replace(/\bmd ?\d{4}\b/g, " ").replace(/\s+/g, " ").trim().replace(COUNTRY, "");
  if (!s) return {};
  if (DISTRICT.test(s)) return { district: raionId(s.replace(DISTRICT, "")) || districtByRu(s.replace(DISTRICT, "")) };
  const front = s.match(BEFORE_STREET);
  if (front && !/\d/.test(front[1])) s = front[1];
  if (STREET.test(s) || /\d/.test(s)) {
    // "str Alba Iulia 75 Chișinău": what follows the house number
    const tail = s.match(/\d+\s?[a-zа-я]?\s+(\p{L}[\p{L} ]+)$/u);
    if (!tail) return {};
    s = tail[1].trim();
    if (STREET.test(s)) return {};
  }
  const hint = VILLAGE.test(s) ? "village" : TOWN.test(s) ? "town" : "";
  return { name: s.replace(VILLAGE, "").replace(TOWN, "").replace(SECTOR, "").trim(), hint };
}
const RU = new Map(Object.values(RAION).map((r) => [fold(r.name.ru), r.id]));
const districtByRu = (s) => RU.get(fold(s)) || null;

/**
 * The town an address names, else the one in the title ("Casa Bejan, Ungheni").
 * @param {{ address?: string, title?: string, district?: string }} q  `district`: the one the contact chose, by any spelling
 * @returns {{ ro: string, ru: string, lat: number, lon: number, kind: "c"|"t"|"v"|"s", raion: string }|null}
 */
export function townOf({ address = "", title = "", district = "" } = {}) {
  const chosen = raionId(district) || districtByRu(district);
  const read = (text, skipFirst) => {
    const parts = String(text || "").split(/[,;\n()]+|\s[-–—/|]\s/).slice(skipFirst ? 1 : 0).map(readPart);
    const raion = parts.map((p) => p.district).find(Boolean) || chosen;
    const named = parts.filter((p) => p.name && byName.has(p.name)).map((p) => ({ list: byName.get(p.name), hint: p.hint }));
    // names in one address fit each other: "Florești, Anenii Noi" is the village near Anenii Noi, not the town in the
    // north, and "Durlești, Chișinău" is Durlești. The pair that lies together decides, and the smaller of the two is meant
    let best = null;
    named.forEach((one, i) => named.slice(i + 1).forEach((other) => {
      for (const a of one.list) for (const b of other.list) {
        const [big, small] = larger(a, b) <= 0 ? [a, b] : [b, a];
        const far = km(a, b);
        if (a === b || SIZE[big.kind] < SIZE.t || (a.raion !== b.raion && far > 40)) continue;
        const cost = far + (a.raion === b.raion ? 0 : 100) - (isSeat(big) ? 50 : 0);
        if (!best || cost < best.cost) best = { cost, at: small };
      }
    }));
    if (best) return best.at;
    // names that have nothing to do with each other: the largest place that can be told
    return named.map((n) => alone(n.list, raion, n.hint)).filter(Boolean).sort(larger)[0] || null;
  };
  // a title's first part is the client's name, not a place
  const t = read(address, false) || read(title, true);
  return t ? { ro: t.ro, ru: t.ru, lat: t.lat, lon: t.lon, kind: t.kind, raion: t.raion } : null;
}

/** The main town of its district (Chișinău for Durlești), for naming several places at once; null when there is none. */
export function hubOf(town) {
  const x = TOWNS.find((o) => o.raion === town?.raion && isSeat(o));
  return x ? { ro: x.ro, ru: x.ru, lat: x.lat, lon: x.lon, raion: x.raion } : null;
}

/** A town's name in the reader's language. */
export const townName = (t, lang = "ro") => (lang === "ru" || lang === "uk" ? t.ru || t.ro : t.ro);

/** The cities and towns, for the names on the map: the cities and each district's main town first. */
export const mapTowns = () => TOWNS.filter((x) => SIZE[x.kind] >= SIZE.t)
  .map((x) => ({ ro: x.ro, ru: x.ru, lat: x.lat, lon: x.lon, raion: x.raion, big: x.people >= 90000 && x.raion !== "bender" && x.raion !== "transnistria", rank: x.kind === "c" ? 0 : isSeat(x) ? 1 : 2, people: x.people }))
  .sort((a, b) => a.rank - b.rank || b.people - a.people);

// how far a place reaches from its middle, in km
const reach = (x) => (x.people >= 400000 ? 7 : x.people >= 90000 ? 4 : SIZE[x.kind] === 3 ? 3 : SIZE[x.kind] === 2 ? 2 : 1.3);

/** The town or village a point is in, for a place marked on the map with no town in its address; null when none is near. */
export function townAt(lat, lon) {
  let best = null;
  for (const x of TOWNS) {
    if (x.kind === "s") continue;
    const d = km(x, { lat, lon }) / reach(x);
    if (!best || d < best.d) best = { d, x };
  }
  return best && best.d <= 2 ? { ro: best.x.ro, ru: best.x.ru, lat: best.x.lat, lon: best.x.lon, kind: best.x.kind, raion: best.x.raion } : null;
}

/** Whether a point can be in a town: a street looked up in one village sometimes comes back from another. */
export const inTown = (t, lat, lon) => km(t, { lat, lon }) <= 2 * reach(TOWNS.find((x) => x.ro === t.ro && x.lat === t.lat) || t) + 1;

/** How big a circle holds a town, in metres: what "somewhere in Ungheni" looks like on the map. */
export const townRadius = (t) => Math.round(reach(TOWNS.find((x) => x.ro === t.ro && x.lat === t.lat) || t) * 750);

/** An address with a street or a house number in it, not just the town's name. */
export const hasStreet = (address) => String(address || "").split(/[,;\n]+/).some((p) => /\d/.test(p.replace(/\bmd-?\s?\d{4}\b/i, "")) || STREET.test(fold(p)) || BEFORE_STREET.test(fold(p) + " "));
