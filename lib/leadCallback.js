// lib/leadCallback.js — the call-back date on a lead (supabase/add-lead-callback.sql): the day the installer said
// they would ring the homeowner back. A plain "YYYY-MM-DD", read in Chisinau time like an offer's follow-up date
// (projects.next_follow_up), so "today" is today on the installer's wall clock. Pure: the caller passes today.

const DAY = 864e5;
const KEY = /^\d{4}-\d{2}-\d{2}$/;

/** "2026-12-22" + n days, as a day key. */
export function addDays(key, n) {
  return new Date(Date.parse(key + "T12:00:00Z") + n * DAY).toISOString().slice(0, 10);
}

/**
 * A call-back day as typed or sent: "YYYY-MM-DD" (a real calendar day, from a year ago to two years ahead), null
 * to clear it, or undefined when the value is not a day at all (the caller refuses it).
 * @param {unknown} v
 * @param {string} todayKey  today, "YYYY-MM-DD" in Chisinau
 */
export function cleanCallbackDay(v, todayKey) {
  if (v === null || v === undefined || v === "") return null;
  const s = String(v).trim().slice(0, 10);
  if (!KEY.test(s)) return undefined;
  const t = Date.parse(s + "T12:00:00Z");
  // "2026-02-31" parses to March: only a day that round-trips is a real day
  if (!Number.isFinite(t) || new Date(t).toISOString().slice(0, 10) !== s) return undefined;
  if (s < addDays(todayKey, -366) || s > addDays(todayKey, 731)) return undefined;
  return s;
}

/** The lead's call-back day, or null: tolerant of a timestamp, as a date column can come back. */
export function callbackOf(lead) {
  const v = lead?.callback_on;
  if (typeof v !== "string") return null;
  const s = v.slice(0, 10);
  return KEY.test(s) ? s : null;
}

/** "due" (today), "late" (an earlier day), "planned" (a later day) or null (none). */
export function callbackState(day, todayKey) {
  if (!day) return null;
  return day === todayKey ? "due" : day < todayKey ? "late" : "planned";
}
