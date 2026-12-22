// lib/offerReport.js — the offer report as one HTML document, to be printed to PDF on the server (lib/renderProposalPdf.js renderHtmlPdf).
//
// Verify Phase 8 (2026-12-14), reordered in A4 (2026-12-15) to the brief's six parts plus a part for the method, in seven numbered sections
// whose length follows what the check found (no fixed pages, nothing forced onto a new page): 1 the summary (the conclusion and how sure it
// is, the offer label with the address, what was found, what needs attention, what is still unknown, what to do next, the seven areas),
// 2 the offer itself (the system as it states it, whether its figures add up, what it states and what no document shows), 3 energy and
// production with a month chart, 4 your use and the money in three scenarios, 5 the equipment and the technical check, 6 what is missing
// and what to ask (the questions for the installer, the next steps), 7 the method, the sources and the limits (what was not covered, the
// assumptions, the sources, how to report a mistake, the versions). The installer's figures are kept apart from VoltMira's own wherever both
// are shown ("In the offer" beside "VoltMira's figures"), and every finding says what it rests on: the document page, your answers, a public
// source or an assumption.
//
// It is made ONLY from what the check signed (lib/my/attest.js) or from a check the person saved (read as them, never recomputed): the
// assessment and its notices, and the offer and the home answers the assessment was computed from. So a report cannot be made to say
// something the engine did not find. It says the same sentences the page says (lib/verifyWords.js, app/_verify/facts.js) and is a
// preliminary, independent assessment: never a design, a certificate or an opinion. Every value is escaped; the document loads nothing
// (fonts are injected by the renderer). It stays free (2026-12-05).
import { sentenceOf, questionText, noteText, missingText, formats, completenessText, sourceName, sourceFacts, isRegisterSource } from "../app/_verify/facts.js";
import { headlineOf, splitQuestions } from "./offerHeadline.js";
import { labelOf, labelTree, labelKeyTree } from "./offerLabel.js";
import { treeToHtml } from "./offerLabelHtml.js";
import { LABEL_CSS } from "./labelCss.js";
import { verdictsOf, completenessOf, areaOf, VERDICTS_VERSION } from "./offerVerdicts.js";
import { summaryOf, MISTAKE_TO } from "./offerSummary.js";
import { FINDINGS_VERSION } from "./findingFields.js";
import { yearsWord } from "./plural.js";

export const REPORT_VERSION = "2026-12-15.2";
/** Where each area is reported (the outline's sections 2 to 5). */
export const SECTION_OF = { document: 2, completeness: 2, production: 3, fit: 4, financial: 4, equipment: 5, technical: 5 };
/** The steps of "What to do next" that point somewhere on paper say where (the page has buttons and links instead). */
const REPORT_STEP = { send: "rp_nx_send", read_limits: "rp_nx_read_limits" };
const stateOf = (r) => (r.status === "incomplete" ? "incomplete" : r.outcome);
const COLOR = { ok: "#1E6B4E", attention: "#9A5B00", problem: "#A23B2A", incomplete: "#6B7570", none: "#6B7570" };
const LABEL_COLOR = { verified: "#1E6B4E", consistent: "#3D4A43", clarify: "#9A5B00", inconsistent: "#A23B2A", insufficient: "#6B7570" };
const SCENARIOS = ["worst", "central", "best"];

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
h1{font-size:19pt;font-weight:700;margin:14px 0 4px}
h2.s1{margin-top:12px}
.lead{margin:0 0 4px;color:#3D4A43}
.made{margin:0 0 12px;font-size:8.6pt;color:#5C6A61}
.headline{margin:4px 0 10px;padding:9px 13px;border-left:4px solid #E89B2D;background:#FFF8EC;font-size:12.5pt;font-weight:600;line-height:1.35}
h2{font-size:13.5pt;font-weight:700;margin:22px 0 8px;padding-bottom:4px;border-bottom:1.5px solid #123324;break-after:avoid}
h3{font-size:10.8pt;font-weight:700;margin:14px 0 4px;display:flex;justify-content:space-between;gap:10px;align-items:baseline;break-after:avoid}
h3 .st,.lbl{font-size:8.8pt;font-weight:600;padding-left:7px;border-left:3px solid currentColor;white-space:nowrap}
.glead{margin:2px 0 6px;font-size:9pt;color:#5C6A61;break-after:avoid}
ol.q{margin:4px 0 0;padding-left:26px}ol.q li{margin:0 0 7px;break-inside:avoid}
.qmore{font-size:10.2pt;font-weight:600;margin:10px 0 4px;color:#3D4A43}
.qt{font-weight:600}.qw{display:block;font-size:8.6pt;color:#5C6A61}
.rec{display:flex;justify-content:space-between;gap:14px;padding:6px 0;border-bottom:1px solid #ECEFE9;break-inside:avoid}
.rec p{margin:0}.rec .ref{margin-top:2px;font-size:8pt;color:#6B7570}
.rec .st{flex:none;font-size:8.6pt;font-weight:600;padding-left:7px;border-left:3px solid currentColor;height:max-content}
table{width:100%;border-collapse:collapse;font-size:9pt}tr{break-inside:avoid}thead{display:table-header-group}
th,td{text-align:left;vertical-align:top;padding:5px 8px 5px 0;border-bottom:1px solid #ECEFE9}
thead th{font-size:8.2pt;font-weight:600;color:#5C6A61;border-bottom:1px solid #C9D0C6}
td.num,th.num{text-align:right;font-variant-numeric:tabular-nums;padding-right:0;padding-left:8px}
.areas td:first-child{font-weight:600;width:30%}.areas td:nth-child(2){width:22%}
.sum{display:grid;grid-template-columns:1fr 1fr;gap:12px 20px;margin:10px 0 4px}
.sum>div{break-inside:avoid;padding-top:6px;border-top:2px solid #D9DED6}
.sum>.sf{border-top-color:#1E6B4E}.sum>.sa{border-top-color:#9A5B00}.sum>.se{border-top-color:#8F3420}.sum>.su{border-top-color:#6B7570}.sum>.sn{border-top-color:#E89B2D}
.sum .ask{display:block;color:#173D32;font-size:8.6pt}.sum .lead{display:block;color:#5C6A61;font-size:8.4pt}
.sum h4{margin:0 0 4px;font-size:10.2pt;font-weight:700}
.sum ul,.sum ol{margin:0;padding-left:16px;font-size:9pt}.sum li{margin:0 0 4px}
.sum .see{color:#6B7570;font-size:8.2pt}.sum .none,.sum .more{margin:2px 0 0;font-size:8.8pt;color:#5C6A61}
ol.steps{margin:4px 0 0;padding-left:20px}ol.steps li{margin:0 0 4px;break-inside:avoid}
.method{margin:4px 0 8px;font-size:9.6pt;color:#3D4A43}
.mistake{margin:4px 0 0;font-size:9pt;color:#3D4A43}
.cv{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:6px 0 10px;break-inside:avoid}
.cv>div{padding:9px 11px;border:1px solid #D9DED6;border-radius:6px}
.cv .who{display:block;font-size:8pt;font-weight:600;color:#5C6A61;margin-bottom:3px}
.cv .fig{display:block;font-size:11.5pt;font-weight:700;font-variant-numeric:tabular-nums}
.cv .src{display:block;font-size:8pt;color:#6B7570;margin-top:2px}
.sys td:first-child{width:34%;color:#3D4A43}.sys td:last-child{width:26%;color:#6B7570;font-size:8.4pt}
.chart{margin:4px 0 2px;break-inside:avoid}.chart svg{display:block;width:100%;height:auto}
.cap{margin:2px 0 8px;font-size:8.4pt;color:#5C6A61}
.cmx td:first-child{width:30%}.cmx td:nth-child(2){width:23%;padding-right:12px}
.money{break-inside:avoid}.money td:first-child{width:40%}
.tsrc{display:grid;gap:8px;margin:6px 0 10px}
.ts{padding:8px 10px;border:1px solid #D9DED6;border-radius:6px;break-inside:avoid}
.ts .tsn{margin:0 0 6px;font-size:9.4pt;font-weight:600}
.ts dl{display:grid;grid-template-columns:repeat(4,1fr);gap:4px 14px;margin:0}
.ts dt{font-size:7.8pt;font-weight:600;color:#5C6A61}.ts dd{margin:1px 0 0;font-size:8.6pt;color:#26312B}
.ts .tsu{margin:6px 0 0;font-size:8.6pt;color:#3D4A43}.ts .tsu b{font-weight:600}
ul.small{margin:4px 0 0;padding-left:16px;font-size:8.8pt;color:#3D4A43}ul.small li{margin:0 0 3px}
.final{margin:4px 0 10px;font-size:10.5pt;line-height:1.45}
.note{margin-top:18px;padding:10px 12px;border:1px solid #D9DED6;border-radius:6px;font-size:8.6pt;color:#3D4A43;break-inside:avoid}
.ver{margin:10px 0 0;font-size:8pt;color:#6B7570}
.foot{margin-top:8px;font-size:8pt;color:#6B7570}
`;

// the label on paper: beside its key, set tighter than on screen so it and the headline share the first page (it is never split)
const LABEL_PRINT = `
.lbwrap{display:flex;gap:18px;align-items:flex-start;margin:2px 0 8px;break-inside:avoid}
.lbcol{flex:0 0 61%;min-width:0}
.lbcol .lb{max-width:none;padding:10px 12px 8px;font-size:7.9pt;line-height:1.32}
.lbcol .lb-title{font-size:15pt}
.lbcol .lb-sub{font-size:8pt}.lbcol .lb-date{font-size:7.4pt}
.lbcol .lb-rule-xl{height:7px;margin:6px 0 3px}
.lbcol .lb-rule-l{height:4px;margin:4px 0 1px}
.lbcol .lb-row{padding:2px 0}
.lbcol .lb-range{padding:2px 0 3px}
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
.kcnote{margin:0;padding-left:8px;border-left:3px solid #E89B2D;font-size:8.6pt;color:#3D4A43}
`;

/** A value the documents (or the person) gave, or null. */
const given = (f) => (f && f.value != null && f.value !== "" ? f : null);

/** What a finding rests on, in words: the document pages, the person's answers, the register or a datasheet, public sources, assumptions. */
function refOf(r, ctx) {
  const { t } = ctx;
  const out = [];
  // inputs that name the part they cover (the equipment papers): each source is followed by its parts, so a register datasheet for the
  // panels and none for the battery read "the register (the panels); the offer (the battery)", never as one contradictory list
  const parts = new Map();
  for (const i of r.inputs || []) {
    let ref = null;
    if (i.grade === "proposal") ref = i.page != null ? (i.doc && ctx.docs.size > 1 && ctx.docs.get(i.doc) ? t("rp_ref_doc", { doc: ctx.docs.get(i.doc), n: i.page }) : t("rp_ref_page", { n: i.page })) : t("rp_ref_offer");
    else if (i.grade === "assumption" && i.page != null) ref = t("rp_ref_page_unconf", { n: i.page });   // read from the offer, not yet confirmed
    // the makers' values from VoltMira's register (lib/assessTechnical.js): the exact model, or the close one the person confirmed
    else if (i.basis === "register") ref = t("rp_ref_register");
    else if (i.basis === "register_confirmed") ref = t("rp_ref_register_confirmed");
    else if (i.grade === "user_entered") ref = t("rp_ref_you");
    else if (i.grade === "datasheet") ref = t("rp_ref_sheet");
    else if (i.grade === "assumption") ref = t("rp_ref_assumed");
    if (ref == null) continue;
    out.push(ref);
    if (i.part) parts.set(ref, [...(parts.get(ref) || []), t("dp_" + i.part)]);
  }
  for (const s of r.sources || []) { const nm = sourceName(s, ctx); if (nm) out.push(nm); }
  const uniq = [...new Set(out)].map((ref) => (parts.has(ref) ? t("rp_ref_parts", { ref, parts: [...new Set(parts.get(ref))].join(", ") }) : ref));
  return uniq.length ? t("rp_ref", { refs: uniq.slice(0, 6).join("; ") }) : "";
}

/** Where a figure of the offer was read: the page (and the document, with several), typed by the person, or nothing. */
function whereOf(f, ctx) {
  const { t } = ctx;
  const s = (f && f.source) || {};
  if (s.kind === "user") return t("kc_typed");
  if (s.kind === "proposal" || s.kind === "scan") {
    const doc = s.doc && ctx.docs.size > 1 ? ctx.docs.get(s.doc) : null;
    return doc ? t(s.page ? "kc_read_doc" : "kc_read_doc_file", { doc, n: s.page }) : s.page ? t("kc_read", { n: s.page }) : t("kc_read_file");
  }
  return "";
}

/** VoltMira's production by month, as bars on one scale (values from PVGIS for this roof). Plain SVG: the document loads nothing. */
function monthChart(monthly, ctx) {
  const vals = (monthly || []).map(Number);
  if (vals.length !== 12 || vals.some((v) => !Number.isFinite(v) || v < 0)) return "";
  const { n0 } = formats(ctx.lang);
  const max = Math.max(...vals, 1);
  const step = [10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 2500, 5000, 10000, 20000, 25000, 50000].find((s) => max / s <= 4) || Math.pow(10, Math.ceil(Math.log10(max / 4)));
  const top = Math.ceil(max / step) * step;
  const W = 640, H = 190, L = 46, R = 6, T = 10, B = 24, cw = (W - L - R) / 12, bw = Math.min(30, cw * 0.62);
  const y = (v) => T + (H - T - B) * (1 - v / top);
  let month;
  try { const f = new Intl.DateTimeFormat(ctx.lang, { month: "short", timeZone: "UTC" }); month = (i) => f.format(new Date(Date.UTC(2021, i, 15))); } catch { month = (i) => String(i + 1); }
  const parts = [];
  for (let v = 0; v <= top + 1e-9; v += step) parts.push(`<line x1="${L}" x2="${W - R}" y1="${y(v).toFixed(1)}" y2="${y(v).toFixed(1)}" stroke="#E3E7E1" stroke-width="1"/><text x="${L - 6}" y="${(y(v) + 3).toFixed(1)}" text-anchor="end" font-size="9" fill="#5C6A61">${esc(n0(v))}</text>`);
  vals.forEach((v, i) => {
    const x = L + cw * i + (cw - bw) / 2, h = Math.max(0, y(0) - y(v));
    parts.push(`<rect x="${x.toFixed(1)}" y="${y(v).toFixed(1)}" width="${bw.toFixed(1)}" height="${h.toFixed(1)}" rx="2" fill="#2E6B50"><title>${esc(month(i))}: ${esc(n0(v))}</title></rect>`);
    parts.push(`<text x="${(L + cw * i + cw / 2).toFixed(1)}" y="${H - 8}" text-anchor="middle" font-size="9" fill="#5C6A61">${esc(month(i))}</text>`);
  });
  return `<div class="chart"><svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(ctx.t("rp_chart_aria"))}">${parts.join("")}</svg></div>`;
}

/**
 * @param {object} p
 * @param {object} p.assessment  the signed (or saved) assessment
 * @param {object} [p.notices]   the signed notices
 * @param {object} [p.offer]     the offer the assessment was computed from
 * @param {object} [p.site]      the home answers the assessment was computed from
 * @param {string} p.id          the attestation's id (shown as the report code)
 * @param {string} p.lang        "ro" | "ru" | "en"
 * @param {Function} p.t         wording lookup (lib/verifyWords.js)
 * @param {string} [p.madeOn]    the date the report is made (YYYY-MM-DD)
 * @param {{ on: string }|null} [p.saved]  made from a check the person saved (on that date), not from one just run
 */
export function renderReportHtml({ assessment: a, notices = {}, offer = null, site = null, id, lang, t, madeOn = new Date().toISOString().slice(0, 10), saved = null }) {
  const docs = new Map(((offer && offer.documents) || []).map((d) => [d.id, d.name || d.id]));
  const ctx = { t, lang, currency: a.currency || "", docs };
  const { n0, n1, n2 } = formats(lang);
  const cur = a.currency || "";
  const kwh = t("un_kwh");
  const byId = new Map(a.records.map((r) => [r.id, r]));
  const h = headlineOf(a);
  const v = verdictsOf(a);
  const { primary, secondary } = splitQuestions(a);
  const seller = (byId.get("evidence.installer") || { result: {} }).result.name || (offer && offer.seller && offer.seller.value) || null;
  const out = [];
  const rec = (r) => { const s = stateOf(r), ref = refOf(r, ctx); return `<div class="rec"><div><p>${esc(sentenceOf(r, ctx))}</p>${ref ? `<p class="ref">${esc(ref)}</p>` : ""}</div><span class="st" style="color:${COLOR[s]}">${esc(t("as_st_" + s))}</span></div>`; };
  const area = (id) => {
    const x = v.byArea[id];
    const body = x.records.length ? x.records.map(rec).join("") : `<p class="glead">${esc(t("as_area_empty"))}</p>`;
    return `<h3><span>${esc(t("ar_" + id))}</span><span class="st" style="color:${LABEL_COLOR[x.label]}">${esc(t("lb_" + x.label))}</span></h3><p class="glead">${esc(t("arl_" + id))}</p>${body}`;
  };
  const claimBox = (theirs, theirsSrc, ours, oursSrc) => `<div class="cv"><div><span class="who">${esc(t("rp_theirs"))}</span><span class="fig">${esc(theirs)}</span>${theirsSrc ? `<span class="src">${esc(theirsSrc)}</span>` : ""}</div><div><span class="who">${esc(t("rp_ours"))}</span><span class="fig">${esc(ours)}</span>${oursSrc ? `<span class="src">${esc(oursSrc)}</span>` : ""}</div></div>`;

  // ---- the head: who, when, from what
  const fromSaved = !!(saved && saved.on);
  out.push(`<div class="top"><div class="brand">${LOGO}<span><b>Volt</b><span>Mira</span></span></div><div class="meta">${esc(t("rp_date", { date: madeOn }))}<br>${esc(t("rp_id", { id: String(id || "").slice(0, 12) }))}${fromSaved ? "" : `<br>${esc(t("rp_made_check", { date: a.asOf }).replace(/\.\s*$/, ""))}`}</div></div>`);
  out.push(`<h1>${esc(t("rp_title"))}</h1><p class="lead">${esc(t("as_asof", { date: a.asOf }).replace(/[.:]?\s*$/, ". ") + t("as_note"))}</p>`);
  if (fromSaved) out.push(`<p class="made">${esc(t("rp_made_saved", { date: saved.on }))}</p>`);

  // ---- 1. the summary: the conclusion (never better than the weakest area) and how sure it is
  out.push(`<h2 class="s1">${esc(t("rp_s1_h"))}</h2>`);
  out.push(`<div class="headline">${esc(t(h.code, { problems: n0(h.problems), questions: n0(h.questions) }))}</div>`);
  const weakest = v.areas.find((x) => x.label === v.worst) || v.areas[0];
  const conf = a.confidence && a.confidence.level;
  out.push(`<p class="final">${esc(t("rp_final", { area: t("ar_" + weakest.id), label: t("lb_" + weakest.label) }))}${conf ? ` <b>${esc(t("as_conf_h"))}:</b> ${esc(t("as_conf_" + conf))}.` : ""}</p>`);
  // the demo and sun notices go beside the label (its key column has room), so the label always has the same height to share page 1 with
  const sunNotice = { no_address: "as_notice_no_address", not_found: "as_notice_not_found", upstream: "as_notice_upstream" }[notices && notices.sun];
  const kcNotes = [a.origin === "demo" ? "as_demo" : null, sunNotice].filter(Boolean).map((k) => `<p class="kcnote">${esc(t(k))}</p>`).join("");
  // the offer label, as on the page (lib/offerLabel.js), with its key and the address it was checked for
  const m = labelOf(a);
  if (!m.installer && seller) m.installer = seller;
  const label = treeToHtml(labelTree(m, { t, n0, n1, lang, date: a.asOf }));
  const address = (site && site.address) || (a.site && a.site.place) || t("none");
  out.push(`<div class="lbwrap"><div class="lbcol">${label}</div><div class="keycol">${kcNotes}<p class="addr"><b>${esc(t("rp_addr"))}</b>${esc(address)}</p>${treeToHtml(labelKeyTree(t))}<p class="lbnote">${esc(t("sh_label_note"))}</p></div></div>`);
  // what was found, what needs attention (the most severe first), what is still unknown, what to do next (lib/offerSummary.js), each
  // finding with the section it is reported in
  const sm = summaryOf(a);
  const see = (n) => `<span class="see">${esc(t("rp_see", { n }))}</span>`;
  // each issue with what to ask the installer about it, when the check raised a question; a fine-looking finding on something unconfirmed with its lead
  const items = (ids, { ask = false, lead = null } = {}) => ids.map((x) => byId.get(x)).filter(Boolean).map((r) => `<li>${lead ? `<span class="lead">${esc(lead)}</span>` : ""}${esc(sentenceOf(r, ctx))} ${see(SECTION_OF[areaOf(r)])}${ask && sm.ask[r.id] ? `<span class="ask">${esc(t("sm_ask", { q: questionText(sm.ask[r.id], ctx) }))}</span>` : ""}</li>`).join("");
  const more = (n) => (n > 0 ? `<p class="more">${esc(t("sm_more", { n: n0(n) }))}</p>` : "");
  const none = (k) => `<p class="none">${esc(t(k))}</p>`;
  const u = sm.unknown;
  const unknown = [
    u.conflicts ? `<li>${esc(t("as_conflicts", { n: n0(u.conflicts) }))}</li>` : "",
    items(u.ids, { ask: true }),
    items(u.unconfirmed.ids, { ask: true, lead: t("sm_unconfirmed") }),
    u.notShown ? `<li>${esc(t("sm_unk_items", { n: n0(u.notShown) }))} ${see(SECTION_OF.completeness)}</li>` : "",
  ].join("");
  const steps = `<ol>${sm.next.map((s) => `<li>${esc(t(REPORT_STEP[s.code] || "sm_nx_" + s.code, { n: n0(s.n || 0) }))}</li>`).join("")}</ol>`;
  out.push(`<div class="sum">`
    + `<div class="sf"><h4>${esc(t("sm_found_h"))}</h4>${sm.found.ids.length ? `<ul>${items(sm.found.ids)}</ul>${more(sm.found.total - sm.found.ids.length)}` : none("sm_found_none")}</div>`
    + `<div class="sa"><h4>${esc(t("sm_att_h"))}</h4>${sm.attention.ids.length ? `<ul>${items(sm.attention.ids, { ask: true })}</ul>${more(sm.attention.total - sm.attention.ids.length)}` : none("sm_att_none")}</div>`
    + `<div class="se"><h4>${esc(t("sm_exp_h"))}</h4>${sm.expert.ids.length ? `<ul>${items(sm.expert.ids, { ask: true })}</ul>${more(sm.expert.total - sm.expert.ids.length)}` : none("sm_exp_none")}</div>`
    + `<div class="su"><h4>${esc(t("sm_unk_h"))}</h4>${unknown ? `<ul>${unknown}</ul>${more(u.total - u.ids.length + u.unconfirmed.total - u.unconfirmed.ids.length)}` : none("sm_unk_none")}</div>`
    + `<div class="sn"><h4>${esc(t("sm_next_h"))}</h4>${steps}</div>`
    + `</div>`);
  // the seven areas, each with its label and why (the same reasons as the page), and where it is reported
  const why = (x) => { const by = x.decidedBy && byId.get(x.decidedBy); return ["any_problem", "any_attention"].includes(x.rule) && by ? sentenceOf(by, ctx) : t("lbr_" + x.rule); };
  out.push(`<h3><span>${esc(t("as_areas_h"))}</span></h3><table class="areas"><tbody>${v.areas.map((x) => `<tr><td>${esc(t("ar_" + x.id))}</td><td><span class="lbl" style="color:${LABEL_COLOR[x.label]}">${esc(t("lb_" + x.label))}</span></td><td>${esc(why(x))} <span class="glead">${esc(t("rp_see", { n: SECTION_OF[x.id] }))}</span></td></tr>`).join("")}</tbody></table>`);

  // ---- 2. the offer itself: the system as it states it (the installer's figures), whether its figures add up, and what it states
  out.push(`<h2>${esc(t("rp_s2_h"))}</h2>`);
  if (offer && offer.stated) {
    const rows = [];
    const row = (k, value, f) => rows.push(`<tr><td>${esc(t(k))}</td><td>${esc(value)}</td><td>${esc(f ? whereOf(f, ctx) : "")}</td></tr>`);
    const st = offer.stated;
    const vat = offer.vatIncluded && offer.vatIncluded.value;
    if (given(st.priceTotal)) row("kc_price", t(vat === true ? "un_price_vat" : vat === false ? "un_price_novat" : "un_price", { price: n0(st.priceTotal.value), cur }).trim(), st.priceTotal);
    if (given(st.dcKwp)) row("kc_kwp", `${n2(st.dcKwp.value)} kWp`, st.dcKwp);
    if (given(st.acKw)) row("kc_ac", `${n2(st.acKw.value)} kW`, st.acKw);
    const bat = given(st.batteryKwhUsable) || given(st.batteryKwhNominal);
    if (bat) row("kc_battery", `${n2(bat.value)} ${kwh}`, bat);
    if (offer.topology && offer.topology !== "unknown") row("kc_topology", t("tp_" + offer.topology), null);
    for (const l of offer.lines || []) {
      if (l.owned || !["panel", "inverter", "battery"].includes(l.category)) continue;
      const q = given(l.quantity), r = given(l.unitRating);
      const name = [l.maker, l.model].filter(Boolean).join(" ") || l.description || "";
      const unit = l.ratingUnit && l.ratingUnit !== "none" ? (l.ratingUnit === "kWh" ? kwh : l.ratingUnit) : "";
      // the rating, unless the name already says it ("Hybrid inverter 6 kW")
      const flat = (x) => String(x).toLowerCase().replace(/\s+/g, "").replace(",", ".");
      const rated = r && !(unit && [unit, unit.replace(/p$/, "")].some((u) => flat(name).includes(flat(`${r.value}${u}`))));
      const what = [q ? `${n0(q.value)} ×` : "", name, rated ? `${n2(r.value)} ${unit}`.trim() : ""].filter(Boolean).join(" ");
      if (what) row("cat_" + l.category, what, q || r || { source: { kind: "proposal", page: l.page } });
    }
    if (seller) row("cmi_installer", seller, offer.seller && offer.seller.value ? offer.seller : null);
    if (rows.length) out.push(`<p class="glead">${esc(t("rp_sys_p"))}</p><table class="sys"><thead><tr><th>${esc(t("rp_c_item"))}</th><th>${esc(t("rp_theirs"))}</th><th>${esc(t("rp_c_where"))}</th></tr></thead><tbody>${rows.join("")}</tbody></table>`);
  }
  out.push(area("document"));
  // what a complete offer states, item by item: in the offer, in another document, or shown by none (never ticks)
  const cm = completenessOf(a);
  if (cm.rows.length) {
    out.push(`<h3><span>${esc(t("cmx_h"))}</span></h3><p class="glead">${esc(t(cm.documents > 1 ? "cmx_p_many" : cm.documents ? "cmx_p_one" : "cmx_p_typed"))}</p><table class="cmx"><thead><tr><th>${esc(t("cmx_c_item"))}</th><th>${esc(t("cmx_c_status"))}</th><th>${esc(t("cmx_c_note"))}</th></tr></thead><tbody>${cm.rows.map((r) => { const x = completenessText(r, ctx); return `<tr><td>${esc(x.name)}</td><td style="color:${r.state === "in_offer" || r.state === "other_doc" ? COLOR.ok : r.state === "not_asked" ? "#5C6A61" : COLOR.attention}">${esc(t("cm_" + r.state))}</td><td>${esc(x.note)}</td></tr>`; }).join("")}</tbody></table>`);
  }
  out.push(area("completeness"));

  // ---- 3. energy and production: the offer's figure beside VoltMira's, the month chart, the findings
  out.push(`<h2>${esc(t("rp_s3_h"))}</h2>`);
  const prod = byId.get("energy.production");
  const pr = prod && prod.result;
  if (pr && pr.expectedKwh != null) {
    const claim = offer && given(offer.claims && offer.claims.annualKwh);
    const range = Array.isArray(pr.range) && pr.range[0] != null && pr.range[1] != null && pr.range[0] !== pr.range[1] ? t("rp_range", { lo: n0(pr.range[0]), hi: n0(pr.range[1]) }) : "";
    out.push(claimBox(claim ? `${n0(claim.value)} ${kwh}` : t("kc_missing"), claim ? whereOf(claim, ctx) : "", `${n0(pr.expectedKwh)} ${kwh}`, range));
    const chart = monthChart(pr.monthlyKwh, ctx);
    if (chart) out.push(chart + `<p class="cap">${esc(t("rp_chart_cap"))}</p>`);
  }
  out.push(area("production"));

  // ---- 4. your use and the money in three scenarios: the offer's promises beside VoltMira's figures, the prices behind them, then the findings
  out.push(`<h2>${esc(t("rp_s4_h"))}</h2>`);
  const claims = (offer && offer.claims) || {};
  const pay = byId.get("fin.payback"), flows = byId.get("fin.flows");
  const py = pay && pay.status !== "incomplete" && pay.result && pay.result.years ? pay.result : null;
  const saveClaim = given(claims.annualSavings), payClaim = given(claims.paybackYears);
  if (saveClaim || payClaim || py) {
    const years = (y) => `${n1(y)} ${yearsWord(y, t, lang)}`;
    const theirs = [saveClaim ? `${t("kc_save")}: ${n0(saveClaim.value)} ${cur}`.trim() : "", payClaim ? `${t("kc_payback")}: ${years(payClaim.value)}` : ""].filter(Boolean).join("; ") || t("kc_missing");
    const theirsSrc = [saveClaim && whereOf(saveClaim, ctx), payClaim && whereOf(payClaim, ctx)].filter(Boolean)[0] || "";
    const ours = py && py.years.central != null ? `${t("fg_payback_central")}: ${py.beyondHorizon && py.beyondHorizon.central ? t("rp_m_beyond", { n: n0(py.horizon) }) : years(py.years.central)}` : t("rp_m_none");
    out.push(claimBox(theirs, theirsSrc, ours, ""));
  }
  if (py) {
    const sc = (flows && flows.status !== "incomplete" && flows.result && flows.result.scenarios) || null;
    const cells = (f) => SCENARIOS.map((k) => `<td class="num">${esc(f(k))}</td>`).join("");
    const pct = (k, key) => (sc && sc[k] && sc[k][key] != null ? `${n0(sc[k][key])} %` : "?");
    const rows = [];
    if (sc) rows.push(`<tr><td>${esc(t("rp_m_self"))}</td>${cells((k) => pct(k, "selfSharePct"))}</tr>`, `<tr><td>${esc(t("rp_m_cover"))}</td>${cells((k) => pct(k, "coveragePct"))}</tr>`);
    rows.push(`<tr><td>${esc(t("rp_m_payback"))}</td>${cells((k) => (py.beyondHorizon && py.beyondHorizon[k] ? t("rp_m_beyond", { n: n0(py.horizon) }) : py.years[k] != null ? `${n1(py.years[k])} ${yearsWord(py.years[k], t, lang)}` : "?"))}</tr>`);
    if (py.lifetime) rows.push(`<tr><td>${esc(t("rp_m_life", { n: n0(py.horizon) }))}</td>${cells((k) => (py.lifetime[k] && py.lifetime[k].netAfterPrice != null ? `${n0(py.lifetime[k].netAfterPrice)} ${cur}`.trim() : "?"))}</tr>`);
    out.push(`<table class="money"><thead><tr><th></th>${SCENARIOS.map((k) => `<th class="num">${esc(t("sn_" + k))}</th>`).join("")}</tr></thead><tbody>${rows.join("")}</tbody></table><p class="cap">${esc(t("rp_money_cap"))}</p>`);
  } else out.push(`<p class="glead">${esc(t("rp_money_none"))}</p>`);
  // the prices behind these figures: each tariff source with who publishes it, for whom, when VoltMira last read it, its status and what is
  // uncertain (lib/tariffRegister.js SOURCE_FACTS); an unrecorded field says so, and nothing reads verified unless it is
  const tariffSources = new Map();
  for (const r of a.records) for (const s of r.sources || []) if (isRegisterSource(s)) { const k = s.kind + "|" + sourceName(s, ctx); if (!tariffSources.has(k)) tariffSources.set(k, s); }
  if (tariffSources.size) {
    const block = (s) => {
      const f = sourceFacts(s, ctx);
      return `<div class="ts"><p class="tsn">${esc(sourceName(s, ctx))}</p><dl>${f.rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>${f.uncertain ? `<p class="tsu"><b>${esc(t("ts_uncertain"))}:</b> ${esc(f.uncertain)}</p>` : ""}</div>`;
    };
    out.push(`<h3><span>${esc(t("ts_h"))}</span></h3><div class="tsrc">${[...tariffSources.values()].map(block).join("")}</div>`);
  }
  out.push(area("fit"), area("financial"));

  // ---- 5. the equipment and the technical check
  out.push(`<h2>${esc(t("rp_s5_h"))}</h2>`);
  out.push(area("equipment"), area("technical"));

  // ---- 6. what is missing and what to ask: the information that would complete the picture, the questions, the next steps
  out.push(`<h2>${esc(t("rp_s6_h"))}</h2>`);
  const notes = new Map(), sources = new Map(), missingItems = new Map();
  for (const r of a.records) {
    for (const n of [...(r.assumptions || []), ...(r.limitations || [])]) { const txt = noteText(n, ctx); if (!notes.has(txt)) notes.set(txt, true); }
    for (const s of r.sources || []) { const k = [sourceName(s, ctx), s.date].filter(Boolean).join(", "); if (k && !sources.has(k)) sources.set(k, s); }
    for (const x of r.missing || []) { const k = x.item + "|" + x.where; if (!missingItems.has(k)) missingItems.set(k, x); }
  }
  if (missingItems.size) out.push(`<h3><span>${esc(t("as_miss_h"))}</span></h3><ul class="small">${[...missingItems.values()].map((x) => `<li>${esc(missingText(x, ctx))}</li>`).join("")}</ul>`);
  // the questions, all of them: the first ones as the page ranks them (the most severe first), then the others
  const whyOf = (q) => { const r = (q.from || []).map((x) => byId.get(x)).find(Boolean); return r ? sentenceOf(r, ctx) : t("as_q_standing"); };
  let lastWhy = null;   // the same reason twice in a row is said once, as on the page
  const qli = (q) => { const w = whyOf(q); const line = w === lastWhy ? t("as_q_why_same") : t("as_q_why", { why: w }); lastWhy = w; return `<li><span class="qt">${esc(questionText(q, ctx))}</span><span class="qw">${esc(line)}</span></li>`; };
  out.push(`<h3 class="qh"><span>${esc(t("as_q_h"))}</span></h3><ol class="q">${primary.map(qli).join("")}</ol>`);
  lastWhy = null;
  if (secondary.length) out.push(`<p class="qmore">${esc(t("as_q_more", { n: n0(secondary.length) }))}</p><ol class="q" start="${primary.length + 1}">${secondary.map(qli).join("")}</ol>`);
  out.push(`<h3><span>${esc(t("sm_next_h"))}</span></h3><ol class="steps">${sm.next.map((s) => `<li>${esc(t(REPORT_STEP[s.code] || "sm_nx_" + s.code, { n: n0(s.n || 0) }))}</li>`).join("")}</ol>`);

  // ---- 7. the method, the sources and the limits
  out.push(`<h2>${esc(t("rp_s7_h"))}</h2>`);
  out.push(`<p class="method">${esc(t("rp_method"))}</p>`);
  out.push(`<h3><span>${esc(t("as_na_h"))}</span></h3><ul class="small">${(a.notAssessed || []).map((x) => `<li>${esc(t("na_" + x))}</li>`).join("")}</ul>`);
  if (notes.size) out.push(`<h3><span>${esc(t("rp_assumptions_h"))}</span></h3><ul class="small">${[...notes.keys()].map((x) => `<li>${esc(x)}</li>`).join("")}</ul>`);
  if (sources.size) out.push(`<h3><span>${esc(t("rp_sources_h"))}</span></h3><ul class="small">${[...sources.entries()].map(([k, s]) => `<li>${esc(k)}${s.verification ? esc(", " + t(s.verification === "verified" ? "ch_verified" : "ch_unverified")) : ""}${s.url ? `<br><span style="color:#5C6A61">${esc(s.url)}</span>` : ""}</li>`).join("")}</ul>`);
  out.push(`<div class="note">${esc(t("rp_disclaimer"))}</div>`);
  // a mistake is reported by e-mail with the report code and the check's fingerprint only (lib/offerSummary.js): no document content
  const code = String(id || "").slice(0, 12);
  const fp = (a.manifest && typeof a.manifest.inputHash === "string" && a.manifest.inputHash) || null;
  out.push(`<h3><span>${esc(t("rp_mistake_h"))}</span></h3><p class="mistake">${esc(t("rp_mistake", { mail: MISTAKE_TO }))}<br>${esc(t("mk_code", { code }))}${fp ? `<br>${esc(t("mk_fp", { fp }))}` : ""}</p>`);
  const mv = (a.manifest && a.manifest.versions) || null;
  out.push(`<p class="ver">${esc(t("rp_ver", { report: REPORT_VERSION, check: String(a.version ?? "?"), labels: VERDICTS_VERSION, findings: FINDINGS_VERSION }))}${mv ? " " + esc(t("rp_ver_engine", { econ: mv.econ || "?", elec: mv.elec || "?", equipment: mv.equipment || "?" })) : ""}</p>`);
  out.push(`<p class="foot">${esc(t("rp_foot", { id: String(id || "").slice(0, 12) }))}</p>`);

  const title = esc(t("rp_title"));
  return `<!DOCTYPE html><html lang="${esc(lang)}"><head><meta charset="utf-8"><title>${title}</title><style>${CSS}\n${LABEL_CSS}\n${LABEL_PRINT}</style></head><body>${out.join("\n")}</body></html>`;
}
