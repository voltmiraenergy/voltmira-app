// lib/offerDemos.js: three INVENTED proposals, for showing how the checker looks (the demo on /verify). None is read from a file and none is a
// real offer or a real company: the names, the numbers and the equipment are made up. Each is built the way a real reading is built: a model's
// answer (the shape of OFFER_SCHEMA) is passed through the same checks as a real one (lib/offerReader.js checkOffer) against the invented
// text below, so the values, the quotes beside them and the flags are real. Each one is there to show something:
//
//   home      a home with a battery, in Romanian. One value is misread on purpose (as in the development preview), so the review has a flag
//   business  a workshop that works in daylight, in Romanian. A complete, consistent proposal: little for the check to question
//   gaps      a house, in Russian. The prices do not add up, the payment plan is over 100 %, the production is far above the sun data, and
//             the equipment, the warranty and the scope are not stated
//
// `check` is what the demo suggests for the last step (a public street, the supplier, the kind of property, the year's use); the person
// can change any of it. scripts/build-demos.mjs writes the result to app/_verify/demoData.json, which the page imports, and
// lib/offerDemos.test.js fails when that file and this one disagree.
import { checkOffer } from "./offerReader.js";
import { MOCK_TEXT, MOCK_RAW } from "./offerMock.js";

const none = { value: null, page: null, quote: "" };
const NOTHING_UNIT = { value: null, unit: "none", page: null, quote: "" };
const at = (value, quote, extra = {}) => ({ value, page: 1, quote, ...extra });
const scopeAt = (value, quote) => ({ value, page: quote ? 1 : null, quote: quote || "" });
const row = (category, description, maker, model, quantity, rating, unit, unitPrice, lineTotal, quote) =>
  ({ category, description, maker, model, quantity, rating_value: rating, rating_unit: unit, unit_price: unitPrice, line_total: lineTotal, warranty_years: null, page: 1, quote });

// ---------------------------------------------------------------- a workshop that works in daylight (Romanian)
const BUSINESS_TEXT = `OFERTA COMERCIALA Nr. 58/2026
Furnizor: Energo Proiect Exemplu SRL
Sistem fotovoltaic on-grid, 29,7 kWp, pentru atelier
Nr. | Denumire | UM | Cant. | Pret unitar (lei) | Valoare (lei)
1 | Panou fotovoltaic bifacial 550 W, Exemplu Solar ES-550B | buc | 54 | 1.380,00 | 74.520,00
2 | Invertor trifazat 30 kW, Exemplu Power EP-30T | buc | 1 | 52.000,00 | 52.000,00
3 | Structura de montaj pe acoperis, cabluri DC si AC, protectii | set | 1 | 41.500,00 | 41.500,00
4 | Monitorizare online si contor bidirectional | set | 1 | 7.800,00 | 7.800,00
5 | Montaj, punere in functiune si documentatie | set | 1 | 28.000,00 | 28.000,00
Total fara TVA: 203.820,00 lei
TVA 20%: 40.764,00 lei
Total cu TVA: 244.584,00 lei
Productie estimata: 36.200 kWh/an. Economie estimata: 118.000 lei/an. Recuperare investitie: 2,1 ani.
Garantie panouri: 15 ani produs, 30 ani performanta (87,4% la 30 ani). Garantie invertor 10 ani. Garantie lucrari 2 ani.
Plata: 40% avans, 50% la livrare, 10% dupa punerea in functiune. Termen de executie: 8 saptamani. Oferta valabila 30 zile.
Include: montaj structura, cabluri si protectii DC si AC, legare la pamant, monitorizare online, contor bidirectional, punere in functiune, dosar tehnic.
Nu include: aviz de racordare, autorizatii, mentenanta.
`;

const BUSINESS_RAW = {
  is_solar_offer: true, language: "ro",
  installer: at("Energo Proiect Exemplu SRL", "Furnizor: Energo Proiect Exemplu SRL"), site_locality: none, layout: { modules_per_string: none, strings: none, mppts_used: none, phases: none },
  currency: at("MDL", "Total cu TVA: 244.584,00 lei"),
  vat_included: at(true, "Total cu TVA: 244.584,00 lei"),
  vat_rate_pct: at(20, "TVA 20%: 40.764,00 lei"),
  topology: at("on_grid", "Sistem fotovoltaic on-grid, 29,7 kWp, pentru atelier"),
  mounting: at("roof", "3 | Structura de montaj pe acoperis, cabluri DC si AC, protectii | set | 1 | 41.500,00 | 41.500,00"),
  stated: {
    dc_power: at(29.7, "Sistem fotovoltaic on-grid, 29,7 kWp, pentru atelier", { unit: "kWp" }),
    ac_power: NOTHING_UNIT, battery_usable: NOTHING_UNIT, battery_nominal: NOTHING_UNIT, battery_power: NOTHING_UNIT,
    price_total: at(244584, "Total cu TVA: 244.584,00 lei"),
  },
  lines: [
    row("panel", "Panou fotovoltaic bifacial 550 W", "Exemplu Solar", "ES-550B", 54, 550, "Wp", 1380, 74520, "1 | Panou fotovoltaic bifacial 550 W, Exemplu Solar ES-550B | buc | 54 | 1.380,00 | 74.520,00"),
    row("inverter", "Invertor trifazat 30 kW", "Exemplu Power", "EP-30T", 1, 30, "kW", 52000, 52000, "2 | Invertor trifazat 30 kW, Exemplu Power EP-30T | buc | 1 | 52.000,00 | 52.000,00"),
    row("mounting", "Structura de montaj pe acoperis, cabluri DC si AC, protectii", null, null, 1, null, "none", 41500, 41500, "3 | Structura de montaj pe acoperis, cabluri DC si AC, protectii | set | 1 | 41.500,00 | 41.500,00"),
    row("other", "Monitorizare online si contor bidirectional", null, null, 1, null, "none", 7800, 7800, "4 | Monitorizare online si contor bidirectional | set | 1 | 7.800,00 | 7.800,00"),
    row("installation", "Montaj, punere in functiune si documentatie", null, null, 1, null, "none", 28000, 28000, "5 | Montaj, punere in functiune si documentatie | set | 1 | 28.000,00 | 28.000,00"),
  ],
  claims: {
    annual_energy: at(36200, "Productie estimata: 36.200 kWh/an.", { unit: "kWh" }),
    annual_savings: at(118000, "Economie estimata: 118.000 lei/an."),
    payback_years: at(2.1, "Recuperare investitie: 2,1 ani."),
    self_consumption_pct: none, tariff_per_kwh: none,
  },
  terms: {
    warranty_panel_product_years: at(15, "Garantie panouri: 15 ani produs"), warranty_panel_performance_years: at(30, "30 ani performanta (87,4% la 30 ani)"),
    warranty_panel_performance_pct: at(87.4, "30 ani performanta (87,4% la 30 ani)"), warranty_inverter_years: at(10, "Garantie invertor 10 ani"),
    warranty_battery_years: none, warranty_battery_cycles_or_pct: none, workmanship_years: at(2, "Garantie lucrari 2 ani"),
    validity_days: at(30, "Oferta valabila 30 zile"), delivery_weeks: at(8, "Termen de executie: 8 saptamani"),
    payment: [
      { pct: 40, when: "avans", page: 1, quote: "Plata: 40% avans, 50% la livrare, 10% dupa punerea in functiune." },
      { pct: 50, when: "la livrare", page: 1, quote: "Plata: 40% avans, 50% la livrare, 10% dupa punerea in functiune." },
      { pct: 10, when: "dupa punerea in functiune", page: 1, quote: "Plata: 40% avans, 50% la livrare, 10% dupa punerea in functiune." },
    ],
  },
  scope: {
    mounting: scopeAt("included", "Include: montaj structura"), cabling: scopeAt("included", "cabluri si protectii DC si AC"),
    dc_protection: scopeAt("included", "cabluri si protectii DC si AC"), ac_protection: scopeAt("included", "cabluri si protectii DC si AC"),
    earthing: scopeAt("included", "legare la pamant"), monitoring: scopeAt("included", "monitorizare online"), meter: scopeAt("included", "contor bidirectional"),
    grid_application: scopeAt("excluded", "Nu include: aviz de racordare"), permits: scopeAt("excluded", "autorizatii"), commissioning: scopeAt("included", "punere in functiune"),
    documents: scopeAt("included", "dosar tehnic"), maintenance: scopeAt("excluded", "mentenanta"),
  },
  notes: "",
};

// ---------------------------------------------------------------- a house, with gaps and doubts (Russian)
const GAPS_TEXT = `КОММЕРЧЕСКОЕ ПРЕДЛОЖЕНИЕ № 204/2026
Поставщик: СолартехСервис ООО
Фотоэлектрическая система 10 кВт для частного дома
№ | Наименование | Ед. | Кол-во | Цена за ед. (лей) | Сумма (лей)
1 | Солнечные панели 500 Вт | шт | 20 | 1 700,00 | 34 000,00
2 | Гибридный инвертор 10 кВт | шт | 1 | 26 000,00 | 26 000,00
3 | Монтажные материалы и кабель | компл. | 1 | 12 000,00 | 12 000,00
4 | Монтаж | компл. | 1 | 9 000,00 | 9 000,00
Итого с НДС: 95 000,00 лей
Годовая выработка: 17 500 кВт·ч. Экономия: 62 000 лей в год. Срок окупаемости: 1,5 года.
Оплата: 70% при подписании, 40% при поставке. Предложение действительно 10 дней.
`;

const GAPS_RAW = {
  is_solar_offer: true, language: "ru",
  installer: at("СолартехСервис ООО", "Поставщик: СолартехСервис ООО"), site_locality: none, layout: { modules_per_string: none, strings: none, mppts_used: none, phases: none },
  currency: at("MDL", "Итого с НДС: 95 000,00 лей"),
  vat_included: at(true, "Итого с НДС: 95 000,00 лей"),
  vat_rate_pct: none,
  topology: at("unknown", "Фотоэлектрическая система 10 кВт для частного дома"),
  mounting: { value: "unknown", page: null, quote: "" },
  stated: {
    dc_power: at(10, "Фотоэлектрическая система 10 кВт для частного дома", { unit: "kW" }),
    ac_power: NOTHING_UNIT, battery_usable: NOTHING_UNIT, battery_nominal: NOTHING_UNIT, battery_power: NOTHING_UNIT,
    price_total: at(95000, "Итого с НДС: 95 000,00 лей"),
  },
  lines: [
    row("panel", "Солнечные панели 500 Вт", null, null, 20, 500, "Wp", 1700, 34000, "1 | Солнечные панели 500 Вт | шт | 20 | 1 700,00 | 34 000,00"),
    row("inverter", "Гибридный инвертор 10 кВт", null, null, 1, 10, "kW", 26000, 26000, "2 | Гибридный инвертор 10 кВт | шт | 1 | 26 000,00 | 26 000,00"),
    row("mounting", "Монтажные материалы и кабель", null, null, 1, null, "none", 12000, 12000, "3 | Монтажные материалы и кабель | компл. | 1 | 12 000,00 | 12 000,00"),
    row("installation", "Монтаж", null, null, 1, null, "none", 9000, 9000, "4 | Монтаж | компл. | 1 | 9 000,00 | 9 000,00"),
  ],
  claims: {
    annual_energy: at(17500, "Годовая выработка: 17 500 кВт·ч.", { unit: "kWh" }),
    annual_savings: at(62000, "Экономия: 62 000 лей в год."),
    payback_years: at(1.5, "Срок окупаемости: 1,5 года."),
    self_consumption_pct: none, tariff_per_kwh: none,
  },
  terms: {
    warranty_panel_product_years: none, warranty_panel_performance_years: none, warranty_panel_performance_pct: none, warranty_inverter_years: none,
    warranty_battery_years: none, warranty_battery_cycles_or_pct: none, workmanship_years: none,
    validity_days: at(10, "Предложение действительно 10 дней."), delivery_weeks: none,
    payment: [
      { pct: 70, when: "при подписании", page: 1, quote: "Оплата: 70% при подписании, 40% при поставке." },
      { pct: 40, when: "при поставке", page: 1, quote: "Оплата: 70% при подписании, 40% при поставке." },
    ],
  },
  scope: Object.fromEntries(["mounting", "cabling", "dc_protection", "ac_protection", "earthing", "monitoring", "meter", "grid_application", "permits", "commissioning", "documents", "maintenance"].map((k) => [k, scopeAt("not_stated")])),
  notes: "",
};

/** What the page offers: an id, the language of the invented document, what to suggest for the last step, and the model's answer with its text. */
export const DEMOS = [
  { id: "home", lang: "ro", text: MOCK_TEXT, raw: MOCK_RAW, fileName: "demo-home-battery.pdf", check: { address: "Bulevardul Ștefan cel Mare 1, Chișinău", dir: "0", tilt: "35", operator: "premier", kind: "residential", profile: "mixed", use: 7000 } },
  { id: "business", lang: "ro", text: BUSINESS_TEXT, raw: BUSINESS_RAW, fileName: "demo-workshop.pdf", check: { address: "Strada Alexandru cel Bun 1, Chișinău", dir: "0", tilt: "20", operator: "premier", kind: "business", profile: "", use: 38000 } },
  { id: "gaps", lang: "ru", text: GAPS_TEXT, raw: GAPS_RAW, fileName: "demo-house-gaps.pdf", check: { address: "Strada Vasile Alecsandri 1, Chișinău", dir: "0", tilt: "35", operator: "premier", kind: "residential", profile: "away", use: 9000 } },
];

/** One demo as the page receives a real reading: the draft offer (nothing confirmed) with the flags the review shows, marked as a demonstration. */
export function demoOffer(d) {
  const r = checkOffer(d.raw, { texts: { 1: d.text }, labels: {}, origin: "demo", lang: d.lang, fileName: d.fileName });
  if (r.ok === false) throw new Error(`demo ${d.id} is not accepted by the reader's own checks: ${r.code}`);
  return { id: d.id, lang: d.lang, check: d.check, offer: r.offer, flags: r.flags };
}

/** All of them, in the shape the page imports. */
export const demoData = () => DEMOS.map(demoOffer);
