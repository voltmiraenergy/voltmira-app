// lib/offerReport.js — the offer report as one HTML document, to be printed to PDF on the server (lib/renderProposalPdf.js renderHtmlPdf).
//
// It is made ONLY from what the check signed (lib/my/attest.js): the assessment and its notices, and the offer and the home answers the
// assessment was computed from. Nothing a browser sends besides the signed envelope reaches it, so a report cannot be made to say something the
// engine did not find. It says the same sentences the page says (lib/verifyWords.js, app/_verify/facts.js) and is a preliminary, independent
// assessment: never a design, a certificate or an opinion. Every value is escaped; the document loads nothing (fonts are injected by the renderer).
import { sentenceOf, questionText, noteText, missingText, formats } from "../app/_verify/facts.js";
import { headlineOf, splitQuestions } from "./offerHeadline.js";
import { labelOf, labelTree, labelKeyTree } from "./offerLabel.js";
import { treeToHtml } from "./offerLabelHtml.js";
import { LABEL_CSS } from "./labelCss.js";

const GROUPS = [
  { id: "document", dims: ["document"] }, { id: "energy", dims: ["energy"] }, { id: "financial", dims: ["register", "financial"] },
  { id: "outage", dims: ["outage"] }, { id: "evidence", dims: ["evidence", "price"] }, { id: "technical", dims: ["technical"] },
];
const RANK = { problem: 4, attention: 3, ok: 2, incomplete: 1, none: 0 };
const stateOf = (r) => (r.status === "incomplete" ? "incomplete" : r.outcome);
const groupState = (recs) => (recs.length ? recs.map(stateOf).reduce((a, b) => (RANK[b] > RANK[a] ? b : a)) : "none");
const COLOR = { ok: "#1E6B4E", attention: "#9A5B00", problem: "#A23B2A", incomplete: "#6B7570", none: "#6B7570" };

export const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// the exact VoltMira logo (the same drawing as every page)
const LOGO = '<svg width="30" height="30" viewBox="0 0 34 34" aria-hidden="true"><rect width="34" height="34" rx="8" fill="#142A21"/><path d="M8 25 L14 12" stroke="#C4543B" stroke-width="2.6" stroke-linecap="round"/><path d="M14.5 25 L20.5 9" stroke="#E89B2D" stroke-width="2.6" stroke-linecap="round"/><path d="M21 25 L27 6.5" stroke="#3FAE6A" stroke-width="2.6" stroke-linecap="round"/><circle cx="20.5" cy="9" r="2.1" fill="#E89B2D"/></svg>';

const CSS = `
@page{size:A4;margin:16mm 15mm 18mm}
*{box-sizing:border-box}
html{background:#fff}
body{margin:0;background:#fff;font:400 10.2pt/1.5 Inter,Arial,sans-serif;color:#10281D}
h1,h2,h3{font-family:Inter,Arial,sans-serif;letter-spacing:-.01em;margin:0}
.top{display:flex;align-items:center;justify-content:space-between;gap:12px;padding-bottom:10px;border-bottom:2px solid #123324}
.brand{display:flex;align-items:center;gap:8px;font-weight:700;font-size:13pt}.brand b{color:#142A21}.brand span{color:#1E6B4E}
.meta{text-align:right;font-size:8.6pt;color:#5C6A61}
h1{font-size:19pt;font-weight:700;margin:16px 0 4px}
.lead{margin:0 0 12px;color:#3D4A43}
.headline{margin:6px 0 14px;padding:12px 14px;border-left:4px solid #E89B2D;background:#FFF8EC;font-size:12.5pt;font-weight:600;line-height:1.35}
h2{font-size:13pt;font-weight:700;margin:18px 0 6px;padding-bottom:4px;border-bottom:1px solid #D9DED6;display:flex;justify-content:space-between;gap:10px;align-items:baseline;break-after:avoid}
h2 .st{font-size:9pt;font-weight:600;padding-left:8px;border-left:3px solid currentColor}
.glead{margin:2px 0 6px;font-size:9pt;color:#5C6A61}
ol.q{margin:4px 0 0;padding-left:18px}ol.q li{margin:0 0 7px;break-inside:avoid}
.qmore{font-size:10.5pt;font-weight:600;margin:10px 0 4px;color:#3D4A43}
.qt{font-weight:600}.qw{display:block;font-size:8.6pt;color:#5C6A61}
.rec{display:flex;justify-content:space-between;gap:14px;padding:6px 0;border-bottom:1px solid #ECEFE9;break-inside:avoid}
.rec p{margin:0}.rec .st{flex:none;font-size:8.6pt;font-weight:600;padding-left:7px;border-left:3px solid currentColor;height:max-content}
ul.small{margin:4px 0 0;padding-left:16px;font-size:8.8pt;color:#3D4A43}ul.small li{margin:0 0 3px}
.note{margin-top:18px;padding:10px 12px;border:1px solid #D9DED6;border-radius:6px;font-size:8.6pt;color:#3D4A43;break-inside:avoid}
.foot{margin-top:14px;font-size:8pt;color:#6B7570}
`;

// the label on paper: beside its key, set tighter than on screen so it and the headline share the first page (it is never split)
const LABEL_PRINT = `
.lbwrap{display:flex;gap:18px;align-items:flex-start;margin:2px 0 8px;break-inside:avoid}
.lbcol{flex:0 0 61%;min-width:0}
.lbcol .lb{max-width:none;padding:10px 12px 8px;font-size:7.9pt;line-height:1.32}
.lbcol .lb-title{font-size:15pt}
.lbcol .lb-sub{font-size:8pt}.lbcol .lb-date{font-size:7.4pt}
.lbcol .lb-rule-xl{height:8px;margin:7px 0 3px}
.lbcol .lb-rule-l{height:4px;margin:4px 0 1px}
.lbcol .lb-row{padding:3px 0}
.lbcol .lb-range{padding:3px 0 4px}
.lbcol .lb-big .lb-k,.lbcol .lb-big .lb-v{font-size:10.5pt}
.lbcol .lb-rel{font-size:7.2pt}
.lbcol .rb{margin:16px 0 0}
.lbcol .rb-tag{font-size:6.6pt}
.lbcol .rb-ticks{height:12px;margin-top:3px;font-size:6.6pt}
.lbcol .lb-note{font-size:7.2pt}
.lbcol .lb-foot{font-size:6.8pt}
.keycol{flex:1;min-width:0;display:grid;gap:14px;padding-top:4px;font-size:8.6pt;color:#3D4A43}
.keycol .lb-keybox{font-size:8.4pt}
.addr{margin:0}.addr b{display:block;font-size:8pt;font-weight:600;color:#5C6A61}
.lbnote{margin:0;font-size:8.2pt;color:#5C6A61}
`;

/**
 * @param {object} p
 * @param {object} p.assessment  the signed assessment
 * @param {object} [p.notices]   the signed notices
 * @param {object} [p.offer]     the signed offer (attestation inputs)
 * @param {object} [p.site]      the signed home answers (attestation inputs)
 * @param {string} p.id          the attestation's id (shown as the report code)
 * @param {string} p.lang        "ro" | "ru" | "en"
 * @param {Function} p.t         wording lookup (lib/verifyWords.js)
 * @param {string} [p.madeOn]    the date the report is made (YYYY-MM-DD)
 */
export function renderReportHtml({ assessment: a, notices = {}, offer = null, site = null, id, lang, t, madeOn = new Date().toISOString().slice(0, 10) }) {
  const ctx = { t, lang, currency: a.currency || "" };
  const { n0, n1 } = formats(lang);
  const byId = new Map(a.records.map((r) => [r.id, r]));
  const h = headlineOf(a);
  const { primary, secondary } = splitQuestions(a);
  const seller = (byId.get("evidence.installer") || { result: {} }).result.name || (offer && offer.seller && offer.seller.value) || null;
  const out = [];

  out.push(`<div class="top"><div class="brand">${LOGO}<span><b>Volt</b><span>Mira</span></span></div><div class="meta">${esc(t("rp_date", { date: madeOn }))}<br>${esc(t("rp_id", { id: String(id || "").slice(0, 12) }))}</div></div>`);
  out.push(`<h1>${esc(t("rp_title"))}</h1><p class="lead">${esc(t("as_asof", { date: a.asOf }).replace(/[.:]?\s*$/, ". ") + t("as_note"))}</p>`);

  out.push(`<div class="headline">${esc(t(h.code, { problems: n0(h.problems), questions: n0(h.questions) }))}</div>`);
  if (a.origin === "demo") out.push(`<p class="glead">${esc(t("as_demo"))}</p>`);
  const sunNotice = { no_address: "as_notice_no_address", not_found: "as_notice_not_found", upstream: "as_notice_upstream" }[notices && notices.sun];
  if (sunNotice) out.push(`<p class="glead">${esc(t(sunNotice))}</p>`);

  // the offer label, as on the page (lib/offerLabel.js: the same rows for every offer, the promises on number lines), with its key and the
  // address it was checked for. The label names the installer, the system and the price, so the report does not repeat them.
  const m = labelOf(a);
  if (!m.installer && seller) m.installer = seller;
  const label = treeToHtml(labelTree(m, { t, n0, n1, lang, date: a.asOf }));
  const address = (site && site.address) || (a.site && a.site.place) || t("none");
  out.push(`<div class="lbwrap"><div class="lbcol">${label}</div><div class="keycol"><p class="addr"><b>${esc(t("rp_addr"))}</b>${esc(address)}</p>${treeToHtml(labelKeyTree(t))}<p class="lbnote">${esc(t("sh_label_note"))}</p></div></div>`);

  // the questions, all of them: the first ones as the page ranks them, then the others
  const whyOf = (q) => { const r = (q.from || []).map((x) => byId.get(x)).find(Boolean); return r ? sentenceOf(r, ctx) : t("as_q_standing"); };
  let lastWhy = null;   // the same reason twice in a row is said once, as on the page
  const qli = (q) => { const why = whyOf(q); const line = why === lastWhy ? t("as_q_why_same") : t("as_q_why", { why }); lastWhy = why; return `<li><span class="qt">${esc(questionText(q, ctx))}</span><span class="qw">${esc(line)}</span></li>`; };
  out.push(`<h2>${esc(t("as_q_h"))}</h2><ol class="q">${primary.map(qli).join("")}</ol>`);
  lastWhy = null;
  if (secondary.length) out.push(`<h3 class="qmore">${esc(t("as_q_more", { n: n0(secondary.length) }))}</h3><ol class="q" start="${primary.length + 1}">${secondary.map(qli).join("")}</ol>`);

  for (const g of GROUPS) {
    const recs = a.records.filter((r) => g.dims.includes(r.dimension));
    if (!recs.length) continue;
    const st = groupState(recs);
    out.push(`<h2><span>${esc(t("as_g_" + g.id))}</span><span class="st" style="color:${COLOR[st]}">${esc(t("as_st_" + st))}</span></h2><p class="glead">${esc(t("as_gl_" + g.id))}</p>`);
    for (const r of recs) { const s = stateOf(r); out.push(`<div class="rec"><p>${esc(sentenceOf(r, ctx))}</p><span class="st" style="color:${COLOR[s]}">${esc(t("as_st_" + s))}</span></div>`); }
  }

  // what this rests on, once each: assumptions and limits, sources, what was not covered and what would complete it
  const notes = new Map(), sources = new Map(), missingItems = new Map();
  for (const r of a.records) {
    for (const n of [...r.assumptions, ...r.limitations]) { const txt = noteText(n, ctx); if (!notes.has(txt)) notes.set(txt, true); }
    for (const s of r.sources) { const k = [s.name, s.date].filter(Boolean).join(", "); if (k && !sources.has(k)) sources.set(k, s); }
    for (const m of r.missing) { const k = m.item + "|" + m.where; if (!missingItems.has(k)) missingItems.set(k, m); }
  }
  out.push(`<h2>${esc(t("rp_assumptions_h"))}</h2><ul class="small">${[...notes.keys()].map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`);
  if (sources.size) out.push(`<h2>${esc(t("rp_sources_h"))}</h2><ul class="small">${[...sources.entries()].map(([k, s]) => `<li>${esc(k)}${s.verification ? esc(", " + t(s.verification === "verified" ? "ch_verified" : "ch_unverified")) : ""}${s.url ? `<br><span style="color:#5C6A61">${esc(s.url)}</span>` : ""}</li>`).join("")}</ul>`);
  out.push(`<h2>${esc(t("as_na_h"))}</h2><ul class="small">${a.notAssessed.map((x) => `<li>${esc(t("na_" + x))}</li>`).join("")}</ul>`);
  if (missingItems.size) out.push(`<h2>${esc(t("as_miss_h"))}</h2><ul class="small">${[...missingItems.values()].map((m) => `<li>${esc(missingText(m, ctx))}</li>`).join("")}</ul>`);
  out.push(`<div class="note">${esc(t("rp_disclaimer"))}</div><p class="foot">${esc(t("rp_foot", { id: String(id || "").slice(0, 12) }))}</p>`);

  const title = esc(t("rp_title"));
  return `<!DOCTYPE html><html lang="${esc(lang)}"><head><meta charset="utf-8"><title>${title}</title><style>${CSS}\n${LABEL_CSS}\n${LABEL_PRINT}</style></head><body>${out.join("\n")}</body></html>`;
}
