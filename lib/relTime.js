// lib/relTime.js — "2 hours ago" / "yesterday" / "3 days ago" in the reader's
// language, via Intl.RelativeTimeFormat, so every screen phrases elapsed time
// the same way instead of each one inventing its own "3d" / "acum 3z".

import { mdDayKey } from "./tz.js";

export const LOCALE = { en: "en-GB", ro: "ro-RO", ru: "ru-RU", uk: "uk-UA" };

const UNITS = [["day", 864e5], ["hour", 36e5], ["minute", 6e4]];
const JUST_NOW = { en: "now", ro: "acum", ru: "сейчас", uk: "щойно" };

/** How long ago, as short as the right edge of a row wants it: "118d", "3h" in English; "118 zile", "3 ore"; "118 дн.". */
export function shortAgo(iso, lang = "en", now = Date.now()) {
  const ms = Math.max(0, now - Date.parse(iso));
  const [unit, size] = UNITS.find(([, s]) => ms >= s) || [];
  if (!unit) return JUST_NOW[lang] || JUST_NOW.en;
  return new Intl.NumberFormat(LOCALE[lang] || LOCALE.en, { style: "unit", unit, unitDisplay: lang === "en" ? "narrow" : "short" })
    .format(Math.floor(ms / size)).replace(/ /g, "\u00a0");
}

// Days are counted on the calendar: what was read on Saturday evening was not read "yesterday" on Monday morning.
const dayNo = (v) => Date.parse(mdDayKey(v) + "T00:00:00Z") / 864e5;

export function relTime(iso, locale, now = Date.now()) {
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  const s = (new Date(iso).getTime() - now) / 1000;
  const a = Math.abs(s);
  if (a < 60) return rtf.format(0, "second");
  if (a < 3600) return rtf.format(Math.round(s / 60), "minute");
  if (a < 86400) return rtf.format(Math.round(s / 3600), "hour");
  if (a < 30 * 86400) return rtf.format(dayNo(iso) - dayNo(now), "day");
  if (a < 365 * 86400) return rtf.format(Math.round(s / (30 * 86400)), "month");
  return rtf.format(Math.round(s / (365 * 86400)), "year");
}
