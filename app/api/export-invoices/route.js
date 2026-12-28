// app/api/export-invoices/route.js — a structured CSV of every real proforma
// invoice this company has issued to a Moldovan client, for an accountant to
// import into 1C or whatever they actually use.
//
// WHY CSV, not a live SFS e-Factura submission or a 1C CommerceML file:
// e-Factura (SFS's real system, efactura.sfs.md) needs EVOSign digital-
// signature handling and vendor onboarding to submit to directly — real
// integration guides exist, but this app hasn't verified their exact
// schema, and getting a signed fiscal submission wrong has real legal
// consequences for an installer. CommerceML is a real 1C protocol, but it's
// built for e-commerce catalog/order exchange, not general invoice export —
// using it here would be a mismatched fit dressed up as a "real 1C format."
// A plain, clearly-labeled CSV of the real numbers already on each invoice
// is the honest, low-risk option: any accounting software can import a CSV,
// and nothing here claims to be an official interchange format it isn't.
//
// Scope: every invoice issued on a market = MD job: one line per stage issued
// (lib/milestones.js), its stage named in the last column, or the older single
// proforma (lib/invoiceIssue.js) on a job without stages. For a proforma: the figures are the ones fixed
// with the invoice number (lib/invoiceFreeze.js, read through projectInvoice),
// in that invoice's own currency, so this file shows the total and currency
// the client's document has, whatever the rate or the quote's size has since
// done. An invoice issued before the figures were kept is worked out as the
// invoice page worked it out.
import { NextResponse } from "next/server";
import { supabaseServer } from "../../../lib/supabase.js";
import { currentCompany } from "../../../lib/session.js";
import { projectInvoice } from "../../../lib/invoiceServer.js";
import { csvEsc, csvNumbers } from "../../../lib/csv.js";
import { projectVisibility } from "../../../lib/projectAccess.js";
import { stagesFor } from "../../../lib/milestoneServer.js";
import { payOf } from "../../../lib/milestones.js";
import { billedProjects, byProject, invoicesOf } from "../../../lib/export1c.js";
import { pt } from "../../../lib/payText.js";
import { normLang } from "../../../lib/i18n.js";
import { mdDayKey } from "../../../lib/tz.js";

export const dynamic = "force-dynamic";

export async function GET() {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return NextResponse.json({ error: "auth" }, { status: 401 });
  const co = await currentCompany();
  if (!co) return NextResponse.json({ error: "no_company" }, { status: 403 });

  let rows, mine;
  try {
    const stages = await stagesFor(sb, null, { strict: true });
    mine = byProject(stages);
    rows = (await billedProjects(sb, stages)).filter((p) => p.market === "MD");
  } catch (e) {
    console.error("[export-invoices]", e?.message);
    return NextResponse.json({ error: "read_failed" }, { status: 502 });
  }

  const sees = await projectVisibility(user, co);
  const head = [
    "Numar factura", "Data", "Client", "Adresa client",
    "Suma neta", "Cota TVA (%)", "TVA", "Suma totala", "Moneda",
    "Denumire furnizor", "IDNO furnizor", "Cod TVA furnizor", "Etapa",
  ];
  const all = [];
  for (const p of rows.filter(sees)) {
    const stages = mine.get(p.id);
    const inv = p.invoice_no && !payOf(stages) ? await projectInvoice(p, co) : null;
    for (const i of invoicesOf(p, stages, inv && { ...inv.amounts, cur: inv.cur }, co.vat_rate)) all.push({ p, i });
  }
  all.sort((a, b) => String(a.i.number).localeCompare(String(b.i.number)));
  const { sep, num } = csvNumbers(normLang(co.lang));
  const lines = all.map(({ p, i }) => [
    i.number || "", i.date, p.client_name || "", p.address || "",
    num(i.net), num(i.rate), num(i.vat), num(i.gross), i.cur,
    co.legal_name || co.name || "", co.reg_no || "", co.vat_no || "",
    i.trigger ? `${pt("tr_" + i.trigger, "ro")} (${i.pct}%)` : "",
  ].map(csvEsc).join(sep));

  const csv = "﻿" + head.join(sep) + "\n" + lines.join("\n");
  return new NextResponse(csv, {
    headers: {
      "Content-Type": "text/csv;charset=utf-8",
      "Content-Disposition": `attachment; filename="voltmira-facturi-md-${mdDayKey(Date.now())}.csv"`,
    },
  });
}
