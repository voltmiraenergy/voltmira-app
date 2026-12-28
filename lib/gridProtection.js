// lib/gridProtection.js: the usual interface-protection settings (SR EN 50549-1) and the way a technical value is written in
// each language. Read by the technical annex (components/TechnicalAnnex.jsx) and by the Atelier's own papers (studio-kit.jsx).
// Standardised grid-protection settings for the SLD / annex (SR EN 50549-1,
// aligned with ANRE Ord. 228/2018 and Moldelectrica connection rules).
// `fn` and the wordy parts of set/time are localised — render with protRows(lang).
export const PROTECTION = [
  { fn: { ro: "U< (subtensiune, treapta 1)", en: "U< (undervoltage, stage 1)", ru: "U< (пониж. напряжение, ступень 1)", uk: "U< (знижена напруга, ступінь 1)" }, set: "0,85 Un", time: "1,5 s" },
  { fn: { ro: "U< (subtensiune, treapta 2)", en: "U< (undervoltage, stage 2)", ru: "U< (пониж. напряжение, ступень 2)", uk: "U< (знижена напруга, ступінь 2)" }, set: "0,45 Un", time: "0,3 s" },
  { fn: { ro: "U> (supratensiune, treapta 1)", en: "U> (overvoltage, stage 1)", ru: "U> (повыш. напряжение, ступень 1)", uk: "U> (підвищена напруга, ступінь 1)" }, set: "1,10 Un", time: "1,5 s" },
  { fn: { ro: "U> (medie pe 10 min.)", en: "U> (10-min mean)", ru: "U> (среднее за 10 мин.)", uk: "U> (середнє за 10 хв)" }, set: "1,10 Un", time: "3,0 s" },
  { fn: { ro: "f< (subfrecvență)", en: "f< (underfrequency)", ru: "f< (пониж. частота)", uk: "f< (знижена частота)" }, set: "47,5 Hz", time: "0,2 s" },
  { fn: { ro: "f> (suprafrecvență)", en: "f> (overfrequency)", ru: "f> (повыш. частота)", uk: "f> (підвищена частота)" }, set: "51,5 Hz", time: "0,2 s" },
  { fn: { ro: "Anti-insularizare (LoM)", en: "Anti-islanding (LoM)", ru: "Защита от островного режима (LoM)", uk: "Захист від острівного режиму (LoM)" }, set: { ro: "salt de vector / RoCoF", en: "vector shift / RoCoF", ru: "векторный сдвиг / RoCoF", uk: "векторний зсув / RoCoF" }, time: "≤ 0,15 s" },
  { fn: { ro: "Reconectare după declanșare", en: "Reconnection after trip", ru: "Повторное включение после отключения", uk: "Повторне ввімкнення після вимкнення" }, set: "0,90–1,10 Un, 47,5–50,05 Hz", time: { ro: "temporizare 60 s", en: "60 s delay", ru: "задержка 60 с", uk: "затримка 60 с" } },
];
// A technical value the way the reader writes it: "47.5 Hz" in English, "47,5 Гц" in Russian. Written once, in Romanian.
const CYR_UNITS = { "MΩ": "МОм", "Ω": "Ом", Hz: "Гц", ms: "мс", s: "с", V: "В" };
export function techValue(s, lang) {
  if (lang === "en") return s.replace(/(\d),(\d)/g, "$1.$2");
  if (lang === "ru" || lang === "uk") return s.replace(/(\d) (MΩ|Ω|Hz|ms|s|V)(?![A-Za-z])/g, (_, d, u) => `${d} ${CYR_UNITS[u]}`);
  return s;
}

// Resolve PROTECTION for a language → [{fn, set, time}] of plain strings.
export function protRows(lang) {
  return PROTECTION.map((p) => ({
    fn: typeof p.fn === "string" ? p.fn : (p.fn[lang] || p.fn.en),
    set: techValue(typeof p.set === "string" ? p.set : (p.set[lang] || p.set.en), lang),
    time: techValue(typeof p.time === "string" ? p.time : (p.time[lang] || p.time.en), lang),
  }));
}

/** The same rows for a paper: a range is written with a word, not a dash. */
export const protectionRows = (lang) => protRows(lang).map((r) => ({ ...r, set: r.set.replace(/–/g, { ro: " la ", en: " to ", ru: " до ", uk: " до " }[lang] || " la ") }));
