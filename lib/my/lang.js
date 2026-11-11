// lib/my/lang.js: the language of a My VoltMira page. Romanian is the primary language; English and Russian are offered.
// Ukrainian visitors (the legacy page is still served) get English here: the personal workspace is not offered in Ukrainian.
export const MY_LANGS = ["ro", "en", "ru"];
export const LANG_COOKIE = "voltmira_lang";   // the choice the site already remembers (login page, 404 page)
export const LANG_NAME = { ro: "Română", en: "English", ru: "Русский" };

const known = (v) => (MY_LANGS.includes(v) ? v : v === "uk" ? "en" : null);

/** The person's saved choice, then ?lang=, then the shared cookie, then the browser's languages, then Romanian. */
export function pickMyLang({ profile = null, param = null, cookie = null, acceptLanguage = "" } = {}) {
  for (const v of [param, profile, cookie]) { const k = known(v); if (k) return k; }
  for (const part of String(acceptLanguage || "").toLowerCase().split(",")) {
    const k = known(part.trim().slice(0, 2));
    if (k) return k;
  }
  return "ro";
}
