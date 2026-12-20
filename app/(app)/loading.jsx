// app/(app)/loading.jsx: shown INSTANTLY on every navigation inside the app
// while the page's server data streams in. The sidebar (layout) stays put, so a
// click paints a full shell immediately instead of a blank wait: the main
// reason the app felt slower than the static demo even when data was quick.
// On top, the VoltMira mark writes its three strokes on a loop (components/LogoLoader.jsx),
// the same mark that opens the installed app; under it, the page's shape in grey.
import { cookies } from "next/headers";
import LogoLoader from "../../components/LogoLoader.jsx";
import { t, normLang } from "../../lib/i18n.js";

const LOAD_CSS = `
@keyframes vm-shimmer{0%{background-position:200% 0}100%{background-position:-200% 0}}
.vm-load-head{display:flex;align-items:center;gap:12px;margin:0 0 18px;color:var(--ink-2, inherit)}
@media (prefers-reduced-motion: reduce){.vm-load-bar{animation:none!important}}
`;

export default async function Loading() {
  let lang = "ro";
  try {
    const saved = (await cookies()).get("voltmira_lang")?.value;
    if (saved) lang = normLang(saved);
  } catch { /* no cookie to read: the words stay Romanian, the site's first language */ }
  const bar = (w, h = 14) => ({
    width: w, height: h, borderRadius: 7,
    background: "linear-gradient(90deg, var(--line) 25%, var(--paper-2) 50%, var(--line) 75%)",
    backgroundSize: "200% 100%", animation: "vm-shimmer 1.2s ease-in-out infinite",
  });
  const card = {
    background: "var(--paper-2)", border: "1px solid var(--line)",
    borderRadius: 8, padding: 18,
  };
  return (
    <div style={{ maxWidth: 1000, margin: "0 auto" }} aria-busy="true">
      <style>{LOAD_CSS}</style>
      <div className="vm-load-head">
        <LogoLoader size="inline" label={t("loading", lang)} />
      </div>
      <div className="vm-load-bar" style={bar(200, 26)} />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit,minmax(160px,1fr))", gap: 14, margin: "22px 0" }}>
        {[0, 1, 2, 3].map(i => (
          <div key={i} style={card}>
            <div className="vm-load-bar" style={bar("55%", 22)} />
            <div className="vm-load-bar" style={{ ...bar("40%", 11), marginTop: 12 }} />
          </div>
        ))}
      </div>
      <div style={{ ...card, marginBottom: 16 }}>
        {[0, 1, 2, 3, 4].map(i => (
          <div key={i} style={{ display: "flex", gap: 14, padding: "12px 0", borderBottom: "1px solid var(--line)" }}>
            <div className="vm-load-bar" style={{ ...bar("40%"), flex: 1 }} />
            <div className="vm-load-bar" style={bar(60)} />
            <div className="vm-load-bar" style={bar(70)} />
          </div>
        ))}
      </div>
    </div>
  );
}
