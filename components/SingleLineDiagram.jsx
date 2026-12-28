"use client";
// components/SingleLineDiagram.jsx — a real single-line electrical diagram
// (schiță monofilară): individual PV strings → string fuses → per-input
// breaker → DC disconnect → inverter → (battery branch, if any) → AC
// disconnect → AC breaker → RCD → main panel/earth → bidirectional meter →
// grid, with the surge protection hung off the wires to earth on both sides.
// Every number comes from the SAME real computation the editor's own
// "Verificări de proiectare" card already shows (lib/designCheck.js's
// designCheck()/stringInputs(), lib/bosEstimate.js's breaker/cable sizing) —
// never a second, separately-guessed set of numbers for this one view. With no
// real panel or inverter in the BOM yet, designCheck() itself falls back to a
// representative one and the drawing says so — same honesty status as every
// other engineering view in this app.
//
// Real, standard PV wiring conventions this reproduces (not invented per
// project): each MPPT input of the inverter has its own line, never joined to
// another input's (joined, they would be one input); a string fuse is only
// needed once 3+ strings parallel onto one input (below that, a fault current
// can't exceed a string's own rating — the same reasoning IEC 60364-7-712 /
// PUE-based practice uses); a DC and an AC disconnect switch are both required
// local means of isolation next to the inverter, the DC one opening every input
// together; an RCD is standard on the AC output of a PV inverter; a surge
// arrester is connected between the wire and earth, never in line with it; the
// bidirectional meter stands between the house's own panel and the grid, where
// it can count both ways (2026-12-25: it was drawn before the panel, the
// arrester broke the line and the inputs met on one wire). Past MAX_BOXES
// strings the drawing groups equal inputs into one box with their number, the
// way a single-line diagram does.
import { useMemo, useState } from "react";
import { designCheck, stringInputs } from "../lib/designCheck.js";
import { dcBreakerA, acBreakerA, spdCount, dcCableSize } from "../lib/bosEstimate.js";
import { dec } from "../lib/decimals.js";
import { fillWords } from "../lib/plural.js";

const t3 = (lang, ro, en, ru, uk) => (lang === "en" ? en : lang === "ru" ? ru : lang === "uk" ? (uk ?? en) : ro);
const LATIN = { V: "V", A: "A", W: "W", kW: "kW", kWh: "kWh", kWp: "kWp", mm2: "mm²" };
const UNIT = { ru: { V: "В", A: "А", W: "Вт", kW: "кВт", kWh: "кВт·ч", kWp: "кВт", mm2: "мм²" }, uk: { V: "В", A: "А", W: "Вт", kW: "кВт", kWh: "кВт·год", kWp: "кВт", mm2: "мм²" } };
// Fixed document colors, NOT the app's live --ink/--muted theme variables:
// .sld-wrap is always a white "printed page" background regardless of the
// app's own light/dark mode, and in dark mode --ink resolves to a near-white
// value meant for a dark background — used here, it printed invisible
// white-on-white text (the actual bug a "why are some labels missing"
// report traced back to). Same reasoning as .ld-print-doc's hardcoded
// color:#000 below.
const INK = "#142A21", MUTED = "#5A675F", LINE = "#E3E1D6";
const NAME = 11.5; // the lettering over a symbol and in a box, in the drawing's own units

const MAX_BOXES = 12; // more strings than this no longer fit a page one box each
/** Neighbouring inputs with the same strings, as one row with their count. */
function groupInputs(rows) {
  const out = [];
  for (const row of rows) {
    const key = (row.lengths || []).join("+"), last = out[out.length - 1];
    if (last && last.key === key) { last.count += 1; last.to = row.label; } else out.push({ ...row, key, count: 1, to: row.label });
  }
  return out;
}

// a name's width in ems, near enough: capitals and figures are wider than small letters, spaces and points much narrower
const ems = (text) => [...String(text)].reduce((w, c) => w + (/[\s.,:;|~]/.test(c) ? 0.3 : /[-–]/.test(c) ? 0.5 : c !== c.toLowerCase() || /[\d×]/.test(c) ? 0.7 : 0.6), 0);
const fitSize = (text, room, top) => Math.min(top, room / ems(text));
/** A name on one line, or on the two that let it be set largest when one line would be too small to read. */
function nameLines(text, room, top) {
  const s = String(text).trim();
  let best = [s], size = fitSize(s, room, top);
  if (size >= top * 0.92) return best;
  const words = s.split(/\s+/);
  for (let i = 1; i < words.length; i++) {
    const pair = [words.slice(0, i).join(" "), words.slice(i).join(" ")];
    const k = Math.min(...pair.map((l) => fitSize(l, room, top)));
    if (k > size + 0.01) { best = pair; size = k; }
  }
  return best;
}
/** A box with a name and a line under it, both inside it whatever its height; a long name is wrapped or set smaller, never past the edge.
 *  `left`: room kept free at the left edge (the inverter's input letters). */
function Box({ x, y, w, h, label, sub, dashed, size = NAME, left = 0 }) {
  const room = w - 10 - left, cx = x + left + (w - left) / 2;
  const lines = h >= 56 ? nameLines(label, room, size) : [label];
  const fs = Math.min(...lines.map((l) => fitSize(l, room, size)));
  const step = 14, subH = sub ? 13.5 : 0;
  const first = y + h / 2 - (lines.length * step + subH) / 2 + step / 2;
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} fill="#fff" stroke={INK} strokeWidth="1.3" strokeDasharray={dashed ? "4 3" : undefined} />
      {lines.map((l, i) => (
        <text key={i} x={cx} y={first + i * step} textAnchor="middle" dominantBaseline="central" fontSize={fs} fontWeight="700" fill={INK}>{l}</text>
      ))}
      {sub && <text x={cx} y={first + lines.length * step} textAnchor="middle" dominantBaseline="central" fontSize={fitSize(sub, room, 10.5)} fill={MUTED}>{sub}</text>}
    </g>
  );
}
function Wire({ x1, y1, x2, y2, dash }) {
  return <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={INK} strokeWidth={dash ? "1" : "1.5"} strokeDasharray={dash ? "2.5 3" : undefined} />;
}
/** The name over a symbol. */
const Over = ({ x, y, children }) => <text x={x} y={y - 14} textAnchor="middle" fontSize={NAME} fontWeight="700" fill={INK}>{children}</text>;
/** Overcurrent breaker: circle with a diagonal stroke. */
function Breaker({ x, y, label }) {
  return (
    <g>
      <circle cx={x} cy={y} r="7" fill="#fff" stroke={INK} strokeWidth="1.5" />
      <line x1={x - 5} y1={y + 5} x2={x + 5} y2={y - 5} stroke={INK} strokeWidth="1.5" />
      {label && <Over x={x} y={y}>{label}</Over>}
    </g>
  );
}
/** Fuse: a small rectangle with a line through it, on the wire. */
function Fuse({ x, y, label }) {
  const w = 12, h = 6;
  return (
    <g>
      <rect x={x - w / 2} y={y - h / 2} width={w} height={h} fill="#fff" stroke={INK} strokeWidth="1.3" />
      <line x1={x - w / 2} y1={y} x2={x + w / 2} y2={y} stroke={INK} strokeWidth="1.3" />
      {label && <Over x={x} y={y}>{label}</Over>}
    </g>
  );
}
/** Local disconnect switch: a hinged line, open at an angle — the standard
 *  isolator symbol, distinct from a breaker (no fault-clearing capability). */
function Disconnect({ x, y, label }) {
  return (
    <g>
      <circle cx={x - 8} cy={y} r="2" fill={INK} />
      <circle cx={x + 8} cy={y} r="2" fill={INK} />
      <line x1={x - 8} y1={y} x2={x + 7} y2={y - 9} stroke={INK} strokeWidth="1.5" />
      {label && <Over x={x} y={y}>{label}</Over>}
    </g>
  );
}
/** RCD (residual-current device): a breaker circle with an inner "d" mark. */
function Rcd({ x, y, label }) {
  return (
    <g>
      <circle cx={x} cy={y} r="8" fill="#fff" stroke={INK} strokeWidth="1.5" />
      <text x={x} y={y + 3.5} textAnchor="middle" fontSize="9" fontWeight="800" fill={INK}>Id</text>
      {label && <Over x={x} y={y}>{label}</Over>}
    </g>
  );
}
/** Protective earth: the standard three-descending-bar ground symbol. */
function Earth({ x, y, wire = 10 }) {
  const bars = [11, 7, 3.5];
  return (
    <g>
      <line x1={x} y1={y} x2={x} y2={y + wire} stroke={INK} strokeWidth="1.5" />
      {bars.map((wBar, i) => (
        <line key={i} x1={x - wBar / 2} y1={y + wire + i * 3} x2={x + wBar / 2} y2={y + wire + i * 3} stroke={INK} strokeWidth="1.4" />
      ))}
    </g>
  );
}

const SPD_W = 52, SPD_BOTTOM = 41; // how far a surge arrester reaches under its wire
/** Surge arrester: a dashed box hung off the wire, to earth. */
function Spd({ x, y, n }) {
  return (
    <g>
      <Wire x1={x} y1={y} x2={x} y2={y + 11} />
      <Box x={x - SPD_W / 2} y={y + 11} w={SPD_W} h={17} dashed size={10.5} label={n > 1 ? `SPD ×${n}` : "SPD"} />
      <Earth x={x} y={y + 28} wire={6} />
    </g>
  );
}

export default function SingleLineDiagram({ lang, bom, kw, battKwh, hasBattery, consKwh, phases, market, projectTitle, projectAddress, roof = null, bare = false }) {
  const [runM, setRunM] = useState("15");
  // `roof`: the strings laid out on the roof (lib/roofWiring.js wiringSummary), the same the roof plan numbers; without one,
  // an even split of the quote's panels over the inputs, as before
  const d = useMemo(() => designCheck({ bom, kw, battKwh, consKwh, phases, market, roof }), [bom, kw, battKwh, consKwh, phases, market, roof]);
  const inputs = useMemo(() => (d.strings > 1 || d.roof ? stringInputs(d) : stringInputs({ ...d, strings: 1 })), [d]);
  // each inverter has its own; an inverter whose line states no rating leaves it to be sized, and so do inverters of different models
  const acA = useMemo(() => (d.mixed || d.acChecked === false ? null : acBreakerA(d.acKw / Math.max(1, d.nInv), d.ph)), [d]);
  const spdAc = useMemo(() => spdCount({ mpptInputs: d.mppt, inverters: d.nInv }).ac, [d]);
  const cable = useMemo(() => dcCableSize({
    oneWayRunM: Number(runM), currentA: d.panel.imp, stringVoltageV: d.perString * d.panel.vmp,
  }), [runM, d]);
  const hasBatt = hasBattery ?? (Number(battKwh) > 0);
  const u = UNIT[lang] || LATIN;
  const num = (v, digits) => dec(v, digits, lang);
  // a rating as it is written on the product: 10, 8,2 or 15,36, never 10,0
  const qty = (v) => { const x = Math.round((Number(v) || 0) * 100) / 100; return num(x, [0, 1, 2].find((p) => Math.abs(x * 10 ** p - Math.round(x * 10 ** p)) < 1e-6) ?? 2); };

  // --- layout, computed from real content so nothing overlaps: a row per input, then the one line the inverter feeds ---
  const grouped = inputs.reduce((n, row) => n + row.strings, 0) > MAX_BOXES;
  const rowH = 36, stringGap = 6, inputGap = 14;
  const anyFuse = inputs.some((row) => row.strings >= 3); // below 3 in parallel a fault current can't exceed one string's rating
  const stack = (grouped ? groupInputs(inputs) : inputs).reduce((done, row) => {
    const above = done[done.length - 1], from = above ? above.ys[above.ys.length - 1] + rowH / 2 + inputGap : 0;
    const ys = Array.from({ length: grouped ? 1 : row.strings }, (_, i) => from + i * (rowH + stringGap) + rowH / 2);
    return [...done, { count: 1, ...row, needsFuse: row.strings >= 3, ratingA: dcBreakerA(row.iscTotalA), ys, mid: (ys[0] + ys[ys.length - 1]) / 2 }];
  }, []);
  const middle = (stack[0].mid + stack[stack.length - 1].mid) / 2;
  const top = Math.max(14, 60 - middle); // room for the names over the breakers and over the panel
  const rows = stack.map((row) => ({ ...row, stringYs: row.ys.map((v) => v + top), mid: row.mid + top }));
  const invMidY = middle + top, firstY = rows[0].mid, lastY = rows[rows.length - 1].mid;

  const several = d.nInv > 1 ? 14 : 0; // "200 A ×3" needs more room than "20 A"
  const stringX = 2, stringW = grouped ? 158 : 140;
  const fuseX = stringX + stringW + (grouped ? 22 : 16);
  const joinX = (anyFuse ? fuseX + 12 : stringX + stringW) + 8; // strings on one input meet here, clear of the breaker's name
  const inBrkX = joinX + (grouped ? 30 : 22);
  const dcSpdX = inBrkX + (grouped ? 52 : 44);
  const dcDiscX = dcSpdX + 40;
  const invX = dcDiscX + 44, invW = 184, invH = lastY - firstY + 60, invY = firstY - 30;
  const battW = 104, battH = 38, battX = invX + invW / 2 - battW / 2, battY = invY + invH + 34;
  const acDiscX = invX + invW + 44;
  const acBrkX = acDiscX + 58 + several;
  const rcdX = acBrkX + 44 + several;
  const acSpdX = rcdX + 40;
  const panelX = acSpdX + 40, panelW = 14, panelH = 66;
  const meterX = panelX + panelW + 28, meterW = lang === "ru" || lang === "uk" ? 116 : 96, meterH = 42;
  const gridX = meterX + meterW + 32;
  const lastString = rows[rows.length - 1].stringYs;
  const svgH = 6 + Math.max(lastString[lastString.length - 1] + rowH / 2, lastY + SPD_BOTTOM, invY + invH, invMidY + panelH / 2 + 28, hasBatt ? battY + battH : 0);

  // an inverter in the quote that the register does not hold keeps its own name and rating; nothing else about it is known
  const named = d.unmatched?.inverter ? [d.unmatched.inverter.brand, d.unmatched.inverter.model].filter(Boolean).join(" ").trim() : "";
  const noInverter = !d.fromBom.inverter && !named && !d.mixed;
  // inverters of different models: one box with the power of each. Which strings go to which is not known, so the paper shows the
  // principle and asks for a drawing of each
  const mixedKw = d.mixed ? d.mixed.units.map((x) => `${x.qty > 1 ? `${x.qty} × ` : ""}${x.kw > 0 ? qty(x.kw) : "?"}`).join(" + ") : "";
  const invName = d.mixed ? t3(lang, "Invertoare diferite", "Different inverters", "Разные инверторы", "Різні інвертори") : d.inverter ? `${d.inverter.brand} ${d.inverter.model}` : named || t3(lang, "Invertor", "Inverter", "Инвертор", "Інвертор");
  const invRating = `${qty(d.acKw)} ${u.kW}, ${d.ph === 3 ? "3~" : "1~"}`;
  const invSub = d.mixed ? `${mixedKw} ${u.kW}`
    : d.inverter ? `${invRating}, MPPT ×${d.mppt}`
    : named ? (d.acChecked ? invRating : t3(lang, "fără date în registru", "not in the register", "нет в реестре", "немає в реєстрі"))
      : t3(lang, "reprezentativ", "representative", "условный", "умовний");
  const stringName = (row, si) => `${t3(lang, "Șir", "String", "Цепочка", "Стрінг")} ${row.numbers?.[si] != null ? `${row.numbers[si]}, ${row.label}` : `${row.label}${row.strings > 1 ? si + 1 : ""}`}`;
  const panels = (n) => fillWords(t3(lang, "{n#panou|panouri|de panouri}", "{n#panel|panels}", "{n#панель|панели|панелей}"), { n }, lang);
  const stringSub = (row, si) => `${panels(row.lengths?.[si] ?? row.modulesPerString)}${d.panel.voc != null ? `, Voc ${num(d.panel.voc, 1)} ${u.V}` : ""}`;
  const inputName = (row) => (row.count > 1 ? `${row.label}–${row.to}` : row.label);
  const groupName = (row) => `${row.count > 1 ? t3(lang, "Intrările", "Inputs", "Входы", "Входи") : t3(lang, "Intrarea", "Input", "Вход", "Вхід")} ${inputName(row)}`;
  const groupSub = (row) => (new Set(row.lengths).size > 1
    ? `${row.lengths.join(" + ")} ${t3(lang, "panouri", "panels", "панелей", "панелей")}`
    : `${fillWords(t3(lang, "{k#șir|șiruri|de șiruri}", "{k#string|strings}", "{k#цепочка|цепочки|цепочек}"), { k: row.strings }, lang)} × ${panels(row.lengths[0])}`);
  const unsized = rows.some((row) => row.ratingA == null);

  return (
    <div className="sld-wrap">
      {/* bare: inside a larger paper, which carries its own title (components/TechnicalAnnex.jsx) */}
      {!bare && <div className="sld-title">
        <div>
          <b>{projectTitle || t3(lang, "Proiect", "Project", "Проект", "Проєкт")}</b>
          {projectAddress && <div className="sld-addr">{projectAddress}</div>}
        </div>
        <span>{t3(lang, "Schiță monofilară", "Single-line diagram", "Однолинейная схема", "Однолінійна схема")}, {new Date().toLocaleDateString(({ ru: "ru-RU", uk: "uk-UA", en: "en-GB" }[lang] || "ro-RO"), { timeZone: "Europe/Chisinau" })}</span>
      </div>}

      {/* No height attribute: SVG's own height attribute requires a real
          length, "auto" isn't valid there (unlike CSS) and throws a console
          error. Omitting it lets the browser derive height from viewBox's
          aspect ratio against width="100%" — exactly what "auto" was meant
          to express, just via the attribute that actually supports it. */}
      <div className="sld-scroll" tabIndex={0} role="group" aria-label={t3(lang, "Schiță monofilară", "Single-line diagram", "Однолинейная схема", "Однолінійна схема")}>
      <svg viewBox={`0 0 ${gridX + 26} ${svgH}`} width="100%" role="img" aria-label={t3(lang, "Schiță monofilară", "Single-line diagram", "Однолинейная схема", "Однолінійна схема")}>
        {/* the DC side: each input of the inverter on its own line, one switch opening them together */}
        {rows.length > 1 && <Wire x1={dcDiscX} y1={firstY - 4} x2={dcDiscX} y2={lastY - 5} dash />}
        {rows.map((row, ri) => (
          <g key={row.label}>
            {row.stringYs.map((sy, si) => (
              <g key={si}>
                <Box x={stringX} y={sy - rowH / 2} w={stringW} h={rowH}
                  label={grouped ? groupName(row) : stringName(row, si)} sub={grouped ? groupSub(row) : stringSub(row, si)} />
                {row.needsFuse
                  ? <><Wire x1={stringX + stringW} y1={sy} x2={fuseX - 6} y2={sy} /><Fuse x={fuseX} y={sy} label={grouped ? `×${row.strings * row.count}` : ""} /><Wire x1={fuseX + 6} y1={sy} x2={joinX} y2={sy} /></>
                  : <Wire x1={stringX + stringW} y1={sy} x2={joinX} y2={sy} />}
                {row.stringYs.length > 1 && <Wire x1={joinX} y1={sy} x2={joinX} y2={row.mid} />}
              </g>
            ))}
            <Wire x1={joinX} y1={row.mid} x2={inBrkX - 7} y2={row.mid} />
            <Breaker x={inBrkX} y={row.mid} label={`${row.ratingA ?? "?"} ${u.A}${row.count > 1 ? ` ×${row.count}` : ""}`} />
            <Wire x1={inBrkX + 7} y1={row.mid} x2={dcDiscX - 9} y2={row.mid} />
            <Spd x={dcSpdX} y={row.mid} n={row.count} />
            <Disconnect x={dcDiscX} y={row.mid} label={ri === 0 ? t3(lang, "sep. CC", "DC disc.", "разъед. DC", "роз’єдн. DC") : ""} />
            <Wire x1={dcDiscX + 8} y1={row.mid} x2={invX} y2={row.mid} />
          </g>
        ))}

        <Box x={invX} y={invY} w={invW} h={invH} size={12} left={grouped ? 30 : 16} label={`${d.nInv > 1 && !d.mixed ? `${d.nInv} × ` : ""}${invName}`} sub={invSub} />
        {rows.map((row) => (
          <text key={row.label} x={invX + 6} y={row.mid} dominantBaseline="central" fontSize="10" fontWeight="600" fill={MUTED}>{inputName(row)}</text>
        ))}

        {hasBatt && (
          <g>
            <Wire x1={invX + invW / 2} y1={invY + invH} x2={invX + invW / 2} y2={battY} />
            <Breaker x={invX + invW / 2} y={battY - 17} label="" />
            <Box x={battX} y={battY} w={battW} h={battH} sub={`${qty(battKwh)} ${u.kWh}`} label={t3(lang, "Baterie", "Battery", "Батарея", "Батарея")} />
          </g>
        )}

        <Wire x1={invX + invW} y1={invMidY} x2={acDiscX - 9} y2={invMidY} />
        <Disconnect x={acDiscX} y={invMidY} label={t3(lang, "sep. CA", "AC disc.", "разъед. AC", "роз’єдн. AC")} />
        <Wire x1={acDiscX + 8} y1={invMidY} x2={acBrkX - 7} y2={invMidY} />
        <Breaker x={acBrkX} y={invMidY} label={`${acA ?? "?"} ${u.A}${d.nInv > 1 ? ` ×${d.nInv}` : ""}`} />
        <Wire x1={acBrkX + 7} y1={invMidY} x2={rcdX - 8} y2={invMidY} />
        <Rcd x={rcdX} y={invMidY} label="RCD" />
        <Wire x1={rcdX + 8} y1={invMidY} x2={panelX} y2={invMidY} />
        <Spd x={acSpdX} y={invMidY} n={spdAc} />

        {/* main distribution board, with a protective-earth branch to the frame */}
        <rect x={panelX} y={invMidY - panelH / 2} width={panelW} height={panelH} fill="#fff" stroke={INK} strokeWidth="1.3" />
        <Earth x={panelX + panelW / 2} y={invMidY + panelH / 2} wire={14} />
        <text x={panelX + panelW / 2} y={invMidY - panelH / 2 - 8} textAnchor="middle" fontSize={NAME} fontWeight="700" fill={INK}>
          {t3(lang, "Tablou", "Panel", "Щит", "Щит")}
        </text>

        <Wire x1={panelX + panelW} y1={invMidY} x2={meterX} y2={invMidY} />
        <Box x={meterX} y={invMidY - meterH / 2} w={meterW} h={meterH}
          sub={t3(lang, "bidirecțional", "bidirectional", "двунаправленный", "двонаправлений")} label={t3(lang, "Contor", "Meter", "Счётчик", "Лічильник")} />
        <Wire x1={meterX + meterW} y1={invMidY} x2={gridX} y2={invMidY} />

        <line x1={gridX} y1={invMidY - 16} x2={gridX} y2={invMidY + 16} stroke={INK} strokeWidth="2" />
        {[-10, -3, 4].map((dy) => (
          <line key={dy} x1={gridX} y1={invMidY + dy} x2={gridX + 14} y2={invMidY + dy + 7} stroke={INK} strokeWidth="1.5" />
        ))}
        <text x={gridX + 4} y={invMidY + 34} textAnchor="middle" fontSize={NAME} fontWeight="700" fill={INK}>
          {t3(lang, "Rețea", "Grid", "Сеть", "Мережа")}
        </text>
      </svg>
      </div>

      <div className="sld-legend">
        <div><span>{t3(lang, "Panou", "Panel", "Панель", "Панель")}</span><b>{d.representative ? t3(lang, "reprezentativ", "representative", "условная", "умовна") : [d.panel.brand, d.panel.model].filter(Boolean).join(" ")} ({[d.panel.watt != null && `${d.panel.watt} ${u.W}`, d.panel.voc != null && `Voc ${num(d.panel.voc, 1)} ${u.V}`, d.panel.isc != null && `Isc ${num(d.panel.isc, 1)} ${u.A}`].filter(Boolean).join(", ") || t3(lang, "fără date în registru", "not in the register", "нет в реестре", "немає в реєстрі")})</b></div>
        <div><span>{t3(lang, "Total module", "Total modules", "Всего модулей", "Усього модулів")}</span><b>{d.modules} ({num(d.dcKw, 2)} {u.kWp})</b></div>
        <div><span>{t3(lang, "Raport DC/AC", "DC/AC ratio", "Соотношение DC/AC", "Співвідношення DC/AC")}</span><b>{d.acChecked === false ? t3(lang, "neverificat", "not checked", "не проверено", "не перевірено") : num(d.dcac, 2)}</b></div>
      </div>

      {!bare && <div className="sld-cable-row">
        <label>{t3(lang, "Traseu cablu CC (m)", "DC cable run (m)", "Трасса кабеля DC (м)", "Траса кабелю DC (м)")}</label>
        <input className="input" type="number" min="1" step="1" value={runM} onChange={(e) => setRunM(e.target.value)} />
        {cable && (
          <span className="sld-cable-out">
            {t3(lang, "Secțiune recomandată", "Recommended section", "Рекомендуемое сечение", "Рекомендований переріз")}: <b>{cable.crossSectionMm2} {u.mm2}</b>
            {" "}({t3(lang, "cădere", "drop", "падение", "спад")} {num(cable.voltageDropPct, 2)}%{cable.overThreshold ? `, ${t3(lang, "peste 1%!", "over 1%!", "выше 1%!", "понад 1%!")}` : ""})
          </span>
        )}
      </div>}

      <div className="sld-key">
        <b>{t3(lang, "Legendă", "Legend", "Легенда", "Легенда")}:</b>{" "}
        {t3(lang,
          "cerc tăiat = întrerupător, dreptunghi mic = siguranță fuzibilă, balama = separator local, Id = protecție diferențială (RCD), casetă punctată = descărcător supratensiune (SPD), bare descrescătoare = împământare de protecție.",
          "slashed circle = breaker, small rectangle = fuse, hinge = local disconnect switch, Id = residual-current device (RCD), dashed box = surge protection (SPD), descending bars = protective earth.",
          "перечёркнутый круг = автомат, маленький прямоугольник = предохранитель, шарнир = местный разъединитель, Id = УЗО, пунктирная рамка = защита от перенапряжения (SPD), убывающие полосы = защитное заземление.", "перекреслене коло = автомат, маленький прямокутник = запобіжник, шарнір = місцевий роз’єднувач, Id = ПЗВ, пунктирна рамка = захист від перенапруги (SPD), спадні смуги = захисне заземлення.")}
      </div>

      {(noInverter || d.representative) && (
        <p className="sld-note">
          {noInverter && d.representative ? t3(lang,
            "Devizul nu are încă panouri și invertor: schița folosește modele reprezentative. Alege-le în deviz pentru o schiță exactă.",
            "The quote has no panels or inverter yet: this drawing uses representative models. Choose them in the quote for an exact drawing.",
            "В смете пока нет панелей и инвертора: схема использует условные модели. Выберите их в смете, чтобы схема была точной.")
            : noInverter ? t3(lang,
              "Devizul nu are încă invertor: schița folosește un model reprezentativ. Alege-l în deviz pentru o schiță exactă.",
              "The quote has no inverter yet: this drawing uses a representative model. Choose it in the quote for an exact drawing.",
              "В смете пока нет инвертора: схема использует условную модель. Выберите его в смете, чтобы схема была точной.")
              : t3(lang,
                "Devizul nu are încă panouri: schița folosește un model reprezentativ. Alege-le în deviz pentru o schiță exactă.",
                "The quote has no panels yet: this drawing uses a representative model. Choose them in the quote for an exact drawing.",
                "В смете пока нет панелей: схема использует условную модель. Выберите их в смете, чтобы схема была точной.")}
        </p>
      )}
      {named && (
        <p className="sld-note">
          {t3(lang,
            `${named} nu este în registrul de echipamente VoltMira: numărul de intrări și împărțirea pe șiruri din schiță sunt presupuse. Verifică-le cu fișa lui tehnică.`,
            `${named} is not in VoltMira's equipment register: the number of inputs and the split into strings in this drawing are assumed. Check them against its datasheet.`,
            `${named} нет в реестре оборудования VoltMira: число входов и разбивка на цепочки на схеме условные. Сверьте их с его техническим описанием.`)}
        </p>
      )}
      {d.mixed && (
        <p className="sld-note">
          {t3(lang,
            "Devizul are invertoare de modele diferite: schița arată principiul, iar numărul de intrări este presupus. Fă câte o schiță pentru fiecare invertor, cu șirurile lui, și alege-i întrerupătorul de CA (? A).",
            "The quote has inverters of different models: this drawing shows the principle, and the number of inputs is assumed. Make a drawing for each inverter, with its own strings, and size its AC breaker (? A).",
            "В смете инверторы разных моделей: схема показывает принцип, а число входов условное. Сделайте отдельную схему для каждого инвертора, с его цепочками, и подберите его автомат на стороне AC (? А).")}
        </p>
      )}
      {d.acChecked === false && !d.mixed && (
        <p className="sld-note">
          {t3(lang,
            "? A pe partea de CA: linia invertorului din deviz nu are putere. Scrie-o în deviz, ca să poată fi ales întrerupătorul.",
            "? A on the AC side: the inverter's line in the quote has no rating. Add it, so the breaker can be sized.",
            "? А на стороне AC: в строке инвертора нет мощности. Укажите её в смете, чтобы можно было подобрать автомат.")}
        </p>
      )}
      {unsized && (
        <p className="sld-note">
          {t3(lang,
            "? A: panoul din deviz nu este în registrul de echipamente VoltMira, deci curentul lui de scurtcircuit nu este cunoscut. Alege protecția după fișa lui tehnică.",
            "? A: the quote's panel is not in VoltMira's equipment register, so its short-circuit current is not known. Size the protection from its datasheet.",
            "? А: панели из сметы нет в реестре оборудования VoltMira, поэтому её ток короткого замыкания неизвестен. Подберите защиту по её техническому описанию.")}
        </p>
      )}

      <style dangerouslySetInnerHTML={{ __html: `
        .sld-wrap{background:#fff;color:${INK};border:1px solid ${LINE};border-radius:var(--screen-radius,8px);padding:18px;
          font-family:'Inter',system-ui,sans-serif}
        .sld-title{display:flex;justify-content:space-between;align-items:flex-start;gap:10px;margin-bottom:10px;font-size:13px}
        .sld-title span{color:${MUTED};font-size:11.5px;white-space:nowrap}
        .sld-addr{color:${MUTED};font-size:11px;margin-top:2px}
        .sld-scroll{overflow-x:auto}
        .sld-scroll svg{display:block}
        .sld-legend{display:flex;gap:20px;flex-wrap:wrap;margin-top:14px;padding-top:12px;border-top:1px solid ${LINE};font-size:11.5px}
        .sld-legend div{display:flex;flex-direction:column;gap:2px}
        .sld-legend span{color:${MUTED};font-size:10.5px}
        .sld-cable-row{display:flex;align-items:center;gap:10px;flex-wrap:wrap;margin-top:12px;font-size:12px}
        .sld-cable-row label{color:${MUTED};font-size:11px}
        .sld-cable-row input{width:70px;padding:5px 8px;border:1px solid ${LINE};border-radius:var(--btn-r,6px);font-family:inherit;font-size:12px;color:${INK};background:#fff}
        .sld-cable-out{color:${INK}}
        .sld-key{font-size:10.5px;color:${MUTED};line-height:1.5;margin-top:12px}
        .sld-note{font-size:11.5px;color:#B4472F;margin:12px 0 0}
        /* on a phone the drawing keeps its size and slides in its own box */
        @media screen and (max-width:700px){.sld-scroll svg{width:780px}}
        @media print{
          .sld-wrap{border:none}
          .sld-cable-row input{border:none;background:none}
        }
      ` }} />
    </div>
  );
}
