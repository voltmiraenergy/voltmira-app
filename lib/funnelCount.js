// lib/funnelCount.js: anonymous totals of how far people get with the offer check (docs/verify/funnel-counts.md).
//
// What is counted: how many offers were read (and how many readings failed), how many checks were completed, how many reports were
// downloaded and how many analyses were saved, as one number per day (UTC), per counter and per page language. Nothing else: no IP
// address, no device, no offer, no fingerprint, no account, no time of day. A total cannot be traced back to anyone.
//
// Locked three times. A count is sent only when all three hold:
//   1. FUNNEL_COUNT=on;
//   2. the privacy page says so: PRIVACY_COVERS_COUNTS below, which lib/funnelCount.test.js keeps equal to the page itself, so it
//      can only become true in the same change that adds the counsel-approved paragraph to app/(legal)/privacy/page.jsx;
//   3. Upstash is configured. The counts never go to any database.
// The routes send a count after the answer has gone (next/server after()), with a short timeout. A count that fails is dropped,
// never retried, and never changes what the person sees.

export const COUNTERS = Object.freeze(["read_ok", "read_fail", "check_done", "report_done", "saved"]);
export const COUNT_LANGS = Object.freeze(["ro", "ru", "en"]);
/** how long a day's totals are kept in Upstash */
export const COUNT_DAYS = 400;
export const COUNT_PREFIX = "vm:count:v1";

/**
 * True only once the privacy page carries the paragraph about these totals. lib/funnelCount.test.js fails while this and the page
 * disagree, in either direction.
 */
export const PRIVACY_COVERS_COUNTS = false;

/** the page language a count is filed under; anything else (or nothing) is "any" */
export const countLang = (lang) => (COUNT_LANGS.includes(lang) ? lang : "any");

/** the UTC day a count belongs to */
export const countDay = (now = Date.now()) => new Date(now).toISOString().slice(0, 10);

/** Is counting on? All three locks. */
export function countingOn(env = process.env, { privacy = PRIVACY_COVERS_COUNTS } = {}) {
  return env.FUNNEL_COUNT === "on" && privacy === true && !!env.UPSTASH_REDIS_REST_URL && !!env.UPSTASH_REDIS_REST_TOKEN;
}

/** vm:count:v1:<YYYY-MM-DD>:<counter>:<lang>. Only known counters and real days make a key. */
export function countKey(step, lang, day) {
  if (!COUNTERS.includes(step)) throw new Error("unknown counter");
  if (typeof day !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error("bad day");
  return `${COUNT_PREFIX}:${day}:${step}:${countLang(lang)}`;
}

/** every key a day can have: each counter in each language, and "any" (scripts/funnel-counts.mjs reads them, nothing else) */
export function dayKeys(day) {
  const out = [];
  for (const step of COUNTERS) for (const lang of [...COUNT_LANGS, "any"]) out.push({ key: countKey(step, lang, day), step, lang });
  return out;
}

/** the days from one UTC day to another, both included */
export function daysBetween(from, to) {
  const out = [];
  for (let t = Date.parse(from + "T00:00:00Z"), end = Date.parse(to + "T00:00:00Z"); t <= end; t += 86_400_000) out.push(countDay(t));
  return out;
}

/** the Monday (UTC) of the week a day is in */
export const weekOf = (day) => {
  const t = Date.parse(day + "T00:00:00Z");
  return countDay(t - ((new Date(t).getUTCDay() + 6) % 7) * 86_400_000);
};

/**
 * Daily totals added up by week: [{ week, total: { step: n }, byLang: { step: { lang: n } } }], oldest first.
 * @param {{ day:string, step:string, lang:string, n:number }[]} rows
 */
export function weeklyTotals(rows) {
  const weeks = new Map();
  for (const r of rows) {
    const n = Number(r.n);
    if (!COUNTERS.includes(r.step) || !Number.isFinite(n) || n <= 0) continue;
    const w = weekOf(r.day);
    if (!weeks.has(w)) weeks.set(w, { week: w, total: Object.fromEntries(COUNTERS.map((s) => [s, 0])), byLang: Object.fromEntries(COUNTERS.map((s) => [s, {}])) });
    const e = weeks.get(w);
    e.total[r.step] += n;
    e.byLang[r.step][r.lang] = (e.byLang[r.step][r.lang] || 0) + n;
  }
  return [...weeks.values()].sort((a, b) => a.week.localeCompare(b.week));
}

/**
 * Add one to today's total for a step. Resolves true when Upstash took it, false otherwise; never rejects.
 * The key is made with its expiry first (SET ... EX ... NX), then incremented (INCR keeps the expiry): the same two calls as
 * lib/ratelimit.js. Nothing but the key goes to Upstash.
 */
export async function countStep(step, lang, { env = process.env, fetchImpl = fetch, now = Date.now(), privacy = PRIVACY_COVERS_COUNTS, timeoutMs = 1500 } = {}) {
  try {
    if (!countingOn(env, { privacy })) return false;
    const key = encodeURIComponent(countKey(step, lang, countDay(now)));
    const base = String(env.UPSTASH_REDIS_REST_URL).replace(/\/+$/, "");
    const init = { headers: { Authorization: `Bearer ${env.UPSTASH_REDIS_REST_TOKEN}` }, cache: "no-store", signal: AbortSignal.timeout(timeoutMs) };
    const made = await fetchImpl(`${base}/set/${key}/0/EX/${COUNT_DAYS * 86_400}/NX`, init);
    if (!made || !made.ok) return false;
    const res = await fetchImpl(`${base}/incr/${key}`, init);
    if (!res || !res.ok) return false;
    const out = await res.json();
    return Number.isFinite(Number(out && out.result));
  } catch {
    return false;
  }
}
