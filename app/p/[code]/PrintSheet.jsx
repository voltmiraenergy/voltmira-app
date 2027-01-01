// app/p/[code]/PrintSheet.jsx — the proposal PDF the client keeps.
//
// A whole-page cover and four A4 pages (the master prompt of 2026-12-05; the cover added 2026-12-06, the user: "make it
// look European, with a cover, a whole page"):
//   page 1  the cover: the installer, a photograph, the project and who it is for, the system in four facts, who
//           prepared it, the offer's reference and dates. No price, no running header, no page number;
//   page 2  the commercial offer: the introduction, the total price (the strongest figure), VAT, what it includes,
//           the two estimates (annual savings, payback), any optional variants kept apart from the total, and the
//           production month by month;
//   page 3  system design and equipment: the property from above, the technical summary (DC, AC, DC/AC, panels,
//           orientation, configuration), each component with its maker's data or the quote's own description;
//   page 4  investment and financial analysis: the investment, the key figures, where the saving comes from (the
//           engine's own split), three scenarios with what changes between them, the 25-year position, financing
//           only when the installer entered it, the assumptions and what the calculation leaves out;
//   page 5  warranties (manufacturer and installer apart), included and excluded, the stages of the work, the payment
//           schedule (amounts that add up to the total exactly), and acceptance.
// The design checks, the support programmes, Ukraine's outage plan and the year-by-year table live on the web offer.
// The running header and the page numbers live in the @page margin boxes. Every figure comes from offerFigures.js, shared
// with the web offer; nothing here calculates a new financial result. Rendered instead of the web offer when ?print=1.
import { t } from "../../../lib/i18n.js";
import { marketKey } from "../../../lib/roScheme.js";
import { pt } from "../../../lib/payText.js";
import { CashflowSVG, MonthlySVG, CHART } from "./charts.jsx";
import { ppt, yearsN, kwhUnit } from "./text.js";
import { offerFigures } from "./offerFigures.js";
import { BatteryFull, Sun, Wrench, Zap } from "lucide-react";
import RoofSatellite from "../../../components/RoofSatellite.jsx";
import RoofPhotoPlan from "../../../components/RoofPhotoPlan.jsx";
import { HEAD_EMBED_CSS } from "../../../lib/monoEmbed.js";
import { introParas } from "../../../lib/offerIntro.js";
import { gridTimingVars } from "../../../lib/gridTiming.js";

// A top-down snapshot of the roof Site Designer actually drew: each plane's
// real outline, the real fitted panel rectangles and any obstacles skipped.
// `planes[].outline/obstacles/panels` arrive projected to local meters
// (createProposal, at send time), so this only scales and flips an axis.
// Exported: the live page (page.jsx) shows the same drawing.
export function RoofSnapshotSVG({ planes }) {
  const W = 680, PAD = 18;
  const allPts = [];
  planes.forEach((pl) => {
    pl.outline.forEach((p) => allPts.push(p));
    (pl.obstacles || []).forEach((o) => o.forEach((p) => allPts.push(p)));
  });
  if (allPts.length === 0) return null;
  const xs = allPts.map((p) => p[0]), ys = allPts.map((p) => p[1]);
  const minX = Math.min(...xs), maxX = Math.max(...xs);
  const minY = Math.min(...ys), maxY = Math.max(...ys);
  const spanX = Math.max(1, maxX - minX), spanY = Math.max(1, maxY - minY);
  const scale = (W - PAD * 2) / spanX;
  const H = spanY * scale + PAD * 2;
  // World meters (y north-positive) to SVG pixels (y down).
  const toSvg = ([x, y]) => [PAD + (x - minX) * scale, PAD + (maxY - y) * scale];
  const pts = (ring) => ring.map((p) => toSvg(p).join(",")).join(" ");
  const sharedObstacles = planes[0]?.obstacles || [];
  return (
    <svg className="p-roof-svg" viewBox={`0 0 ${W} ${H}`} xmlns="http://www.w3.org/2000/svg">
      {planes.map((pl, i) => (
        <g key={i}>
          <polygon points={pts(pl.outline)} fill="#FFFFFF" stroke="#8A8574" strokeWidth="1.5" />
          {pl.panels.map((ring, j) => (
            <polygon key={j} points={pts(ring)} fill="#1E6B4E" fillOpacity="0.6" stroke="#0F4E38" strokeWidth="0.5" />
          ))}
        </g>
      ))}
      {sharedObstacles.map((ring, j) => (
        <polygon key={j} points={pts(ring)} fill="#C4543B" fillOpacity="0.3" stroke="#C4543B" strokeWidth="1" strokeDasharray="2.5 2" />
      ))}
    </svg>
  );
}

// The subscript digits makers write in a name ("LiFePO₄"): drawn as markup with the ordinary digit, which Inter has.
const SUBS = "₀₁₂₃₄₅₆₇₈₉";
function subs(text) {
  const str = String(text ?? "");
  if (!/[₀-₉]/.test(str)) return str;
  return str.split(/([₀-₉]+)/).map((part, i) => (i % 2 ? <sub key={i}>{[...part].map((c) => SUBS.indexOf(c)).join("")}</sub> : part));
}

// A text for a CSS `content:` string (the running header and footer). The company's name and the
// title are typed by people: quotes and backslashes are escaped, and "<" too, so nothing can close the <style>.
const cssText = (s) => '"' + String(s || "").replace(/[\r\n]+/g, " ").replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/</g, "\\3C ") + '"';

// The proposal's palette: white paper (since 2026-12-20), a light neutral tint where something must stand apart, forest,
// charcoal, a muted amber for the one marker that matters (break-even). One family for every heading and figure:
// Inter Tight, static cuts in lib/monoEmbed.js, Bold (700) for headings and money, Medium (500) for technical values
// (kWh, %, kW). Inter for text (injected by the PDF route). Since Batch 7 there is no second face for figures: the user asked for one font.
const D = "'Inter Tight','Inter',system-ui,sans-serif";
const M = D;
// white paper (the user, 2026-12-20: "dont make them creme, make them white"); the tints and rules beside it neutral, so
// nothing beige is left on the white
const PAGE = "#FFFFFF", FOREST = "#205B43", INK = "#242824", MUTED = "#6B6F68", LINE = "#E0E3DC", SOFT = "#F1F3EF", AMBER = "#D99A42";

function css({ headL, headR, footL, pageParts }) {
  const box = `font-family:Inter,system-ui,sans-serif;font-size:8pt;font-weight:400;color:${MUTED}`;
  const pageContent = `${cssText(pageParts[0])} counter(page) ${cssText(pageParts[1])} counter(pages) ${cssText(pageParts[2])}`;
  return `
  ${HEAD_EMBED_CSS}
  @page{ size:A4; margin:17mm 15mm 16mm; background:${PAGE};
    @top-left{content:${headL};${box};vertical-align:bottom;padding-bottom:5mm}
    @top-right{content:${headR};${box};vertical-align:bottom;padding-bottom:5mm}
    @bottom-left{content:${footL};${box};vertical-align:top;padding-top:5mm}
    @bottom-right{content:${pageContent};${box};vertical-align:top;padding-top:5mm}
  }
  /* the cover is a whole page of its own: no running header, no footer, no page number on it */
  @page :first{ @top-left{content:none} @top-right{content:none} @bottom-left{content:none} @bottom-right{content:none} }
  html,body{background:${PAGE}!important;margin:0}
  .print-sheet{width:180mm;max-width:100%;box-sizing:border-box;padding:12mm 0;margin:0 auto;color:${INK};
    font-family:Inter,system-ui,sans-serif;font-size:11px;line-height:1.45;font-variant-numeric:tabular-nums}
  .print-sheet *{box-sizing:border-box}
  .print-sheet p{margin:0}
  .print-sheet sub{font-size:.72em;line-height:0;vertical-align:-.22em}
  .print-sheet h1,.print-sheet h2,.print-sheet h3{font-family:${D};font-weight:700;margin:0;letter-spacing:-.01em}
  .m,.print-sheet .m{font-family:${M};font-weight:500;letter-spacing:-.01em;font-variant-numeric:tabular-nums}
  /* text inside the drawings (the map's credit, the charts) in the embedded Inter: an Arial there printed as a bitmap */
  .print-sheet svg text{font-family:Inter,system-ui,sans-serif!important}
  .q-tag{display:inline-block;margin-left:6px;padding:0 5px;border-radius:3px;background:${SOFT};color:${MUTED};font-family:Inter,system-ui,sans-serif;font-size:9px;font-weight:600;letter-spacing:0;vertical-align:1px}
  .q-note{font-size:9.5px;color:${MUTED};line-height:1.45}

  /* ---- the cover (2026-12-06, the user: "a cover, a whole page", the way European engineering reports open). One page,
     laid out as one column from top to bottom: who made the offer, the photograph, what it is and for whom, the system at
     a glance, then who prepared it and the dates, pinned to the foot of the page. No price on the cover: the money starts
     on the next page. The top row keeps the class pv-top: both PDF routes wait for it before printing
     (lib/renderProposalPdf.js, app/api/projects/[id]/offer-preview-pdf). */
  .p-cover{display:flex;flex-direction:column;height:261mm}
  .pv-top.c-top{display:flex;justify-content:space-between;align-items:center;gap:8mm;padding-bottom:4mm;border-bottom:1px solid ${INK}}
  .q-brand{display:flex;align-items:center;gap:10px;min-width:0}
  .q-brand img{height:34px;max-width:150px;object-fit:contain;flex:none}
  .q-brand b{font-family:${D};font-weight:700;font-size:17px;line-height:1.2;overflow-wrap:anywhere}
  .c-doc{flex:none;font-family:${D};font-weight:700;font-size:12px;color:${FOREST};white-space:nowrap}
  .q-hero{margin-top:6mm;height:80mm;border-radius:3px;overflow:hidden;background:#20261F;display:flex;align-items:center;justify-content:center}
  .q-hero > img{display:block;width:100%;height:100%;object-fit:cover}
  .q-hero > svg{flex:none;width:100%!important;height:auto!important;max-width:none!important;border-radius:0!important}
  /* the photograph takes whatever the page has left, so a long title or address never pushes the foot off the page */
  .q-hero.c-photo{flex:1 1 0;height:auto;min-height:85mm}
  /* the client's roof from above as the cover: it fills the photograph's box (cropping only the surroundings), no bands */
  .q-hero.c-photo{position:relative}
  .q-hero.c-photo > svg.is-fill{position:absolute;inset:0;height:100%!important}
  .q-cap{margin-top:1.5mm!important;font-size:9px;color:${MUTED}}
  .c-title{margin-top:8mm}
  .c-title h1{font-size:33px;line-height:1.08;letter-spacing:-.022em;text-wrap:balance;overflow-wrap:anywhere}
  .c-for{margin-top:3mm!important;font-size:12.5px;line-height:1.45;color:#454A44;overflow-wrap:anywhere}
  .q-facts{display:grid;margin:8mm 0 12mm;border-top:1px solid ${INK};border-bottom:1px solid ${LINE}}
  .q-facts > div{padding:3mm 3mm 3mm 0}
  .q-facts > div + div{padding-left:4mm;border-left:1px solid ${LINE}}
  .q-facts span{display:block;font-size:9.5px;color:${MUTED}}
  .q-facts b{display:block;margin-top:1px;font-size:17px}
  .c-foot{margin-top:auto;display:grid;grid-template-columns:minmax(0,1fr) auto;gap:10mm;align-items:end;padding-top:4mm;border-top:1px solid ${LINE}}
  .c-foot h4{margin:0 0 1.2mm;font-size:9.5px;font-weight:600;color:${MUTED}}
  .c-foot b{display:block;font-family:${D};font-weight:700;font-size:13px;line-height:1.25;overflow-wrap:anywhere}
  .c-foot p{margin-top:.8mm!important;font-size:10px;line-height:1.45;color:#454A44;overflow-wrap:anywhere}
  .c-dates{display:grid;grid-template-columns:auto auto;gap:1px 10px;margin:0;font-size:10px}
  .c-dates dt{color:${MUTED};margin:0}.c-dates dd{margin:0;text-align:right}
  .c-made{margin-top:3.5mm!important;font-size:8.5px;color:${MUTED}}

  /* ---- page 2: the commercial offer */
  .q-intro .lead{margin-top:0!important;font-size:12.5px;line-height:1.5;max-width:150mm}
  .q-intro .lead.own{font-size:11.5px;line-height:1.45;max-width:none}
  .q-intro .lead.own + .lead.own{margin-top:1.4mm!important}
  .q-deal{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,1fr);gap:6mm;margin-top:5mm}
  /* the price stands apart on a tinted panel, never a white card (the user, 2026-12-06) */
  .q-price{background:${SOFT};border-radius:3px;padding:5mm 6mm}
  .q-price span{display:block;font-size:10.5px;font-weight:600;color:${MUTED}}
  .q-price b{display:block;margin-top:1.5mm;font-family:${D};font-weight:700;font-size:34px;letter-spacing:-.02em;line-height:1.05;white-space:nowrap}
  .q-price p{margin-top:2mm!important;font-size:10.5px;color:#454A44}
  .q-price p.vat{margin-top:1.5mm!important;font-size:10px;color:${MUTED}}
  .q-est > div{padding:2.2mm 0;border-bottom:1px solid ${LINE}}
  .q-est > div:first-child{padding-top:0}
  .q-est span{display:block;font-size:10px;font-weight:600;color:${MUTED}}
  .q-est b{display:block;margin-top:1px;font-family:${D};font-weight:700;font-size:21px;letter-spacing:-.01em;white-space:nowrap}
  .q-est em{display:block;font-style:normal;font-size:9.5px;color:${MUTED}}
  .q-est .q-note{border:0;padding-top:2mm}
  .q-opts{margin-top:5mm}
  .q-opts h3{font-size:11.5px}
  
  /* ---- page heads and sections */
  .q-h{margin-bottom:2.5mm}
  .q-h h2{font-size:22px;line-height:1.15}
  .q-h p{margin-top:1.5mm!important;font-size:11px;color:${MUTED}}
  .q-sec{margin-top:3.2mm;padding-top:1.8mm;border-top:1px solid ${INK};break-inside:avoid;page-break-inside:avoid}
  .q-sec > h3{font-size:12.5px;margin-bottom:1.6mm;display:flex;justify-content:space-between;align-items:baseline;gap:6mm}
  .q-sec > h3 small{font-family:Inter,system-ui,sans-serif;font-size:9.5px;font-weight:400;color:${MUTED};letter-spacing:0}
  .q-t{width:100%;border-collapse:collapse}
  .q-t th{font-size:9px;font-weight:600;color:${MUTED};text-align:left;padding:0 3mm 1.2mm 0;border-bottom:1px solid ${LINE}}
  .q-t td{padding:1.15mm 3mm 1.15mm 0;border-bottom:1px solid ${LINE};vertical-align:top;font-size:10.5px}
  .q-t .r{text-align:right;padding-right:0}
  .q-t .num{text-align:right;padding-right:0;white-space:nowrap}

  /* ---- page 3: the system */
  .q-site{display:grid;grid-template-columns:58mm minmax(0,1fr);gap:6mm;align-items:stretch}
  .q-map{border-radius:3px;overflow:hidden;background:${SOFT};display:flex;align-items:center;justify-content:center}
  .q-map > svg{flex:none;width:100%!important;height:auto!important;max-width:none!important;border-radius:0!important}
  .q-map > svg.p-roof-svg{background:#FFFFFF}
  .q-map svg text{display:none}
  .q-map.is-plan{background:#FFFFFF;border:1px solid ${LINE}}
  .q-map-cap{margin-top:1.2mm!important;font-size:8.5px;color:${MUTED}}
  .q-spec{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:6mm;align-content:start}
  .q-spec > div{display:flex;justify-content:space-between;align-items:baseline;gap:8px;padding:1.55mm 0;border-bottom:1px solid ${LINE}}
  .q-spec span{font-size:10px;color:${MUTED}}
  .q-spec b{font-size:11px;text-align:right}
  .q-spec b.t{font-family:Inter,system-ui,sans-serif;font-weight:600}
  .q-spec i{font-style:normal;color:${MUTED};font-family:Inter,system-ui,sans-serif;font-weight:400;font-size:10px}
  /* the last column holds "× 13" or, over two short lines, "1 set, pentru 13 panouri". Nothing on the sheet may be wider
     than the paper: Chrome would shrink the whole document to fit it */
  .q-eq > div{display:grid;grid-template-columns:11mm minmax(0,1fr) 27mm 24mm;gap:3.5mm;align-items:center;padding:1.1mm 0;border-bottom:1px solid ${LINE};break-inside:avoid}
  .q-eq.compact{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:7mm}
  .q-eq.compact > div{grid-template-columns:minmax(0,1fr) fit-content(24mm);gap:2.5mm;padding:.8mm 0}
  .q-eq.compact small{display:inline;margin-right:1.6mm}
  .q-eq.compact strong{display:inline;font-size:10.5px}
  /* no white tile behind a product: the maker's photo (most are shot on white) is multiplied into the white page */
  .q-img{width:11mm;height:11mm;display:flex;align-items:center;justify-content:center;color:${FOREST};overflow:hidden}
  .q-img img{width:100%;height:100%;object-fit:contain;mix-blend-mode:multiply}
  .q-eq small{display:block;font-size:9px;color:${MUTED}}
  .q-eq strong{display:block;font-size:11px;font-weight:600;line-height:1.3;overflow-wrap:anywhere}
  .q-eq .sp{display:block;margin-top:.5px;font-size:9.5px;color:#454A44;overflow-wrap:anywhere}
  .q-eq .src{font-family:Inter,system-ui,sans-serif;font-weight:400;color:${MUTED};font-size:9px}
  .q-eq .w{font-size:9.5px;color:#454A44}
  .q-eq .w span{display:block;font-size:8.5px;color:${MUTED}}
  .q-eq .qty{text-align:right;font-size:11.5px;line-height:1.3}
  .q-prod{display:grid;grid-template-columns:minmax(0,1fr) 50mm;gap:6mm;align-items:start}
  .q-prod svg{display:block}
  /* on the offer page the chart has the page's width; its three figures sit in a row under it */
  .q-prod.wide{grid-template-columns:minmax(0,1fr);gap:3mm}
  .q-prod.wide .q-side{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));column-gap:6mm;align-items:baseline}
  .q-prod.wide .q-side p{grid-column:1 / -1}
  .q-side > div{display:flex;justify-content:space-between;align-items:baseline;gap:8px;padding:1.5mm 0;border-bottom:1px solid ${LINE}}
  .q-side span{font-size:10px;color:${MUTED}}
  .q-side b{font-size:11px;white-space:nowrap}
  .q-side p{margin-top:2mm!important}

  /* ---- page 4: the money */
  .q-inv{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1.25fr);gap:6mm;align-items:end}
  .q-inv b{display:block;font-family:${D};font-weight:700;font-size:24px;letter-spacing:-.02em;line-height:1.1;white-space:nowrap}
  .q-inv span{display:block;font-size:10px;color:${MUTED}}
  .q-inv p{font-size:10px;color:#454A44}
  /* three to a row: in a row of six a long name wrapped and its figure sat lower than the others, and "100.650 kWh" ran into the next */
  .q-kpi{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));row-gap:3mm;padding-bottom:2mm;border-bottom:1px solid ${LINE}}
  .q-kpi > div{padding:0 2.5mm 0 3mm;border-left:1px solid ${LINE}}
  .q-kpi > div:nth-child(3n+1){padding-left:0;border-left:0}
  .q-kpi span{display:block;font-size:9.5px;color:${MUTED};line-height:1.3}
  .q-kpi b{display:block;margin-top:1mm;font-family:${D};font-weight:700;font-size:14px;white-space:nowrap}
  .q-kpi b.m{font-family:${D};font-weight:700;font-size:14px}
  .q-kpi b i{font-style:normal;font-weight:400;color:${MUTED}}
  .q-kpi em{display:block;font-style:normal;font-size:9px;color:${MUTED}}
  .q-stmt td{font-size:10.5px}
  .q-stmt td small{display:block;font-size:9px;color:${MUTED}}
  .q-stmt td.num{font-family:${D};font-weight:700;font-size:11.5px}
  .q-stmt tr.tot td{border-top:1.5px solid ${INK};border-bottom:0;font-weight:600}
  .q-stmt tr.tot td.num{color:${FOREST};font-size:13px}
  .q-stmt .na{color:${MUTED};font-family:Inter,system-ui,sans-serif;font-weight:400}
  .q-scen th.c,.q-scen td.c{text-align:right;padding-right:2.5mm;white-space:nowrap}
  .q-scen th.c:last-child,.q-scen td.c:last-child{padding-right:0}
  .q-scen .on{background:${SOFT}}
  .q-scen th.c i{display:inline-block;width:12px;height:0;border-top:2px solid;margin-right:5px;vertical-align:middle}
  .q-scen th.c i.d{border-top-style:dashed}
  .q-scen td{padding-top:.9mm!important;padding-bottom:.9mm!important}
  .q-scen td.c{font-size:10.5px}
  .q-scen td.c.m{font-size:10px}
  .q-scen tr.res td{font-weight:600}
  .q-scen tr.res td.c{font-family:${D};font-weight:700;font-size:11.5px}
  .q-scen tr.sep td{border-top:1px solid ${INK}}
  .q-be{font-family:Inter,system-ui,sans-serif;font-size:9px;font-weight:400;color:${MUTED};white-space:nowrap;letter-spacing:0}
  .q-be i{display:inline-block;width:6px;height:6px;border-radius:50%;background:${CHART.ink};margin-right:5px;vertical-align:1px}
  .q-fin{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:1.5mm 5mm;align-items:start}
  .q-fin > div.say{grid-column:1 / -1}
  .q-fin span{display:block;font-size:9.5px;color:${MUTED}}
  .q-fin b{display:block;margin-top:.5mm;font-family:${D};font-weight:700;font-size:14px;white-space:nowrap}
  .q-fin b.neg{color:#8E4A2E}.q-fin b.pos{color:${FOREST}}
  .q-fin p{font-size:10px;color:${INK}}
  .q-fin p + p{margin-top:.5mm!important;font-size:9.5px;color:${MUTED}}
  .q-as{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));column-gap:8mm;margin:0}
  .q-as > div{display:flex;justify-content:space-between;align-items:baseline;gap:8px;padding:1.1mm 0;border-bottom:1px dotted ${LINE};font-size:9.5px}
  .q-as dt{margin:0;color:${MUTED};min-width:0}.q-as dd{margin:0;text-align:right;white-space:nowrap;font-size:9.5px}
  .q-asl{font-size:10px;line-height:1.5;color:#454A44}
  .q-asl b{font-weight:600;color:${INK}}
  .q-as-notes{margin-top:1.2mm!important}

  /* ---- page 5: warranties, scope, acceptance */
  .q-war td.by{white-space:nowrap}
  .q-war td.tbc{color:${MUTED}}
  .q-war td.k{font-weight:600;white-space:nowrap}
  .q-war td{font-size:10px}
  .q-two{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8mm}
  .q-two h3{font-size:11.5px;margin-bottom:1.5mm}
  .q-two h3.out{color:#8E4A2E}
  .q-two ul{margin:0;padding-left:3.8mm;font-size:9.8px;line-height:1.38}
  .q-two li + li{margin-top:.4mm}
  .q-steps{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:3mm;margin:0;padding:0;list-style:none}
  .q-steps li{border-top:2px solid ${FOREST};padding-top:1.3mm;font-size:9.6px;font-weight:600;line-height:1.3}
  .q-steps li span{display:block;font-family:${M};font-weight:500;font-size:9.5px;color:${FOREST}}
  .q-grid-t{margin-top:2.5mm!important;max-width:150mm}
  .q-pay td{font-size:10.5px}
  .q-pay td.pct{width:14mm;font-family:${M};font-weight:500}
  .q-pay td.num{font-family:${D};font-weight:700}
  .q-pay tr.tot td{border-top:1.5px solid ${INK};border-bottom:0;font-weight:600}
  .q-pay tr.tot td.pct{font-weight:500}
  .q-acc p{font-size:10.5px}
  .q-acc .q-note{margin-top:1.2mm!important}
  .q-signs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10mm;margin-top:3mm}
  .q-signs h4{margin:0 0 1mm;font-size:9.5px;font-weight:600;color:${MUTED}}
  .q-signs .who{font-size:11px;font-weight:600;overflow-wrap:anywhere}
  .q-signs .sub{font-size:9px;color:${MUTED};overflow-wrap:anywhere}
  .q-lines{display:grid;grid-template-columns:minmax(0,1.6fr) minmax(0,1fr);gap:5mm;margin-top:6.5mm}
  .q-lines div{border-top:1px solid ${INK};padding-top:1mm;font-size:9px;color:${MUTED}}
  .q-signed{margin-top:3mm!important;padding:3mm 4mm;background:${SOFT};border-radius:3px;font-size:11px}

  /* a page the PDF enlarges by more than a fifth to fill its sheet (lib/fitPages.js marks it fit-big) is laid out narrower
     before it is zoomed: there the lists that sit two to a row (the system's figures beside the map, the three production
     figures) take one column, never a label broken over two lines */
  .p-page.fit-big .q-spec{grid-template-columns:minmax(0,1fr)}
  .p-page.fit-big .q-spec > div{padding:1.2mm 0}
  .p-page.fit-big .q-prod.wide .q-side{grid-template-columns:minmax(0,1fr)}
  /* the system page: the property from above a little wider, its figures one to a row beside it (the satellite picture is
     only so sharp: across the whole page it went soft) */
  .p-page.fit-big .q-site{grid-template-columns:minmax(0,1.1fr) minmax(0,1fr);gap:5mm}
  /* and its equipment rows get more air and larger photographs of the products, not larger type */
  .p-page.fit-big .q-spec > div{padding:1.8mm 0}
  .p-page.fit-big .q-eq:not(.compact) > div{grid-template-columns:14mm minmax(0,1fr) 19mm 23mm;padding:1.7mm 0}
  .p-page.fit-big .q-eq:not(.compact) .q-img{width:14mm;height:14mm}
  @media print{
    .print-sheet{padding:0;width:auto}
    .p-page{break-after:page;page-break-after:always}
    .p-page.p-last{break-after:auto;page-break-after:auto}
  }
  @media screen and (max-width: 720px){
    .print-sheet{padding:6mm 4mm}
    .p-cover{height:auto;min-height:0}
    .c-foot,.q-deal,.q-site,.q-prod,.q-inv,.q-two,.q-signs,.q-fin{grid-template-columns:minmax(0,1fr)}
    .q-hero.c-photo{height:62vw}
    .q-facts,.q-kpi,.q-steps{grid-template-columns:repeat(2,minmax(0,1fr))!important}
  }
  `;
}

const KIND_ICON = { panel: Sun, inverter: Zap, battery: BatteryFull };
// the representative photographs (CC0, StockSnap, credited on /credits): homes with solar roofs, or a larger array
const REP_HOME = "/landing/v15/photo/bldg-1800.webp";
const REP_FIELD = "/landing/v15/photo/solar-1800.webp";

export default function PrintSheet({ code = "", draft = false, company, inputs, quote: q, lang, sentAt = null, preparedBy = null, bom = [], roofAreaM2 = null, roofOrientation = null, roofPlanes = null, roofSat = null, roofSite = null, roofPhoto = null, roofPhotoPlace = null, acceptUrl = "", fx = null, signed = null, legal = null, vatRatePct = 0, options = [], paySchedule = null, terms = null, photos = {}, expired = false, intro = null, gridTiming = null }) {
  // every figure comes from offerFigures.js, which the web offer reads too: the PDF and the page cannot disagree
  const F = offerFigures({ code, company, inputs, quote: q, lang, sentAt, bom, roofOrientation, roofPlanes, vatRatePct, options, paySchedule, terms, photos, fx });
  const { loc, fmt, nf, E, hz, bands, lifeNet, loan, kwU, kwp, kwh, consEff, priceY, inflPct, degrPct, lines, battKwh, items, many,
    acKw, ratio, panelQty, orient, config, sysType, yieldUsed, pvgis, prodMonthly, consMonthly, selfPct, coverPct, expKwh, expPct, impKwh,
    selfKwh, parts, isMD, expPrice, validUntil, issuedOn, headline, ref, vatRate, vatEur, sched, stageAmts, scope, wRows, opts } = F;
  const net = F.loanNet;
  const tr = (k, v) => t(k, lang, v);
  const p = (k, v) => ppt(k, lang, v);
  const yrsF = (n) => n === null ? p("q4_not_paid", { y: yearsN(Number(hz) || 25, lang) }) : n === 0 ? t("pp_immediate", lang) : `${nf(n, 1)}\u00a0${tr("years_w")}`;
  const tbc = <i>{p("q4_tbc")}</i>;
  const SC = F.SC.map((x) => ({ ...x, color: CHART[x.k] }));
  const hasLogo = company.logoUrl && /^(https?:\/\/|data:image\/)/i.test(company.logoUrl);

  // the running header and footer (pages 2 onwards), in the @page margin boxes
  const pageWords = p("pv_page");
  const ia = pageWords.indexOf("{a}"), ib = pageWords.indexOf("{b}");
  const pageParts = ia >= 0 && ib > ia ? [pageWords.slice(0, ia), pageWords.slice(ia + 3, ib), pageWords.slice(ib + 3)] : ["", " / ", ""];
  const style = css({
    headL: cssText(company.name || ""),
    headR: cssText([p("q4_doc"), ref].filter(Boolean).join(", ")),
    footL: cssText(p("pv_made")),
    pageParts,
  });

  // the cover's photograph: the installer's own photo of this roof, else a representative one (said so under it)
  const roofCount = (r) => r.quoted || r.planes.reduce((s, pl) => s + pl.panels.length, 0);
  // no photo of their own, but the roof was drawn: the client's own house from above, with the panels on it (offers from 2026-12-20)
  const satCover = !roofPhoto && !!roofSat?.cover;
  const cover = roofPhoto && roofPhotoPlace && roofSat
    ? { el: <RoofPhotoPlan photo={roofPhoto} place={roofPhotoPlace} roof={roofSat} />, cap: tr("pdf_roof_photo_plan_note", { n: roofCount(roofSat) }) }
    : roofPhoto
      // eslint-disable-next-line @next/next/no-img-element
      ? { el: <img src={roofPhoto} alt="" />, cap: tr("pdf_roof_photo_note") }
      : satCover
        ? { el: <RoofSatellite roof={roofSat} width={640} height={500} boost={1.5} fill />, cap: tr("pdf_roof_sat_note", { n: roofCount(roofSat) }) + " Imagery © Esri, Maxar." }
        // eslint-disable-next-line @next/next/no-img-element
        : { el: <img src={(Number(inputs.kw) || 0) > 30 ? REP_FIELD : REP_HOME} alt="" />, cap: p("q4_photo_rep") };
  // page 2: the property from above (every offer shows it: the drawn roof, else the pin, else the area of the address)
  const hasRoof = Array.isArray(roofPlanes) && roofPlanes.length > 0;
  // (when the roof from above is already the cover, page 2 shows the plan of the panels instead)
  const above = roofSat && !satCover
    ? { el: <RoofSatellite roof={roofSat} />, cap: tr("pdf_roof_sat_note", { n: roofCount(roofSat) }), sat: true }
    : hasRoof
      ? { el: <RoofSnapshotSVG planes={roofPlanes} />, cap: tr("pdf_roof_snap_note", { n: roofPlanes.reduce((s, pl) => s + pl.panels.length, 0) }), plan: true }
      : roofSite
        ? { el: <RoofSatellite roof={{ planes: [], center: roofSite, tileZoom: roofSite.tileZoom }} />, cap: tr(roofSite.approx ? "pdf_roof_area_note" : "pdf_roof_site_note"), sat: true }
        : null;

  const contact = preparedBy?.name ? [preparedBy.name, preparedBy.phone].filter(Boolean).join(", ") : "";
  const dateLabel = signed?.name ? p("q4_signed") : expired ? p("q4_expired") : p("q4_valid");
  const dateValue = signed?.name ? (signed.date || "") : validUntil;

  return (
    <div className="print-sheet">
      <style dangerouslySetInnerHTML={{ __html: style }} />

      {/* ================= page 1: the cover, a whole page ================= */}
      <div className="p-page p-cover">
        <header className="pv-top c-top">
          <div className="q-brand">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {hasLogo && <img src={company.logoUrl} alt="" />}
            <b>{company.name}</b>
          </div>
          <span className="c-doc">{p("q4_doc")}</span>
        </header>

        <div className="q-hero c-photo">{cover.el}</div>
        <p className="q-cap">{cover.cap}</p>

        <div className="c-title">
          <h1>{headline}</h1>
          {(inputs.client || inputs.address) && (
            <p className="c-for">{[inputs.client ? p("q4_for", { c: inputs.client }) : "", inputs.address || ""].filter(Boolean).join(", ")}</p>
          )}
        </div>

        <div className="q-facts" style={{ gridTemplateColumns: `repeat(${battKwh > 0 ? 4 : 3}, minmax(0,1fr))` }}>
          <div><span>{p("q4_power")}</span><b className="m">{kwp}</b></div>
          <div><span>{p("q4_type")}</span><b style={{ fontFamily: D, fontWeight: 700 }}>{sysType}</b></div>
          {battKwh > 0 && <div><span>{p("q4_batt")}</span><b className="m">{nf(battKwh, 1)} {kwhUnit(lang)}</b></div>}
          <div><span>{p("q4_prod")}<i className="q-tag">{p("pv_est")}</i></span><b className="m">{kwh(q.prod0)}</b></div>
        </div>

        <footer className="c-foot">
          <div>
            <h4>{p("q4_cov_by")}</h4>
            <b>{company.name}</b>
            {contact && <p>{p("q4_contact")}: {contact}</p>}
            {legal?.address && <p>{legal.address}</p>}
          </div>
          <dl className="c-dates">
            {code && <><dt>{p("q4_ref")}</dt><dd className="m">{code}</dd></>}
            <dt>{p("q4_issued")}</dt><dd>{issuedOn}</dd>
            <dt>{dateLabel}</dt><dd>{dateValue}</dd>
          </dl>
        </footer>
        <p className="c-made">{p("pv_made")}</p>
      </div>

      {/* ================= page 2: the commercial offer ================= */}
      <div className="p-page">
        <div className="q-h">
          <h2>{p("q4_p1_h")}</h2>
        </div>
        <div className="q-intro">
          {/* the installer's own introduction when written (lib/offerIntro.js), else the standard sentence */}
          {introParas(intro).length > 0
            ? introParas(intro).map((t, i) => <p key={i} className="lead own">{t}</p>)
            : <p className="lead">{p("q4_intro")}</p>}
        </div>

        {/* the offer in money: the total first and largest, the two estimates beside it */}
        <div className="q-deal">
          <div className="q-price">
            <span>{p("q4_total")}</span>
            <b>{fmt(q.cost)}</b>
            {vatRate > 0 && <p className="vat">{p("q4_vat", { r: nf(vatRate, 0), v: fmt(vatEur) })}</p>}
            <p>{p("q4_turnkey")}</p>
          </div>
          <div className="q-est">
            <div>
              <span>{p("q4_save_y")}<i className="q-tag">{p("pv_est")}</i></span>
              <b>{fmt(q.year1)}</b>
              <em>{p("q4_save_y_s", { v: fmt(q.year1 / 12) })}</em>
            </div>
            <div>
              <span>{p("q4_payback")}<i className="q-tag">{p("pv_est")}</i></span>
              <b>{yrsF(bands.expc.payback)}</b>
              {bands.opti.payback != null && bands.pess.payback != null && (
                <em>{p("q4_payback_s", { a: nf(bands.opti.payback, 1), b: nf(bands.pess.payback, 1) })}</em>
              )}
            </div>
            <p className="q-note">{p("q4_est_note")}</p>
          </div>
        </div>

        {opts.length > 0 && (
          <div className="q-opts">
            <h3>{p("q4_opt_h")}</h3>
            <table className="q-t"><tbody>
              {opts.map((o, i) => (
                <tr key={i}>
                  <td>{o.label || p("opt_n", { n: i + 2 })}</td>
                  <td className="m">{nf(o.kw, 1)} {kwU}{Number(o.battKwh) > 0 ? `, ${nf(o.battKwh, 1)} ${kwhUnit(lang)}` : ""}</td>
                  <td className="num">{fmt(o.cost)}</td>
                </tr>
              ))}
            </tbody></table>
          </div>
        )}

        <section className="q-sec">
          <h3>{p("q4_prod_h")}<small>{p("energy_h")}</small></h3>
          <div className="q-prod wide">
            <MonthlySVG prod={prodMonthly} cons={consMonthly} lang={lang} loc={loc} axisUnit={kwhUnit(lang)} />
            <div className="q-side">
              <div><span>{p("q4_prod")}</span><b className="m">{kwh(q.prod0)}</b></div>
              <div><span>{p("q4_yield")}</span><b className="m">{tr("as_yield_v", { n: nf(yieldUsed, 0) })}</b></div>
              {consEff > 0 && <div><span>{p("q4_selfc")}</span><b className="m">{selfPct}%</b></div>}
              <p className="q-note">{p(pvgis ? "q4_src_pvgis" : "q4_src_std")} {p("q4_prod_note")}</p>
            </div>
          </div>
        </section>
      </div>

      {/* ================= page 3: system design and equipment ================= */}
      <div className="p-page">
        <div className="q-h">
          <h2>{p("q4_p2_h")}</h2>
          <p>{p("q4_p2_s")}</p>
        </div>

        <div className={above ? "q-site" : ""}>
          {above && (
            <div>
              <div className={"q-map" + (above.plan ? " is-plan" : "")}>{above.el}</div>
              <p className="q-map-cap">{above.cap}{above.sat ? " Imagery © Esri, Maxar." : ""}</p>
            </div>
          )}
          <div className="q-spec">
            <div><span>{p("q4_dc")}</span><b className="m">{kwp}</b></div>
            <div><span>{p("q4_ac")}</span><b className="m">{acKw ? `${nf(acKw, 1)} ${kwU}` : tbc}</b></div>
            <div><span>{p("q4_ratio")}</span><b className="m">{ratio ? nf(ratio, 2) : tbc}</b></div>
            <div><span>{p("q4_npanels")}</span><b className="m">{panelQty || tbc}</b></div>
            <div><span>{p("q4_orient")}</span><b className="m">{orient || tbc}</b></div>
            <div><span>{p("q4_config")}</span><b className="t">{config || tbc}</b></div>
            <div><span>{battKwh > 0 ? p("q4_batt") : p("q4_type")}</span><b className={battKwh > 0 ? "m" : "t"}>{battKwh > 0 ? `${nf(battKwh, 1)} ${kwhUnit(lang)}` : sysType}</b></div>
            {roofAreaM2 > 0 && <div><span>{tr("pdf_roof_real")}</span><b className="m">~{Math.round(roofAreaM2)} m²</b></div>}
          </div>
        </div>

        <section className="q-sec">
          <h3>{p("q4_eq_h")}</h3>
          {items.length > 0 ? (
            <div className={"q-eq" + (many ? " compact" : "")}>
              {items.map((it, i) => {
                const Icon = KIND_ICON[it.kind] || Wrench;
                return (
                  <div key={i}>
                    {!many && (
                      <span className="q-img">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        {it.photo ? <img src={it.photo} alt="" /> : <Icon size={18} strokeWidth={1.6} aria-hidden="true" />}
                      </span>
                    )}
                    <span>
                      <small>{it.label}</small>
                      <strong>{subs(it.name)}</strong>
                      {it.spec && <span className="sp"><span className="m">{subs(it.spec)}</span> <span className="src">{it.fromCat ? p("q4_src_cat") : p("q4_src_quote")}</span></span>}
                    </span>
                    {!many && <span className="w">{it.warranty ? tr("pdf_warranty_v", { n: it.warranty }) : <span>{p("q4_war_tbc")}</span>}</span>}
                    <span className="qty m">{it.qtyText}</span>
                  </div>
                );
              })}
            </div>
          ) : <p className="q-note">{p("q4_eq_none")}</p>}
          {items.length > 0 && <p className="q-note" style={{ marginTop: "1.5mm" }}>{p("q4_eq_src")}{many ? " " + p("q4_eq_war") : ""}</p>}
        </section>

      </div>

      {/* ================= page 4: investment and financial analysis ================= */}
      <div className="p-page">
        <div className="q-h">
          <h2>{p("q4_p3_h")}</h2>
        </div>

        <section className="q-sec" style={{ marginTop: 0 }}>
          <h3>{p("q4_ind_h")}<small>{p("q4_y1")}, {p("pv_est")}</small></h3>
          <div className="q-kpi">
            <div><span>{p("q4_total")}</span><b>{fmt(q.cost)}</b><em>{vatRate > 0 ? p("q4_vat", { r: nf(vatRate, 0), v: fmt(vatEur) }) : p("q4_inv_h")}</em></div>
            <div><span>{p("q4_mo")}</span><b>{fmt(q.year1 / 12)}</b><em>{fmt(q.year1)} / {p("q4_y1")}</em></div>
            <div><span>{p("q4_selfc")}</span><b className="m">{kwh(selfKwh)}</b><em>{p("q4_of_prod", { p: selfPct })}</em></div>
            <div><span>{p("q4_exp")}</span><b className="m">{kwh(expKwh)}</b><em>{p("q4_of_prod", { p: expPct })}</em></div>
            <div><span>{p("q4_imp")}</span><b className="m">{consEff > 0 ? kwh(impKwh) : tbc}</b>{consEff > 0 && <em>{p("q4_of_use", { p: 100 - coverPct })}</em>}</div>
            <div><span>{p("q4_payback")}</span><b>{yrsF(bands.expc.payback)}</b><em>{p("q4_expc")}</em></div>
          </div>
        </section>

        {parts && (
          <section className="q-sec">
            <h3>{p("pv_parts_h")}<small>{p("q4_expc")}</small></h3>
            <table className="q-t q-stmt"><tbody>
              <tr><th></th><th className="r">{p("pv_y1")}</th><th className="r">{p("pv_life", { y: yearsN(hz, lang) })}</th></tr>
              <tr>
                <td>{p("pv_bill")}</td>
                <td className="num">+{fmt(parts.year1.bill)}</td><td className="num">+{fmt(parts.total.bill)}</td>
              </tr>
              {parts.total.export > 0.5 && (
                <tr>
                  <td>{p("pv_exp")}{expPrice ? <span className="q-note">, {expPrice}</span> : null}</td>
                  <td className="num">+{fmt(parts.year1.export)}</td><td className="num">+{fmt(parts.total.export)}</td>
                </tr>
              )}
              {parts.total.opex > 0.5 && (
                <tr>
                  <td>{p("pv_opex")}</td>
                  <td className="num">{fmt(-parts.year1.opex)}</td><td className="num">{fmt(-parts.total.opex)}</td>
                </tr>
              )}
              <tr>
                <td>{p("pv_invest")}</td>
                <td className="num na"></td><td className="num">{fmt(-q.cost)}</td>
              </tr>
              <tr className="tot">
                <td>{p("pv_net_row")}</td>
                <td className="num">{fmt(q.year1)}</td><td className="num">{fmt(lifeNet)}</td>
              </tr>
            </tbody></table>
          </section>
        )}

        <section className="q-sec">
          <h3>{p("q4_sc_h")}<small>{p("q4_sc_s")}</small></h3>
          <table className="q-t q-scen"><tbody>
            <tr>
              <th></th>
              {SC.map((s) => <th key={s.k} className={"c" + (s.k === "expc" ? " on" : "")}><i className={s.dashed ? "d" : ""} style={{ color: s.color }} />{s.label}</th>)}
            </tr>
            <tr><td>{p("q4_sc_yield")}</td>{SC.map((s) => <td key={s.k} className={"c m" + (s.k === "expc" ? " on" : "")}>{s.yld}</td>)}</tr>
            <tr><td>{p("q4_sc_degr")}</td>{SC.map((s) => <td key={s.k} className={"c m" + (s.k === "expc" ? " on" : "")}>{s.degr}</td>)}</tr>
            <tr><td>{p("q4_sc_infl")}</td>{SC.map((s) => <td key={s.k} className={"c m" + (s.k === "expc" ? " on" : "")}>{s.infl}</td>)}</tr>
            <tr className="res sep"><td>{p("q4_sc_save")}</td>{SC.map((s) => <td key={s.k} className={"c" + (s.k === "expc" ? " on" : "")}>{s.save1 != null ? fmt(s.save1) : ""}</td>)}</tr>
            <tr className="res"><td>{p("q4_sc_pay")}</td>{SC.map((s) => <td key={s.k} className={"c" + (s.k === "expc" ? " on" : "")}>{yrsF(s.payback)}</td>)}</tr>
            <tr className="res"><td>{p("q4_sc_net", { y: yearsN(hz, lang) })}</td>{SC.map((s) => <td key={s.k} className={"c" + (s.k === "expc" ? " on" : "")}>{s.net != null ? fmt(s.net) : ""}</td>)}</tr>
          </tbody></table>
        </section>

        <section className="q-sec">
          <h3>{p("ch_cash")}<span className="q-be"><i />{tr("lg_break")}</span></h3>
          <CashflowSVG bands={bands} cost={q.cost} horizon={hz} lang={lang} money={fmt} compact
            tickFmt={(v) => nf(Math.round(fmt.toLocal(v) / 1000) * 1000, 0)} axisUnit={fmt.local ? fmt.unit : "€"} />
        </section>

        {/* financing on its own, apart from the cash price, only when the installer entered it for this quote */}
        {loan > 0 && (
          <section className="q-sec">
            <h3>{p("q4_fin_h")}</h3>
            <div className="q-fin">
              <div><span>{tr("pdf_loan_h")}</span><b>{fmt(loan)}</b></div>
              <div><span>{tr("pdf_save_h")}</span><b>{fmt(q.year1 / 12)}</b></div>
              <div><span>{tr("pdf_net_h")}</span><b className={net >= 0 ? "pos" : "neg"}>{(net >= 0 ? "+" : "") + fmt(net)}</b></div>
              <div className="say">
                <p>{net >= 0 ? p("fin_good", { v: fmt(net) }) : p("fin_bad", { v: fmt(-net) })}</p>
                <p>{p("q4_fin_only")}</p>
              </div>
            </div>
          </section>
        )}

        <section className="q-sec">
          <h3>{tr("pdf_assump_h")}<small>{tr("pdf2_assump_s")}</small></h3>
          {/* the inputs the money rests on, in one sentence: the yield and the consumption are on page 2, the price growth
              and the panels' ageing in the scenario table above */}
          <p className="q-asl">
            {[
              [p("as_price_now"), fmt.perKwh(priceY)],
              [tr("as_export_scheme"), t(marketKey(inputs.market, E), lang)],
              ...(inputs.tariffMode === "differentiated" ? [[tr("as_md_tariff"), tr("as_md_tariff_v", { d: nf(E.mdDayRateMdl, 2), n: nf(E.mdNightRateMdl, 2) })]] : []),
              [tr("as_yield_exp"), tr("as_yield_v", { n: nf(yieldUsed, 0) })],
              [p("pv_opex"), p("q4_pyr", { n: nf(Number(E.opexPct) || 0, 1) })],
              [tr("pdf_horizon"), tr("as_horizon_v", { n: hz })],
            ].map(([k, v], i, all) => <span key={k}>{k}: <b>{v}</b>{i < all.length - 1 ? "; " : "."}</span>)}
          </p>
          <p className="q-note q-as-notes">{p("q4_inv_one")} {p("pv_unc")} {p("q4_not_model")}</p>
        </section>
      </div>

      {/* ================= page 5: warranties, scope and acceptance ================= */}
      <div className="p-page p-last">
        <div className="q-h">
          <h2>{p("q4_p4_h")}</h2>
          <p>{p("q4_p4_s")}</p>
        </div>

        <section className="q-sec" style={{ marginTop: 0 }}>
          <h3>{p("q4_war_h")}</h3>
          <table className="q-t q-war"><tbody>
            <tr><th>{p("war_what")}</th><th>{p("war_len")}</th><th>{p("q4_war_prod")}</th><th>{p("war_by")}</th></tr>
            {wRows.map((w, i) => (
              <tr key={i}>
                <td className="k">{w.what}</td>
                <td className={w.len ? "" : "tbc"}>{w.len || p("q4_war_tbc")}</td>
                <td>{subs(w.product || company.name || "")}</td>
                <td className="by">{w.by === "installer" ? p("q4_war_inst") : p("q4_war_maker")}</td>
              </tr>
            ))}
          </tbody></table>
          <p className="q-note" style={{ marginTop: "1.5mm" }}>{p("q4_war_note")}</p>
        </section>

        <section className="q-sec q-two">
          <div>
            <h3>{p("inc_h")}</h3>
            <ul>{scope.include.map((s, i) => <li key={i}>{s}</li>)}</ul>
          </div>
          <div>
            <h3 className="out">{p("exc_h")}</h3>
            <ul>{scope.exclude.map((s, i) => <li key={i}>{s}</li>)}</ul>
          </div>
        </section>

        <section className="q-sec">
          <h3>{p("q4_tl_h")}<small>{p("q4_tl_note")}</small></h3>
          <ol className="q-steps">
            {[1, 2, 3, 4, 5, 6].map((i) => <li key={i}><span>{i}</span>{p("q4_s" + i)}</li>)}
          </ol>
          {gridTiming && <p className="q-note q-grid-t">{p("q4_grid_typical", gridTimingVars(gridTiming, lang))}</p>}
        </section>

        <section className="q-sec">
          <h3>{p("q4_pay_h")}</h3>
          <table className="q-t q-pay"><tbody>
            {sched.steps.map((s, i) => (
              <tr key={s.trigger}><td className="pct">{s.pct}%</td><td>{pt("tr_" + s.trigger, lang)}</td><td className="num">{fmt(stageAmts[i])}</td></tr>
            ))}
            <tr className="tot"><td className="pct">100%</td><td>{p("q4_pay_total")}</td><td className="num">{fmt(q.cost)}</td></tr>
          </tbody></table>
          <p className="q-note" style={{ marginTop: "1.5mm" }}>{p("pay_lead").replace(/:\s*$/, ".")} {p("q4_term", { n: sched.termDays })}</p>
        </section>

        <section className="q-sec q-acc">
          <h3>{p("q4_acc_h")}</h3>
          <p>{draft || !code ? p("q4_acc_stmt_np") : p("q4_acc_stmt", { r: code })}</p>
          {signed?.name ? (
            <p className="q-signed"><b>{p("sig_print", { name: signed.name, date: signed.date || "", level: p(signed.level === "qualified" ? (signed.simulated ? "lvl_simulated" : "lvl_qualified") : "lvl_simple") })}</b></p>
          ) : (
            <>
              {acceptUrl && <p className="q-note">{p("q4_acc_online", { u: acceptUrl })}</p>}
              <div className="q-signs">
                <div>
                  <h4>{p("q4_client")}</h4>
                  <div className="who">{inputs.client || "\u00a0"}</div>
                  <div className="sub">{inputs.address || "\u00a0"}</div>
                  <div className="q-lines"><div>{p("q4_sig")}</div><div>{p("acc_date")}</div></div>
                </div>
                <div>
                  <h4>{p("q4_war_inst")}</h4>
                  <div className="who">{legal?.name || company.name}</div>
                  <div className="sub">{legal?.idno ? `IDNO ${legal.idno}` : ""}{legal?.idno && legal?.iban ? ", " : ""}{legal?.iban ? `IBAN ${legal.iban}` : ""}{!legal?.idno && !legal?.iban ? "\u00a0" : ""}</div>
                  <div className="q-lines"><div>{p("q4_sig")}{preparedBy?.name ? `, ${preparedBy.name}` : ""}</div><div>{p("acc_date")}</div></div>
                </div>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
}
