// app/api/projects/[id]/performance-pdf/route.js: the client's production report for one year (lib/performanceDoc.js), as a PDF
// in the language asked for (?lang=), else the client's, else the workspace's. Opened from Service. Rendered from markup built
// here; nothing is fetched.
import { NextResponse } from "next/server";
import { supabaseServer, supabaseAdmin } from "../../../../../lib/supabase.js";
import { currentUser, currentCompany } from "../../../../../lib/session.js";
import { isDemoEmail } from "../../../../../lib/demo.js";
import { projectVisibility } from "../../../../../lib/projectAccess.js";
import { jobGate, feeParam } from "../../../../../lib/jobFeeServer.js";
import { liveOn, warrantiesFor } from "../../../../../lib/service.js";
import { performanceYear } from "../../../../../lib/performanceDoc.js";
import { findWarrantyInfo } from "../../../../../lib/supplierCatalog.js";
import { svt } from "../../../../../lib/serviceText.js";
import { mdDayKey } from "../../../../../lib/tz.js";
import { escapeHtml } from "../../../../../lib/safe.js";
import { renderHtmlPdf } from "../../../../../lib/renderProposalPdf.js";
import { isRateLimited, clientIp } from "../../../../../lib/ratelimit.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const LANGS = ["en", "ro", "ru"];
const LOCS = { en: "en-GB", ro: "ro-RO", ru: "ru-RU", uk: "uk-UA" };

export async function GET(req, props) {
  const { id } = await props.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "bad_id" }, { status: 400 });
  if (await isRateLimited(`performance:${clientIp(req)}`, 20, 3600_000)) return NextResponse.json({ error: "rate" }, { status: 429 });
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const co = await currentCompany();
  const sb = await supabaseServer();
  const { data: project } = await sb.from("projects").select("*").eq("id", id).maybeSingle();
  if (!co || !project || project.company_id !== co.id || !(await projectVisibility(user, co))(project)) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const today = mdDayKey(Date.now());
  const [{ data: readings }, { data: saved }] = await Promise.all([
    sb.from("production_readings").select("month, kwh").eq("project_id", id).gte("month", `${Number(today.slice(0, 4)) - 1}-01-01`),
    sb.from("warranties").select("*").eq("project_id", id),
  ]);
  const y = performanceYear(project, readings || [], today);
  if (!y) return NextResponse.json({ error: "no_readings" }, { status: 404 });
  const gate = await jobGate(supabaseAdmin(), { project, co, user, produce: "performance" });
  if (gate.locked) return NextResponse.redirect(new URL(`/projects/${id}?fee=${feeParam(gate.error)}`, req.url));

  const asked = new URL(req.url).searchParams.get("lang");
  const lang = LANGS.includes(asked) ? asked : LANGS.includes(project.client_lang) ? project.client_lang : co.lang || "ro";
  const S = (k, v) => svt(k, lang, v), e = escapeHtml, loc = LOCS[lang] || "ro-RO";
  const n = (v) => Number(v).toLocaleString(loc, { maximumFractionDigits: 0 });
  const kwh = lang === "ru" ? "кВт·ч" : lang === "uk" ? "кВт·год" : "kWh", kw = lang === "ru" || lang === "uk" ? "кВт" : "kW";
  const month = (m) => { const s = new Date(Date.UTC(y.year, m, 15)).toLocaleDateString(loc, { month: "long", timeZone: "UTC" }); return s.charAt(0).toLocaleUpperCase(loc) + s.slice(1); };
  const day = (d) => new Date(d + "T12:00:00Z").toLocaleDateString(loc, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
  const live = liveOn(project), company = co.legal_name || co.name || "";
  const warranties = warrantiesFor({ live, bom: project.bom, installYears: co.install_warranty_years, saved: saved || [], lookup: findWarrantyInfo }).filter((w) => w.ends_on);
  const power = Number(project.kw || 0).toLocaleString(loc, { maximumFractionDigits: 2 });

  const html = `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><title>${e(S("pr_title", { y: y.year }))}</title><style>
  @page{size:A4;margin:16mm 15mm}
  body{font-family:Inter,system-ui,sans-serif;color:#142A21;font-size:12px;line-height:1.5;margin:0}
  h1{font-size:20px;margin:0 0 4px;letter-spacing:-.01em}
  h2{font-size:13.5px;margin:22px 0 6px}
  .meta,.note{color:#5D6B62}
  .meta{margin:0 0 14px}
  .note{margin:10px 0 0}
  .lead{font-size:14px;margin:0 0 4px}
  table{width:100%;border-collapse:collapse}
  tr{break-inside:avoid}
  th,td{text-align:left;vertical-align:top;padding:6px;border-bottom:1px solid #E9E7DD}
  thead th{background:#F3F2EC;font-weight:600}
  .r{text-align:right;font-variant-numeric:tabular-nums}
  tfoot td{font-weight:700;border-top:1.5px solid #142A21;border-bottom:0}
  </style></head><body>
  <h1>${e(S("pr_title", { y: y.year }))}</h1>
  <p class="meta">${[project.client_name, project.address, `${power}\u00a0${kw}`, live ? S("pr_live", { d: day(live) }) : ""].filter(Boolean).map(e).join(", ")}</p>
  <p class="lead">${e(S("pr_lead", { a: `${n(y.actual)}\u00a0${kwh}`, b: `${n(y.expected)}\u00a0${kwh}` }))}</p>
  <h2>${e(S("pr_months"))}</h2>
  <table><thead><tr><th>${e(S("pr_month"))}</th><th class="r">${e(S("pr_expected"))}, ${kwh}</th><th class="r">${e(S("pr_actual"))}, ${kwh}</th><th class="r">${e(S("pr_pct"))}</th></tr></thead>
  <tbody>${y.rows.map((x) => `<tr><td>${e(month(x.month))}</td><td class="r">${n(x.expected)}</td><td class="r">${x.actual === null ? e(S("pr_none")) : n(x.actual)}</td><td class="r">${x.pct === null ? "" : `${x.pct}%`}</td></tr>`).join("")}</tbody>
  <tfoot><tr><td>${e(S(y.missing.length ? "pr_total_read" : "pr_total"))}</td><td class="r">${n(y.expected)}</td><td class="r">${n(y.actual)}</td><td class="r">${y.pct === null ? "" : `${y.pct}%`}</td></tr></tfoot></table>
  <p class="note">${e(S("pr_note"))}</p>
  ${warranties.length ? `<h2>${e(S("pr_warranties"))}</h2><table><tbody>${warranties.map((w) => `<tr><td>${e(S("wi_" + w.item))}</td><td>${e(w.product || "")}</td><td class="r">${e(S("pr_until", { d: day(w.ends_on) }))}</td></tr>`).join("")}</tbody></table>` : ""}
  <p class="note">${e([company, day(today)].filter(Boolean).join(", "))}</p>
  </body></html>`;

  try {
    const pdf = await renderHtmlPdf(html, { watermark: isDemoEmail(user.email) ? "DEMO" : null });
    const name = `productie-${y.year}-${String(project.client_name || project.title || "sistem").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^A-Za-z0-9]+/g, "-").slice(0, 40)}.pdf`;
    return new NextResponse(pdf, { headers: { "content-type": "application/pdf", "content-disposition": `inline; filename="${name}"`, "cache-control": "no-store" } });
  } catch (err) {
    console.error("[performance-pdf]", err?.message);
    return NextResponse.json({ error: "pdf_failed" }, { status: 500 });
  }
}
