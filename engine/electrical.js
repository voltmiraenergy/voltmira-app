/**
 * engine/electrical.js — a string-sizing SCREENING: do these modules, in this layout, fit this inverter's limits?
 *
 * It is a screening, not a design verification, and it says so. It answers with the numbers the person gave (each one graded by the
 * caller: typed, or from a datasheet later), never with defaults, never with a representative panel. A parameter it needs and does not
 * have makes that check "incomplete" and names the parameter; it is never filled in.
 *
 * TEMPERATURES ARE NOT SILENTLY CHOSEN. The main result of a voltage check is a MARGIN: the temperature at which the string reaches
 * the limit. A design temperature (the installer's, or one the person enters) is only used to say whether that margin is enough; with
 * none, the check shows a ladder of temperatures and the outcome stays "attention" (ask which temperature was used).
 *
 * RECORDED TEMPERATURES (since 2026-12-12, `climate`). Without the installer's design temperature, the coldest and hottest air
 * temperatures recorded at the site (NASA POWER, public data) stand in, each labelled as what it is:
 *   cold   the string must stay within its limit down to CLIMATE_MARGIN_K below the coldest recorded temperature to be "ok", because the
 *          recorded value is a smoothed reanalysis, warmer than the true extremes. Over the limit AT the recorded temperature itself is
 *          a "problem": the site has already been that cold.
 *   hot    the cell temperature is modelled: the hottest recorded air temperature plus the module's NOCT rise scaled to full sun,
 *          Tcell = Tair + (NOCT - 20) x 1000 / 800. A model can ask a question, never make a red finding: below the MPPT window at that
 *          temperature is "attention" (the inverter loses power on the hottest hours; nothing is damaged).
 *
 * PER-TRACKER CURRENTS (`inverter.trackers`). An inverter's MPP trackers each have their own current limits and string connectors; a
 * tracker's limit is never added to another's. The strings are spread over the trackers in the way that leaves the most headroom
 * (assignStrings), and each tracker is checked on its own.
 *
 *   Voc(T) = N x Voc_stc x (1 + tcVoc/100 x (T - 25))         cold: the string's highest open-circuit voltage
 *   Vmp(T) = N x Vmp_stc x (1 + tcVmp/100 x (T - 25))         hot: lowest operating voltage; cold: highest
 *   the temperature at which a limit is reached:  T = 25 + (limit / (N x V_stc) - 1) / (tc/100)
 *
 * What it does not do (the check's own limitations, shown with every result): irradiance enhancement and low-temperature current
 * margins (it reports the plain ratio and asks which factor was applied), cable sizing, protection devices, shading, mismatch, the
 * applicable design standard and the site's design temperatures. No standard or clause is cited here.
 *
 * Also here: temperature coefficients printed in mV/K or V/K converted to %/K with the datasheet's own Voc (tcToPct), the AC output
 * current from the inverter's power and phases (acCurrent), and, when the offer does not say how the panels are wired, whether ANY
 * wiring of them passes this screening (feasibleLayouts).
 *
 * Pure; no I/O.
 */

/** The version of these formulas and limits, recorded in every run manifest. Move it with any change to a formula, a threshold or a ladder. */
export const ELEC_VERSION = "2026-12-12.1";
export const T_STC = 25;
export const LADDER_COLD = [-30, -25, -20, -15, -10, 0];
export const LADDER_HOT = [50, 60, 70, 80];
/** Within this share of a limit a result is "attention" rather than "ok". */
export const NEAR = { voltage: 0.03, current: 0.05, power: 0.0 };
/** A string checked against the coldest RECORDED temperature is "ok" only if it stays within its limit this many kelvin colder still. */
export const CLIMATE_MARGIN_K = 10;
/** NOCT is the cell temperature at 800 W/m2 and 20 C air; the hot cell temperature is taken at full sun, 1000 W/m2. */
export const NOCT_AMBIENT_C = 20;
export const NOCT_IRRADIANCE = 800;
export const FULL_SUN = 1000;
/** The grid's voltage in Moldova: 230 V phase to neutral, 400 V between phases. */
export const GRID_V = { single: 230, three: 400 };

const r1 = (v) => Math.round(v * 10) / 10;
const r2 = (v) => Math.round(v * 100) / 100;
const pos = (v) => (v != null && v !== "" && Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : null);
/** A temperature coefficient in %/K: it must be given and negative (a positive one is a missing minus sign, not a different module). */
const tc = (v) => (v != null && v !== "" && Number.isFinite(Number(v)) && Number(v) < 0 ? Number(v) : null);
const temp = (v) => (v != null && v !== "" && Number.isFinite(Number(v)) && Number(v) > -80 && Number(v) < 150 ? Number(v) : null);

/**
 * A temperature coefficient in %/K from the unit the datasheet prints it in. A step of one degree Celsius is a step of one kelvin, so
 * "%/C" is "%/K"; mV/K and V/K are converted with the module's own Voc (refV), never with a typical one. null when the unit is not a
 * voltage or percentage unit, when refV is needed and missing, or when the result is not negative (a coefficient of a module's voltage
 * is always negative).
 */
export function tcToPct(value, unit, refV) {
  const x = value == null || value === "" ? NaN : Number(value);
  if (!Number.isFinite(x)) return null;
  const u = String(unit || "").replace("°C", "K").replace(/^%\/C$/, "%/K");
  let pct;
  if (u === "%/K") pct = x;
  else if (u === "mV/K" || u === "V/K") {
    const ref = pos(refV);
    if (ref == null) return null;
    pct = ((u === "mV/K" ? x / 1000 : x) / ref) * 100;
  } else return null;
  return pct < 0 ? Math.round(pct * 10000) / 10000 : null;
}

/** The modelled cell temperature at full sun on the hottest recorded day: Tair + (NOCT - 20) x 1000 / 800. null without either value. */
export function hotCellTemp({ ambientC, noctC }) {
  const a = temp(ambientC), n = pos(noctC);
  if (a == null || n == null) return null;
  return r1(a + (n - NOCT_AMBIENT_C) * (FULL_SUN / NOCT_IRRADIANCE));
}

/** The AC current at the inverter's rated power: P / 230 V on one phase, P / (sqrt(3) x 400 V) on three. null for anything else. */
export function acCurrent({ acKw, phases }) {
  const p = pos(acKw), ph = Number(phases);
  if (p == null || (ph !== 1 && ph !== 3)) return null;
  return r1(ph === 1 ? (p * 1000) / GRID_V.single : (p * 1000) / (Math.sqrt(3) * GRID_V.three));
}

/** A tracker as the checks use it: its current limits (either may be unknown) and how many strings it takes (null when not printed). */
const trackerOf = (t) => ({ maxInputA: pos(t && t.maxInputA), maxIscA: pos(t && t.maxIscA), strings: Number.isInteger(t && t.strings) && t.strings >= 1 ? t.strings : null });

/**
 * How `strings` strings of one module sit on the inverter's trackers: every way of putting strings on each tracker that adds up to the
 * total (on exactly `used` trackers when that is known, never more strings on a tracker than it has connectors), and of those the one
 * that leaves the most current headroom on its busiest tracker. When no way respects the connectors, the connectors are set aside and
 * `overConnectors` says so. null when there is no tracker or no string.
 * @returns {null | { split: number[], overConnectors: boolean, util: number }}
 */
export function assignStrings({ trackers, strings, used = null, iscA = null, impA = null }) {
  const T = Array.isArray(trackers) ? trackers.map(trackerOf) : [];
  const S = Number.isInteger(strings) && strings >= 1 ? strings : null;
  if (!T.length || S == null || S > 60) return null;
  // a number of inputs the inverter does not have, or more inputs than strings, is not a constraint this can honour (the MPPT count check says so)
  const U = Number.isInteger(used) && used >= 1 && used <= T.length && used <= S ? used : null;
  const loadOf = (k, s) => {
    if (!s) return 0;
    const t = T[k];
    const a = iscA && t.maxIscA ? (s * iscA) / t.maxIscA : 0;
    const b = impA && t.maxInputA ? (s * impA) / t.maxInputA : 0;
    return Math.max(a, b);
  };
  const search = (respectConnectors) => {
    let best = null;
    const cur = new Array(T.length).fill(0);
    const walk = (i, left) => {
      if (i === T.length) {
        if (left !== 0) return;
        const n = cur.filter((x) => x > 0).length;
        if (U != null && n !== U) return;
        const util = Math.max(...cur.map((s, k) => loadOf(k, s)));
        // as much headroom as possible; then as many trackers as possible (each string tracked on its own); then input 1 filled first
        if (!best || util < best.util - 1e-9 || (Math.abs(util - best.util) <= 1e-9 && n > best.n)) best = { split: [...cur], util, n };
        return;
      }
      const cap = respectConnectors && T[i].strings != null ? T[i].strings : left;
      // the most strings on the first inputs first, so that of equally good ways the one that fills input 1 first is kept
      for (let s = Math.min(cap, left); s >= 0; s--) { cur[i] = s; walk(i + 1, left - s); }
      cur[i] = 0;
    };
    walk(0, S);
    return best;
  };
  const clean = (b) => ({ split: b.split, util: b.util });
  const kept = search(true);
  if (kept) return { ...clean(kept), overConnectors: false };
  const loose = search(false);
  return loose ? { ...clean(loose), overConnectors: true } : null;
}

/** The voltage of a string of n modules at a cell temperature. */
export function stringVoltage({ n, vStc, tcPct, tempC }) {
  return n * vStc * (1 + (tcPct / 100) * (tempC - T_STC));
}

/** The cell temperature at which a string of n modules is exactly at a voltage limit. */
export function tempAtVoltage({ n, vStc, tcPct, limitV }) {
  return T_STC + (limitV / (n * vStc) - 1) / (tcPct / 100);
}

/** The names the form and the questions use for each parameter (the same strings the assessment lists as missing). */
export const PARAM = {
  voc: "module.voc", vmp: "module.vmp", isc: "module.isc", imp: "module.imp", pmax: "module.pmax",
  tcVoc: "module.tcVocPct", tcVmp: "module.tcVmpPct", maxSystemV: "module.maxSystemV",
  maxDcV: "inverter.maxDcV", mpptMin: "inverter.mpptMinV", mpptMax: "inverter.mpptMaxV", maxInputA: "inverter.maxInputA", maxIscA: "inverter.maxIscA", maxDcKw: "inverter.maxDcKw",
  n: "layout.modulesPerString", par: "layout.stringsPerMppt", used: "layout.mpptsUsed", strings: "layout.strings",
};
/** Which of these parameters are missing, by their public names. */
const need = (have, keys) => keys.filter((k) => have[k] == null).map((k) => PARAM[k] || k);

/**
 * @param {object} p
 * @param {object} p.module    { voc, vmp, isc, imp, pmax (W), tcVocPct, tcVmpPct, tcPmaxPct, noct, maxSystemV }
 * @param {object} p.inverter  { maxDcV, mpptMinV, mpptMaxV, maxInputA, maxIscA, maxDcKw, acKw, trackers? }  trackers: one
 *                             { maxInputA, maxIscA, strings } per MPP tracker; with them the currents are checked tracker by tracker
 * @param {object} p.layout    { modulesPerString, stringsPerMppt, mpptsUsed, strings? }  strings: the total number of strings, when the
 *                             offer gives that instead of strings per input
 * @param {object} [p.design]  { coldC, hotCellC }  the installer's or the person's design temperatures; absent means none were given
 * @param {object} [p.climate] { coldC, hotCellC }  the coldest recorded air temperature and the modelled hot cell temperature at the site,
 *                             used only where no design temperature was given, under the rules in the header
 * @param {object} [p.context] { coldMinC, hotMaxC }  historical extremes at the site: shown beside the margin, never used as a design value
 * @returns {{ layout: object, checks: Array<{ id:string, result:"ok"|"attention"|"problem"|"incomplete", missing:string[], values:object }> }}
 */
export function screenStrings({ module: m = {}, inverter: inv = {}, layout: l = {}, design = {}, climate = {}, context = {} }) {
  const whole = (v) => (v != null && v !== "" && Number.isInteger(Number(v)) && Number(v) >= 1 ? Number(v) : null);
  const n = whole(l.modulesPerString), par = whole(l.stringsPerMppt), used = whole(l.mpptsUsed);
  const trackers = Array.isArray(inv.trackers) && inv.trackers.length ? inv.trackers.map(trackerOf) : null;
  // the total number of strings: as the offer gives it, or strings per input x inputs used
  const strings = whole(l.strings) ?? (par && used ? par * used : null);
  const P = {
    voc: pos(m.voc), vmp: pos(m.vmp), isc: pos(m.isc), imp: pos(m.imp), pmax: pos(m.pmax),
    tcVoc: tc(m.tcVocPct), tcVmp: tc(m.tcVmpPct), tcPmax: tc(m.tcPmaxPct), noct: pos(m.noct), maxSystemV: pos(m.maxSystemV),
    maxDcV: pos(inv.maxDcV), mpptMin: pos(inv.mpptMinV), mpptMax: pos(inv.mpptMaxV), maxInputA: pos(inv.maxInputA), maxIscA: pos(inv.maxIscA), maxDcKw: pos(inv.maxDcKw), acKw: pos(inv.acKw),
    n, par, used, strings, coldC: temp(design.coldC), hotCellC: temp(design.hotCellC),
    // the recorded temperatures stand in only where the installer's are not given
    recCold: temp(design.coldC) == null ? temp(climate.coldC) : null, recHot: temp(design.hotCellC) == null ? temp(climate.hotCellC) : null,
  };
  const checks = [];
  const add = (id, result, missing, values) => checks.push({ id, result, missing, values });
  const worst = (rs) => (rs.includes("problem") ? "problem" : rs.includes("attention") ? "attention" : "ok");

  // 1. the highest open-circuit voltage against the inverter's and the module's limits
  {
    const miss = need({ voc: P.voc, tcVoc: P.tcVoc, n: P.n, maxDcV: P.maxDcV }, ["voc", "tcVoc", "n", "maxDcV"]);
    if (miss.length) add("voc_cold", "incomplete", miss, {});
    else {
      const limits = [{ name: "inverter", volts: P.maxDcV }, ...(P.maxSystemV ? [{ name: "module", volts: P.maxSystemV }] : [])];
      const lowest = limits.reduce((a, b) => (b.volts < a.volts ? b : a));
      const stc = P.n * P.voc;
      const marginTempC = tempAtVoltage({ n: P.n, vStc: P.voc, tcPct: P.tcVoc, limitV: lowest.volts });
      const at = (t) => r1(stringVoltage({ n: P.n, vStc: P.voc, tcPct: P.tcVoc, tempC: t }));
      const ladder = LADDER_COLD.map((t) => ({ tempC: t, volts: at(t), over: at(t) > lowest.volts }));
      let result = "attention", atDesign = null, tempSource = null;
      if (P.coldC != null) {
        const v = at(P.coldC);
        atDesign = { tempC: P.coldC, volts: v, marginV: r1(lowest.volts - v), marginPct: r1(((lowest.volts - v) / lowest.volts) * 100) };
        result = v > lowest.volts ? "problem" : v > lowest.volts * (1 - NEAR.voltage) ? "attention" : "ok";
        tempSource = "installer";
      } else if (P.recCold != null) {
        // over the limit at a temperature the site has recorded is demonstrated; "ok" needs CLIMATE_MARGIN_K of room below it
        const v = at(P.recCold);
        atDesign = { tempC: P.recCold, volts: v, marginV: r1(lowest.volts - v), marginPct: r1(((lowest.volts - v) / lowest.volts) * 100) };
        result = v > lowest.volts ? "problem" : marginTempC > P.recCold - CLIMATE_MARGIN_K ? "attention" : "ok";
        tempSource = "recorded";
      }
      add("voc_cold", result, [], {
        stringVocStc: r1(stc), limits, limitingName: lowest.name, limitV: lowest.volts, marginTempC: r1(marginTempC), atDesign, ladder,
        context: context.coldMinC != null ? { coldMinC: context.coldMinC } : null, designGiven: P.coldC != null, tempSource,
        ...(tempSource === "recorded" ? { climateMarginK: CLIMATE_MARGIN_K } : {}),
        moduleLimitGiven: !!P.maxSystemV,
      });
    }
  }

  // 2. the lowest operating voltage, hot, against the MPPT window's bottom
  {
    const miss = need({ vmp: P.vmp, tcVmp: P.tcVmp, n: P.n, mpptMin: P.mpptMin }, ["vmp", "tcVmp", "n", "mpptMin"]);
    if (miss.length) {
      // without the Vmp coefficient the Voc and Pmax ones give an indicative spread, never a verdict
      const ind = P.vmp && P.n && P.mpptMin ? [P.tcVoc, P.tcPmax].filter((x) => x != null).map((c) => r1(tempAtVoltage({ n: P.n, vStc: P.vmp, tcPct: c, limitV: P.mpptMin }))) : [];
      // (the Voc and Pmax coefficients are the module's own; they bracket the Vmp one only roughly, so this is shown as indicative)
      add("vmp_hot", "incomplete", miss, ind.length ? { indicativeMarginTempC: [Math.min(...ind), Math.max(...ind)] } : {});
    } else {
      const marginTempC = tempAtVoltage({ n: P.n, vStc: P.vmp, tcPct: P.tcVmp, limitV: P.mpptMin });
      const at = (t) => r1(stringVoltage({ n: P.n, vStc: P.vmp, tcPct: P.tcVmp, tempC: t }));
      const ladder = LADDER_HOT.map((t) => ({ tempC: t, volts: at(t), under: at(t) < P.mpptMin }));
      let result = "attention", atDesign = null, tempSource = null;
      if (P.hotCellC != null) {
        const v = at(P.hotCellC);
        atDesign = { tempC: P.hotCellC, volts: v, marginV: r1(v - P.mpptMin), marginPct: r1(((v - P.mpptMin) / P.mpptMin) * 100) };
        result = v < P.mpptMin ? "problem" : v < P.mpptMin * (1 + NEAR.voltage) ? "attention" : "ok";
        tempSource = "installer";
      } else if (P.recHot != null) {
        // a modelled cell temperature: below the window is a question (power lost on the hottest hours), never a red finding
        const v = at(P.recHot);
        atDesign = { tempC: P.recHot, volts: v, marginV: r1(v - P.mpptMin), marginPct: r1(((v - P.mpptMin) / P.mpptMin) * 100) };
        result = v < P.mpptMin * (1 + NEAR.voltage) ? "attention" : "ok";
        tempSource = "recorded";
      }
      add("vmp_hot", result, [], { stringVmpStc: r1(P.n * P.vmp), limitV: P.mpptMin, marginTempC: r1(marginTempC), atDesign, ladder, designGiven: P.hotCellC != null, tempSource, noct: P.noct });
    }
  }

  // 3. the highest operating voltage, cold, against the MPPT window's top (a production limit, not a damage limit)
  {
    const miss = need({ vmp: P.vmp, tcVmp: P.tcVmp, n: P.n, mpptMax: P.mpptMax }, ["vmp", "tcVmp", "n", "mpptMax"]);
    if (miss.length) add("vmp_cold", "incomplete", miss, {});
    else {
      const marginTempC = tempAtVoltage({ n: P.n, vStc: P.vmp, tcPct: P.tcVmp, limitV: P.mpptMax });
      let result = "attention", atDesign = null, tempSource = null;
      const cold = P.coldC != null ? P.coldC : P.recCold;
      if (cold != null) {
        const v = r1(stringVoltage({ n: P.n, vStc: P.vmp, tcPct: P.tcVmp, tempC: cold }));
        atDesign = { tempC: cold, volts: v, marginV: r1(P.mpptMax - v), marginPct: r1(((P.mpptMax - v) / P.mpptMax) * 100) };
        result = v > P.mpptMax ? "attention" : v > P.mpptMax * (1 - NEAR.voltage) ? "attention" : "ok";
        tempSource = P.coldC != null ? "installer" : "recorded";
      }
      add("vmp_cold", result, [], { stringVmpStc: r1(P.n * P.vmp), limitV: P.mpptMax, marginTempC: r1(marginTempC), atDesign, designGiven: P.coldC != null, tempSource });
    }
  }

  // 4 and 5 with the inverter's trackers: the strings spread the way that leaves most headroom, each tracker against its own limits
  const arranged = trackers && P.strings ? assignStrings({ trackers, strings: P.strings, used: P.used, iscA: P.isc, impA: P.imp }) : null;
  // the short-circuit limit is a withstand limit (over it: "problem"); the operating maximum is where the inverter starts limiting the
  // current (over it: "attention", power is lost on that input)
  const perTracker = (key, perString) => {
    const rows = arranged.split.map((s, k) => ({ input: k + 1, strings: s, totalA: r2(s * perString), limitA: trackers[k][key] })).filter((x) => x.strings > 0);
    const known = rows.filter((x) => x.limitA != null);
    if (!known.length) return null;
    const worstRow = known.reduce((a, b) => (b.totalA / b.limitA > a.totalA / a.limitA ? b : a));
    const over = known.some((x) => x.totalA > x.limitA), near = known.some((x) => x.totalA > x.limitA * (1 - NEAR.current));
    return {
      result: over && key === "maxIscA" ? "problem" : over || near || arranged.overConnectors ? "attention" : "ok",
      values: { strings: P.strings, perTracker: rows, totalA: worstRow.totalA, limitA: worstRow.limitA, headroomPct: r1(((worstRow.limitA - worstRow.totalA) / worstRow.limitA) * 100), overConnectors: arranged.overConnectors, input: worstRow.input },
    };
  };
  if (trackers) {
    for (const [id, cur, key, curName, limName] of [["isc", P.isc, "maxIscA", "isc", "maxIscA"], ["imp", P.imp, "maxInputA", "imp", "maxInputA"]]) {
      const miss = need({ [curName]: cur, strings: P.strings }, [curName, "strings"]);
      const t = !miss.length && arranged ? perTracker(key, cur) : null;
      if (miss.length) add(id, "incomplete", miss, {});
      else if (!t) add(id, "incomplete", [PARAM[limName]], {});
      else add(id, t.result, [], { ...t.values, [id === "isc" ? "iscA" : "impA"]: cur });
    }
  }

  // 4. short-circuit current of the strings on one MPPT against the inverter's short-circuit limit
  if (!trackers) {
    const miss = need({ isc: P.isc, par: P.par, maxIscA: P.maxIscA }, ["isc", "par", "maxIscA"]);
    if (miss.length) add("isc", "incomplete", miss, {});
    else {
      const total = P.par * P.isc;
      add("isc", total > P.maxIscA ? "problem" : total > P.maxIscA * (1 - NEAR.current) ? "attention" : "ok", [], { strings: P.par, iscA: P.isc, totalA: r2(total), limitA: P.maxIscA, headroomPct: r1(((P.maxIscA - total) / P.maxIscA) * 100) });
    }
  }

  // 5. operating current against the inverter's input current
  if (!trackers) {
    const miss = need({ imp: P.imp, par: P.par, maxInputA: P.maxInputA }, ["imp", "par", "maxInputA"]);
    if (miss.length) add("imp", "incomplete", miss, {});
    else {
      const total = P.par * P.imp;
      // over the input's operating maximum the inverter limits the current and power is lost; nothing is damaged, so it is a question
      add("imp", total > P.maxInputA * (1 - NEAR.current) ? "attention" : "ok", [], { strings: P.par, impA: P.imp, totalA: r2(total), limitA: P.maxInputA, headroomPct: r1(((P.maxInputA - total) / P.maxInputA) * 100) });
    }
  }

  // 6. the array's power against the inverter's maximum DC power, and the DC/AC ratio as a stated fact
  {
    const modules = P.n && P.strings ? P.n * P.strings : null;
    // the number of strings: by its own name when the trackers are known (the offer gives a total), else as strings per input and inputs used
    const missStrings = P.strings ? [] : trackers ? [PARAM.strings] : need({ par: P.par, used: P.used }, ["par", "used"]);
    const miss = [...need({ pmax: P.pmax, n: P.n }, ["pmax", "n"]), ...missStrings, ...need({ maxDcKw: P.maxDcKw }, ["maxDcKw"])];
    if (miss.length) add("dc_power", "incomplete", miss, {});
    else {
      const arrayKw = (modules * P.pmax) / 1000;
      add("dc_power", arrayKw > P.maxDcKw ? "attention" : "ok", [], {
        modules, arrayKw: r2(arrayKw), limitKw: P.maxDcKw, ratioToLimit: r2(arrayKw / P.maxDcKw), dcAc: P.acKw ? r2(arrayKw / P.acKw) : null,
      });
    }
  }

  return { layout: { modulesPerString: P.n, stringsPerMppt: P.par, mpptsUsed: P.used, strings: P.strings, modules: P.n && P.strings ? P.n * P.strings : null }, checks, worst: worst(checks.filter((c) => c.result !== "incomplete").map((c) => c.result)) };
}

/**
 * When the offer does not say how the panels are wired: which ways of wiring `panels` modules to this inverter pass the screening above.
 * A string length n passes when, at the cold temperature (less CLIMATE_MARGIN_K when it is a recorded one), its open-circuit voltage stays
 * within the lower of the inverter's and the module's limits, at the hot cell temperature its operating voltage stays above the MPPT
 * window's bottom (with the NEAR margin), and at 25 C it is inside the window. A tracker takes strings of one length, as many as its
 * connectors allow (up to six when they are not printed) while its short-circuit limit holds; the operating-current limit only costs
 * power (the "imp" check says so) and does not rule a wiring out. Every tracker may differ. A wiring moved onto an identical tracker is
 * counted once, on the first inputs.
 * @returns {{ status: "found"|"none"|"incomplete", missing: string[], lengths: number[], layouts: Array<Array<{input:number, n:number, strings:number}>>, count: number }}
 */
export function feasibleLayouts({ module: m = {}, inverter: inv = {}, panels, coldC, hotCellC, coldIsRecorded = true, maxExamples = 3 }) {
  const P = {
    voc: pos(m.voc), vmp: pos(m.vmp), isc: pos(m.isc), imp: pos(m.imp), tcVoc: tc(m.tcVocPct), tcVmp: tc(m.tcVmpPct), maxSystemV: pos(m.maxSystemV),
    maxDcV: pos(inv.maxDcV), mpptMin: pos(inv.mpptMinV), mpptMax: pos(inv.mpptMaxV),
  };
  const trackers = Array.isArray(inv.trackers) && inv.trackers.length ? inv.trackers.map(trackerOf) : null;
  const N = Number.isInteger(panels) && panels >= 1 ? panels : null;
  const cold = temp(coldC), hot = temp(hotCellC);
  const miss = need(P, ["voc", "vmp", "isc", "imp", "tcVoc", "tcVmp", "maxDcV", "mpptMin", "mpptMax"]);
  if (!trackers) miss.push("inverter.trackers");
  if (N == null) miss.push("panels");
  if (cold == null) miss.push("design.coldC");
  if (hot == null) miss.push("design.hotCellC");
  if (miss.length) return { status: "incomplete", missing: miss, lengths: [], layouts: [], count: 0 };
  const limitV = P.maxSystemV ? Math.min(P.maxDcV, P.maxSystemV) : P.maxDcV;
  const coldUse = coldIsRecorded ? cold - CLIMATE_MARGIN_K : cold;
  const passes = (n) => stringVoltage({ n, vStc: P.voc, tcPct: P.tcVoc, tempC: coldUse }) <= limitV
    && stringVoltage({ n, vStc: P.vmp, tcPct: P.tcVmp, tempC: hot }) >= P.mpptMin * (1 + NEAR.voltage)
    && n * P.vmp <= P.mpptMax;
  const lengths = [];
  for (let n = 1; n <= Math.min(N, 60); n++) if (passes(n)) lengths.push(n);
  // per tracker: (n, s) pairs whose current fits that tracker
  const fits = (t, s) => !t.maxIscA || s * P.isc <= t.maxIscA;
  const options = trackers.map((t) => {
    const out = [];
    for (let s = 1; s <= (t.strings || 6); s++) if (fits(t, s)) for (const n of lengths) out.push({ n, s });
    return out;
  });
  const found = [];
  let count = 0;
  const cur = [];
  // the same wiring moved onto an identical tracker is the same wiring: keep the copy on the first inputs (found first, see below)
  const sig = (t) => `${t.maxIscA}/${t.maxInputA}/${t.strings}`;
  const seen = new Set();
  const walk = (i, left) => {
    if (count > 5000) return;
    if (i === trackers.length) {
      if (left === 0 && cur.some(Boolean)) {
        const key = cur.map((o, k) => (o ? `${sig(trackers[k])}:${o.n}x${o.s}` : null)).filter(Boolean).sort().join("|");
        if (seen.has(key)) return;
        seen.add(key);
        count++;
        found.push(cur.map((o, k) => (o ? { input: k + 1, n: o.n, strings: o.s } : null)).filter(Boolean));
      }
      return;
    }
    // this input used first, then left empty: of equal layouts, the one on the first inputs is found first
    for (const o of options[i]) if (o.n * o.s <= left) { cur[i] = o; walk(i + 1, left - o.n * o.s); }
    cur[i] = null; walk(i + 1, left);
  };
  walk(0, N);
  // the simplest first: one string length, then fewest strings, then fewest trackers
  const rank = (lay) => [new Set(lay.map((x) => x.n)).size, lay.reduce((a, x) => a + x.strings, 0), lay.length];
  found.sort((a, b) => { const ra = rank(a), rb = rank(b); for (let k = 0; k < ra.length; k++) if (ra[k] !== rb[k]) return ra[k] - rb[k]; return 0; });
  return { status: found.length ? "found" : "none", missing: [], lengths, layouts: found.slice(0, maxExamples), count };
}
