// lib/my/validate.js: everything a person types or a browser sends to My VoltMira is cleaned and checked here, on the server, before it reaches
// the database. The database checks the same shapes again (supabase/consumer/001_my_voltmira.sql): this gives the person a precise message,
// and the database is the last word. Nothing here trusts an owner, an id of someone else, or a number that is not a number.

import { PASSWORD_MIN, PASSWORD_MAX_BYTES, passwordLength, passwordBytes } from "./passwordStrength.js";

// ASCII control characters and the unicode line/paragraph separators have no place in a name, an address or an e-mail
const CONTROL = /[\u0000-\u001f\u007f\u2028\u2029]/g;
const HAS_CONTROL = /[\u0000-\u001f\u007f\u2028\u2029]/;

/** Free text: control characters out, runs of white space folded to one space, trimmed. Not HTML-escaped: React and textContent do that on output. */
export function cleanText(raw, max) {
  if (typeof raw !== "string") return null;
  const s = raw.replace(CONTROL, " ").replace(/\s+/g, " ").trim();
  return s.length <= max ? s : null;
}

/** A number from a form: 4200, "4200", "4 200,5". Anything else is null. */
export function toNumber(v) {
  if (typeof v === "number") return Number.isFinite(v) ? v : null;
  if (typeof v !== "string") return null;
  let s = v.replace(/[\s  ]/g, "");
  if (!s) return null;
  // a lone comma followed by exactly three digits is a thousands separator (4,200); any other lone comma is a decimal one (4,5 and 4200,5)
  if (/^-?\d{1,3},\d{3}$/.test(s)) s = s.replace(",", "");
  else if (/^-?\d+,\d+$/.test(s)) s = s.replace(",", ".");
  else if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, "");
  if (!/^-?\d+(\.\d+)?$/.test(s)) return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

const EMAIL = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[a-z0-9-]{2,}$/i;
/** A sign-in address: lower case, trimmed, one address, at most 254 characters; otherwise null. */
export function cleanEmail(raw) {
  if (typeof raw !== "string") return null;
  const s = raw.trim().toLowerCase();
  if (!s || s.length > 254 || HAS_CONTROL.test(s)) return null;
  return EMAIL.test(s) ? s : null;
}

/** The code from the e-mail: digits only (spaces and dashes the person typed are ignored), 6 to 10 of them. */
export function cleanCode(raw) {
  if (typeof raw !== "string" && typeof raw !== "number") return null;
  const s = String(raw).replace(/[\s-]/g, "");
  return /^\d{6,10}$/.test(s) ? s : null;
}

/**
 * A password (2026-12-24, sign-in with e-mail and password): taken exactly as typed, never trimmed or changed, 8 characters at least (the
 * form says so; the homeowners' Supabase project is set to the same minimum) and 72 bytes at most, the most Supabase Auth's hashing reads.
 * No other rule: the strength bar on the form is advice. Anything else is null.
 */
export function cleanPassword(raw) {
  if (typeof raw !== "string") return null;
  if (passwordLength(raw) < PASSWORD_MIN || passwordBytes(raw) > PASSWORD_MAX_BYTES) return null;
  return raw;
}
export { PASSWORD_MIN };

export const CATEGORIES = ["residential", "business", "farm", "commercial"];
export const CONSUMPTION_SOURCES = ["user_entered", "from_bills", "from_analysis"];
export const OPERATORS = ["premier", "rednord", "other"];
export const DAYTIME = ["away", "mixed", "home"];

const inRange = (n, lo, hi) => n != null && n >= lo && n <= hi;

/**
 * A property as the form sends it, made into the row the database takes.
 * Input keys (all optional but name and category): name, category, location, annualKwh, consumptionSource, roofAngle, roofAspect, operator,
 * daytimeUse, solarKwp, inverterKw, batteryKwh, evCharger, heatPump. Unknown keys are ignored.
 * @returns {{ ok: true, row: object } | { ok: false, errors: Record<string, string> }}
 */
export function cleanProperty(input) {
  const i = input && typeof input === "object" && !Array.isArray(input) ? input : {};
  const errors = {};
  const empty = (v) => v === undefined || v === null || (typeof v === "string" && v.trim() === "");

  const name = cleanText(i.name, 80);
  if (empty(i.name)) errors.name = "required";
  else if (!name) errors.name = typeof i.name === "string" && i.name.trim().length > 80 ? "too_long" : "invalid";

  const category = CATEGORIES.includes(i.category) ? i.category : null;
  if (!category) errors.category = empty(i.category) ? "required" : "invalid";

  let location = null;
  if (!empty(i.location)) { location = cleanText(i.location, 200); if (!location) errors.location = "too_long"; }

  let annual = null, source = null;
  if (!empty(i.annualKwh)) {
    const n = toNumber(i.annualKwh);
    if (!inRange(n, 1, 50_000_000)) errors.annualKwh = n == null ? "invalid" : "out_of_range";
    else {
      annual = Math.round(n * 10) / 10;
      source = CONSUMPTION_SOURCES.includes(i.consumptionSource) ? i.consumptionSource : "user_entered";
    }
  }

  const characteristics = {};
  const num = (key, lo, hi, into, as = key) => {
    if (empty(i[key])) return;
    const n = toNumber(i[key]);
    if (!inRange(n, lo, hi)) errors[key] = n == null ? "invalid" : "out_of_range";
    else into[as] = Math.round(n * 100) / 100;
  };
  num("roofAngle", 0, 90, characteristics);
  num("roofAspect", -180, 180, characteristics);
  if (!empty(i.operator)) { if (OPERATORS.includes(i.operator)) characteristics.operator = i.operator; else errors.operator = "invalid"; }
  if (!empty(i.daytimeUse)) { if (DAYTIME.includes(i.daytimeUse)) characteristics.daytimeUse = i.daytimeUse; else errors.daytimeUse = "invalid"; }

  const equipment = {};
  num("solarKwp", 0, 10_000, equipment);
  num("inverterKw", 0, 10_000, equipment);
  num("batteryKwh", 0, 10_000, equipment);
  for (const k of ["evCharger", "heatPump"]) if (i[k] === true || i[k] === "true" || i[k] === "on") equipment[k] = true;

  if (Object.keys(errors).length) return { ok: false, errors };
  return { ok: true, row: { name, category, location_text: location, annual_kwh: annual, consumption_source: source, characteristics, equipment } };
}

/** A title the person gives an analysis: 1 to 120 characters, or null to clear it. */
export function cleanTitle(raw) {
  if (raw === null || raw === "") return { ok: true, value: null };
  const s = cleanText(raw, 120);
  return s ? { ok: true, value: s } : { ok: false };
}

/** ?page=N for a list: a page number from 1 to 1000 and the size of a page. */
export function cleanPage(raw, size = 12) {
  const n = toNumber(String(raw ?? ""));
  const page = n != null && Number.isInteger(n) && n >= 1 && n <= 1000 ? n : 1;
  return { page, size, from: (page - 1) * size, to: page * size - 1 };
}
