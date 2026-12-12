// lib/docSet.js: the documents of one check, kept in the browser until the person sends them. Each gets an id ("D1", "D2", ...), the SHA-256 of
// its bytes (the same file added twice is refused, naming the first), its pages, and a role the person can change:
//   offer      the installer's proposal, or a part of it (an annex, the same offer as a spreadsheet)
//   datasheet  a datasheet of a panel, an inverter or a battery
//   bill       an electricity bill (not read on /verify yet: the yearly use is typed in the last step)
//   other      kept out of the reading
// The role is first guessed from the words on the pages; a guess is only a starting point and is shown as such. Pure, except sha256Hex,
// which uses the Web Crypto of the browser (and of Node).
import { MAX_DOCS, DOC_ROLES } from "./offerModel.js";

/** The hex SHA-256 of a file's bytes. */
export async function sha256Hex(buffer) {
  const h = await globalThis.crypto.subtle.digest("SHA-256", buffer);
  return [...new Uint8Array(h)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const word = (w) => new RegExp(`(?<![\\p{L}\\p{N}])${w}(?![\\p{L}\\p{N}])`, "iu");
/** Words that mark each kind of document (Romanian, Russian, English). */
const MARKS = {
  datasheet: ["voc", "isc", "vmp", "imp", "noct", "stc", "mppt", "datasheet", "data sheet", "fi[sș][aă] tehnic[aă]", "technical data", "date tehnice",
    "технические характеристики", "temperature coefficient", "coeficient(ul)? de temperatur[aă]", "температурный коэффициент", "open[- ]circuit voltage", "tensiune(a)? (de )?mers [iî]n gol",
    "mpp trackers?", "start[- ]?up voltage", "max(\\.|imum)? (dc |pv )?input (voltage|current|power)", "rated (ac )?output", "tensiune(a)? maxim[aă] (de )?intrare", "входное напряжение", "трекер(ов|ы)? mppt"],
  bill: ["factur[aăi]", "сч[её]т(-фактура)?", "loc(ul)? de consum", "cod(ul)? client", "perioada de facturare", "расч[её]тный период", "лицевой сч[её]т", "index(ul)? contor", "показания сч[её]тчика", "de plat[aă]"],
  offer: ["ofert[aăe]", "предложени[ея]", "deviz", "total cu tva", "итого", "pre[țţt] unitar", "valoare", "цена", "сумма", "termen de execu[țţt]ie", "срок выполнения"],
};
const PATTERNS = Object.fromEntries(Object.entries(MARKS).map(([k, ws]) => [k, ws.map(word)]));
/** How many different marks of each kind a text holds. */
export function markCounts(text) {
  const s = String(text || "");
  return Object.fromEntries(Object.entries(PATTERNS).map(([k, ps]) => [k, ps.filter((p) => p.test(s)).length]));
}

/**
 * The likely role of a document, from the text of its pages (or, for an image, its name) and the roles already taken.
 * @param {{ pages?: {text?:string}[], name?: string, taken?: string[] }} a
 */
export function guessRole({ pages = [], name = "", taken = [] }) {
  const text = pages.map((p) => p.text || "").join("\n");
  const c = markCounts(text + "\n" + String(name).replace(/[_.-]+/g, " "));
  if (c.datasheet >= 3 && c.datasheet > c.offer) return "datasheet";
  if (c.bill >= 2 && c.bill > c.offer) return "bill";
  if (c.offer >= 1) return "offer";
  if (c.datasheet >= 1 && taken.includes("offer")) return "datasheet";
  return taken.includes("offer") ? "other" : "offer";
}

/** The pages of an offer that print technical data (a datasheet bound into the offer): they are read for the equipment's values too. */
export function specPages(pages) {
  return (pages || []).filter((p) => p && typeof p.text === "string" && markCounts(p.text).datasheet >= 3).map((p) => p.n);
}

/** The first id not in use: "D1", "D2", ... */
export function nextId(list) {
  for (let i = 1; i <= 9; i++) if (!list.some((d) => d.id === "D" + i)) return "D" + i;
  return null;
}

/**
 * Add a document to the check.
 * @param {object[]} list  the documents so far ({ id, name, sha256, ... })
 * @param {{ name: string, sha256: string|null }} doc
 * @returns {{ ok: true, id: string } | { ok: false, code: "too_many_docs" } | { ok: false, code: "duplicate", of: string }}
 */
export function admit(list, doc) {
  if (list.length >= MAX_DOCS) return { ok: false, code: "too_many_docs" };
  const same = doc.sha256 ? list.find((d) => d.sha256 === doc.sha256) : null;
  if (same) return { ok: false, code: "duplicate", of: same.name };
  return { ok: true, id: nextId(list) };
}

/** The documents that are sent to a reader, in the order they are read: the offers first (the first is the main one), then the datasheets. */
export function readingOrder(list) {
  const by = (role) => list.filter((d) => d.role === role);
  return [...by("offer"), ...by("datasheet")];
}

export { MAX_DOCS, DOC_ROLES };
