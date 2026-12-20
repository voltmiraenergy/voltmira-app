/**
 * engine/equipment/batteries.js: batteries in VoltMira's equipment register, every value as its maker prints it (sources.js).
 *
 * Huawei LUNA2000-5/10/15-S0: one, two or three 5 kWh battery modules (LUNA2000-5-E0) on one power module (LUNA2000-5KW-C0). The usable
 * energy is the maker's figure under its own footnote (100% depth of discharge, 0.2C, 25 °C, at the beginning of life). The inverters it
 * works with are the maker's own list; the maker adds that a local engineer should be asked about compatibility (caveat), so the list
 * is read as the maker's statement, never as a guarantee.
 *
 * Pure data; no I/O.
 */

const v = (value, unit, extra = {}) => ({ value, unit, ...extra });

/** The compatible inverters as the page prints them; expanded into exact models by compatibleWith() in index.js. */
const LUNA_COMPATIBLE = [
  "SUN2000-2/3/3.68/4/4.6/5/6KTL-L1", "SUN2000-8/10K-LC0", "SUN2000-3/4/5/6/8/10KTL-M1", "SUN2000-12/15/17/20/25K-MB0",
  "SUN2000-5/6/8/10/12K-MAP0", "SUN5000-8/12K-MAP0", "SUN5000-17/25K-MB0", "SUN2000-3/3.68/4/4.6/5/6K-LB0", "SUN5000-3/6K-LB0",
];

const luna = (kwh, maxOutputKw, peakKw, modules) => ({
  id: `LUNA2000-${kwh}-S0`, aliases: [], stem: null,
  kind: "battery", maker: "Huawei", makerKeys: ["HUAWEI"], family: "LUNA2000-S0", familyKeys: ["LUNA2000"],
  rating: kwh,
  params: {
    usableKwh: v(kwh, "kWh", { note: "100% DoD, 0.2C, 25 °C, beginning of life (footnote 1)" }),
    maxOutputKw: v(maxOutputKw, "kW"), peakKw: v(peakKw, "kW", { seconds: 10 }),
    chemistry: v("LiFePO4", ""),
    nominalV: v(null, "V", { options: [450, 600], printed: "450 V (single-phase system, 350-560 V); 600 V (three-phase system, 600-980 V)" }),
    batteryModules: v(modules, "", { model: "LUNA2000-5-E0" }), powerModule: v("LUNA2000-5KW-C0", ""),
  },
  compatible: LUNA_COMPATIBLE,
  source: "huawei-luna2000-5-10-15-s0-specs", status: "verified", caveats: ["compatibility_ask_engineer"],
});

export const BATTERIES = [
  luna(5, 2.5, 3.5, 1),
  luna(10, 5, 7, 2),
  luna(15, 5, 7, 3),
];
