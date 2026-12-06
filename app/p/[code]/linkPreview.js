// app/p/[code]/linkPreview.js: what a chat app shows when an installer sends the offer link (WhatsApp, Telegram, Viber,
// Messenger, iMessage, e-mail): the title, one line under it, and the picture (opengraph-image.jsx). Added 2026-12-06 after
// the link showed the app's own description, "Free software for solar installers", under every offer.
//
// A preview is copied into the chat app's servers, so it carries only what the installer would say out loud: their own
// name, the size of the system, the battery, the estimated production and how long the offer is valid. Never the client's
// name, address or consumption, and never the offer's title (an automatic title is the client's name and the size,
// lib/quoteTitle.js) or its price. Every figure is read from the offer as it was frozen (lib/proposalPublic.js); nothing
// here works one out. Plain data only, in the client's language: Romanian, Russian or English.
import { normLang } from "../../../lib/i18n.js";
import { numFor } from "../../../lib/money.js";
import { fmtDate } from "../../../lib/tz.js";

const T = {
  kicker: { ro: "Ofertă solară", en: "Solar offer", ru: "Предложение по солнечной станции" },
  system: { ro: "Sistem solar de {kw} kWp", en: "{kw} kWp solar system", ru: "Солнечная станция {kw} кВт" },
  from: { ro: "Oferta de la {co}", en: "An offer from {co}", ru: "Предложение от {co}" },
  title: { ro: "{sys}, oferta de la {co}", en: "{sys}, an offer from {co}", ru: "{sys}, предложение от {co}" },
  title_anon: { ro: "{sys}, ofertă solară", en: "{sys}, solar offer", ru: "{sys}, предложение" },
  desc: {
    ro: "Producția estimată, echipamentele, prețul și pașii lucrării, pregătite pentru dumneavoastră. Deschideți oferta pentru toate detaliile.",
    en: "The estimated production, the equipment, the price and the steps of the work, prepared for you. Open the offer for every detail.",
    ru: "Расчётная выработка, оборудование, цена и этапы работ, подготовленные для вас. Откройте предложение, чтобы увидеть все детали.",
  },
  desc_batt: {
    ro: "Cu baterie de {b} kWh. ", en: "With a {b} kWh battery. ", ru: "С батареей {b} кВт·ч. ",
  },
  prod: { ro: "Producție estimată", en: "Estimated production", ru: "Расчётная выработка" },
  prod_v: { ro: "{n} kWh pe an", en: "{n} kWh a year", ru: "{n} кВт·ч в год" },
  batt: { ro: "Baterie", en: "Battery", ru: "Батарея" },
  batt_v: { ro: "{b} kWh", en: "{b} kWh", ru: "{b} кВт·ч" },
  kind: { ro: "Tip", en: "Type", ru: "Тип" },
  ongrid: { ro: "Racordat la rețea", en: "Grid-connected", ru: "Сетевая" },
  valid: { ro: "Valabilă până la", en: "Valid until", ru: "Действует до" },
  signed: { ro: "Acceptată", en: "Accepted", ru: "Принято" },
  signed_v: { ro: "Oferta este semnată", en: "The offer is signed", ru: "Предложение подписано" },
  made: { ro: "Pregătită cu VoltMira Studio", en: "Prepared with VoltMira Studio", ru: "Подготовлено в VoltMira Studio" },
  gone: { ro: "Oferta nu mai este disponibilă", en: "This offer is no longer available", ru: "Предложение больше недоступно" },
  alt: { ro: "Oferta solară: {sys}", en: "Solar offer: {sys}", ru: "Предложение: {sys}" },
};

const LOC = { ro: "ro-RO", en: "en-GB", ru: "ru-RU" };
const fill = (s, v = {}) => s.replace(/\{(\w+)\}/g, (_, k) => (v[k] ?? ""));
/** One line of the preview in a language; English when a line has no translation. */
export const lp = (key, lang, v) => fill((T[key] && (T[key][lang] || T[key].en)) || key, v);
/** The keys, for the tests. */
export const LP_KEYS = Object.keys(T);
export const LP_TABLE = T;

/** The installer's name as the client knows it: the short name when one is set. Trimmed, so a long legal name still fits. */
const coName = (c) => {
  const s = String(c?.shortName || c?.name || "").replace(/\s+/g, " ").trim();
  return s.length > 48 ? s.slice(0, 47).trim() + "…" : s;
};

/**
 * The facts of a preview, from the offer's payload (lib/proposalPublic.js). null when there is no offer to describe.
 * @returns {{ lang: "ro"|"en"|"ru", co: string, sys: string, facts: {label: string, value: string}[] } | null}
 */
export function previewFacts(data, now = Date.now()) {
  if (!data || data.missing || !data.quote || !data.inputs) return null;
  const lang = normLang(data.company?.lang);
  const nf = numFor(lang);
  const kw = Number(data.inputs.kw) || 0;
  const battKwh = data.inputs.batt ? Number(data.inputs.battKwh) || 0 : 0;
  const prod = Math.round(Number(data.quote.prod0) || 0);
  const sys = kw > 0 ? lp("system", lang, { kw: nf(kw, kw % 1 ? 1 : 0) }) : lp("kicker", lang);
  const facts = [];
  if (prod > 0) facts.push({ label: lp("prod", lang), value: lp("prod_v", lang, { n: prod.toLocaleString(LOC[lang]) }) });
  facts.push(battKwh > 0
    ? { label: lp("batt", lang), value: lp("batt_v", lang, { b: nf(battKwh, battKwh % 1 ? 1 : 0) }) }
    : { label: lp("kind", lang), value: lp("ongrid", lang) });
  if (data.accepted) facts.push({ label: lp("signed", lang), value: lp("signed_v", lang) });
  else if (!data.expired && data.sentAt) {
    const days = Number(data.quote.assumptions?.quoteValidityDays) || 30;
    const until = new Date(data.sentAt).getTime() + days * 864e5;
    if (until > now) facts.push({ label: lp("valid", lang), value: fmtDate(until, LOC[lang], { day: "numeric", month: "long", year: "numeric" }) });
  }
  return { lang, co: coName(data.company), sys, battKwh, facts };
}

/** The title and the line under it, for the page's metadata. Generic (never the client's name) when the offer cannot be read. */
export function previewText(data) {
  const f = previewFacts(data);
  if (!f) {
    // an offer that cannot be read has no language of its own: Romanian, the site's first language
    const lang = data?.company?.lang ? normLang(data.company.lang) : "ro";
    return { lang, title: lp("kicker", lang), description: lp("desc", lang), alt: lp("kicker", lang) };
  }
  const nf = numFor(f.lang);
  const title = f.co ? lp("title", f.lang, { sys: f.sys, co: f.co }) : lp("title_anon", f.lang, { sys: f.sys });
  const description = (f.battKwh > 0 ? lp("desc_batt", f.lang, { b: nf(f.battKwh, f.battKwh % 1 ? 1 : 0) }) : "") + lp("desc", f.lang);
  return { lang: f.lang, title, description, alt: lp("alt", f.lang, { sys: f.sys }) };
}
