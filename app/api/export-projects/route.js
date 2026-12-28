// app/api/export-projects/route.js — pipeline CSV download (demo parity: same
// columns, BOM, filename as the demo's export-csv action). Auth: the caller's
// session cookie; RLS scopes rows to their company. No session → 401.
import { NextResponse } from "next/server";
import { supabaseServer, supabaseAdmin } from "../../../lib/supabase.js";
import { companyEngine } from "../../../lib/engineSettings.js";
import { proposalStatsByProject } from "../../../lib/proposalStats.js";
import { rowFigures, agreedEngines } from "../../../lib/agreedFigures.js";
import { t, normLang } from "../../../lib/i18n.js";
import { csvEsc } from "../../../lib/csv.js";
import { currentCompany } from "../../../lib/session.js";
import { projectVisibility } from "../../../lib/projectAccess.js";

export const dynamic = "force-dynamic";

export async function GET() {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "auth" }, { status: 401 });

  const [{ data: co }, { data: rows }, stats] = await Promise.all([
    sb.from("companies").select("id, engine, subsidy_amount_ron, currency, lang").maybeSingle(),
    sb.from("projects").select("*").order("updated_at", { ascending: false }),
    proposalStatsByProject(sb),
  ]);
  const E = await companyEngine(co);
  const agreed = await agreedEngines(sb, co);
  const sees = await projectVisibility(user, await currentCompany());
  const daysAgo = (iso) => iso ? Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 86400000)) : "";

  // Owner names via service role scoped to the caller's own company
  // (profiles RLS recurses under a user session — see project notes).
  const { data: team } = co
    ? await supabaseAdmin().from("profiles").select("id, name, email").eq("company_id", co.id)
    : { data: [] };
  const ownerName = (id) => {
    const m = (team || []).find(x => x.id === id);
    return m ? (m.name || m.email) : "";
  };

  // in the workspace's language and currency: the sheet is read by the same people as the list
  const lang = normLang(co?.lang);
  const cur = co?.currency || "EUR";
  const rate = cur === "EUR" ? 1 : Number(E?.fx?.[cur]) || 1;
  const head = ({
    ro: ["Titlu", "Client", "Adresă", "Țară", "Sistem (kW)", "Baterie", "Recuperare (ani)", `Valoare (${cur})`, "Stare", "Responsabil", "Deschideri", "Trimisă acum (zile)", "Note", "Actualizată"],
    ru: ["Название", "Клиент", "Адрес", "Страна", "Система (кВт)", "Батарея", "Окупаемость (лет)", `Сумма (${cur})`, "Статус", "Ответственный", "Открытия", "Отправлено дней назад", "Заметки", "Обновлено"],
  })[lang] || ["Title", "Client", "Address", "Market", "System (kW)", "Battery", "Payback (years)", `Value (${cur})`, "Status", "Owner", "Opens", "Sent (days ago)", "Notes", "Updated"];
  const lines = (rows || []).filter(sees).map(p => {
    // Same input builder as the dashboard/projects list, so the exported payback
    // and value match the app exactly (this used to omit the battery capacity and
    // the bill-of-materials total, so battery/BOM quotes exported wrong numbers).
    const q = rowFigures(p, E, agreed, cur);
    const st = stats.get(p.id);
    return [
      p.title || "", p.client_name || "", p.address || "", p.market,
      (+p.kw).toFixed(1), p.batt ? `${Number(p.batt_kwh ?? 10)} kWh` : "",
      q.payback == null ? `${E.horizon || 25}+` : q.payback.toFixed(1), Math.round(q.grossCost * rate),
      t("st_" + p.status, lang), ownerName(p.owner_id),
      st ? (st.opens || 0) : "", st ? daysAgo(st.sentAt) : "", p.notes || "",
      new Date(p.updated_at).toISOString().slice(0, 10),
    ].map(csvEsc).join(",");
  });

  const csv = "﻿" + head.join(",") + "\n" + lines.join("\n");
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv;charset=utf-8",
      "Content-Disposition": `attachment; filename="voltmira-pipeline-${new Date().toISOString().slice(0, 10)}.csv"`,
    },
  });
}
