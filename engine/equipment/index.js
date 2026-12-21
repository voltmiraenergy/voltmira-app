/**
 * engine/equipment: VoltMira's equipment register. One place for the electrical data of panels, inverters and batteries, read from
 * their makers' own documents (sources.js), used by the homeowner's check (/verify) and by the installer's design check alike.
 *
 * MATCHING NEVER GUESSES. A line of an offer or of a bill of materials matches an entry only when its text contains the entry's exact
 * model identifier (or an alias the same datasheet prints), compared with case, spaces and separators ignored ("SUN2000-10KTL-M1",
 * "sun2000 10ktl m1"). A name that is only close (the family is ours, or the model is written without the maker's regional suffix)
 * gives at most three CANDIDATES, which a person confirms ("Is this the panel in your offer?"); nothing is ever picked for them, and
 * a model that is not in the register is never replaced by one that is.
 *
 * Pure; no I/O. Data in modules.js, inverters.js, batteries.js; sources in sources.js.
 */
import { MODULES } from "./modules.js";
import { INVERTERS } from "./inverters.js";
import { BATTERIES } from "./batteries.js";
import { SOURCES, SOURCE_ORDER, NOT_IN_REGISTER } from "./sources.js";

export { SOURCES, SOURCE_ORDER, NOT_IN_REGISTER, MODULES, INVERTERS, BATTERIES };

/** The version of the register's contents, recorded in every run manifest. Move it with any entry, value or matching rule. */
export const EQUIPMENT_VERSION = "2026-12-20.2";

export const EQUIPMENT = [...MODULES, ...INVERTERS, ...BATTERIES];
export const KINDS = ["module", "inverter", "battery"];
/** An offer line's category (lib/offerModel.js) or a bill-of-materials line's kind, as a register kind. */
export const KIND_OF = { panel: "module", module: "module", inverter: "inverter", battery: "battery" };

/** What each caveat means, in English (the page shows its own wording of each, by id). */
export const CAVEATS = {
  max_system_v_two_versions: "The datasheet prints the maximum system voltage as \"1000/1500VDC (IEC)\": the module is made in two versions. Until the offer or the module's label says which, neither limit is used.",
  max_dc_v_from_range: "The datasheet prints the PV input voltage as \"370 (125-500)\" V. 500 V is the top of that range; no separate maximum is printed.",
  current_hardware_version: "The same model name is also sold in a standard version with lower input currents; these are the High Current Version's. A current finding on these figures is never more than a question.",
  full_load_mppt_range: "Full power from 278 to 800 V; the inverter tracks from 80 V at less than full power (usable MPP range 80 to 800 V).",
  full_load_mppt_in_manual: "The datasheet prints the MPPT operating range and refers to the user manual for the range at full power; the operating range is used.",
  compatibility_ask_engineer: "The maker lists the inverters this battery works with and adds: \"Please contact a local engineer for compatibility information.\"",
};

/** An identifier with case, spaces and separators taken away: "SUN2000-10KTL-M1" and "sun2000 10ktl m1" are the same. */
export const normId = (s) => String(s ?? "").normalize("NFKD").toUpperCase().replace(/[^A-Z0-9]/g, "");

const INDEX = new Map();
for (const e of EQUIPMENT) for (const name of [e.id, ...(e.aliases || [])]) {
  const k = normId(name);
  if (INDEX.has(k) && INDEX.get(k) !== e) throw new Error(`equipment register: ${name} names two entries`);
  INDEX.set(k, e);
}

export const byId = (id) => (typeof id === "string" ? EQUIPMENT.find((e) => e.id === id) || null : null);
/** A parameter's value (null when the entry does not have it, or holds it only as options). */
export const value = (entry, key) => { const p = entry && entry.params && entry.params[key]; return p && typeof p === "object" ? p.value ?? null : p ?? null; };
export const unitOf = (entry, key) => { const p = entry && entry.params && entry.params[key]; return p && typeof p === "object" ? p.unit ?? null : null; };
export const sourceOf = (entry) => (entry && SOURCES[entry.source]) || null;
/** The label a person reads: maker and model. */
export const labelOf = (entry) => (entry ? (normId(entry.id).startsWith(normId(entry.maker)) ? entry.id : `${entry.maker} ${entry.id}`) : "");

const WINDOW = 5;
const tokens = (text) => String(text ?? "").split(/[\s,;|]+/).filter(Boolean);

/** Every entry of this kind whose exact identifier (or alias) is written in the text, as one to five consecutive words. */
export function exactIn(text, kind) {
  const tk = tokens(text), found = new Map();
  for (let i = 0; i < tk.length; i++) {
    let acc = "";
    for (let w = 0; w < WINDOW && i + w < tk.length; w++) {
      acc += normId(tk[i + w]);
      const e = acc && INDEX.get(acc);
      if (e && (!kind || e.kind === kind)) found.set(e.id, e);
    }
  }
  return [...found.values()];
}

/** Does an entry agree with the rating a line states (W for a module, kW for an inverter, usable kWh for a battery)? */
function agrees(e, rating) {
  if (!(rating > 0)) return true;
  if (e.kind === "module") return Math.abs(e.rating - rating) < 0.5;
  return Math.abs(e.rating - rating) < 0.05;
}

export const MAX_CANDIDATES = 3;

/**
 * Match one line against the register.
 * @param {{ kind: "module"|"inverter"|"battery", maker?: string, model?: string, text?: string, rating?: number|null }} line
 *   `text` is anything else the line says (a description); `rating` is what the line itself states, in W / kW / kWh by kind.
 * @returns {{ status: "exact"|"candidates"|"family"|"none", entry: object|null, candidates: object[], family: string|null, why: string|null }}
 *   exact       one entry's identifier is written in the line
 *   candidates  one to three entries are close (or the line names several exact models): a person must say which, if any
 *   family      the family is in the register but more than three models fit; the line's rating would narrow it
 *   none        nothing in the register fits (why: "other_maker", "rating_not_in_register" or "unknown")
 */
export function matchEquipment({ kind, maker = "", model = "", text = "", rating = null } = {}) {
  const none = (why, fam = null) => ({ status: "none", entry: null, candidates: [], family: fam, why });
  if (!KINDS.includes(kind)) return none("unknown");
  const all = `${maker || ""} ${model || ""} ${text || ""}`;
  const exact = exactIn(all, kind);
  if (exact.length === 1) return { status: "exact", entry: exact[0], candidates: [], family: exact[0].family, why: null };
  if (exact.length > 1) return { status: "candidates", entry: null, candidates: exact.slice(0, MAX_CANDIDATES), family: null, why: "several_named" };

  const flat = normId(all), mk = normId(maker);
  const ofKind = EQUIPMENT.filter((e) => e.kind === kind);
  const inFamily = ofKind.filter((e) => e.familyKeys.some((k) => flat.includes(k)));
  if (!inFamily.length) return none("unknown");
  // a maker written on the line that is not the entry's maker: another maker's model is never offered
  const sameMaker = mk ? inFamily.filter((e) => e.makerKeys.some((k) => mk.includes(k))) : inFamily;
  if (!sameMaker.length) return none("other_maker");
  const fam = sameMaker[0].family;
  const r = Number(rating) > 0 ? Number(rating) : null;
  let pool = sameMaker.filter((e) => agrees(e, r));
  if (!pool.length) return none("rating_not_in_register", fam);
  // the model written without its regional suffix ("SUN-6K-SG04LP3" for "SUN-6K-SG04LP3-EU"), or with a suffix the register does not
  // hold ("JKM435N-54HL4R-BDV"), narrows the family to it
  const stems = pool.filter((e) => flat.includes(normId(e.stem || e.id)));
  if (stems.length) pool = stems;
  if (pool.length > MAX_CANDIDATES) return { status: "family", entry: null, candidates: [], family: fam, why: r ? "several_fit" : "rating_needed" };
  return { status: "candidates", entry: null, candidates: pool, family: fam, why: "close" };
}

/**
 * The exact inverter models a battery's maker lists it as working with ("SUN2000-3/4/5KTL-M1" is three models), as normalised ids.
 * @returns {Set<string>|null} null when the entry has no list
 */
export function compatibleList(battery) {
  if (!battery || !Array.isArray(battery.compatible)) return null;
  const out = new Set();
  for (const printed of battery.compatible) {
    const m = /^([A-Z]+\d+-)([\d./]+)(K.*)$/i.exec(printed.trim());
    if (!m) { out.add(normId(printed)); continue; }
    for (const r of m[2].split("/")) out.add(normId(`${m[1]}${r}${m[3]}`));
  }
  return out;
}

/** Does the battery's maker list this inverter (an entry, or a model written as text)? true / false; null when there is no list. */
export function listedCompatible(battery, inverter) {
  const list = compatibleList(battery);
  if (!list) return null;
  const id = typeof inverter === "string" ? inverter : inverter && inverter.id;
  if (!id) return null;
  return list.has(normId(id));
}
