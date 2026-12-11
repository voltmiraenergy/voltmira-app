/**
 * engine/electrical.js — a string-sizing SCREENING: do these modules, in this layout, fit this inverter's limits?
 *
 * It is a screening, not a design verification, and it says so. It answers with the numbers the person gave (each one graded by the
 * caller: typed, or from a datasheet later), never with defaults, never with a representative panel. A parameter it needs and does not
 * have makes that check "incomplete" and names the parameter; it is never filled in.
 *
 * TEMPERATURES ARE NOT SILENTLY CHOSEN. The main result of a voltage check is a MARGIN: the temperature at which the string reaches
 * the limit. A design temperature (the installer's, or one the person enters) is only used to say whether that margin is enough; with
 * none, the check shows a ladder of temperatures and the outcome stays "attention" (ask which temperature was used). Historical
 * weather extremes for the site are context for the person to read, never a design temperature.
 *
 *   Voc(T) = N x Voc_stc x (1 + tcVoc/100 x (T - 25))         cold: the string's highest open-circuit voltage
 *   Vmp(T) = N x Vmp_stc x (1 + tcVmp/100 x (T - 25))         hot: lowest operating voltage; cold: highest
 *   the temperature at which a limit is reached:  T = 25 + (limit / (N x V_stc) - 1) / (tc/100)
 *
 * What it does not do (the check's own limitations, shown with every result): irradiance enhancement and low-temperature current
 * margins (it reports the plain ratio and asks which factor was applied), cable sizing, protection devices, shading, mismatch, the
 * applicable design standard and the site's design temperatures. No standard or clause is cited here.
 *
 * Pure; no I/O.
 */

/** The version of these formulas and limits, recorded in every run manifest. Move it with any change to a formula, a threshold or a ladder. */
export const ELEC_VERSION = "2026-12-11.1";
export const T_STC = 25;
export const LADDER_COLD = [-30, -25, -20, -15, -10, 0];
export const LADDER_HOT = [50, 60, 70, 80];
/** Within this share of a limit a result is "attention" rather than "ok". */
export const NEAR = { voltage: 0.03, current: 0.05, power: 0.0 };

const r1 = (v) => Math.round(v * 10) / 10;
const r2 = (v) => Math.round(v * 100) / 100;
const pos = (v) => (v != null && v !== "" && Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : null);
/** A temperature coefficient in %/K: it must be given and negative (a positive one is a missing minus sign, not a different module). */
const tc = (v) => (v != null && v !== "" && Number.isFinite(Number(v)) && Number(v) < 0 ? Number(v) : null);
const temp = (v) => (v != null && v !== "" && Number.isFinite(Number(v)) && Number(v) > -80 && Number(v) < 150 ? Number(v) : null);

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
  n: "layout.modulesPerString", par: "layout.stringsPerMppt", used: "layout.mpptsUsed",
};
/** Which of these parameters are missing, by their public names. */
const need = (have, keys) => keys.filter((k) => have[k] == null).map((k) => PARAM[k] || k);

/**
 * @param {object} p
 * @param {object} p.module    { voc, vmp, isc, imp, pmax (W), tcVocPct, tcVmpPct, tcPmaxPct, noct, maxSystemV }
 * @param {object} p.inverter  { maxDcV, mpptMinV, mpptMaxV, maxInputA, maxIscA, maxDcKw, acKw }
 * @param {object} p.layout    { modulesPerString, stringsPerMppt, mpptsUsed }
 * @param {object} [p.design]  { coldC, hotCellC }  the installer's or the person's design temperatures; absent means none were given
 * @param {object} [p.context] { coldMinC, hotMaxC }  historical extremes at the site: shown beside the margin, never used as a design value
 * @returns {{ layout: object, checks: Array<{ id:string, result:"ok"|"attention"|"problem"|"incomplete", missing:string[], values:object }> }}
 */
export function screenStrings({ module: m = {}, inverter: inv = {}, layout: l = {}, design = {}, context = {} }) {
  const n = Number.isInteger(Number(l.modulesPerString)) && Number(l.modulesPerString) >= 1 ? Number(l.modulesPerString) : null;
  const par = Number.isInteger(Number(l.stringsPerMppt)) && Number(l.stringsPerMppt) >= 1 ? Number(l.stringsPerMppt) : null;
  const used = Number.isInteger(Number(l.mpptsUsed)) && Number(l.mpptsUsed) >= 1 ? Number(l.mpptsUsed) : null;
  const P = {
    voc: pos(m.voc), vmp: pos(m.vmp), isc: pos(m.isc), imp: pos(m.imp), pmax: pos(m.pmax),
    tcVoc: tc(m.tcVocPct), tcVmp: tc(m.tcVmpPct), tcPmax: tc(m.tcPmaxPct), noct: pos(m.noct), maxSystemV: pos(m.maxSystemV),
    maxDcV: pos(inv.maxDcV), mpptMin: pos(inv.mpptMinV), mpptMax: pos(inv.mpptMaxV), maxInputA: pos(inv.maxInputA), maxIscA: pos(inv.maxIscA), maxDcKw: pos(inv.maxDcKw), acKw: pos(inv.acKw),
    n, par, used, coldC: temp(design.coldC), hotCellC: temp(design.hotCellC),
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
      let result = "attention", atDesign = null;
      if (P.coldC != null) {
        const v = at(P.coldC);
        atDesign = { tempC: P.coldC, volts: v, marginV: r1(lowest.volts - v), marginPct: r1(((lowest.volts - v) / lowest.volts) * 100) };
        result = v > lowest.volts ? "problem" : v > lowest.volts * (1 - NEAR.voltage) ? "attention" : "ok";
      }
      add("voc_cold", result, [], {
        stringVocStc: r1(stc), limits, limitingName: lowest.name, limitV: lowest.volts, marginTempC: r1(marginTempC), atDesign, ladder,
        context: context.coldMinC != null ? { coldMinC: context.coldMinC } : null, designGiven: P.coldC != null,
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
      let result = "attention", atDesign = null;
      if (P.hotCellC != null) {
        const v = at(P.hotCellC);
        atDesign = { tempC: P.hotCellC, volts: v, marginV: r1(v - P.mpptMin), marginPct: r1(((v - P.mpptMin) / P.mpptMin) * 100) };
        result = v < P.mpptMin ? "problem" : v < P.mpptMin * (1 + NEAR.voltage) ? "attention" : "ok";
      }
      add("vmp_hot", result, [], { stringVmpStc: r1(P.n * P.vmp), limitV: P.mpptMin, marginTempC: r1(marginTempC), atDesign, ladder, designGiven: P.hotCellC != null, noct: P.noct });
    }
  }

  // 3. the highest operating voltage, cold, against the MPPT window's top (a production limit, not a damage limit)
  {
    const miss = need({ vmp: P.vmp, tcVmp: P.tcVmp, n: P.n, mpptMax: P.mpptMax }, ["vmp", "tcVmp", "n", "mpptMax"]);
    if (miss.length) add("vmp_cold", "incomplete", miss, {});
    else {
      const marginTempC = tempAtVoltage({ n: P.n, vStc: P.vmp, tcPct: P.tcVmp, limitV: P.mpptMax });
      let result = "attention", atDesign = null;
      if (P.coldC != null) {
        const v = r1(stringVoltage({ n: P.n, vStc: P.vmp, tcPct: P.tcVmp, tempC: P.coldC }));
        atDesign = { tempC: P.coldC, volts: v, marginV: r1(P.mpptMax - v), marginPct: r1(((P.mpptMax - v) / P.mpptMax) * 100) };
        result = v > P.mpptMax ? "attention" : v > P.mpptMax * (1 - NEAR.voltage) ? "attention" : "ok";
      }
      add("vmp_cold", result, [], { stringVmpStc: r1(P.n * P.vmp), limitV: P.mpptMax, marginTempC: r1(marginTempC), atDesign, designGiven: P.coldC != null });
    }
  }

  // 4. short-circuit current of the strings on one MPPT against the inverter's short-circuit limit
  {
    const miss = need({ isc: P.isc, par: P.par, maxIscA: P.maxIscA }, ["isc", "par", "maxIscA"]);
    if (miss.length) add("isc", "incomplete", miss, {});
    else {
      const total = P.par * P.isc;
      add("isc", total > P.maxIscA ? "problem" : total > P.maxIscA * (1 - NEAR.current) ? "attention" : "ok", [], { strings: P.par, iscA: P.isc, totalA: r2(total), limitA: P.maxIscA, headroomPct: r1(((P.maxIscA - total) / P.maxIscA) * 100) });
    }
  }

  // 5. operating current against the inverter's input current
  {
    const miss = need({ imp: P.imp, par: P.par, maxInputA: P.maxInputA }, ["imp", "par", "maxInputA"]);
    if (miss.length) add("imp", "incomplete", miss, {});
    else {
      const total = P.par * P.imp;
      add("imp", total > P.maxInputA ? "problem" : total > P.maxInputA * (1 - NEAR.current) ? "attention" : "ok", [], { strings: P.par, impA: P.imp, totalA: r2(total), limitA: P.maxInputA, headroomPct: r1(((P.maxInputA - total) / P.maxInputA) * 100) });
    }
  }

  // 6. the array's power against the inverter's maximum DC power, and the DC/AC ratio as a stated fact
  {
    const modules = P.n && P.par && P.used ? P.n * P.par * P.used : null;
    const miss = need({ pmax: P.pmax, n: P.n, par: P.par, used: P.used, maxDcKw: P.maxDcKw }, ["pmax", "n", "par", "used", "maxDcKw"]);
    if (miss.length) add("dc_power", "incomplete", miss, {});
    else {
      const arrayKw = (modules * P.pmax) / 1000;
      add("dc_power", arrayKw > P.maxDcKw ? "attention" : "ok", [], {
        modules, arrayKw: r2(arrayKw), limitKw: P.maxDcKw, ratioToLimit: r2(arrayKw / P.maxDcKw), dcAc: P.acKw ? r2(arrayKw / P.acKw) : null,
      });
    }
  }

  return { layout: { modulesPerString: P.n, stringsPerMppt: P.par, mpptsUsed: P.used, modules: P.n && P.par && P.used ? P.n * P.par * P.used : null }, checks, worst: worst(checks.filter((c) => c.result !== "incomplete").map((c) => c.result)) };
}
