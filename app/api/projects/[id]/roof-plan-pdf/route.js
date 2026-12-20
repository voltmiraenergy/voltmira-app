// app/api/projects/[id]/roof-plan-pdf/route.js: the roof plan for the crew, as a PDF (A4 landscape, two pages), from the
// roof saved in the roof design (projects.site_design). The drawing to scale with the edge lengths on the slope, the panels
// numbered by string, obstacles, the year's shade, rails, the electrical points and the cable routes; then the sides, the
// inverter's inputs, the parts to order and the cable runs (lib/roofPlanDoc.js). The workspace's own working paper, not a
// client document, so no fee gate; in the language asked for (?lang=), else the workspace's. Nothing is fetched while it
// renders: the markup carries everything.
import { NextResponse } from "next/server";
import { supabaseServer } from "../../../../../lib/supabase.js";
import { currentUser, currentCompany } from "../../../../../lib/session.js";
import { isDemoEmail } from "../../../../../lib/demo.js";
import { projectVisibility } from "../../../../../lib/projectAccess.js";
import { renderHtmlPdf } from "../../../../../lib/renderProposalPdf.js";
import { isRateLimited, clientIp } from "../../../../../lib/ratelimit.js";
import { wiringGear, roofCountFor } from "../../../../../lib/roofWiring.js";
import { roofPlanHtml } from "../../../../../lib/roofPlanDoc.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const LOCS = { en: "en-GB", ro: "ro-RO", ru: "ru-RU" };

export async function GET(req, props) {
  const { id } = await props.params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return NextResponse.json({ error: "bad_id" }, { status: 400 });
  if (await isRateLimited(`roofplan:${clientIp(req)}`, 30, 3600_000)) return NextResponse.json({ error: "rate" }, { status: 429 });
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const co = await currentCompany();
  const sb = await supabaseServer();
  const { data: project } = await sb.from("projects").select("*").eq("id", id).maybeSingle();
  if (!co || !project || project.company_id !== co.id || !(await projectVisibility(user, co))(project)) return NextResponse.json({ error: "not_found" }, { status: 404 });

  const asked = new URL(req.url).searchParams.get("lang");
  const lang = ["en", "ro", "ru"].includes(asked) ? asked : ["en", "ro", "ru"].includes(co.lang) ? co.lang : "ro";
  const sd = project.site_design && typeof project.site_design === "object" ? project.site_design : {};

  // the same panel and inverter as the designer, the design checks and the offer (lib/roofWiring.js): the equipment
  // register's datasheet where it holds the quote's model, else the catalog's; no inverter in the quote, no strings planned
  const bom = Array.isArray(project.bom) ? project.bom : [];
  const gear = wiringGear({ bom, kw: Number(project.kw) || 0, market: project.market, panelId: sd.layout?.panelId });

  const loc = LOCS[lang];
  const date = new Date().toLocaleDateString(loc, { day: "numeric", month: "long", year: "numeric", timeZone: "Europe/Chisinau" });
  const html = roofPlanHtml(sd, {
    lang, panel: gear.panel, shape: gear.shape, inverter: gear.inverter, inverters: gear.inverters, market: project.market,
    // as many panels as the design checks and the offer count (a roof set to follow the quote holds the quote's)
    count: roofCountFor(sd, bom),
    source: gear.source, inverterName: gear.name,
    quoteModules: Number(gear.dc?.modules) || null,
    title: project.client_name || project.title || "", address: project.address || "",
    company: co.legal_name || co.name || "", date,
  });

  try {
    // made in /demo: DEMO on every page (lib/demoServer.js)
    const pdf = await renderHtmlPdf(html, { watermark: isDemoEmail(user.email) ? "DEMO" : null });
    const name = `plan-acoperis-${String(project.client_name || project.title || "proiect").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^A-Za-z0-9]+/g, "-").slice(0, 40)}.pdf`;
    return new NextResponse(pdf, { headers: { "content-type": "application/pdf", "content-disposition": `inline; filename="${name}"`, "cache-control": "no-store" } });
  } catch (err) {
    console.error("[roof-plan-pdf]", err?.message);
    return NextResponse.json({ error: "pdf_failed" }, { status: 500 });
  }
}
