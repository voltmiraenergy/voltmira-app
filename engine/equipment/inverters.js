/**
 * engine/equipment/inverters.js: inverters in VoltMira's equipment register, every value as its maker prints it (sources.js).
 *
 * The DC side is kept per MPP tracker (`mppts`: one entry per tracker, with the current it uses, the short-circuit current it withstands
 * and the number of strings it takes), because a tracker's limit is never the sum of the trackers. AC currents are kept at 230/400 V,
 * the grid in Moldova, with the maker's figure at 220/380 V beside them (`at220`).
 *
 * Two DC power figures, because makers print two different things: `maxPvInputW`, the power the inverter takes in, and `maxPvW`, the
 * largest array that may be connected, with `maxPvKind` saying which it is ("access": Deye's "max. PV access power"; "generator":
 * Fronius's "max. PV generator power"; "recommended": Huawei's "recommended max. PV power", a recommendation, not a limit).
 *
 * Pure data; no I/O.
 */

const v = (value, unit, extra = {}) => ({ value, unit, ...extra });
const tracker = (maxInputA, maxIscA, strings) => ({ maxInputA: v(maxInputA, "A"), maxIscA: v(maxIscA, "A"), strings });

/* ---------- Deye SUN-5/6/8/10/12K-SG04LP3-EU: three-phase hybrid, low-voltage battery ---------- */
const DEYE3 = {
  maker: "Deye", makerKeys: ["DEYE"], family: "SUN-SG04LP3 (three-phase hybrid)", familyKeys: ["SG04LP3"], source: "deye-sun-5-12k-sg04lp3-eu",
  shared: {
    phases: v(3, ""), gridV: v(null, "V", { printed: "3L/N/PE 220/380V, 230/400V" }),
    maxDcV: v(800, "V"), startV: v(160, "V"), mpptMinV: v(200, "V"), mpptMaxV: v(650, "V"), ratedDcV: v(550, "V"),
    effMaxPct: v(97.6, "%"), effEuPct: v(97.0, "%"),
    batteryMinV: v(40, "V"), batteryMaxV: v(60, "V"),
  },
};
const deye3 = (kw, maxPvInputW, maxPvAccessW, mppts, [ratedA220, ratedA, maxA220, maxA], battA) => ({
  id: `SUN-${kw}K-SG04LP3-EU`, aliases: [], stem: `SUN-${kw}K-SG04LP3`,
  kind: "inverter", maker: DEYE3.maker, makerKeys: DEYE3.makerKeys, family: DEYE3.family, familyKeys: DEYE3.familyKeys,
  rating: kw, hybrid: true,
  params: {
    acW: v(kw * 1000, "W"), ratedAcA: v(ratedA, "A", { at220: ratedA220 }), maxAcA: v(maxA, "A", { at220: maxA220 }),
    maxPvInputW: v(maxPvInputW, "W"), maxPvW: v(maxPvAccessW, "W"), maxPvKind: "access",
    mpptCount: v(mppts.length, ""), maxBatteryA: v(battA, "A"),
    ...DEYE3.shared,
  },
  mppts,
  source: DEYE3.source, status: "verified", caveats: [],
});

/* ---------- Deye SUN-3.6/5/6K-SG03LP1-EU: single-phase hybrid, low-voltage battery ---------- */
const DEYE1 = {
  maker: "Deye", makerKeys: ["DEYE"], family: "SUN-SG03LP1 (single-phase hybrid)", familyKeys: ["SG03LP1"], source: "deye-sun-3-6-6k-sg03lp1-eu",
  shared: {
    phases: v(1, ""), gridV: v(null, "V", { printed: "L/N/PE 220/230V" }),
    // printed only as "PV input voltage 370 (125-500) V": 500 V is the top of that range, there is no separate maximum (caveat)
    maxDcV: v(500, "V", { printed: "370 (125-500)" }), ratedDcV: v(370, "V"), startV: v(125, "V"),
    mpptMinV: v(150, "V"), mpptMaxV: v(425, "V"), fullLoadMinV: v(300, "V"), fullLoadMaxV: v(425, "V"),
    effMaxPct: v(97.6, "%"), effEuPct: v(96.5, "%"),
  },
};
const deye1 = (kw, maxDcInputW, maxAcW, [ratedA220, ratedA, maxA220, maxA], battA) => ({
  id: `SUN-${kw}K-SG03LP1-EU`, aliases: [], stem: `SUN-${kw}K-SG03LP1`,
  kind: "inverter", maker: DEYE1.maker, makerKeys: DEYE1.makerKeys, family: DEYE1.family, familyKeys: DEYE1.familyKeys,
  rating: kw, hybrid: true,
  params: {
    acW: v(kw * 1000, "W"), maxAcW: v(maxAcW, "W"), ratedAcA: v(ratedA, "A", { at220: ratedA220 }), maxAcA: v(maxA, "A", { at220: maxA220 }),
    maxPvInputW: v(maxDcInputW, "W"), maxPvW: v(null, "W"), maxPvKind: null,
    mpptCount: v(2, ""), maxBatteryA: v(battA, "A"),
    ...DEYE1.shared,
  },
  mppts: [tracker(13, 17, 1), tracker(13, 17, 1)],
  source: DEYE1.source, status: "verified", caveats: ["max_dc_v_from_range"],
});

/* ---------- Deye SUN-3.6/5/6K-SG04LP1-EU: single-phase hybrid, low-voltage battery ---------- */
// Datasheet "SUN-3/3.6/5/6K-SG04LP1-EU" (2024-05-13), page 2. Its "Max. PV Input Voltage (V) 500" is printed on its own (the SG03LP1
// prints a range), so it carries no caveat. Two trackers of 13 A operating and 17 A short-circuit, one string each ("2/1+1"). The
// full-power MPPT range is not printed, so none is kept; the operating range, 150 to 425 V, is. The two 3 kW models, with one
// tracker, are not held.
const DEYE1B = {
  maker: "Deye", makerKeys: ["DEYE"], family: "SUN-SG04LP1 (single-phase hybrid)", familyKeys: ["SG04LP1"], source: "deye-sun-3-6k-sg04lp1-eu-240513",
  shared: {
    phases: v(1, ""), gridV: v(null, "V", { printed: "220/230, L+N+PE" }),
    maxDcV: v(500, "V"), ratedDcV: v(370, "V"), startV: v(125, "V"),
    mpptMinV: v(150, "V"), mpptMaxV: v(425, "V"),
    effMaxPct: v(97.6, "%"), effEuPct: v(96.5, "%"),
  },
};
const deye1b = (kw, maxDcInputW, maxAcW, [ratedA220, ratedA, maxA220, maxA], battA) => ({
  id: `SUN-${kw}K-SG04LP1-EU`, aliases: [], stem: `SUN-${kw}K-SG04LP1`,
  kind: "inverter", maker: DEYE1B.maker, makerKeys: DEYE1B.makerKeys, family: DEYE1B.family, familyKeys: DEYE1B.familyKeys,
  rating: kw, hybrid: true,
  params: {
    acW: v(kw * 1000, "W"), maxAcW: v(maxAcW, "W"), ratedAcA: v(ratedA, "A", { at220: ratedA220 }), maxAcA: v(maxA, "A", { at220: maxA220 }),
    maxPvInputW: v(maxDcInputW, "W"), maxPvW: v(null, "W"), maxPvKind: null,
    mpptCount: v(2, ""), maxBatteryA: v(battA, "A"),
    ...DEYE1B.shared,
  },
  mppts: [tracker(13, 17, 1), tracker(13, 17, 1)],
  source: DEYE1B.source, status: "verified", caveats: [],
});

/* ---------- Huawei SUN2000-3/4/5/6/8/10KTL-M1, High Current Version ---------- */
const HUAWEI = {
  maker: "Huawei", makerKeys: ["HUAWEI"], family: "SUN2000-KTL-M1", familyKeys: ["KTLM1"], source: "huawei-sun2000-3-10ktl-m1-specs",
  shared: {
    phases: v(3, ""), gridV: v(null, "V", { printed: "220/380 V, 230/400 V" }),
    // footnote 2 of the page: the maximum input voltage is the upper limit of the DC voltage
    maxDcV: v(1100, "V"), mpptMinV: v(140, "V"), mpptMaxV: v(980, "V"), startV: v(200, "V"), ratedDcV: v(600, "V"),
    mpptCount: v(2, ""),
  },
};
const huawei = (kw, effMaxPct, effEuPct, recommendedPvW, maxAcVA, maxAcA) => ({
  id: `SUN2000-${kw}KTL-M1`, aliases: [], stem: null,
  kind: "inverter", maker: HUAWEI.maker, makerKeys: HUAWEI.makerKeys, family: HUAWEI.family, familyKeys: HUAWEI.familyKeys,
  rating: kw, hybrid: null,
  params: {
    acW: v(kw * 1000, "W"), maxAcVA: v(maxAcVA, "VA"), maxAcA: v(maxAcA, "A"),
    // "Recommended max. PV power"; footnote 1: up to 20,000 Wp with optimizers
    maxPvInputW: v(null, "W"), maxPvW: v(recommendedPvW, "Wp"), maxPvKind: "recommended",
    effMaxPct: v(effMaxPct, "%"), effEuPct: v(effEuPct, "%"),
    ...HUAWEI.shared,
  },
  mppts: [tracker(13.5, 19.5, 1), tracker(13.5, 19.5, 1)],
  source: HUAWEI.source, status: "verified", caveats: ["current_hardware_version"],
});

/* ---------- Sungrow SH5.0/6.0/8.0/10RT-20: three-phase hybrid, high-voltage battery ---------- */
// Datasheet "SH5.0/6.0/8.0/10RT-20", Version 23 (2024), page 2. Per tracker the "max. PV input current" (13.5 A / 27 A on the 10 kW) and
// the "max. DC short-circuit current" (18 A / 36 A); the 10 kW takes 1 / 2 strings. "Recommended max. PV input power" is a recommendation,
// not a limit (maxPvKind "recommended", as Huawei's). The full-power MPPT range is not printed (footnote **: see the user manual).
const SUNGROW_RT20 = {
  maker: "Sungrow", makerKeys: ["SUNGROW"], family: "SH-RT-20 (three-phase hybrid)", familyKeys: ["RT20"], source: "sungrow-sh5-10rt-20-v23",
  shared: {
    phases: v(3, ""), gridV: v(null, "V", { printed: "3 / N / PE, 220 V / 380 V; 230 V / 400 V" }),
    maxDcV: v(1000, "V"), ratedDcV: v(600, "V"), mpptMaxV: v(950, "V"), mpptCount: v(2, ""),
    maxConnectorA: v(30, "A"), batteryMinV: v(150, "V"), batteryMaxV: v(600, "V"), maxBatteryA: v(30, "A"),
    // "Parallel operation on grid port / Max. No of inverters: Master-slave mode / 5"
    parallelMax: v(5, ""),
  },
};
const sungrow = (label, kw, recommendedPvW, [minPvV, startV], mpptMinV, mppts, maxAcA, [effMaxPct, effEuPct]) => ({
  id: `SH${label}RT-20`, aliases: [], stem: null,
  kind: "inverter", maker: SUNGROW_RT20.maker, makerKeys: SUNGROW_RT20.makerKeys, family: SUNGROW_RT20.family, familyKeys: SUNGROW_RT20.familyKeys,
  rating: kw, hybrid: true,
  params: {
    acW: v(kw * 1000, "W"), maxAcVA: v(kw * 1000, "VA"), maxAcA: v(maxAcA, "A"),
    maxPvInputW: v(null, "W"), maxPvW: v(recommendedPvW, "Wp"), maxPvKind: "recommended",
    minPvV: v(minPvV, "V"), startV: v(startV, "V"), mpptMinV: v(mpptMinV, "V"),
    effMaxPct: v(effMaxPct, "%"), effEuPct: v(effEuPct, "%"),
    ...SUNGROW_RT20.shared,
  },
  mppts,
  source: SUNGROW_RT20.source, status: "verified", caveats: ["full_load_mppt_in_manual"],
});

export const INVERTERS = [
  // per model: AC kW, max PV input power W, max PV access power W, trackers, [rated A at 220/380, at 230/400, max A at 220/380, at 230/400], battery A
  deye3(5, 7500, 10000, [tracker(13, 17, 1), tracker(13, 17, 1)], [7.6, 7.2, 8.4, 8], 120),
  deye3(6, 9000, 12000, [tracker(13, 17, 1), tracker(13, 17, 1)], [9.1, 8.7, 10, 9.6], 150),
  deye3(8, 12000, 16000, [tracker(13, 17, 1), tracker(13, 17, 1)], [12.1, 11.6, 13.4, 12.8], 190),
  deye3(10, 15000, 20000, [tracker(26, 34, 2), tracker(13, 17, 1)], [15.2, 14.5, 16.7, 15.9], 210),
  deye3(12, 18000, 24000, [tracker(26, 34, 2), tracker(13, 17, 1)], [18.2, 17.4, 20, 19.1], 240),
  // per model: AC kW, max DC input power W, max AC power W, [rated A at 220, at 230, max A at 220, at 230], battery A
  deye1(3.6, 4680, 3960, [16.4, 15.7, 18, 17.2], 90),
  deye1(5, 6500, 5500, [22.7, 21.7, 25, 23.9], 120),
  deye1(6, 7800, 6600, [27.3, 26.1, 30, 28.7], 135),
  // the same, as printed on the SG04LP1 sheet: AC kW, max PV input power W, max AC apparent power VA, [rated A at 220, at 230, max A at 220, at 230], battery A
  deye1b(3.6, 4680, 3960, [16.4, 15.7, 18, 17.2], 90),
  deye1b(5, 6500, 5500, [22.7, 21.7, 25, 23.9], 120),
  deye1b(6, 7800, 6600, [27.3, 26.1, 30, 28.7], 135),
  // per model: AC kW, max efficiency %, European efficiency %, recommended max PV power Wp, max apparent power VA, max output current A
  huawei(3, 98.2, 96.7, 4500, 3300, 5.1),
  huawei(4, 98.3, 97.1, 6000, 4400, 6.8),
  huawei(5, 98.4, 97.5, 7500, 5500, 8.5),
  huawei(6, 98.6, 97.7, 9000, 6600, 10.1),
  huawei(8, 98.6, 98.0, 12000, 8800, 13.5),
  huawei(10, 98.6, 98.1, 15000, 11000, 16.9),
  // Fronius Symo GEN24 10.0 Plus: three-phase hybrid
  {
    id: "Symo GEN24 10.0 Plus", aliases: [], stem: null,
    kind: "inverter", maker: "Fronius", makerKeys: ["FRONIUS"], family: "Symo GEN24 Plus", familyKeys: ["SYMOGEN24"],
    rating: 10, hybrid: true,
    params: {
      acW: v(10000, "W"), maxAcVA: v(10000, "VA"), ratedAcA: v(14.5, "A"), maxAcA: v(16.4, "A"),
      maxPvInputW: v(10300, "W"), maxPvW: v(15000, "Wp"), maxPvKind: "generator",
      phases: v(3, ""), gridV: v(null, "V", { printed: "3~NPE 400/230 V, 3~NPE 380/220 V" }),
      // "DC input voltage range 80-1000 V"; "MPP voltage range 278-800 V" is where it gives full power, "usable MPP voltage range 80-800 V"
      maxDcV: v(1000, "V"), startV: v(80, "V"), ratedDcV: v(610, "V"),
      mpptMinV: v(80, "V"), mpptMaxV: v(800, "V"), fullLoadMinV: v(278, "V"), fullLoadMaxV: v(800, "V"),
      mpptCount: v(2, ""),
      effMaxPct: v(98.2, "%"), effEuPct: v(97.9, "%"),
    },
    // per tracker (MPPT 1 / MPPT 2): max. input current 25 / 12.5 A, module array short-circuit current 40 / 20 A, DC connections 2 / 1
    mppts: [tracker(25, 40, 2), tracker(12.5, 20, 1)],
    source: "fronius-symo-gen24-10-plus-page", status: "verified", caveats: ["full_load_mppt_range"],
  },
  // per model: label, AC kW, recommended max PV input power Wp, [min PV input V, start-up V], MPPT minimum V, trackers, max AC output A,
  // [max efficiency %, European efficiency %]
  sungrow("5.0", 5, 7500, [150, 180], 150, [tracker(13.5, 18, 1), tracker(13.5, 18, 1)], 7.6, [98, 97.2]),
  sungrow("6.0", 6, 9000, [200, 250], 200, [tracker(13.5, 18, 1), tracker(13.5, 18, 1)], 9.1, [98.2, 97.5]),
  sungrow("8.0", 8, 12000, [200, 250], 200, [tracker(13.5, 18, 1), tracker(13.5, 18, 1)], 12.1, [98.4, 97.9]),
  sungrow("10", 10, 15000, [200, 250], 200, [tracker(13.5, 18, 1), tracker(27, 36, 2)], 15.2, [98.4, 97.9]),
];
