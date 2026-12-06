// lib/emptyValue.js: what the installer app shows where a value is missing. A word in the reader's language, never a
// dash (the brand avoids em dashes in visible text; lib/brandRules.test.js forbids a rendered "—").
//   emptyText: a figure or field that is not known yet ("RIR: lipsă", "Nr. contract: lipsă")
//   emptyName: a person, client or project with no name yet
export const EMPTY_TEXT = Object.freeze({ ro: "lipsă", en: "none", ru: "нет", uk: "немає" });
export const EMPTY_NAME = Object.freeze({ ro: "Fără nume", en: "No name", ru: "Без имени", uk: "Без імені" });

export const emptyText = (lang) => EMPTY_TEXT[lang] || EMPTY_TEXT.ro;
export const emptyName = (lang) => EMPTY_NAME[lang] || EMPTY_NAME.ro;
