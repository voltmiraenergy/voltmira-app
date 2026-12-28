// lib/paybackText.js: how soon an offer pays for itself, as Studio writes it: "9,3 ani", "9,3 года", "25+ ani" when that is later than the
// years the offer counts, "imediat" when there is nothing to pay back. The dashboard, its map and Activity all read it here.
import { t } from "./i18n.js";
import { dec } from "./decimals.js";

/** @param {number|null} years  null: not within the horizon  @param {number} horizon  @param {string} lang */
export function paybackText(years, horizon, lang) {
  if (years === 0) return t("pp_immediate", lang);
  if (years == null || years >= horizon) return `${horizon}+\u00a0${t("yrs", lang)}`;
  // Russian counts a number with a decimal as a part of one year: "9,3 года"
  return `${dec(years, 1, lang)}\u00a0${lang === "ru" ? "года" : t("yrs", lang)}`;
}
