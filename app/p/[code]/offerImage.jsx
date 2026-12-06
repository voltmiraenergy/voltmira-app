// app/p/[code]/offerImage.jsx: the drawing of an offer link's picture (opengraph-image.jsx), apart from the reading of the offer, so it
// can be checked with sample figures without opening a real client's offer. f = previewFacts() (linkPreview.js), null for an offer
// that cannot be read.
import { lp } from "./linkPreview.js";

// a fact is one short line: its spaces do not break. (Satori set an ordinary space in "7.812 kWh pe an" twice as wide.)
const nb = (s) => String(s).replace(/ /g, " ");

const FOREST = "#0D2118", ON = "#EDF2EC", ON2 = "#A9BAAE", LINE = "rgba(255,255,255,.18)";

function Mark({ size: s = 40 }) {
  return (
    <svg width={s} height={s} viewBox="0 0 34 34" fill="none">
      <rect width="34" height="34" rx="8" fill="#142A21" />
      <path d="M8 25 L14 12" stroke="#C4543B" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M14.5 25 L20.5 9" stroke="#E89B2D" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M21 25 L27 6.5" stroke="#3FAE6A" strokeWidth="2.6" strokeLinecap="round" />
      <circle cx="20.5" cy="9" r="2.1" fill="#E89B2D" />
    </svg>
  );
}

/** @param {ReturnType<import("./linkPreview.js").previewFacts>} f @param {"ro"|"en"|"ru"} lang */
export function offerImage(f, lang = "ro") {
  const big = f ? f.sys : lp("gone", lang);
  const bigSize = big.length > 30 ? 68 : 80;
  return (
    <div style={{ width: "100%", height: "100%", display: "flex", flexDirection: "column", justifyContent: "space-between",
      background: FOREST, color: ON, padding: "60px 72px 52px", fontFamily: "Inter Tight" }}>
      <div style={{ display: "flex", flexDirection: "column" }}>
        {f?.co ? <div style={{ display: "flex", fontSize: 32, fontWeight: 500, color: ON2, letterSpacing: -0.3 }}>{f.co}</div> : null}
        <div style={{ display: "flex", marginTop: f?.co ? 30 : 0 }}>
          <div style={{ display: "flex", padding: "6px 14px", borderRadius: 4, background: "rgba(255,255,255,.12)", fontSize: 26, fontWeight: 500, color: ON }}>
            {lp("kicker", lang)}
          </div>
        </div>
        <div style={{ display: "flex", marginTop: 22, fontSize: bigSize, fontWeight: 700, lineHeight: 1.04, letterSpacing: -2.4, color: "#FFFFFF", maxWidth: 1040 }}>
          {big}
        </div>
      </div>
      <div style={{ display: "flex", flexDirection: "column" }}>
        {f && f.facts.length ? (
          <div style={{ display: "flex", gap: 40 }}>
            {f.facts.map((x) => (
              <div key={x.label} style={{ display: "flex", flexDirection: "column", flex: 1, borderTop: `2px solid ${LINE}`, paddingTop: 16 }}>
                <div style={{ display: "flex", fontSize: 24, fontWeight: 500, color: ON2 }}>{x.label}</div>
                <div style={{ display: "flex", marginTop: 6, fontSize: 36, fontWeight: 700, color: "#FFFFFF", letterSpacing: -0.6 }}>{nb(x.value)}</div>
              </div>
            ))}
          </div>
        ) : null}
        <div style={{ display: "flex", alignItems: "center", gap: 14, marginTop: 34 }}>
          <Mark size={38} />
          <div style={{ display: "flex", fontSize: 24, fontWeight: 500, color: ON2 }}>{lp("made", lang)}</div>
        </div>
      </div>
    </div>
  );
}
