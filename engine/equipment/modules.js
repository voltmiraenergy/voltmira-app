/**
 * engine/equipment/modules.js: PV modules in VoltMira's equipment register, every value as its maker's datasheet prints it (sources.js).
 *
 * One entry per exact model. `id` is the model as the datasheet prints it; `aliases` are other spellings the SAME datasheet gives for the
 * same values (Jinko prints "JKM435N-54HL4R-(V)": the plain and the V version share one column). Each parameter is { value, unit } with the
 * unit as printed (°C and K steps are the same size: "%/°C" is "%/K"). A value the datasheet prints two ways is kept with both and used
 * by neither until something says which (`options`).
 *
 * Pure data; no I/O.
 */

const v = (value, unit, extra = {}) => ({ value, unit, ...extra });

/** Build the entries of one datasheet: the values every model shares, and one row per model. */
function family({ maker, makerKeys, family: fam, familyKeys, source, shared, caveats = [], idOf, aliasesOf = () => [], stemOf = null, rows }) {
  return rows.map(([pmax, vmp, imp, voc, isc, effPct]) => ({
    id: idOf(pmax), aliases: aliasesOf(pmax), stem: stemOf ? stemOf(pmax) : null,
    kind: "module", maker, makerKeys, family: fam, familyKeys,
    rating: pmax,
    params: {
      pmax: v(pmax, "W"), vmp: v(vmp, "V"), imp: v(imp, "A"), voc: v(voc, "V"), isc: v(isc, "A"), effPct: v(effPct, "%"),
      ...shared,
    },
    source, status: "verified", caveats,
  }));
}

export const MODULES = [
  // Jinko Solar Tiger Neo 54HL4R-(V), 425 to 445 W. Datasheet JKM425-445N-54HL4R-(V)-F4-EN, page 2, STC.
  ...family({
    maker: "Jinko Solar", makerKeys: ["JINKO"], family: "Tiger Neo 54HL4R", familyKeys: ["54HL4R"],
    source: "jinko-jkm425-445n-54hl4r-v",
    idOf: (w) => `JKM${w}N-54HL4R`, aliasesOf: (w) => [`JKM${w}N-54HL4R-V`],
    shared: {
      tcPmax: v(-0.29, "%/°C"), tcVoc: v(-0.25, "%/°C"), tcIsc: v(0.045, "%/°C"),
      noct: v(45, "°C", { tolerance: 2 }),
      // printed "1000/1500VDC (IEC)": the module is made in two versions; which one an offer's modules are is not known from the name
      maxSystemV: v(null, "V", { options: [1000, 1500], printed: "1000/1500VDC (IEC)" }),
      maxFuseA: v(25, "A"),
      tempMinC: v(-40, "°C"), tempMaxC: v(85, "°C"),
    },
    caveats: ["max_system_v_two_versions"],
    rows: [
      [425, 32.18, 13.21, 38.75, 13.66, 21.27],
      [430, 32.38, 13.28, 38.95, 13.73, 21.52],
      [435, 32.59, 13.35, 39.16, 13.80, 21.77],
      [440, 32.81, 13.41, 39.38, 13.86, 22.02],
      [445, 33.02, 13.48, 39.59, 13.93, 22.27],
    ],
  }),
  // Trina Solar Vertex S+ NEG9R.28, 450 to 475 W. Datasheet TSM_DE_2026_A (German edition), page 2, STC.
  ...family({
    maker: "Trina Solar", makerKeys: ["TRINA"], family: "Vertex S+ NEG9R.28", familyKeys: ["NEG9R28"],
    source: "trina-tsm-neg9r28-de-2026-a",
    idOf: (w) => `TSM-${w}NEG9R.28`,
    shared: {
      tcPmax: v(-0.29, "%/°C"), tcVoc: v(-0.24, "%/°C"), tcIsc: v(0.04, "%/°C"),
      noct: v(43, "°C", { tolerance: 2 }),
      maxSystemV: v(1500, "V", { printed: "1500 V DC (IEC)" }),
      maxFuseA: v(25, "A"),
      powerToleranceW: v(null, "W", { min: 0, max: 5, printed: "0/+5 W" }),
    },
    rows: [
      [450, 44.6, 10.09, 52.9, 10.74, 22.5],
      [455, 45.0, 10.11, 53.4, 10.77, 22.8],
      [460, 45.4, 10.14, 53.8, 10.81, 23.0],
      [465, 45.8, 10.16, 54.2, 10.85, 23.3],
      [470, 46.1, 10.20, 54.6, 10.89, 23.5],
      [475, 46.4, 10.24, 55.0, 10.93, 23.8],
    ],
  }),
  // Phono Solar Draco N-TOPCon 96-16BB, 440 to 460 W. Datasheet GL-EN-VERSION 2025.05.10, page 2, STC. The sheet prints each power twice:
  // the "1000V" row (PS…L8GF-16/QNH) and the "1500V" row (PS…L8GFH-16/QNH), the same electrical values, two maximum system voltages, so
  // they are two entries. "L816" lets a line written without the GF/GFH letters ("PS460L8-16/QMH", the name VoltMira's supplier catalog
  // carried until 2026-12-20) be offered these as candidates, never matched to them.
  ...[["GF", 1000], ["GFH", 1500]].flatMap(([suffix, maxV]) => family({
    maker: "Phono Solar", makerKeys: ["PHONO"], family: "Draco N-TOPCon 96-16BB", familyKeys: ["L8GF16", "L8GFH16", "L816"],
    source: "phono-draco-n-96-16bb-2025-05",
    idOf: (w) => `PS${w}L8${suffix}-16/QNH`,
    shared: {
      tcPmax: v(-0.29, "%/°C"), tcVoc: v(-0.25, "%/°C"), tcIsc: v(0.04, "%/°C"),
      noct: v(42, "°C", { tolerance: 2 }),
      maxSystemV: v(maxV, "V", { printed: `${maxV}V (the model's row in the table)` }),
      maxFuseA: v(30, "A"),
      tempMinC: v(-40, "°C"), tempMaxC: v(85, "°C"),
      powerTolerancePct: v(null, "%", { min: 0, max: 3, printed: "0~+3%" }),
    },
    rows: [
      [440, 29.59, 14.87, 35.17, 15.54, 22.02],
      [445, 29.87, 14.90, 35.48, 15.58, 22.27],
      [450, 30.15, 14.93, 35.79, 15.62, 22.52],
      [455, 30.42, 14.96, 36.09, 15.66, 22.77],
      [460, 30.69, 14.99, 36.40, 15.70, 23.02],
    ],
  })),
];
