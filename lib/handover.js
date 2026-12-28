// lib/handover.js — the electrical measurements on the Workshop's handover certificate, and whether each is within its limit.
//
// The certificate printed the same "measured" values for every job (18 MΩ, 2,7 Ω, 28 ms ...), typed in the code, above the client's
// signature (2026-12-28). They are now what the crew types; an empty one is printed as not measured.
//
// Limits: insulation at least 1 MΩ at 500 V DC or more (IEC 62446-1, table 1), earth 4 Ω, a 30 mA residual-current device within 300 ms at
// its rated current (IEC 61008-1). The string voltage must stay under the inverter's own maximum.
//
// Pure.

const num = (v) => { const n = Number(String(v ?? "").trim().replace(",", ".")); return String(v ?? "").trim() !== "" && Number.isFinite(n) ? n : null; };

export const MEASURES = [
  { k: "riso", unit: "MΩ", limit: () => "≥ 1 MΩ", ok: (v) => v >= 1,
    label: { ro: "Rezistență de izolație DC (Riso)", en: "DC insulation resistance (Riso)", ru: "Сопротивление изоляции DC (Riso)", uk: "Опір ізоляції DC (Riso)" } },
  { k: "voc", unit: "V", limit: (l) => (l?.maxDcV ? `≤ ${l.maxDcV} V` : ""), ok: (v, l) => v > 0 && (!l?.maxDcV || v <= l.maxDcV),
    label: { ro: "Tensiune șir Voc, cea mai mare", en: "String Voc, the highest", ru: "Voc цепочки, наибольшее", uk: "Voc стрінга, найбільша" } },
  { k: "earth", unit: "Ω", limit: () => "≤ 4 Ω", ok: (v) => v >= 0 && v <= 4,
    label: { ro: "Rezistența prizei de pământ", en: "Earth electrode resistance", ru: "Сопротивление заземления", uk: "Опір заземлення" } },
  { k: "rcd", unit: "ms", limit: () => "≤ 300 ms", ok: (v) => v > 0 && v <= 300,
    label: { ro: "Declanșarea diferențialului (30 mA)", en: "RCD trip time (30 mA)", ru: "Срабатывание УЗО (30 мА)", uk: "Спрацювання ПЗВ (30 мА)" } },
  { k: "lom", pass: { ro: "declanșează", en: "trips", ru: "отключается", uk: "вимикається" },
    label: { ro: "Anti-insularizare (LoM)", en: "Anti-islanding (LoM)", ru: "Защита от островного режима (LoM)", uk: "Захист від острівного режиму (LoM)" } },
  { k: "polarity", pass: { ro: "corect", en: "correct", ru: "верно", uk: "правильно" },
    label: { ro: "Polaritate DC și succesiunea fazelor", en: "DC polarity and phase sequence", ru: "Полярность DC и чередование фаз", uk: "Полярність DC і чергування фаз" } },
];

/** One measurement: ok null when it was not taken (or is not a number), and its value as typed. */
export function measured(q, raw, limits) {
  if (q.pass) return { ok: raw === "ok" ? true : raw === "bad" ? false : null, text: "" };
  const v = num(raw);
  return v == null ? { ok: null, text: "" } : { ok: q.ok(v, limits), text: String(raw).trim() };
}

/** Every measurement taken and within its limit. */
export const measuredAll = (values, limits) => MEASURES.every((q) => measured(q, values?.[q.k], limits).ok === true);
