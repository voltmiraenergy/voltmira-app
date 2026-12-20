// app/my/_components/MonthChart.jsx: months as bars (the person's own figures), with an optional mark across each bar for what was expected
// (the promised month). One scale for bars, marks and the grid; the table beside every chart is the same data in words, so nothing is said by
// the picture alone. No hooks: it draws on the server and inside client components alike.
// Two drawings of the same data: one for wide screens, one for phones (CSS shows one). A single drawing scaled down to a phone made its
// labels about 5 px tall; the phone drawing is narrower, so its text stays readable, and it names every other month when there are many.
const WIDE = { W: 640, H: 200, L: 44, R: 8, T: 12, B: 28, cls: "mc-wide", every: 1 };
const NARROW = { W: 340, H: 220, L: 52, R: 6, T: 12, B: 30, cls: "mc-narrow", every: 2 };

/** A round top for the axis: 1, 2 or 5 times a power of ten, at or above the largest value. */
export function niceMax(v) {
  if (!(v > 0)) return 1;
  const p = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 2, 5, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}

/**
 * @param {{ rows: { key: string, label: string, title: string, value: number, mark?: number|null }[], ariaLabel: string,
 *           legend?: { bar: string, mark?: string }, fmt: (n:number)=>string }} p
 */
export default function MonthChart({ rows, ariaLabel, legend = null, fmt }) {
  if (!rows || !rows.length) return null;
  const top = niceMax(Math.max(...rows.map((r) => Math.max(r.value || 0, r.mark || 0))));
  const hasMark = rows.some((r) => r.mark != null);
  return (
    <figure className="mchart">
      <Drawing g={WIDE} rows={rows} top={top} ariaLabel={ariaLabel} fmt={fmt} />
      <Drawing g={NARROW} rows={rows} top={top} ariaLabel={ariaLabel} fmt={fmt} />
      {legend ? (
        <figcaption className="mc-legend">
          <span><i className="mc-key mc-key-bar" aria-hidden="true" />{legend.bar}</span>
          {hasMark && legend.mark ? <span><i className="mc-key mc-key-mark" aria-hidden="true" />{legend.mark}</span> : null}
        </figcaption>
      ) : null}
    </figure>
  );
}

function Drawing({ g, rows, top, ariaLabel, fmt }) {
  const { W, H } = g;
  const plotW = W - g.L - g.R, plotH = H - g.T - g.B;
  const slot = plotW / Math.max(rows.length, 6);
  const bw = Math.min(36, slot * 0.56);
  const y = (v) => g.T + plotH - (Math.max(0, v) / top) * plotH;
  // with many months on a phone, every other label, counted from the latest so the newest month is always named
  const step = rows.length > 6 ? g.every : 1;
  return (
    <svg className={g.cls} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={ariaLabel} preserveAspectRatio="xMidYMid meet">
      {[0, 0.5, 1].map((f) => (
        <g key={f}>
          <line x1={g.L} x2={W - g.R} y1={y(top * f)} y2={y(top * f)} className={f === 0 ? "mc-base" : "mc-grid"} />
          <text x={g.L - 8} y={y(top * f) + 4} className="mc-tick" textAnchor="end">{fmt(top * f)}</text>
        </g>
      ))}
      {rows.map((r, i) => {
        const cx = g.L + slot * i + slot / 2;
        const h = Math.max(0, y(0) - y(r.value || 0));
        // a bar with a rounded top (4 px) standing on the base line
        const x0 = cx - bw / 2, top0 = y(0) - h, rr = Math.min(4, h, bw / 2);
        const d = h > 0 ? `M${x0},${y(0)}V${top0 + rr}Q${x0},${top0} ${x0 + rr},${top0}H${x0 + bw - rr}Q${x0 + bw},${top0} ${x0 + bw},${top0 + rr}V${y(0)}Z` : "";
        return (
          <g key={r.key}>
            <title>{r.title}</title>
            {d ? <path d={d} className="mc-bar" /> : null}
            {r.mark != null ? <line x1={cx - bw / 2 - 4} x2={cx + bw / 2 + 4} y1={y(r.mark)} y2={y(r.mark)} className="mc-mark" /> : null}
            {/* an invisible target wider than the bar, so the month's figures show on hover anywhere in its column */}
            <rect x={cx - slot / 2} y={g.T} width={slot} height={plotH} fill="transparent" />
            {(rows.length - 1 - i) % step === 0 ? <text x={cx} y={H - 8} className="mc-lab" textAnchor="middle">{r.label}</text> : null}
          </g>
        );
      })}
    </svg>
  );
}
