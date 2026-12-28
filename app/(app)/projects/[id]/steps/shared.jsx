"use client";
// app/(app)/projects/[id]/steps/shared.jsx: the small pieces the offer editor and its steps share (Batch 14, 2026-12-07): the month
// names, the line icons, the 25-year payback chart (redone 2026-12-08), the currency words, the labelled switch and the money field typed in the
// offer's currency. Moved here unchanged from editor.jsx, so each step file can use them.
import { useEffect, useRef, useState } from "react";
import { st } from "./text.js";

// Short month labels in the app's language, via Intl: no extra i18n keys needed.
export function monthLabels(lang) {
  const loc = { en: "en-GB", ro: "ro-RO", ru: "ru-RU", uk: "uk-UA" }[lang] || "en-GB";
  const fmt = new Intl.DateTimeFormat(loc, { month: "short" });
  return Array.from({ length: 12 }, (_, i) => fmt.format(new Date(2021, i, 1)));
}

/* ---------- small SVG helpers ---------- */
// Line icons for the header actions and tool buttons (Lucide geometry).
export const QI = {
  pdf: <><path d="M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z" /><path d="M14 2v5a1 1 0 0 0 1 1h5" /><path d="M12 18v-6" /><path d="m9 15 3 3 3-3" /></>,
  receipt: <><path d="M13 16H8" /><path d="M14 8H8" /><path d="M16 12H8" /><path d="M4 3a1 1 0 0 1 1-1 1.3 1.3 0 0 1 .7.2l.933.6a1.3 1.3 0 0 0 1.4 0l.934-.6a1.3 1.3 0 0 1 1.4 0l.933.6a1.3 1.3 0 0 0 1.4 0l.933-.6a1.3 1.3 0 0 1 1.4 0l.934.6a1.3 1.3 0 0 0 1.4 0l.933-.6A1.3 1.3 0 0 1 19 2a1 1 0 0 1 1 1v18a1 1 0 0 1-1 1 1.3 1.3 0 0 1-.7-.2l-.933-.6a1.3 1.3 0 0 0-1.4 0l-.934.6a1.3 1.3 0 0 1-1.4 0l-.933-.6a1.3 1.3 0 0 0-1.4 0l-.933.6a1.3 1.3 0 0 1-1.4 0l-.934-.6a1.3 1.3 0 0 0-1.4 0l-.933.6a1.3 1.3 0 0 1-.7.2 1 1 0 0 1-1-1z" /></>,
  scale: <><path d="m16 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z" /><path d="m2 16 3-8 3 8c-.87.65-1.92 1-3 1s-2.13-.35-3-1Z" /><path d="M7 21h10" /><path d="M12 3v18" /><path d="M3 7h2c2 0 5-1 7-2 2 1 5 2 7 2h2" /></>,
  bookmark: <path d="m19 21-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z" />,
  link: <><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" /><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" /></>,
  roof: <><path d="M3 10.5 12 3l9 7.5" /><path d="M5 9v11h14V9" /><path d="M9 20v-6h6v6" /></>,
  sun: <><circle cx="12" cy="12" r="4" /><path d="M12 2v2" /><path d="M12 20v2" /><path d="m4.93 4.93 1.41 1.41" /><path d="m17.66 17.66 1.41 1.41" /><path d="M2 12h2" /><path d="M20 12h2" /><path d="m6.34 17.66-1.41 1.41" /><path d="m19.07 4.93-1.41 1.41" /></>,
  upload: <><path d="M12 3v12" /><path d="m17 8-5-5-5 5" /><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /></>,
  chev: <path d="m9 18 6-6-6-6" />,
  check: <path d="M20 6 9 17l-5-5" />,
  eye: <><path d="M2.06 12.35a1 1 0 0 1 0-.7 10.75 10.75 0 0 1 19.88 0 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-19.88 0" /><circle cx="12" cy="12" r="3" /></>,
};
export const Qi = ({ d, size = 15, w = 2 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{QI[d]}</svg>
);

/* ---------- the payback, year by year (redone 2026-12-08) ---------- */
// What the system has returned minus its price at the end of each year, in the three cases, on one money scale in the offer's currency:
// the years along the bottom, round amounts up the side with zero marked, each line named at its end, the year the expected case is paid
// back marked on the zero line, and under a pointer (or the arrow keys) the three values of that year. Each case has its own line style
// as well as its colour, so no one needs the colour to tell them apart (the colours were checked for colour-blind readers, light and
// dark); a table of the same figures every five years is there for screen readers. The drawing is made at the width it is shown at, so
// its words stay at their real size on a phone; there the names are in the legend above it and a year's values show under it.
export const CASES = [["o", "opti"], ["e", "expc"], ["p", "pess"]];
const niceStep = (range, count) => {
  const raw = range / Math.max(1, count), mag = Math.pow(10, Math.floor(Math.log10(raw))), n = raw / mag;
  return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * mag;
};
export function CaseSwatch({ cls }) {
  return <svg className="pc-sw" viewBox="0 0 28 10" aria-hidden="true"><line className={"pc-l " + cls} x1="2" y1="5" x2="26" y2="5" /></svg>;
}
export function PaybackChart({ q, lang, fmt, names, yearsWord }) {
  const [hi, setHi] = useState(null);
  const [W, setW] = useState(680);
  const box = useRef(null);
  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === "undefined") return undefined;
    const ro = new ResizeObserver(([e]) => { const w = Math.round(e.contentRect.width); if (w > 0) setW(w); });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const narrow = W < 520;
  const years = q.e.horizon;
  const series = Object.fromEntries(CASES.map(([k]) => [k, [-q[k].cost, ...q[k].rows]]));
  // the scale in the offer's currency, so the amounts on the side are round there
  const local = (eur) => fmt.toLocal(eur);
  const all = CASES.flatMap(([k]) => series[k].map(local)).concat(0);
  const step = niceStep((Math.max(...all) - Math.min(...all)) || 1, narrow ? 4 : 5);
  const lo = Math.floor(Math.min(...all) / step) * step, up = Math.ceil(Math.max(...all) / step) * step;
  const ticks = [];
  for (let v = lo; v <= up + step / 2; v += step) ticks.push(Math.round(v / step) * step);
  const tickText = (v) => (v === 0 ? "0" : fmt.compact(fmt.fromLocal(v)));
  // room on the left for the longest amount; on the right for the longest name (on a phone the names are in the legend)
  const L = Math.min(112, Math.max(40, Math.round(Math.max(...ticks.map((v) => tickText(v).length)) * 6.6) + 12));
  const R = narrow ? 14 : Math.min(128, Math.round(Math.max(...CASES.map(([, c]) => names[c].length)) * 7.2) + 26);
  const H = narrow ? 230 : 280, T = 14, B = 30;
  // to a tenth of a pixel: the server and the browser can differ in the last digit of a power (Math.pow), and React then finds the page changed
  const px = (v) => Math.round(v * 10) / 10;
  const X = (i) => px(L + (i / years) * (W - L - R));
  const YL = (v) => px(T + (1 - (v - lo) / ((up - lo) || 1)) * (H - T - B));
  const Y = (eur) => YL(local(eur));
  const path = (arr) => arr.map((v, i) => (i ? "L" : "M") + X(i).toFixed(1) + " " + Y(v).toFixed(1)).join(" ");
  const xt = [];
  for (let y = 0; y <= years; y += 5) xt.push(y);
  if (xt[xt.length - 1] !== years) xt.push(years);
  const ends = CASES.map(([k, cls]) => ({ k, cls, y: Y(series[k][years]) })).sort((a, b) => a.y - b.y);
  for (let i = 1; i < ends.length; i++) if (ends[i].y - ends[i - 1].y < 16) ends[i].y = ends[i - 1].y + 16;
  const be = q.e.payback;
  const beYear = be != null && be > 0 && be <= years ? Math.ceil(be) : null;
  const bx = beYear != null ? X(be) : null;
  const zero = YL(0);
  const at = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * W;
    setHi(Math.max(0, Math.min(years, Math.round(((x - L) / (W - L - R)) * years))));
  };
  const key = (e) => {
    const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
    if (d) { e.preventDefault(); setHi((h) => Math.max(0, Math.min(years, (h ?? beYear ?? 0) + d))); }
    else if (e.key === "Home") { e.preventDefault(); setHi(0); }
    else if (e.key === "End") { e.preventDefault(); setHi(years); }
    else if (e.key === "Escape") setHi(null);
  };
  // the year shown: the one under the pointer; on a phone, until the chart is touched, the year the expected case is paid back
  const shown = hi ?? (narrow ? (beYear ?? years) : null);
  const values = shown != null && CASES.map(([k, cls]) => (
    <span key={k}><CaseSwatch cls={cls} /><i>{names[cls]}</i><em>{fmt(series[k][shown])}</em></span>
  ));
  // the payback label sits below the zero line, right of its mark (the lines are below zero only to the left of it); a phone has no
  // room for it beside the mark, so there the mark stays and the words head the readout under the chart
  const beText = beYear != null ? st("pc_be", lang, { n: beYear }) : "";
  const beRight = bx != null && bx + 9 + beText.length * 6.9 <= W - R + (narrow ? 0 : 6);
  return (
    <div className="pc" ref={box}>
      <svg className="pc-svg" width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" tabIndex={0}
        aria-label={st("pc_aria", lang, { h: years })}
        onPointerMove={at} onPointerDown={at} onPointerLeave={(e) => { if (e.pointerType === "mouse") setHi(null); }}
        onKeyDown={key} onFocus={() => setHi((h) => h ?? beYear ?? years)} onBlur={() => setHi(null)}>
        {ticks.map((v) => (
          <g key={v}>
            <line className={v === 0 ? "pc-zero" : "pc-grid"} x1={L} x2={W - R + (narrow ? 0 : 6)} y1={YL(v)} y2={YL(v)} />
            <text className="pc-t" x={L - 8} y={YL(v) + 4} textAnchor="end">{tickText(v)}</text>
          </g>
        ))}
        {xt.map((y) => <text key={y} className="pc-t" x={X(y)} y={H - 9} textAnchor={y === years && narrow ? "end" : "middle"}>{y}</text>)}
        {narrow
          ? <text className="pc-t" x={L - 8} y={H - 9} textAnchor="end">{yearsWord}</text>
          : <text className="pc-t" x={X(years) + 16} y={H - 9} textAnchor="start">{yearsWord}</text>}
        {CASES.map(([k, cls]) => <path key={k} className={"pc-l " + cls} d={path(series[k])} />)}
        {!narrow && ends.map(({ k, cls, y }) => (
          <g key={k}>
            <line className={"pc-l " + cls} x1={X(years) + 6} x2={X(years) + 20} y1={y} y2={y} />
            <text className="pc-n" x={X(years) + 25} y={y + 4}>{names[cls]}</text>
          </g>
        ))}
        {bx != null && (
          <g className="pc-be">
            <circle cx={bx} cy={zero} r="5" />
            {!narrow && <text x={beRight ? bx + 9 : bx - 9} y={zero + 19} textAnchor={beRight ? "start" : "end"}>{beText}</text>}
          </g>
        )}
        {shown != null && (
          <g className="pc-hover">
            <line x1={X(shown)} x2={X(shown)} y1={T} y2={H - B} />
            {CASES.map(([k, cls]) => <circle key={k} className={"pc-dot " + cls} cx={X(shown)} cy={Y(series[k][shown])} r="4.5" />)}
          </g>
        )}
      </svg>
      {/* a year's values: beside the pointer on a computer, under the chart on a phone (where a finger would cover them) */}
      {narrow ? (
        <div className="pc-read" aria-live="polite">
          <b>{hi == null && beYear != null ? st("pc_be_t", lang, { n: beYear }) : st("pc_year", lang, { n: shown })}</b>{values}
          <span className="pc-hint">{st("pc_hint", lang)}</span>
        </div>
      ) : hi != null && (
        <div className={"pc-tip" + (X(hi) > W / 2 ? " is-left" : "")} style={{ left: X(hi) }} aria-live="polite">
          <b>{st("pc_year", lang, { n: hi })}</b>{values}
        </div>
      )}
      {/* for screen readers; hidden by its wrapper, because a table never gets narrower than its words and would widen the page */}
      <div className="sr">
        <table>
          <caption>{st("pc_table", lang)}</caption>
          <thead><tr><th scope="col">{yearsWord}</th>{CASES.map(([, cls]) => <th key={cls} scope="col">{names[cls]}</th>)}</tr></thead>
          <tbody>{xt.map((y) => <tr key={y}><th scope="row">{y}</th>{CASES.map(([k]) => <td key={k}>{fmt(series[k][y])}</td>)}</tr>)}</tbody>
        </table>
      </div>
    </div>
  );
}

/* ---------- the offer's currency ---------- */
// Copy for the currency choice, in the four languages, kept beside the one
// place that uses it rather than in lib/i18n.js (same helper as UaPanel).
export const t3 = (lang, ro, en, ru, uk) => (lang === "en" ? en : lang === "ru" ? ru : lang === "uk" ? (uk ?? en) : ro);
// Each currency as an option, as the object of "switch the offer to ...", and
// the client it suits ("for a client in Ukraine").
export const CUR_TXT = {
  MDL: { opt: ["Lei moldovenești (MDL)", "Moldovan lei (MDL)", "Молдавские леи (MDL)", "Молдовські леї (MDL)"],
    short: ["lei, MDL", "lei, MDL", "леи, MDL", "леї, MDL"],
    acc: ["lei moldovenești (MDL)", "Moldovan lei (MDL)", "молдавские леи (MDL)", "молдовські леї (MDL)"],
    who: ["un client din Moldova", "a client in Moldova", "клиента из Молдовы", "клієнта з Молдови"] },
  UAH: { opt: ["Grivne ucrainene (UAH)", "Ukrainian hryvnia (UAH)", "Украинские гривны (UAH)", "Українські гривні (UAH)"],
    short: ["grivne, UAH", "hryvnia, UAH", "гривны, UAH", "гривні, UAH"],
    acc: ["grivne (UAH)", "hryvnia (UAH)", "гривны (UAH)", "гривні (UAH)"],
    who: ["un client din Ucraina", "a client in Ukraine", "клиента из Украины", "клієнта з України"] },
  EUR: { opt: ["Euro (EUR)", "Euro (EUR)", "Евро (EUR)", "Євро (EUR)"],
    short: ["euro, EUR", "euro, EUR", "евро, EUR", "євро, EUR"],
    acc: ["euro (EUR)", "euro (EUR)", "евро (EUR)", "євро (EUR)"],
    who: ["", "", "", ""] },
  RON: { opt: ["Lei românești (RON)", "Romanian lei (RON)", "Румынские леи (RON)", "Румунські леї (RON)"],
    short: ["lei, RON", "lei, RON", "леи, RON", "леї, RON"],
    acc: ["lei românești (RON)", "Romanian lei (RON)", "румынские леи (RON)", "румунські леї (RON)"],
    who: ["un client din România", "a client in Romania", "клиента из Румынии", "клієнта з Румунії"] },
};
export const curTxt = (lang, cur, k) => t3(lang, ...(CUR_TXT[cur] || CUR_TXT.EUR)[k]);

// A labelled switch. A component of its own (not a helper called while the page renders), so the handler it is
// given is never taken for something that runs during render.
export function CheckRow({ on, label, sub, onChange }) {
  return (
    <label className="check" style={{ marginTop: 10 }}>
      <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} />
      <span className="toggle-pill" />
      <span className="txt">{label}<small>{sub}</small></span>
    </label>
  );
}

// A money field typed in the offer's own currency (lei, hryvnia), for the
// electricity price and the monthly loan payment. The quote stores EUR, so the
// field keeps the text being typed ("3," then "3,4") and only converts what it
// hands on; it shows the stored amount, in the offer's currency, again once it
// loses focus. allowZero: an empty or 0 field means 0 (a loan), not "ignore".
export function LocalMoneyInput({ eur, fmt, onEur, dec = 2, allowZero = false, maxEur = 0, className = "input", id }) {
  const [draft, setDraft] = useState(null);
  const f = 10 ** dec;
  const shown = draft ?? String(Math.round(fmt.toLocal(eur) * f) / f);
  // maxEur: an amount above it is not taken (the field goes back to the saved one when left), as the euro field's max does
  const maxLocal = maxEur > 0 ? Math.floor(fmt.toLocal(maxEur) * f) / f : undefined;
  return (
    <input id={id} className={className} type="number" step={dec > 0 ? 1 / f : 1} min="0" max={maxLocal} value={shown}
      onFocus={() => setDraft(shown)} onBlur={() => setDraft(null)}
      onChange={(e) => {
        setDraft(e.target.value);
        const v = e.target.value === "" ? 0 : +e.target.value;
        if ((allowZero ? v >= 0 : v > 0) && !(maxEur > 0 && fmt.fromLocal(v) > maxEur)) onEur(fmt.fromLocal(v));
      }} />
  );
}
