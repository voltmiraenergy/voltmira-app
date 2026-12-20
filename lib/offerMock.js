// lib/offerMock.js: an invented proposal for trying the reading, review and (later) assessment on a development machine without a
// model key (OFFER_READ=mock). Nothing here is read from the file that was chosen: the preview hands back this offer, checked by
// the same code as a real reading (lib/offerReader.js checkOffer) against the invented text below, so its sources and checks are
// real. It deliberately contains ONE misread value (the battery's line total), so the review screen has a flag to show.
// lib/offerRoute.js refuses to use it when NODE_ENV is "production".
import { checkOffer, OFFER_PROMPT_VERSION } from "./offerReader.js";

export const MOCK_TEXT = `OFERTA COMERCIALA Nr. 117/2026
Furnizor: SolarTech Exemplu SRL
Sistem fotovoltaic on-grid cu stocare, 6,6 kWp
Nr. | Denumire | UM | Cant. | Pret unitar (lei) | Valoare (lei)
1 | Panou fotovoltaic monocristalin 550 W | buc | 12 | 1.150,50 | 13.806,00
2 | Invertor hibrid 6 kW | buc | 1 | 14.200,00 | 14.200,00
3 | Baterie litiu LFP 10,24 kWh | buc | 1 | 21.500,00 | 21.500,00
4 | Structura de montaj, cabluri DC si AC, protectii | set | 1 | 6.300,00 | 6.300,00
5 | Montaj si punere in functiune | set | 1 | 5.000,00 | 5.000,00
Total fara TVA: 60.806,00 lei
TVA 20%: 12.161,20 lei
Total cu TVA: 72.967,20 lei
Productie estimata: 8.300 kWh/an. Economie estimata: 24.900 lei/an. Recuperare investitie: 4,9 ani.
Garantie panouri: 12 ani produs, 30 ani performanta (87,4% la 30 ani). Garantie invertor 10 ani. Garantie baterie 10 ani.
Plata: 50% la semnare, 40% la livrare, 10% la punerea in functiune. Termen de executie: 6 saptamani. Oferta valabila 30 zile.
Include: montaj structura, cabluri si protectii DC si AC, legare la pamant, monitorizare online, punere in functiune. Nu include: aviz de racordare.
`;

export const MOCK_PAGES = [{ n: 1, label: "", text: MOCK_TEXT }];

const none = { value: null, page: null, quote: "" };
const at = (value, quote, extra = {}) => ({ value, page: 1, quote, ...extra });
const NOTHING_UNIT = { value: null, unit: "none", page: null, quote: "" };
const rowQ = (n, rest) => `${n} | ${rest}`;
const scopeAt = (value, quote) => ({ value, page: quote ? 1 : null, quote: quote || "" });

/** What the model would answer for MOCK_TEXT (the shape of OFFER_SCHEMA), with one value misread on purpose. */
export const MOCK_RAW = {
  is_solar_offer: true, language: "ro",
  installer: at("SolarTech Exemplu SRL", "Furnizor: SolarTech Exemplu SRL"), site_locality: none,
  layout: { modules_per_string: none, strings: none, mppts_used: none, phases: none },
  currency: at("MDL", "Total cu TVA: 72.967,20 lei"),
  vat_included: at(true, "Total cu TVA: 72.967,20 lei"),
  vat_rate_pct: at(20, "TVA 20%: 12.161,20 lei"),
  topology: at("hybrid", "3 | Baterie litiu LFP 10,24 kWh | buc | 1 | 21.500,00 | 21.500,00"),
  // "Structura de montaj" does not say where the panels go
  mounting: { value: "unknown", page: null, quote: "" },
  stated: {
    dc_power: at(6.6, "Sistem fotovoltaic on-grid cu stocare, 6,6 kWp", { unit: "kWp" }),
    ac_power: NOTHING_UNIT, battery_usable: NOTHING_UNIT,
    battery_nominal: at(10.24, "Baterie litiu LFP 10,24 kWh", { unit: "kWh" }),
    battery_power: NOTHING_UNIT,
    price_total: at(72967.2, "Total cu TVA: 72.967,20 lei"),
  },
  lines: [
    { category: "panel", description: "Panou fotovoltaic monocristalin 550 W", maker: null, model: null, quantity: 12, rating_value: 550, rating_unit: "Wp", unit_price: 1150.5, line_total: 13806, warranty_years: null, page: 1, quote: rowQ(1, "Panou fotovoltaic monocristalin 550 W | buc | 12 | 1.150,50 | 13.806,00") },
    { category: "inverter", description: "Invertor hibrid 6 kW", maker: null, model: null, quantity: 1, rating_value: 6, rating_unit: "kW", unit_price: 14200, line_total: 14200, warranty_years: null, page: 1, quote: rowQ(2, "Invertor hibrid 6 kW | buc | 1 | 14.200,00 | 14.200,00") },
    // the total is misread as 2150 from "21.500,00": the review screen flags it and offers the reading that adds up
    { category: "battery", description: "Baterie litiu LFP 10,24 kWh", maker: null, model: null, quantity: 1, rating_value: 10.24, rating_unit: "kWh", unit_price: 21500, line_total: 2150, warranty_years: null, page: 1, quote: rowQ(3, "Baterie litiu LFP 10,24 kWh | buc | 1 | 21.500,00 | 21.500,00") },
    { category: "mounting", description: "Structura de montaj, cabluri DC si AC, protectii", maker: null, model: null, quantity: 1, rating_value: null, rating_unit: "none", unit_price: 6300, line_total: 6300, warranty_years: null, page: 1, quote: rowQ(4, "Structura de montaj, cabluri DC si AC, protectii | set | 1 | 6.300,00 | 6.300,00") },
    { category: "installation", description: "Montaj si punere in functiune", maker: null, model: null, quantity: 1, rating_value: null, rating_unit: "none", unit_price: 5000, line_total: 5000, warranty_years: null, page: 1, quote: rowQ(5, "Montaj si punere in functiune | set | 1 | 5.000,00 | 5.000,00") },
  ],
  claims: {
    annual_energy: at(8300, "Productie estimata: 8.300 kWh/an.", { unit: "kWh" }),
    annual_savings: at(24900, "Economie estimata: 24.900 lei/an."),
    payback_years: at(4.9, "Recuperare investitie: 4,9 ani."),
    self_consumption_pct: none, tariff_per_kwh: none,
  },
  terms: {
    warranty_panel_product_years: at(12, "Garantie panouri: 12 ani produs"), warranty_panel_performance_years: at(30, "30 ani performanta (87,4% la 30 ani)"),
    warranty_panel_performance_pct: at(87.4, "30 ani performanta (87,4% la 30 ani)"), warranty_inverter_years: at(10, "Garantie invertor 10 ani"),
    warranty_battery_years: at(10, "Garantie baterie 10 ani"), warranty_battery_cycles_or_pct: none, workmanship_years: none,
    validity_days: at(30, "Oferta valabila 30 zile"), delivery_weeks: at(6, "Termen de executie: 6 saptamani"),
    payment: [
      { pct: 50, when: "la semnare", page: 1, quote: "Plata: 50% la semnare, 40% la livrare, 10% la punerea in functiune." },
      { pct: 40, when: "la livrare", page: 1, quote: "Plata: 50% la semnare, 40% la livrare, 10% la punerea in functiune." },
      { pct: 10, when: "la punerea in functiune", page: 1, quote: "Plata: 50% la semnare, 40% la livrare, 10% la punerea in functiune." },
    ],
  },
  scope: {
    mounting: scopeAt("included", "Include: montaj structura"), cabling: scopeAt("included", "cabluri si protectii DC si AC"),
    dc_protection: scopeAt("included", "cabluri si protectii DC si AC"), ac_protection: scopeAt("included", "cabluri si protectii DC si AC"),
    earthing: scopeAt("included", "legare la pamant"), monitoring: scopeAt("included", "monitorizare online"), meter: scopeAt("not_stated"),
    grid_application: scopeAt("excluded", "Nu include: aviz de racordare"), permits: scopeAt("not_stated"), commissioning: scopeAt("included", "punere in functiune"),
    documents: scopeAt("not_stated"), maintenance: scopeAt("not_stated"),
  },
  notes: "",
};

/**
 * The same invented offer as its "annex": a second document of the same offer whose total differs (74.067,20 lei against 72.967,20), so a
 * development machine can show what happens when two documents disagree. Read from its own text, so its quotes are real.
 */
export const MOCK_ANNEX_TEXT = MOCK_TEXT.replace("Total cu TVA: 72.967,20 lei", "Total cu TVA: 74.067,20 lei").replace("OFERTA COMERCIALA Nr. 117/2026", "ANEXA 1 la OFERTA COMERCIALA Nr. 117/2026");
const MOCK_ANNEX_RAW = { ...MOCK_RAW, stated: { ...MOCK_RAW.stated, price_total: at(74067.2, "Total cu TVA: 74.067,20 lei") } };

/**
 * The invented proposal as a checked offer (a draft: nothing in it is confirmed), plus the flags the review screen shows.
 * @param {string} [fileName]
 * @param {string} [origin]
 * @param {{ doc?: string|null, variant?: number, scan?: boolean }} [o]  variant 1: the annex (a second offer document); scan: read as if from page images
 */
export function mockOffer(fileName = "offer-example.pdf", origin = "pdf", { doc = null, variant = 0, scan = false } = {}) {
  const annex = variant > 0;
  // the reading names itself as the development mock, so a manifest can never pass it off as a model's
  return checkOffer(annex ? MOCK_ANNEX_RAW : MOCK_RAW, {
    texts: scan ? null : { 1: annex ? MOCK_ANNEX_TEXT : MOCK_TEXT }, scan, pagesSent: scan ? [1] : null, labels: {}, origin, lang: "ro", fileName, doc,
    reader: { model: "development-mock", prompt: OFFER_PROMPT_VERSION },
  });
}
