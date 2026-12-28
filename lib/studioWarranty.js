// lib/studioWarranty.js — how long a Workshop job's warranties run, from its handover and its own equipment.
//
// The page and the client's performance report said "until 2028", "2036" and "2051" for every job (2026-12-28).
import { emptyText } from "./emptyValue.js";

const L = {
  work: { ro: "Manoperă", en: "Workmanship", ru: "Работы", uk: "Роботи" },
  inverter: { ro: "Invertor", en: "Inverter", ru: "Инвертор", uk: "Інвертор" },
  panel: { ro: "Panouri (produs)", en: "Panels (product)", ru: "Панели (продукт)", uk: "Панелі (продукт)" },
};
const LOC = { ro: "ro-RO", en: "en-GB", ru: "ru-RU", uk: "uk-UA" };
const years = (n, lang) => {
  if (lang === "en") return n === 1 ? "1 year" : `${n} years`;
  if (lang === "ro") return n === 1 ? "1 an" : n >= 20 ? `${n} de ani` : `${n} ani`;
  const f = new Intl.PluralRules(lang).select(n);
  return `${n} ${lang === "ru" ? (f === "one" ? "год" : f === "few" ? "года" : "лет") : (f === "one" ? "рік" : f === "few" ? "роки" : "років")}`;
};

/** @returns {{ k: string, label: string, text: string }[]} with a date once the handover is signed, else in years from it */
export function warrantyEnds({ from, work, inverter, panel }, lang = "ro") {
  const start = from ? new Date(String(from).slice(0, 10) + "T12:00:00") : null;
  const say = (n) => {
    if (!(Number(n) > 0)) return emptyText(lang);
    if (!start || Number.isNaN(start.getTime())) return { ro: `${years(n, "ro")} de la predare`, en: `${years(n, "en")} from handover`, ru: `${years(n, "ru")} с передачи`, uk: `${years(n, "uk")} від передачі` }[lang] || "";
    const end = new Date(start); end.setFullYear(end.getFullYear() + Number(n));
    return `${{ ro: "până la", en: "until", ru: "до", uk: "до" }[lang]} ${end.toLocaleDateString(LOC[lang] || LOC.ro)}`;
  };
  return [["work", work], ["inverter", inverter], ["panel", panel]].map(([k, n]) => ({ k, label: L[k][lang] || L[k].en, text: say(n) }));
}
