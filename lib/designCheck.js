// lib/designCheck.js — the engineering checks that decide whether a system is
// actually buildable, not just profitable.
//
// Pure functions, no React: the installer's editor renders these as a live card
// (components/DesignChecks.jsx) and the client's proposal PDF prints the same
// rows as an engineering annex (app/p/[code]/PrintSheet.jsx, a server
// component). Both read from here so the document can never claim a check the
// screen didn't run — or vice versa.
//
// Everything runs off the equipment actually in the bill of materials, with its electrical values from VoltMira's equipment
// register (engine/equipment: the makers' own datasheets), the same register the homeowner's check uses. A line whose exact model
// is not in the register keeps its own name, count and rating, and the checks that need its datasheet values say "not checked":
// it is never replaced by a reference panel or a typical inverter (Verify Phase 3, 2026-12-12; before, a catalog entry with
// representative values, or a 435 W reference panel, stood in). With no equipment in the BOM at all, a representative panel and
// inverter size the system and the lead says so.
import { findPanel, DEFAULT_IDS } from "./supplierCatalog.js";
import { T_COLD, T_STC, coldDesignTemp, hotCellDesignTemp, stringRange, stringCurrentOk, tcVocOf } from "./stringDesign.js";
import { matchEquipment, value as regValue, labelOf } from "@voltmira/engine/equipment";
import { backupHours } from "./batteryBackup.js";
import { roofStrings } from "./roofStrings.js";

const t3 = (lang, ro, en, ru, uk) => (lang === "en" ? en : lang === "ru" ? ru : lang === "uk" ? (uk ?? en) : ro);

// Re-exported so existing callers importing the design temperatures from here
// (this file predates stringDesign.js) keep working unchanged.
export { T_COLD, T_STC };

/* ---------- the catalog matcher (Batch 14), kept for panel sizing from the supplier catalog (lib/panelSizing.js) ----------
   A loose brand + model match that must agree with the line's own rating; two candidates left equal is no match. The design
   checks no longer use it: they take electrical values only from an exact match in the equipment register (below). */
const squash = (s) => String(s || "").toLowerCase().normalize("NFKD").replace(/[^a-z0-9]/g, "");
const brandKey = (s) => squash(s).replace(/(solar|energy|power|pv|newenergy|technology|tech)+$/, "") || squash(s);
// the rating written in a line's spec or model: "450 W", "440Wp"; "8 kW hybrid", "10.0 kW"
export const lineWatt = (l) => { const m = /(\d{3,4})\s*w(?:p)?\b/i.exec(`${l?.spec || ""} ${l?.model || ""}`); return m ? +m[1] : 0; };
export const lineKw = (l) => { const m = /(\d+(?:[.,]\d+)?)\s*kw\b/i.exec(String(l?.spec || "")); return m ? +m[1].replace(",", ".") : 0; };

export function matchSpec(list, line) {
  if (!line || !line.model) return null;
  const b = brandKey(line.brand), m = squash(line.model);
  if (!m) return null;
  const mine = list.filter((p) => !b || brandKey(p.brand) === b);
  // a product's other names (`aliases`) count as its model
  const names = (p) => [p.model, ...(Array.isArray(p.aliases) ? p.aliases : [])].map(squash);
  const exact = mine.filter((p) => names(p).includes(m));
  if (exact.length === 1) return exact[0];
  // a model of 4 characters or more, contained one way or the other
  if (m.length < 4) return null;
  const rated = line.kind === "inverter" ? lineKw(line) : lineWatt(line);
  const loose = mine.filter((p) => {
    if (!names(p).some((pm) => pm.includes(m) || m.includes(pm))) return false;
    if (!rated) return true;
    return line.kind === "inverter" ? Math.abs((Number(p.kw) || 0) - rated) < 0.05 : Number(p.watt) === rated;
  });
  return loose.length === 1 ? loose[0] : null;
}
/* ---------- a bill-of-materials line in the equipment register ---------- */
/** The register's match for a BOM line (exact, close candidates, or none): engine/equipment matchEquipment. */
export function registerMatch(line, kind) {
  if (!line) return null;
  return matchEquipment({ kind, maker: line.brand, model: line.model, text: line.spec, rating: (kind === "module" ? lineWatt(line) : lineKw(line)) || null });
}
/** A register module as the panel the editor, the diagram and the PDF read. */
export function registerPanel(e) {
  return {
    id: e.id, brand: e.maker, model: e.id, watt: regValue(e, "pmax"), voc: regValue(e, "voc"), vmp: regValue(e, "vmp"), isc: regValue(e, "isc"), imp: regValue(e, "imp"),
    // Voc moves with the voltage coefficient; Vmp with the power coefficient as an approximation (neither datasheet prints a Vmp one)
    tcVoc: regValue(e, "tcVoc"), tcPmax: regValue(e, "tcPmax"), tempCoeff: regValue(e, "tcPmax"), noct: regValue(e, "noct"),
    maxSystemV: regValue(e, "maxSystemV"), register: true,
  };
}
/** A register inverter as the inverter the checks read, with its limits per tracker. */
export function registerInverter(e) {
  const trackers = (e.mppts || []).map((t) => ({ maxInputA: t.maxInputA.value, maxIscA: t.maxIscA.value, strings: t.strings }));
  return {
    id: e.id, brand: e.maker, model: e.id, kw: e.rating, mppt: trackers.length, phases: regValue(e, "phases"),
    maxDcV: regValue(e, "maxDcV"), minMpptV: regValue(e, "mpptMinV"), maxMpptV: regValue(e, "mpptMaxV"), fullLoadMinV: regValue(e, "fullLoadMinV"),
    // the lowest tracker's limits, for a check that does not look per tracker; stringInputs() uses each tracker's own
    maxInputCurrentA: Math.min(...trackers.map((t) => t.maxInputA)), maxIscA: Math.min(...trackers.map((t) => t.maxIscA)),
    trackers, currentCaveat: (e.caveats || []).includes("current_hardware_version"), register: true,
    // the PV power the maker prints (a limit or a recommendation, maxPvKind says which) and how many may run in parallel
    maxPvW: regValue(e, "maxPvW"), maxPvKind: e.params?.maxPvKind || null, parallelMax: regValue(e, "parallelMax"),
  };
}

/** Above this share of the peaks clipped the DC/AC row warns (designCheckRows). */
export const CLIP_WARN_PCT = 8;
const clipOf = (dcac) => (dcac > 1.3 ? Math.round((dcac - 1.15) * 22) : 0);

/**
 * The fix for an inverter too small for its panels: more units of the same model, the fewest that clip no more than the
 * DC/AC row allows and stay within the PV power the maker prints per unit (a recommendation is kept too). At most as many as
 * the maker says may run in parallel, else three. Null when the row passes or no count up to that fixes it (then another
 * inverter is the answer: components/DesignSuggestions.jsx).
 * @param {ReturnType<typeof designCheck>} d
 * @returns {{count:number, dcac:number, unitKw:number, name:string, panels:{count:number, dcKw:number, dcac:number}|null}|null}
 */
export function inverterFix(d) {
  if (!d || d.mixed || !d.acChecked || !(d.acKw > 0) || !(d.dcKw > 0) || clipOf(d.dcac) <= CLIP_WARN_PCT) return null;
  const n0 = Math.max(1, d.nInv || 1);
  const unitKw = d.acKw / n0;
  const maxPvKw = d.inverter && Number(d.inverter.maxPvW) > 0 ? Number(d.inverter.maxPvW) / 1000 : null;
  const cap = Math.max(n0, Math.min(5, Number(d.inverter?.parallelMax) > 0 ? Number(d.inverter.parallelMax) : 3));
  const fits = (n, dcKw) => clipOf(dcKw / (unitKw * n)) <= CLIP_WARN_PCT && (maxPvKw == null || dcKw <= maxPvKw * n + 1e-9);
  const name = d.inverter ? [d.inverter.brand, d.inverter.model].filter(Boolean).join(" ") : [d.unmatched?.inverter?.brand, d.unmatched?.inverter?.model].filter(Boolean).join(" ");
  // the other way round: the inverters stay, the panels come down to what they take
  let panels = null;
  const w = Number(d.moduleWatt) || 0;
  if (w > 0) {
    let k = d.modules;
    while (k > 1 && !fits(n0, (k * w) / 1000)) k--;
    if (k < d.modules && fits(n0, (k * w) / 1000)) panels = { count: k, dcKw: (k * w) / 1000, dcac: (k * w) / 1000 / d.acKw };
  }
  for (let n = n0 + 1; n <= cap; n++) {
    if (fits(n, d.dcKw)) return { count: n, dcac: d.dcKw / (unitKw * n), unitKw, name, panels };
  }
  return panels ? { count: null, dcac: null, unitKw, name, panels } : null;
}
/**
 * An order with different inverter models (100 kW and 50 kW): each with its own power, from the register or from its line.
 * `kw` is their sum, null when one of them states none; `first` is the first line's register entry, for the roof designer.
 */
function mixedInverters(invLines, first) {
  const units = invLines.map((l) => {
    const m = registerMatch(l, "inverter"), e = m && m.status === "exact" ? m.entry : null;
    return { name: [l.brand, l.model].filter(Boolean).join(" ").trim() || "?", qty: Math.max(1, Math.round(Number(l.qty) || 0)), kw: (e ? Number(e.rating) : lineKw(l)) || 0, register: !!e, phases: e ? regValue(e, "phases") : null };
  });
  return {
    units, first, count: units.reduce((s, u) => s + u.qty, 0), register: units.every((u) => u.register),
    kw: units.every((u) => u.kw > 0) ? units.reduce((s, u) => s + u.kw * u.qty, 0) : null,
    phases: Math.max(0, ...units.map((u) => Number(u.phases) || 0)) || null,
  };
}
/** A line we hold no electrical data for: its own name and rating, and nothing else (never a reference panel's values). */
const lineOnlyPanel = (line) => ({ id: null, brand: line.brand || "", model: line.model || "", watt: lineWatt(line) || null, voc: null, vmp: null, isc: null, imp: null, tcVoc: null, tempCoeff: null, register: false });

/**
 * @param {{bom?:object[], kw?:number, battKwh?:number, consKwh?:number, phases?:number, market?:string, roof?:object|null}} o
 *   `roof`: the strings laid out on the roof (lib/roofWiring.js wiringSummary). Given, the checks run on those strings, input
 *   by input, instead of an even split of the quote's panels.
 */
export function designCheck({ bom = [], kw = 0, battKwh = 0, consKwh = 0, phases, market, roof = null }) {
  const lines = Array.isArray(bom) ? bom : [];
  const panelLine = lines.find((l) => l.kind === "panel" && (Number(l.qty) || 0) > 0);
  const invLines = lines.filter((l) => l.kind === "inverter" && (Number(l.qty) || 0) > 0);
  const invLine = invLines[0];
  const sameInv = (l) => l === invLine || (!!squash(l.model) && squash(l.model) === squash(invLine.model) && brandKey(l.brand) === brandKey(invLine.brand));

  const match = { panel: registerMatch(panelLine, "module"), inverter: registerMatch(invLine, "inverter") };
  const realPanel = match.panel && match.panel.status === "exact" ? registerPanel(match.panel.entry) : null;
  // no panel line at all: a representative panel sizes the system (the lead says so); a line we hold no data for: its own name only
  const representative = !panelLine;
  const panel = realPanel || (panelLine ? lineOnlyPanel(panelLine) : { ...findPanel(DEFAULT_IDS.panel), representative: true });
  const firstInv = match.inverter && match.inverter.status === "exact" ? registerInverter(match.inverter.entry) : null;
  // Two different models in one order: their powers add up, and the checks that read one inverter's limits are not run (a string is
  // tested against the inverter it goes to, which the quote does not say). Another line of the same model just adds to it.
  const mixed = invLines.every(sameInv) ? null : mixedInverters(invLines, firstInv);
  const inverter = mixed ? null : firstInv;
  const fromBom = { panel: !!realPanel, inverter: !!inverter };
  // a line we hold no electrical data for: named by the checks, never taken for "no equipment"
  const unmatched = { panel: panelLine && !realPanel ? panelLine : null, inverter: invLine && !inverter && !mixed ? invLine : null };

  // Module count: what the BOM says if it says anything, otherwise what the system size implies. The modules' rating is the
  // register's, or the line's own ("450 W") when its model is not in the register; with neither, the system's own size over the
  // installer's module count.
  const modules0 = panelLine ? Math.max(1, Math.round(Number(panelLine.qty) || 0)) : null;
  const watt = Number(panel.watt) > 0 ? Number(panel.watt) : modules0 && kw > 0 ? (kw * 1000) / modules0 : null;
  const modules = modules0 ?? Math.max(1, Math.ceil((kw * 1000) / watt));
  const dcKw = watt ? (modules * watt) / 1000 : Number(kw) || 0;

  // AC side: the BOM's inverters if present (their rating from the line when the model is not in the register), else a
  // sensibly sized one; an inverter line with neither leaves the DC/AC ratio unchecked.
  const nInv = invLine ? invLines.reduce((s, l) => s + Math.max(1, Math.round(Number(l.qty) || 0)), 0) : 1;
  const ph = phases || (inverter && inverter.phases) || (mixed && mixed.phases) || (dcKw > 6 ? 3 : 1);
  const unmatchedKw = unmatched.inverter ? lineKw(unmatched.inverter) : 0;
  const acKw = mixed && mixed.kw ? mixed.kw
    : inverter ? inverter.kw * nInv
    : unmatchedKw > 0 ? unmatchedKw * nInv
    : Math.max(3, Math.round((dcKw / 1.15) / 0.5) * 0.5);
  const acChecked = mixed ? mixed.kw != null : !!inverter || unmatchedKw > 0 || !invLine;
  // the inverter's DC maximum: the register's; a representative one only when no inverter is in the BOM; none for a line we hold no data for
  const typicalDcV = ph === 3 ? 800 : 500;
  const maxDcV = inverter ? inverter.maxDcV : unmatched.inverter || mixed ? null : typicalDcV;

  const dcac = acKw > 0 ? dcKw / acKw : 0;
  // Above ~1.30 the inverter clips the peak of sunny days. A little is normal
  // and even desirable; a lot is capacity the client paid for and never gets.
  const clipPct = acChecked ? clipOf(dcac) : 0;

  // Strings: spread the modules over the available MPPT inputs, then check the
  // worst-case cold Voc of the longest string. MD sizes against the real
  // -25°C/+40°C Moldovan design extremes rather than the RO-tuned defaults —
  // see lib/stringDesign.js's own comment.
  // With a roof drawn (lib/roofWiring.js), its own strings: as many as it has, each as long as it is, the longest one
  // checked against the cold maximum and the shortest against the hot minimum.
  const coldT = coldDesignTemp(market), hotT = hotCellDesignTemp(market);
  const roofMppts = roof && Array.isArray(roof.mppts) && roof.mppts.length && roof.mppts.every((m) => Array.isArray(m?.lengths) && m.lengths.length && m.lengths.every((n) => Number(n) > 0)) ? roof.mppts : null;
  const roofLengths = roofMppts ? roofMppts.flatMap((m) => m.lengths.map(Number)) : null;
  const vocCold = Number(panel.voc) > 0 ? panel.voc * (1 + (tcVocOf(panel) / 100) * (coldT - T_STC)) : null;
  // An inverter we hold no datasheet for has no known inputs. Two are a house's; on a bigger system it is taken to have as many as its
  // panels need, each string inside a typical DC maximum (2026-12-25: 100 kW with no inverter chosen came out as four strings of 58
  // panels, 2,630 V, and a red row about an inverter nobody had picked). An assumption never raises a warning about itself.
  const inputs0 = inverter ? inverter.mppt * nInv : 2;
  const evenStrings = Math.max(1, Math.min(inputs0 * 2, Math.ceil(dcKw / 5.5)));
  const longest = Math.max(1, Math.floor(typicalDcV / (vocCold || 45)));
  const strings = roofLengths ? roofLengths.length : inverter ? evenStrings : Math.max(evenStrings, Math.ceil(modules / longest));
  const mppt = inverter || roofLengths ? inputs0 : Math.max(inputs0, Math.ceil(strings / 2));
  const perString = roofLengths ? Math.max(...roofLengths) : Math.ceil(modules / strings);
  // without a roof the panels split as evenly as they go: 13 on two strings is 7 + 6, never 2 x 7
  const perStringMin = roofLengths ? Math.min(...roofLengths) : Math.max(1, Math.floor(modules / strings));
  const vString = vocCold != null ? perString * vocCold : null;
  // the cold-voltage check needs the panel's datasheet values and the inverter's DC maximum: without either it is not run
  const voltChecked = vString != null && maxDcV > 0;
  const vHeadroom = voltChecked ? (1 - vString / maxDcV) * 100 : null;

  // Evening load a battery has to carry: roughly half a day's consumption.
  const eveningKwh = ((Number(consKwh) || 0) / 365) * 0.5;
  const battSmall = battKwh > 0 && battKwh < eveningKwh * 0.7;
  // the share of that estimated evening the battery holds (information: the evening itself is an estimate, so never a fault)
  const battCoverPct = battKwh > 0 && eveningKwh > 0 ? Math.min(100, Math.round((battKwh / eveningKwh) * 100)) : null;

  // The real string-design window (cold-Voc ceiling AND hot-Vmpp floor), only
  // computable against a real inverter — the representative maxDcV fallback
  // above has no minMpptV/maxInputCurrentA to check against, so this stays
  // null until the BOM actually names one, rather than validating against
  // numbers nobody chose.
  const range = inverter && Number(panel.voc) > 0 ? stringRange(panel, inverter, market) : null;
  const lenOk = range ? (perStringMin >= range.min && perString <= range.max) : null;
  // strings in parallel on one input of different lengths (set so by hand): the input runs at the shorter one's voltage
  const unevenInputs = roofMppts ? roofMppts.filter((m) => new Set(m.lengths.map(Number)).size > 1).map((m) => m.label) : [];

  const out = {
    panel, inverter, mixed, fromBom, unmatched, match, representative, moduleWatt: watt, modules, dcKw, nInv, acKw, acChecked, ph, maxDcV,
    dcac, clipPct, strings, perString, perStringMin, vocCold, vString, vHeadroom, voltChecked, coldT, hotT,
    // the roof's strings these checks ran on (null: an even split of the quote's panels), and how many panels the roof has
    roof: roofMppts ? { ...roof, mppts: roofMppts } : null, roofCount: roofMppts ? Number(roof.count) || 0 : null, roofCapacity: roofMppts && Number(roof.capacity) > 0 ? Number(roof.capacity) : null, unevenInputs,
    vWarn: voltChecked && vString > maxDcV, eveningKwh, battSmall, battCoverPct,
    // Sanitized annual consumption, carried through so callers (the battery
    // row below, and anything client-facing) can compute backup-runtime hours
    // (lib/batteryBackup.js) without re-deriving it from eveningKwh's
    // half-day assumption.
    consKwh: Number(consKwh) || 0,
    mvLevel: kw > 100,
    // MPPT input count, so callers can name each input (A, B, C…) instead of
    // one aggregated "N strings" line — see stringInputs() below.
    mppt,
    // Valid modules-per-string window against the REAL inverter in the BOM —
    // null (not false) when there's no real inverter to check against yet, so
    // a caller can tell "not applicable" apart from "checked and failed".
    stringRangeInfo: range, lenOk,
  };
  // No roof drawn, and the even split puts more strings on one input than it takes (its current or its connectors): inputs
  // can differ (Sungrow SH10RT-20: 18 A on the first, 36 A on the second), and an even split ignores that. The strings are
  // then planned the way the roof designer plans them (lib/roofStrings.js, the panels as one facing), and used only when
  // that plan wires every panel within every input's limits. A split that already passes is kept as it is.
  if (!roofMppts && inverter && range && range.possible && Number(panel.isc) > 0) {
    const even = stringInputs(out);
    if (even.some((r) => !r.currentOk || r.inputsOk === false)) {
      let plan = null;
      try { plan = roofStrings([{ id: "quote", panels: Array.from({ length: modules }, () => null), rows: [{ count: modules }], azimuthDeg: 0, tiltDeg: 0 }], { panel, inverter, inverters: nInv, market }); } catch { plan = null; }
      if (plan && !plan.error && plan.leftover.length === 0 && plan.mppts.length && plan.mppts.every((m) => m.ok)) {
        const mppts = plan.mppts.map((m) => ({ label: m.label, lengths: [...m.lengths], numbers: [...m.numbers], sides: [], mixed: false }));
        const lens = mppts.flatMap((m) => m.lengths);
        const nMax = Math.max(...lens), nMin = Math.min(...lens);
        out.planned = { mppts };
        out.strings = lens.length; out.perString = nMax; out.perStringMin = nMin;
        out.vString = vocCold != null ? nMax * vocCold : null;
        out.voltChecked = out.vString != null && maxDcV > 0;
        out.vHeadroom = out.voltChecked ? (1 - out.vString / maxDcV) * 100 : null;
        out.vWarn = out.voltChecked && out.vString > maxDcV;
        out.lenOk = nMin >= range.min && nMax <= range.max;
      }
    }
  }
  // the inverter too small for its panels: how many of it would do, or how many panels it takes (null: nothing to fix)
  out.invFix = inverterFix(out);
  return out;
}

/**
 * The string layout named per MPPT input — "Input A / Input B", the shape a
 * real inverter datasheet (and Sunny Design's own inverter-design page) uses,
 * instead of one aggregated "N strings" line. Strings are split evenly across
 * the available inputs: a real design tool balances inputs for shading and
 * orientation, which a quoting tool has no roof survey to do — the even split
 * is the honest simplification, not a claim of an optimized layout.
 *
 * Each input's `ok` also carries the current check for however many strings
 * land on THAT input — a design can be voltage-safe and still overload one
 * MPPT input by paralleling too many strings onto it — using the real
 * panel/inverter from `d` when designCheck() found one; with only the
 * representative fallback (no real inverter chosen yet) it falls back to the
 * plain cold-Voc-vs-maxDcV comparison this always had, exactly as before.
 *
 * Also carries the per-input numbers a real inverter-design report shows
 * (peak DC power, the actual hot-Vmpp against the inverter's MPPT floor, the
 * actual short-circuit current against its per-input ceiling) — everything
 * derivable from the SAME two catalogue rows already matched above. `null`
 * (not false) on vmppHotActual/vmppOk/minMpptV/maxInputCurrentA/
 * maxInputCurrentA when there's no real inverter to check against, so a
 * caller can render "not applicable" rather than a false failure.
 *
 * @param {ReturnType<typeof designCheck>} d
 * @returns {{label, strings, modulesPerString, peakKw, vString, maxDcV, vocOk,
 *   vmppHotActual, minMpptV, vmppOk, iscTotalA, maxInputCurrentA, currentOk, ok}[]}
 */
export function stringInputs(d) {
  if (d.roof && Array.isArray(d.roof.mppts) && d.roof.mppts.length) return roofInputs(d, d.roof.mppts);
  // no roof, strings planned per input (designCheck: the even split overloaded one)
  if (d.planned && Array.isArray(d.planned.mppts) && d.planned.mppts.length) return roofInputs(d, d.planned.mppts);
  const nInputs = Math.max(1, Math.min(d.mppt || 2, d.strings));
  const perInput = Math.ceil(d.strings / nInputs);
  // d.panel is only optional here because a few unit tests exercise this
  // function directly with a bare {mppt,strings,perString,vString,maxDcV}
  // fixture — real callers (designCheck()'s own return value) always carry a
  // panel, real or the representative fallback, so this only ever defaults to
  // 0 in that isolated-test path.
  const panelWatt = Number(d.moduleWatt ?? d.panel?.watt) || 0;
  const panelIsc = Number(d.panel?.isc) || 0;
  const minMpptV = d.inverter ? (Number(d.inverter.minMpptV) || 0) : 0;
  // the limit the short-circuit current is checked against (lib/stringDesign.js stringCurrentOk): the datasheet's short-circuit
  // limit where there is one; a register inverter has its own per tracker (Deye 10K: 34 A on the first, 17 A on the second)
  const trackers = d.inverter && Array.isArray(d.inverter.trackers) && d.inverter.trackers.length ? d.inverter.trackers : null;
  const maxInputCurrentA0 = d.inverter ? (Number(d.inverter.maxIscA) || Number(d.inverter.maxInputCurrentA) || 0) : 0;
  // Each string's real length: the quote's panels spread as evenly as they go (13 on two strings: 7 and 6), so the split
  // always adds up to the panel count. A bare fixture with no module count keeps every string at perString.
  const total = Number(d.modules) > 0 ? Math.round(Number(d.modules)) : d.strings * d.perString;
  const base = Math.floor(total / d.strings), extra = total - base * d.strings;
  const lengthsAll = Array.from({ length: d.strings }, (_, j) => (j < extra ? base + 1 : base));
  const out = [];
  for (let i = 0; i < nInputs; i++) {
    const stringsHere = Math.min(perInput, d.strings - i * perInput);
    const lengths = lengthsAll.slice(i * perInput, i * perInput + stringsHere);
    const nMax = lengths.length ? Math.max(...lengths) : d.perString;
    const nMin = lengths.length ? Math.min(...lengths) : Number(d.perStringMin) || d.perString;
    // each input's own voltages: the cold ceiling from its longest string, the hot floor from its shortest. They used to be the whole
    // system's on every input, so 13 panels on two strings printed the 7-panel voltage beside the string of 6.
    const vString = d.vocCold != null ? nMax * d.vocCold : d.vString;
    const vmppHotActual = d.stringRangeInfo ? nMin * d.stringRangeInfo.vmppHot : null;
    // not checked (null) when the panel's or the inverter's datasheet values are not in the register
    const vocOk = vString != null && d.maxDcV > 0 ? vString <= d.maxDcV : null;
    const vmppOk = vmppHotActual != null && minMpptV > 0 ? vmppHotActual >= minMpptV : null;
    const tr = trackers ? trackers[i % trackers.length] : null;
    const maxInputCurrentA = tr ? (Number(tr.maxIscA) || Number(tr.maxInputA) || 0) : maxInputCurrentA0;
    const currentOk = d.inverter && panelIsc > 0 ? (tr ? panelIsc * stringsHere <= maxInputCurrentA : stringCurrentOk(d.panel, d.inverter, stringsHere)) : true;
    const lenOk = d.stringRangeInfo ? nMin >= d.stringRangeInfo.min && nMax <= d.stringRangeInfo.max : vocOk;
    out.push({
      label: inputName(i),
      strings: stringsHere,
      modulesPerString: nMax,
      lengths, even: new Set(lengths).size <= 1,
      peakKw: (lengths.reduce((a, n) => a + n, 0) * panelWatt) / 1000,
      vString,
      maxDcV: d.maxDcV,
      vocOk,
      vmppHotActual,
      minMpptV: minMpptV || null,
      vmppOk,
      iscTotalA: panelIsc * stringsHere,
      maxInputCurrentA: maxInputCurrentA || null,
      currentOk,
      ok: lenOk !== false && currentOk,
      checked: lenOk != null,
    });
  }
  return out;
}

/** The inverter inputs' names: A to Z, then AA, AB… */
const inputName = (i) => (i < 26 ? "" : String.fromCharCode(64 + Math.floor(i / 26))) + String.fromCharCode(65 + (i % 26));

// The inputs as the roof has them (lib/roofWiring.js), or as planned per input: each input's own strings and lengths, its own limits.
function roofInputs(d, mppts) {
  const panelWatt = Number(d.moduleWatt ?? d.panel?.watt) || 0;
  const panelIsc = Number(d.panel?.isc) || 0;
  const minMpptV = d.inverter ? (Number(d.inverter.minMpptV) || 0) : 0;
  const trackers = d.inverter && Array.isArray(d.inverter.trackers) && d.inverter.trackers.length ? d.inverter.trackers : null;
  const maxInputCurrentA0 = d.inverter ? (Number(d.inverter.maxIscA) || Number(d.inverter.maxInputCurrentA) || 0) : 0;
  return mppts.map((m) => {
    const lengths = m.lengths.map(Number);
    const k = lengths.length, nMax = Math.max(...lengths), nMin = Math.min(...lengths);
    // A, B on the first inverter, C, D on the second: each its own tracker's limits
    const tr = trackers ? trackers[Math.max(0, String(m.label).charCodeAt(0) - 65) % trackers.length] : null;
    const maxInputCurrentA = tr ? (Number(tr.maxIscA) || Number(tr.maxInputA) || 0) : maxInputCurrentA0;
    const vString = d.vocCold != null ? nMax * d.vocCold : null;
    const vocOk = vString != null && d.maxDcV > 0 ? vString <= d.maxDcV : null;
    const vmppHotActual = d.stringRangeInfo ? nMin * d.stringRangeInfo.vmppHot : null;
    const vmppOk = vmppHotActual != null && minMpptV > 0 ? vmppHotActual >= minMpptV : null;
    const currentOk = d.inverter && panelIsc > 0 ? (tr ? panelIsc * k <= maxInputCurrentA : stringCurrentOk(d.panel, d.inverter, k)) : true;
    // more strings than the input has connectors for (the datasheet's count, when the register holds it)
    const inputsOk = !(tr && Number(tr.strings) > 0) || k <= Number(tr.strings);
    const even = nMax === nMin;
    const lenOk = d.stringRangeInfo ? nMin >= d.stringRangeInfo.min && nMax <= d.stringRangeInfo.max : vocOk;
    return {
      label: m.label,
      strings: k,
      modulesPerString: nMax,
      lengths, numbers: Array.isArray(m.numbers) ? m.numbers : [], sides: Array.isArray(m.sides) ? m.sides : [], mixed: !!m.mixed,
      peakKw: (lengths.reduce((s, n) => s + n, 0) * panelWatt) / 1000,
      vString,
      maxDcV: d.maxDcV,
      vocOk,
      vmppHotActual,
      minMpptV: minMpptV || null,
      vmppOk,
      iscTotalA: panelIsc * k,
      maxInputCurrentA: maxInputCurrentA || null,
      currentOk, inputsOk, even,
      ok: lenOk !== false && currentOk && inputsOk && even,
      checked: lenOk != null,
    };
  });
}

/**
 * One sentence naming the equipment the checks were run against. A line in the bill of materials we hold no electrical data
 * for is named, with what the checks used instead; "no equipment" is said only when there is none (Batch 14: a quote with
 * Canadian Solar and Fronius in it used to read "No equipment in the bill of materials yet").
 */
export function designCheckLead(d, lang, { pick = false } = {}) {
  const name = (l) => [l?.brand, l?.model].filter(Boolean).join(" ").trim() || "?";
  const un = d.unmatched || {};
  const known = [d.fromBom.panel && `${d.panel.brand} ${d.panel.model}`, d.inverter && `${d.inverter.brand} ${d.inverter.model}`].filter(Boolean).join(" + ");
  // the register's close models for a line, named so the installer can write the exact one (never used in its place)
  const close = (m) => (m && m.status === "candidates" ? m.candidates.map(labelOf).join(", ") : "");
  const parts = [];
  if (known) parts.push(t3(lang,
    `Calculate pe echipamentul din deviz, cu valorile din fișele tehnice ale producătorilor (registrul de echipamente VoltMira): ${known}.`,
    `Computed on the equipment in the bill of materials, with values from its makers' datasheets (VoltMira's equipment register): ${known}.`,
    `Рассчитано по оборудованию из сметы, со значениями из технических описаний производителей (реестр оборудования VoltMira): ${known}.`,
    `Розраховано за обладнанням зі специфікації, зі значеннями з технічних описів виробників (реєстр обладнання VoltMira): ${known}.`));
  const unknownLine = (l, m) => {
    const c = close(m);
    return t3(lang,
      `${name(l)}: modelul exact nu este în registrul de echipamente VoltMira, așa că verificările care au nevoie de fișa lui tehnică nu sunt făcute${c ? (pick ? `. Cel mai apropiat din registru: ${c}; alege-l mai jos dacă este acesta` : `. Cel mai apropiat din registru: ${c}; scrie modelul exact dacă este acesta`) : ""}.`,
      `${name(l)}: its exact model is not in VoltMira's equipment register, so the checks that need its datasheet are not run${c ? (pick ? `. Closest in the register: ${c}; pick it below if it is this one` : `. Closest in the register: ${c}; write the exact model if it is this one`) : ""}.`,
      `${name(l)}: точной модели нет в реестре оборудования VoltMira, поэтому проверки, которым нужно её техническое описание, не выполняются${c ? (pick ? `. Ближайшее в реестре: ${c}; выберите его ниже, если это она` : `. Ближайшее в реестре: ${c}; укажите точную модель, если это она`) : ""}.`,
      `${name(l)}: точної моделі немає в реєстрі обладнання VoltMira, тому перевірки, яким потрібен її технічний опис, не виконуються${c ? `. Найближче в реєстрі: ${c}; вкажіть точну модель, якщо це вона` : ""}.`);
  };
  if (d.mixed) {
    const names = d.mixed.units.map((x) => `${x.qty} × ${x.name}`).join(", ");
    parts.push(t3(lang,
      `Devizul are invertoare de modele diferite (${names}): puterile lor se adună, iar stringurile se împart și se verifică pe fiecare invertor în parte.`,
      `The quote has inverters of different models (${names}): their powers are added up, and the strings are to be divided and checked for each inverter.`,
      `В смете инверторы разных моделей (${names}): их мощности складываются, а стринги нужно распределить и проверить для каждого инвертора отдельно.`,
      `У специфікації інвертори різних моделей (${names}): їхні потужності додаються, а стрінги потрібно розподілити й перевірити для кожного інвертора окремо.`));
  }
  if (un.panel) parts.push(unknownLine(un.panel, d.match && d.match.panel));
  if (un.inverter) parts.push(unknownLine(un.inverter, d.match && d.match.inverter));
  if (d.roof) parts.push(t3(lang,
    d.roof.hand ? "Șirurile sunt cele așezate de mână pe acoperiș, în proiectarea acoperișului." : "Șirurile sunt cele de pe acoperiș, din proiectarea acoperișului.",
    d.roof.hand ? "The strings are the ones set by hand on the roof, in the roof design." : "The strings are the ones laid out on the roof, in the roof design.",
    d.roof.hand ? "Цепочки собраны вручную на крыше, в проекте крыши." : "Цепочки взяты с крыши, из проекта крыши."));
  if (parts.length && (known || un.panel || un.inverter || d.mixed)) return parts.join(" ");
  return (parts.length ? parts.join(" ") + " " : "") + t3(lang,
    "Încă nu ai echipament în deviz, așa că verificările folosesc un panou și un invertor reprezentative. Completează devizul ca să fie verificat sistemul real.",
    "No equipment in the bill of materials yet, so these use a representative panel and inverter. Fill the BOM to check the real system.",
    "В смете пока нет оборудования, поэтому проверки используют типовые панель и инвертор.", "У специфікації поки немає обладнання, тому перевірки використовують типові панель та інвертор. Заповніть специфікацію, щоб перевірити реальну систему.");
}

/**
 * The checks as plain rows — `{ ok, label, value, detail, note, warn }`, already
 * localised. The editor renders them as a list, the PDF as a table; neither
 * owns the wording, so a warning can't say one thing on screen and another on
 * the document the client keeps.
 */
export function designCheckRows(d, { lang, battKwh = 0 } = {}) {
  // numbers with the reader's decimal mark: "1,20" in Romanian and Russian, "1.20" in English (a review, 2026-12-20: dots beside commas)
  const fx = (x, dec) => (lang === "en" ? x.toFixed(dec) : x.toFixed(dec).replace(".", ","));
  const notChecked = t3(lang, "neverificat", "not checked", "не проверено", "не перевірено");
  const rows = [
    d.acChecked === false ? {
      ok: null, unchecked: true,
      label: t3(lang, "Raport DC/AC", "DC/AC ratio", "Соотношение DC/AC", "Співвідношення DC/AC"),
      value: notChecked,
      detail: d.mixed
        ? t3(lang, "unul dintre invertoare nu este în registru și linia lui nu are putere", "one of the inverters is not in the register and its line states no rating", "одного из инверторов нет в реестре, а в его строке не указана мощность", "одного з інверторів немає в реєстрі, а в його рядку не вказано потужність")
        : t3(lang, "invertorul nu este în registru și linia lui nu are putere", "the inverter is not in the register and its line states no rating", "инвертора нет в реестре, а в строке не указана мощность", "інвертора немає в реєстрі, а в рядку не вказано потужність"),
      warn: null,
    } : {
      ok: d.clipPct <= CLIP_WARN_PCT,
      label: t3(lang, "Raport DC/AC", "DC/AC ratio", "Соотношение DC/AC", "Співвідношення DC/AC"),
      value: fx(d.dcac, 2),
      detail: `${fx(d.dcKw, 1)} kWp DC / ${fx(d.acKw, 1)} kW AC`,
      // the fix, one click away on the card (lib/designCheck.js inverterFix): more of the same inverter, or fewer panels
      ...(d.clipPct > CLIP_WARN_PCT && d.invFix ? { fix: "inverter" } : {}),
      warn: d.clipPct > CLIP_WARN_PCT ? t3(lang,
        `invertorul taie ~${d.clipPct}% din vârfuri: clientul plătește panouri pe care nu le folosește`,
        `the inverter clips ~${d.clipPct}% of peaks: the client pays for modules they never use`,
        `инвертор срезает ~${d.clipPct}% пиков`, `інвертор зрізає ~${d.clipPct}% піків: клієнт платить за модулі, які ніколи не використовує`) : null,
    },
    d.voltChecked === false ? {
      ok: null, unchecked: true,
      label: t3(lang, "Tensiune string la rece", "String voltage when cold", "Напряжение стринга на холоде", "Напруга стрінга на холоді"),
      value: notChecked,
      detail: d.mixed
        ? t3(lang, "invertoare diferite: se verifică pe fiecare, după ce împarți stringurile", "different inverters: to be checked for each one, once the strings are divided", "разные инверторы: проверяется для каждого, после распределения стрингов", "різні інвертори: перевіряється для кожного, після розподілу стрінгів")
        : d.unmatched?.panel && !(Number(d.panel?.voc) > 0)
        ? t3(lang, "panoul nu este în registrul de echipamente: nu avem Voc și coeficientul lui", "the panel is not in the equipment register: its Voc and coefficient are not known", "панели нет в реестре оборудования: её Voc и коэффициент неизвестны", "панелі немає в реєстрі обладнання: її Voc і коефіцієнт невідомі")
        : t3(lang, "invertorul nu este în registrul de echipamente: nu avem tensiunea lui DC maximă", "the inverter is not in the equipment register: its maximum DC voltage is not known", "инвертора нет в реестре оборудования: его максимальное напряжение DC неизвестно", "інвертора немає в реєстрі обладнання: його максимальна напруга DC невідома"),
      warn: null,
    } : {
      ok: !d.vWarn,
      label: t3(lang, "Tensiune string la rece", "String voltage when cold", "Напряжение стринга на холоде", "Напруга стрінга на холоді"),
      value: `${Math.round(d.vString)} V / ${d.maxDcV} V`,
      detail: (d.perStringMin ?? d.perString) !== d.perString ? t3(lang,
        `${d.strings} string-uri de ${d.perStringMin} până la ${d.perString} module, cel mai lung verificat; Voc la ${d.coldT}°C = ${fx(d.vocCold, 1)} V`,
        `${d.strings} strings of ${d.perStringMin} to ${d.perString} modules, the longest checked; Voc at ${d.coldT}°C = ${fx(d.vocCold, 1)} V`,
        `${d.strings} стринг(ов) от ${d.perStringMin} до ${d.perString} модулей, проверен самый длинный; Voc при ${d.coldT}°C = ${fx(d.vocCold, 1)} В`) : t3(lang,
        `${d.strings} string${d.strings > 1 ? "-uri" : ""} × ${d.perString} module, Voc la ${d.coldT}°C = ${fx(d.vocCold, 1)} V`,
        `${d.strings} string${d.strings > 1 ? "s" : ""} × ${d.perString} modules, Voc at ${d.coldT}°C = ${fx(d.vocCold, 1)} V`,
        `${d.strings} стринг(ов) × ${d.perString} модулей, Voc при ${d.coldT}°C = ${fx(d.vocCold, 1)} В`, `${d.strings} стрінг(ів) × ${d.perString} модулів, Voc при ${d.coldT}°C = ${fx(d.vocCold, 1)} В`),
      warn: d.vWarn ? t3(lang,
        "peste maximul DC al invertorului la cea mai rece zi: scurtează stringul, altfel invertorul se distruge și garanția cade",
        "over the inverter's DC maximum on the coldest day: shorten the string, or the inverter is destroyed and the warranty void",
        "выше максимума DC инвертора в самый холодный день: укоротите стринг", "вище максимуму DC інвертора в найхолодніший день: укоротіть стрінг, інакше інвертор вийде з ладу, а гарантія втратить силу") : null,
      note: d.vWarn ? null : t3(lang,
        `rezervă ${d.vHeadroom.toFixed(0)}%`, `${d.vHeadroom.toFixed(0)}% headroom`, `запас ${d.vHeadroom.toFixed(0)}%`, `запас ${d.vHeadroom.toFixed(0)}%`),
    },
  ];

  // Only checkable against a REAL inverter (stringRangeInfo is null otherwise
  // — see designCheck() above) — a representative fallback has no minMpptV or
  // maxInputCurrentA to validate against. This is a second failure mode the
  // cold-Voc row above can't see: a string too SHORT loses MPPT tracking on a
  // hot afternoon even though it never comes close to the inverter's DC max.
  if (d.stringRangeInfo) {
    const r = d.stringRangeInfo;
    const inputRows = stringInputs(d);
    const allCurrentOk = inputRows.every((row) => row.currentOk);
    const allInputsOk = inputRows.every((row) => row.inputsOk !== false);
    const uneven = (d.unevenInputs || []).length > 0;
    const lenText = (d.perStringMin ?? d.perString) !== d.perString ? `${d.perStringMin}–${d.perString}` : `${d.perString}`;
    rows.push({
      ok: !!d.lenOk && allCurrentOk && allInputsOk && !uneven,
      label: t3(lang, "Proiectare string validată", "Validated string design", "Проверенный дизайн стрингов", "Перевірений дизайн стрінгів"),
      value: r.possible
        ? `${r.min}–${r.max} ${t3(lang, "module/string", "modules/string", "модулей/стринг", "модулів/стрінг")}`
        : t3(lang, "nicio lungime validă", "no valid length", "нет допустимой длины", "немає допустимої довжини"),
      detail: t3(lang,
        `${lenText} module în stringurile actuale, Vmpp la ${d.hotT}°C = ${fx(r.vmppHot, 1)} V (minim invertor)`,
        `${lenText} modules in the current strings, Vmpp at ${d.hotT}°C = ${fx(r.vmppHot, 1)} V (inverter minimum)`,
        `${lenText} модулей в текущих стрингах, Vmpp при ${d.hotT}°C = ${fx(r.vmppHot, 1)} В (минимум инвертора)`, `${lenText} модулів у поточних стрінгах, Vmpp при ${d.hotT}°C = ${fx(r.vmppHot, 1)} В (мінімум інвертора)`),
      warn: !r.possible
        ? t3(lang,
            "acest panou și acest invertor nu pot fi conectate la nicio lungime: schimbă unul din ele",
            "this panel and inverter can't be strung together at any length: change one of them",
            "эту панель и инвертор нельзя соединить ни при какой длине: замените один из них", "цю панель та інвертор не можна поєднати за жодної довжини стрінга: замініть одне з них")
        : !d.lenOk
          ? t3(lang,
              `${lenText} module e în afara intervalului valid: la cald tensiunea poate cădea sub pragul MPPT și invertorul nu mai urmărește punctul de putere maximă`,
              `${lenText} modules falls outside the valid range: at high temperature the voltage can drop below the MPPT threshold and the inverter loses its tracking point`,
              `${lenText} модулей вне допустимого диапазона: в жару напряжение может упасть ниже порога MPPT`, `${lenText} модулів поза допустимим діапазоном: у спеку напруга може впасти нижче порогу MPPT, і інвертор втратить точку максимальної потужності`)
          : uneven
            ? t3(lang,
                `pe intrarea ${d.unevenInputs.join(", ")} sunt stringuri în paralel de lungimi diferite: intrarea lucrează la tensiunea celui mai scurt; fă-le la fel de lungi`,
                `input ${d.unevenInputs.join(", ")} has strings in parallel of different lengths: the input runs at the shorter one's voltage; make them the same length`,
                `на входе ${d.unevenInputs.join(", ")} параллельные стринги разной длины: вход работает на напряжении короткого; сделайте их одинаковыми`)
          : !allInputsOk
            ? t3(lang,
                "mai multe stringuri pe o intrare decât are conectori",
                "more strings on one input than it has connectors for",
                "на одном входе больше стрингов, чем у него разъёмов")
          : !allCurrentOk
            ? t3(lang,
                "prea multe stringuri în paralel pe o intrare MPPT: curentul depășește maximul invertorului pentru acea intrare",
                "too many parallel strings on one MPPT input: the combined current exceeds that input's rating",
                "слишком много параллельных стрингов на одном входе MPPT: ток превышает номинал", "забагато паралельних стрінгів на одному вході MPPT: сумарний струм перевищує номінал входу")
            : null,
    });
  }

  if (battKwh > 0) {
    // Hours of backup at the household's own average draw — the honest,
    // computable number behind treating a battery as its own product, not
    // just a bill-savings add-on (see lib/batteryBackup.js). null (no
    // consumption entered yet) is simply omitted, never shown as 0h.
    const hrs = backupHours(battKwh, d.consKwh);
    const hoursNote = hrs != null ? t3(lang,
      `, ~${hrs.toFixed(0)} h de rezervă la consum mediu`,
      `, ~${hrs.toFixed(0)} h of backup at average draw`,
      `, ~${hrs.toFixed(0)} ч резерва при среднем потреблении`, `, ~${hrs.toFixed(0)} год резерву за середнього споживання`) : "";
    // Information, not a check: the evening is estimated as half a day's use, so a battery smaller than that is a choice of
    // size, never a fault (the offer page words it the same way, app/p/[code]/OfferView.jsx)
    const cover = d.battCoverPct != null ? t3(lang,
      `acoperă ~${d.battCoverPct}% din seara estimată (jumătate din consumul unei zile medii)`,
      `covers ~${d.battCoverPct}% of the estimated evening (half an average day's use)`,
      `покрывает ~${d.battCoverPct}% расчётного вечера (половина среднего дневного потребления)`,
      `покриває ~${d.battCoverPct}% розрахункового вечора (половина середнього денного споживання)`)
      : t3(lang, "jumătate din consumul unei zile medii", "half of an average day's use", "половина дневного потребления", "половина денного споживання");
    rows.push({
      ok: true, info: true,
      label: t3(lang, "Baterie vs. consum de seară", "Battery vs. evening load", "Батарея против вечерней нагрузки", "Батарея проти вечірнього навантаження"),
      value: `${fx(battKwh, 1)} kWh / ${fx(d.eveningKwh, 1)} kWh`,
      detail: cover + hoursNote,
      warn: null,
    });
  }

  if (d.mvLevel) {
    rows.push({
      ok: true,
      label: t3(lang, "Nivel de racordare", "Connection level", "Уровень подключения", "Рівень підключення"),
      value: t3(lang, "medie tensiune", "medium voltage", "среднее напряжение", "середня напруга"),
      detail: t3(lang, "peste 100 kW: racord dedicat, aviz separat", "over 100 kW: dedicated feeder, separate approval", "свыше 100 кВт: отдельное подключение", "понад 100 кВт: окреме приєднання, окреме погодження"),
      warn: null,
    });
  }

  // the roof's own rows go last: the offer page reads the rows above by their place (app/p/[code]/OfferView.jsx)
  if (d.roof) {
    if (d.roofCount != null && d.roofCount !== d.modules) {
      const n = d.roofCount, m = d.modules;
      // the roof is full and holds fewer than the quote sells: the quote cannot be built as it is; or it could hold more
      // than it is set to, but still not the quote's count
      const cap = d.roofCapacity;
      const full = n < m && cap != null && cap <= n;
      const short = n < m && cap != null && cap > n && cap < m;
      rows.push({
        ok: false, fix: "roof",
        label: t3(lang, "Panouri pe acoperiș", "Panels on the roof", "Панели на крыше", "Панелі на даху"),
        value: `${n} / ${m}`,
        detail: t3(lang, "pe acoperiș / în ofertă", "on the roof / in the quote", "на крыше / в расчёте"),
        warn: full
          ? t3(lang,
            `pe acoperișul desenat încap doar ${n}: în proiectarea acoperișului, trece ${n} panouri în ofertă sau desenează mai mult acoperiș`,
            `only ${n} fit on the roof as drawn: in the roof design, put ${n} panels in the quote or draw more roof`,
            `на нарисованной крыше помещается только ${n}: в проекте крыши перенесите ${n} панелей в расчёт или нарисуйте больше крыши`)
          : short ? t3(lang,
            `acoperișul e setat la ${n} și încap cel mult ${cap}: în proiectarea acoperișului, trece panourile acoperișului în ofertă sau desenează mai mult acoperiș`,
            `the roof is set to ${n} and holds at most ${cap}: in the roof design, put the roof's panels in the quote or draw more roof`,
            `на крыше задано ${n}, а помещается не больше ${cap}: в проекте крыши перенесите панели крыши в расчёт или нарисуйте больше крыши`)
          : t3(lang,
            `acoperișul e setat la ${n}: în proiectarea acoperișului, așază cele ${m} din ofertă sau trece ${n} în ofertă`,
            `the roof is set to ${n}: in the roof design, place the quote's ${m} or put ${n} in the quote`,
            `на крыше задано ${n}: в проекте крыши разместите ${m} из расчёта или перенесите ${n} в расчёт`),
      });
    }
    if (Number(d.roof.leftover) > 0) rows.push({
      ok: false,
      label: t3(lang, "Panouri fără string", "Panels on no string", "Панели без стринга", "Панелі без стрінга"),
      value: String(d.roof.leftover),
      detail: t3(lang, "pe acoperiș, dar neconectate", "on the roof but not wired", "на крыше, но не подключены"),
      warn: t3(lang,
        "nu produc nimic așa: adaugă-le la un string sau scoate-le de pe acoperiș",
        "they produce nothing like this: add them to a string or take them off the roof",
        "так они ничего не производят: добавьте их в стринг или уберите с крыши"),
    });
  }

  return rows;
}
