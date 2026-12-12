// lib/datasheetMock.js: an invented datasheet (a panel on page 1, a hybrid inverter on page 2) for trying several documents on a development
// machine without a model key (OFFER_READ=mock). Nothing is read from the file that was chosen: the answer below is checked by the same code
// as a real reading (lib/datasheetReader.js checkDatasheet) against the invented text, so its sources and checks are real. The makers and
// models are invented; no value here describes a real product.
import { checkDatasheet, DATASHEET_PROMPT_VERSION } from "./datasheetReader.js";

export const SHEET_TEXT_1 = `EXEMPLU SOLAR EX-M72 series, monocrystalline module (invented, for demonstration)
Model | EX-540M | EX-545M | EX-550M
Maximum power Pmax (W) | 540 | 545 | 550
Open-circuit voltage Voc (V) | 49.5 | 49.7 | 49.9
Maximum power voltage Vmp (V) | 41.6 | 41.8 | 42.0
Short-circuit current Isc (A) | 13.85 | 13.92 | 13.98
Maximum power current Imp (A) | 12.98 | 13.04 | 13.10
Module efficiency (%) | 20.9 | 21.1 | 21.3
Temperature coefficient of Voc: -0.27 %/°C
Temperature coefficient of Isc: +0.048 %/°C
Temperature coefficient of Pmax: -0.35 %/°C
NOCT: 45 ±2 °C. Maximum system voltage: 1500 V DC.`;

export const SHEET_TEXT_2 = `EXEMPLU POWER EH-6K hybrid inverter (invented, for demonstration)
Rated AC output power: 6 kW, single phase
Max. DC input voltage: 550 V. Start-up voltage: 150 V
MPPT voltage range: 120 - 500 V. Number of MPP trackers: 2
Max. input current per MPPT: 14 A. Max. short-circuit current per MPPT: 18 A
Max. PV input power: 9 kW`;

const at = (value, page, quote) => ({ value, page, quote });
const none = { value: null, page: null, quote: "" };
const empty = (keys) => Object.fromEntries(keys.map((k) => [k, none]));
const KEYS = ["pmax_w", "voc_v", "vmp_v", "isc_a", "imp_a", "tc_voc", "tc_isc", "tc_pmax", "noct_c", "max_system_v", "efficiency_pct", "ac_kw", "max_dc_v", "mppt_min_v", "mppt_max_v", "start_v", "mppt_count", "max_input_a", "max_isc_a", "max_dc_kw", "phases", "usable_kwh", "nominal_kwh", "nominal_v", "max_charge_kw", "max_discharge_kw", "cycles", "dod_pct"];

/** What the model would answer for the two pages (the shape of DATASHEET_SCHEMA). */
export const SHEET_RAW = {
  is_datasheet: true,
  items: [
    {
      kind: "module", maker: "Exemplu Solar", model: "EX-550M", models_listed: ["EX-540M", "EX-545M", "EX-550M"],
      tc_units: { voc: "%/°C", isc: "%/°C", pmax: "%/°C" },
      values: {
        ...empty(KEYS),
        pmax_w: at(550, 1, "Maximum power Pmax (W) | 540 | 545 | 550"), voc_v: at(49.9, 1, "Open-circuit voltage Voc (V) | 49.5 | 49.7 | 49.9"),
        vmp_v: at(42, 1, "Maximum power voltage Vmp (V) | 41.6 | 41.8 | 42.0"), isc_a: at(13.98, 1, "Short-circuit current Isc (A) | 13.85 | 13.92 | 13.98"),
        imp_a: at(13.1, 1, "Maximum power current Imp (A) | 12.98 | 13.04 | 13.10"), efficiency_pct: at(21.3, 1, "Module efficiency (%) | 20.9 | 21.1 | 21.3"),
        tc_voc: at(-0.27, 1, "Temperature coefficient of Voc: -0.27 %/°C"), tc_isc: at(0.048, 1, "Temperature coefficient of Isc: +0.048 %/°C"),
        tc_pmax: at(-0.35, 1, "Temperature coefficient of Pmax: -0.35 %/°C"), noct_c: at(45, 1, "NOCT: 45 ±2 °C."), max_system_v: at(1500, 1, "Maximum system voltage: 1500 V DC."),
      },
    },
    {
      kind: "inverter", maker: "Exemplu Power", model: "EH-6K", models_listed: ["EH-6K"],
      tc_units: { voc: "none", isc: "none", pmax: "none" },
      values: {
        ...empty(KEYS),
        ac_kw: at(6, 2, "Rated AC output power: 6 kW, single phase"), phases: at(1, 2, "Rated AC output power: 6 kW, single phase"),
        max_dc_v: at(550, 2, "Max. DC input voltage: 550 V."), start_v: at(150, 2, "Start-up voltage: 150 V"),
        mppt_min_v: at(120, 2, "MPPT voltage range: 120 - 500 V."), mppt_max_v: at(500, 2, "MPPT voltage range: 120 - 500 V."),
        mppt_count: at(2, 2, "Number of MPP trackers: 2"), max_input_a: at(14, 2, "Max. input current per MPPT: 14 A."),
        max_isc_a: at(18, 2, "Max. short-circuit current per MPPT: 18 A"), max_dc_kw: at(9, 2, "Max. PV input power: 9 kW"),
      },
    },
  ],
};

/** The invented datasheet, checked. */
export function mockDatasheet({ doc = null, scan = false } = {}) {
  const r = checkDatasheet(SHEET_RAW, { texts: scan ? null : { 1: SHEET_TEXT_1, 2: SHEET_TEXT_2 }, labels: {}, scan, pagesSent: scan ? [1, 2] : null, doc });
  return r.ok ? { ...r, reader: { model: "development-mock", prompt: DATASHEET_PROMPT_VERSION } } : r;
}
