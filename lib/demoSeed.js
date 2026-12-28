// lib/demoSeed.js — builds a complete, disposable demo tenant.
//
// WHY THIS EXISTS: /demo used to serve app/_landing/demo.html, a hand-written
// vanilla-JS clone of the dashboard. Every feature shipped to the real app had
// to be re-implemented there by hand, so it fell behind — no Team page, no
// install checklist, no BOM, no follow-up strip. A demo that lies about the
// product is worse than no demo.
//
// So the demo is no longer a copy. /demo creates a real company, seeds it with
// a realistic installer's book of business, and signs the visitor in. From that
// point they are running the actual app — same components, same engine, same
// SQL. It cannot drift, because there is nothing to keep in sync.
//
// Everything here runs through the SERVICE ROLE: we are creating a tenant from
// nothing, so there is no session to scope RLS by yet.
import { supabaseAdmin } from "./supabase.js";
import { DEMO_DOMAIN } from "./demo.js";
import { autoBom } from "./supplierCatalog.js";
import { SOLAR_SEASON } from "@voltmira/engine";
import { companyEngine } from "./engineSettings.js";
import { mdTariffFor } from "./quoteInput.js";
import { priceSources } from "./startingPriceServer.js";
import { startingPrice } from "./retailPrice.js";
import { sampleNote } from "./sampleNotes.js";
import { mdDayKey, atLocal, fmtTime } from "./tz.js";
import { feeFor, feeMonth, statementDue, FREE_JOBS } from "./jobFees.js";
import { planFor, dueOn, payRef, DEFAULT_SCHEDULE } from "./milestones.js";
import { newPayToken } from "./milestoneServer.js";
import { newServiceToken } from "./serviceServer.js";
import { NEW_QUOTE_DEFAULTS } from "./newQuote.js";
import { effectiveOfferCurrency } from "./offerCurrency.js";

// The one seeded project that carries a real bill of materials, so a fresh
// demo has something to show for the equipment datasheet / MPPT compliance
// matrix on the client proposal PDF (app/p/[code]/PrintSheet.jsx) without the
// visitor having to build a BOM by hand first. Every other seeded project
// stays BOM-less, exactly as before — this one exists so /demo?next=pdf-annex
// (see resolvePdfDemoDest below and app/demo/route.js) has a fixed, findable
// target regardless of which random tenant gets created.
const PDF_DEMO_PROJECT_TITLE = "Vila Popescu, Chișinău";

// When the seed data last changed. A visitor still signed into a demo made
// before this gets a fresh one (app/demo/route.js) instead of the old data,
// e.g. the pre-Moldova demo in euros, or fees at an earlier price. Bump it whenever the seed or the price changes.
export const DEMO_SEED_DATE = "2026-12-28T00:00:00Z";
// Its address, on a real house roof in Durlești (Chișinău), so Site Designer
// opens on something to draw.
const SHOWCASE = { address: "Str. Cartușa 45, Durlești, Chișinău", lat: 47.02194, lon: 28.75955 };
// Where every other seeded project is, so each client's offer shows the property from above. Casa Sîrbu is pinned
// on a neighbouring roof in Durlești (an exact place: the offer marks it); the rest carry an address only, which the
// offer looks up and shows as the area round it (lib/roofSiteServer.js), never pointing at a house.
// (each address was checked to resolve inside its own town; the geocoder otherwise picks the same street name
// in a village far away)
const SITES = {
  "Casa Sîrbu, Chișinău": { address: "Str. Gribov 9, Durlești, Chișinău", lat: 47.02216, lon: 28.759735 },
  "Casa Rusu, Chișinău": { address: "Str. Alba Iulia 75, Chișinău" },
  "Casa Grosu, Strășeni": { address: "Str. Mihai Eminescu 5, Strășeni" },
  "Vila Andrieș, Codru": { address: "Str. Costiujeni 14, Codru" },
  "Casa Munteanu, Ialoveni": { address: "Str. Mihai Eminescu 8, Ialoveni" },
  "Casa Bejan, Ungheni": { address: "Str. Mihai Eminescu 12, Ungheni" },
  "Pensiunea Butuceni, Orhei": { address: "Str. Vasile Lupu 41, Orhei" },
  "Casa Damian, Durlești": { address: "Str. Trandafirilor 8, Durlești" },
  "Hala Industrială, Bălți": { address: "Str. Ștefan cel Mare 71, Bălți" },
  "Pensiune Verde, Bălți": { address: "Str. Pușkin 10, Bălți" },
  "Depozit Agro, Cahul": { address: "Str. Republicii 12, Cahul" },
  "Vinăria Cricova, depozit": { address: "Str. Ștefan cel Mare 1, Cricova" },
  "Casa Rotaru, Chișinău": { address: "Str. Alba Iulia 120, Chișinău" },
  "Vila Lazăr, Soroca": { address: "Str. Independenței 30, Soroca" },
  "Fermă Solar, Orhei": { address: "Str. Vasile Lupu 15, Orhei" },
  "Casa Ciobanu, Hîncești": { address: "Str. Mihai Eminescu 8, Hîncești" },
  "Complex Comercial, Chișinău": { address: "bd. Dacia 45, Chișinău" },
};
const siteOfSeed = (title) => (title === PDF_DEMO_PROJECT_TITLE ? SHOWCASE : SITES[title] || {});

// Same alphabet as createProposal's shortCode — proposal codes appear in public
// /p/<code> URLs, so they avoid vowels (no accidental words) and lookalikes.
const ALPHABET = "23456789bcdfghjkmnpqrstvwxyz";
const shortCode = (n = 8) =>
  Array.from({ length: n }, () => ALPHABET[Math.floor(Math.random() * ALPHABET.length)]).join("");

const DAY = 86400000;
const ago = (d) => new Date(Date.now() - d * DAY).toISOString();
/** Date-only (YYYY-MM-DD) — install_progress stores a completion DATE per step. */
const agoDate = (d) => new Date(Date.now() - d * DAY).toISOString().slice(0, 10);

// The demo's grid connection files (lib/gridFlow.js, /grid): each quote's steps as [status, days ago, note], the
// operator, an exception's reason, and the client's language. The won dates in PIPELINE above set the average from
// a signed offer to the connection (Grosu 390 to 330 days ago, Andrieș 92 to 30).
const GRID_FILES = [
  { t: "Casa Grosu, Strășeni", op: "rednord", steps: [["submitted", 384], ["approved", 372], ["meter_installed", 338], ["connected", 330]] },
  { t: "Vila Andrieș, Codru", op: "premier", steps: [["submitted", 86], ["docs_requested", 79, "Planul cadastral actualizat"], ["submitted", 75], ["approved", 66], ["meter_installed", 36], ["connected", 30]] },
  { t: "Casa Munteanu, Ialoveni", op: "premier", steps: [["submitted", 14]] },
  { t: "Casa Bejan, Ungheni", op: "rednord", lang: "ru", steps: [["submitted", 32], ["approved", 20]] },
  { t: "Pensiunea Butuceni, Orhei", op: "premier", steps: [["submitted", 17], ["approved", 12]] },
  { t: "Casa Damian, Durlești", op: "premier", steps: [["submitted", 3]], override: { codes: ["doc:property"], reason: "Extrasul din registrul bunurilor imobile vine luni; clientul îl aduce direct la operator." } },
];
// The demo's fees: the first three won projects free, then one paid by card, one by transfer, one due with days left
// and one past its 14 days (shown as due: a sample job never locks).
// VoltMira's fee for signed jobs (lib/jobFees.js) on the demo's signed jobs, by when each was signed: the first two
// free, the rest at the fee's price a kW; a month already over has its statement (paid once its date to pay is past), this
// month's jobs wait for theirs; and one job the client gave up, owing nothing. The statements are marked as examples
// and numbered outside VoltMira's own series.
const JOB_FEES = [
  { t: "Casa Rusu, Chișinău", wonDays: 450 },
  { t: "Casa Grosu, Strășeni", wonDays: 390 },
  { t: "Vila Andrieș, Codru", wonDays: 92 },
  { t: "Casa Munteanu, Ialoveni", wonDays: 62 },
  { t: "Casa Bejan, Ungheni", wonDays: 38 },
  { t: "Pensiunea Butuceni, Orhei", wonDays: 22, manual: true },
  { t: "Casa Damian, Durlești", wonDays: 6 },
  { t: "Vila Lazăr, Soroca", wonDays: 12, gaveUp: true },
];
const DEMO_SELLER = { name: "VoltMira (exemplu demonstrativ)", idno: "EXEMPLU", address: "Chișinău", iban: "MD00 EXEMPLU", bank: "" };

async function seedJobFees(admin, companyId, byTitle, coName) {
  try {
    // only the server marks a sample project (add-job-fees.sql); before that column exists this does nothing
    await admin.from("projects").update({ is_sample: true }).eq("company_id", companyId);
    const now = Date.now();
    const thisMonth = feeMonth(new Date(now).toISOString());
    let free = 0;
    const rows = [...JOB_FEES].sort((a, b) => b.wonDays - a.wonDays).map((f) => {
      const proj = byTitle.get(f.t);
      if (!proj) return null;
      const kw = Number(proj.kw) || 0;
      const { minorMdl, tier } = feeFor(kw);
      const wonAt = ago(f.wonDays);
      const month = feeMonth(wonAt);
      const base = { company_id: companyId, project_id: proj.id, idno: null, kw, tier, amount_minor: minorMdl, currency: "MDL", trigger: f.manual ? "manual" : "signed", won_at: wonAt, grace_ends_at: statementDue(month) };
      if (f.gaveUp) return { ...base, status: "void" };
      if (free < FREE_JOBS) return { ...base, status: "free", free_slot: ++free, amount_minor: 0 };
      if (month === thisMonth || Date.parse(statementDue(month)) > now) return { ...base, status: "due" };
      return { ...base, status: "paid", payment_method: "transfer", paid_at: new Date(Date.parse(statementDue(month)) - 5 * DAY).toISOString() };
    }).filter(Boolean);
    if (!rows.length) return;
    const { data: fees, error } = await admin.from("job_fees").insert(rows).select("id, status, amount_minor, won_at, grace_ends_at, paid_at");
    if (error || !fees) return;
    // one statement per month already over
    const byMonth = new Map();
    for (const f of fees) {
      const m = feeMonth(f.won_at);
      if (m === thisMonth || !["due", "paid"].includes(f.status) || !(f.amount_minor > 0)) continue;
      byMonth.set(m, [...(byMonth.get(m) || []), f]);
    }
    for (const [m, list] of byMonth) {
      const net = list.reduce((s, f) => s + f.amount_minor, 0);
      const paid = list.every((f) => f.status === "paid");
      const number = `EXEMPLU-${m}-${String(companyId).slice(0, 6).toUpperCase()}`;
      const { data: inv } = await admin.from("job_fee_invoices").insert({
        number, company_id: companyId, fee_ids: list.map((f) => f.id), month: m,
        buyer: { name: coName || "", idno: "", address: "" }, seller: DEMO_SELLER, net_minor: net, vat_rate: 0, vat_minor: 0, total_minor: net,
        currency: "MDL", payment_ref: number.replace(/-/g, ""), issued_at: new Date(Date.parse(statementDue(m)) - 14 * DAY).toISOString(),
        due_at: statementDue(m), paid_at: paid ? list[0].paid_at : null,
      }).select("id").single();
      if (inv) await admin.from("job_fees").update({ invoice_id: inv.id }).in("id", list.map((f) => f.id));
    }
  } catch (e) {
    console.error("demo_fees:", e?.message);
  }
}

// The clients' payments in stages (/jobs?view=cash): every signed job on the default plan (50/40/10), each stage
// invoiced on the day its step was reached; the older ones paid (some this month), two left open so the tab shows
// them: the grid stage of Casa Bejan late with the client's proof sent, the first stage of Casa Damian due in a day.
// The stages whose step is not reached yet stay planned. One job that fails is skipped, never the rest.
const OPEN_STAGES = { "Casa Bejan, Ungheni": "grid", "Casa Damian, Durlești": "signed" };

// the client's proof of transfer on the late stage: a one-page PDF, plainly a demo example
function sampleProofPdf(invoiceNo, lei) {
  const text = `EXEMPLU DEMONSTRATIV - Ordin de plata ${invoiceNo}, ${lei}`.replace(/[()\\]/g, "");
  const stream = `BT /F1 13 Tf 50 780 Td (${text}) Tj ET`;
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let out = "%PDF-1.4\n";
  const at = [];
  objs.forEach((o, i) => { at.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + at.map((n) => `${String(n).padStart(10, "0")} 00000 n \n`).join("");
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, "latin1");
}

async function seedMilestones(admin, companyId, byTitle) {
  try {
    const { data: co } = await admin.from("companies").select("*").eq("id", companyId).maybeSingle();
    if (!co) return;
    const { projectInvoice } = await import("./invoiceServer.js");
    const today = mdDayKey(Date.now());
    for (const f of [...JOB_FEES].filter((x) => !x.gaveUp).sort((a, b) => b.wonDays - a.wonDays)) {
      const p = byTitle.get(f.t);
      if (!p) continue;
      // the job's price as its invoice prints it; a slow rate lookup does not hold the demo up
      const price = await Promise.race([projectInvoice(p, co), new Promise((r) => setTimeout(() => r(null), 8000))]).catch(() => null);
      if (!(price?.grossMinor > 0)) continue;
      const plan = planFor({ grossMinor: Math.round(price.grossMinor), currency: price.cur, schedule: DEFAULT_SCHEDULE });
      const rows = [];
      for (const r of plan) {
        const day = r.trigger === "signed" ? mdDayKey(Date.now() - f.wonDays * DAY) : (p.install_progress || {})[r.trigger];
        // every row carries the same fields: in one insert, a field some rows lack is written empty, not as its default
        const row = { ...r, company_id: companyId, project_id: p.id, pay_token: newPayToken(), invoice_no: null, issued_at: null, due_on: null, paid_minor: 0, paid_at: null, proof_at: null };
        if (day) {
          const { data: seq } = await admin.rpc("next_invoice_no_srv", { p_company: companyId });
          if (!seq) return;   // the SQL is not there yet
          const issuedAt = atLocal(day, "09:00").toISOString();
          row.status = "issued";
          row.invoice_no = `${String(co.invoice_prefix || "PF").slice(0, 6)}-${day.slice(0, 4)}-${String(seq).padStart(4, "0")}`;
          row.issued_at = issuedAt;
          row.due_on = dueOn(issuedAt, r.term_days);
          if (OPEN_STAGES[f.t] !== r.trigger && row.due_on < today) {
            row.status = "paid"; row.paid_minor = r.amount_minor;
            row.paid_at = mdDayKey(Date.parse(row.due_on + "T12:00:00Z") - 2 * DAY);
          }
          if (OPEN_STAGES[f.t] === r.trigger && row.due_on < today) row.proof_at = ago(1);
        }
        rows.push(row);
      }
      const { data: ins, error } = await admin.from("pay_milestones").insert(rows).select("id, status, amount_minor, currency, paid_at, invoice_no, proof_at");
      if (error) { console.error("demo_milestones:", f.t, error.message); continue; }
      for (const m of (ins || []).filter((x) => x.proof_at)) {
        const path = `${companyId}/${m.id}/demo-proof.pdf`;
        const up = await admin.storage.from("pay-proofs").upload(path, sampleProofPdf(m.invoice_no, `${Math.round(m.amount_minor / 100)} lei`), { contentType: "application/pdf", upsert: true });
        if (!up.error) await admin.from("pay_milestones").update({ proof_path: path }).eq("id", m.id);
      }
      const pays = (ins || []).filter((m) => m.status === "paid").map((m) => ({
        company_id: companyId, project_id: p.id, milestone_id: m.id, amount_minor: m.amount_minor, currency: m.currency,
        paid_at: m.paid_at, method: "bank", reference: payRef(m.invoice_no), idempotency_key: `demo-${m.id}`,
      }));
      if (pays.length) await admin.from("payments").insert(pays);
    }
  } catch (e) {
    console.error("demo_milestones:", e?.message);
  }
}

// Service (/service) on the demo's running systems: a client's request still waiting, one of yours with a visit to
// plan, one resolved months ago; the last yearly check of Casa Rusu done; its panels' output warranty set by hand.
// The phone numbers are plainly sample ones.
const SERVICE_REQUESTS = [
  { t: "Casa Grosu, Strășeni", source: "client", kind: "inverter_error", status: "new", daysAgo: 1, name: "Vasile Grosu", phone: "+373 60 000 001", text: "De două zile invertorul arată o lumină roșie și aplicația nu mai arată producție." },
  { t: "Vila Andrieș, Codru", source: "installer", kind: "other", status: "in_progress", daysAgo: 6, name: "Radu Andrieș", phone: "+373 60 000 002", text: "Clientul a sunat: vrea să mute contorul inteligent în garaj." },
  { t: "Casa Rusu, Chișinău", source: "client", kind: "no_production", status: "resolved", daysAgo: 120, name: "Andrei Rusu", phone: "+373 60 000 003", text: "Producția a scăzut mult luna aceasta.", resolution: "Panouri curățate după furtuna de praf; producția a revenit." },
];

async function seedService(admin, companyId, byTitle) {
  try {
    const live = ["Casa Rusu, Chișinău", "Casa Grosu, Strășeni", "Vila Andrieș, Codru"].map((t) => byTitle.get(t)).filter(Boolean);
    for (const p of live) {
      const { error } = await admin.from("projects").update({ service_token: newServiceToken() }).eq("id", p.id);
      if (error) return;   // add-service.sql is not there yet
    }
    for (const r of SERVICE_REQUESTS) {
      const p = byTitle.get(r.t);
      if (!p) continue;
      const created = ago(r.daysAgo);
      const { data: ins } = await admin.from("service_requests").insert({
        company_id: companyId, project_id: p.id, source: r.source, kind: r.kind, description: r.text, contact_name: r.name, contact_phone: r.phone,
        status: r.status, first_reply_at: r.status === "new" ? null : ago(Math.max(0, r.daysAgo - 1)), resolved_at: r.status === "resolved" ? ago(r.daysAgo - 3) : null,
        resolution: r.resolution || "", created_at: created, updated_at: created,
      }).select("id").single();
      if (ins) await admin.from("service_request_events").insert({ request_id: ins.id, company_id: companyId, actor: r.source === "client" ? r.name : "Vadim", from_status: null, to_status: "new", created_at: created });
    }
    const rusu = byTitle.get("Casa Rusu, Chișinău");
    if (rusu) {
      await admin.from("maintenance_checks").insert({ company_id: companyId, project_id: rusu.id, due_on: agoDate(30), done_on: agoDate(20), note: "Panouri curățate, prinderi verificate." });
      await admin.from("warranties").insert({ company_id: companyId, project_id: rusu.id, item: "performance", product: "Phono Solar", years: 25, note: "" });
    }
  } catch (e) {
    console.error("demo_service:", e?.message);
  }
}

// The crews' week (/jobs): two crews and visits around today, on the Chișinău clock; a survey for a quote still out.
const CREWS = [
  { name: "Echipa A", members: "Vadim, Sergiu", color: "#1e6b4e" },
  { name: "Echipa B", members: "Ion, Petru, Radu", color: "#3d6b8e" },
];
const VISITS = [
  { t: "Pensiunea Butuceni, Orhei", crew: 0, kind: "install", inDays: 0, from: "08:00", to: "17:00", note: "Acoperiș din țiglă, schela de la client" },
  { t: "Pensiunea Butuceni, Orhei", crew: 0, kind: "install", inDays: 1, from: "08:00", to: "15:00", note: "" },
  { t: "Casa Damian, Durlești", crew: 1, kind: "install", inDays: 2, from: "09:00", to: "16:00", note: "Invertor în garaj" },
  { t: "Vila Popescu, Chișinău", crew: 1, kind: "survey", inDays: 1, from: "10:00", to: "11:30", note: "" },
  { t: "Casa Bejan, Ungheni", crew: 0, kind: "service", inDays: 3, from: "13:00", to: "15:00", note: "Verificare după racordare" },
];
// what the crew already recorded: serial numbers are sample values, plainly made up for the demo
const SITE_RECORDS = {
  "Pensiunea Butuceni, Orhei": { items: ["arrive", "mount"], serials: { panel: ["DEMO-PNL-0001", "DEMO-PNL-0002", "DEMO-PNL-0003"], inverter: ["DEMO-INV-0001"] } },
  "Casa Bejan, Ungheni": { items: ["arrive", "mount", "dc", "ac", "earthing", "test", "labels", "cleanup"], serials: { inverter: ["DEMO-INV-0002"], battery: ["DEMO-BAT-0001"] } },
};

async function seedJobsBoard(admin, companyId, byTitle) {
  try {
    const { data: crews, error } = await admin.from("crews").insert(CREWS.map((c) => ({ ...c, company_id: companyId }))).select("id");
    if (error || !crews?.length) return;   // the tables are not there yet
    const rows = VISITS.map((v) => {
      const proj = byTitle.get(v.t);
      if (!proj) return null;
      const day = mdDayKey(Date.now() + v.inDays * DAY);
      return {
        company_id: companyId, project_id: proj.id, crew_id: crews[v.crew]?.id || null, kind: v.kind, note: v.note,
        starts_at: atLocal(day, v.from).toISOString(), ends_at: atLocal(day, v.to).toISOString(), notify_client: false,
      };
    }).filter(Boolean);
    if (rows.length) await admin.from("crew_visits").insert(rows);
    for (const [t, r] of Object.entries(SITE_RECORDS)) {
      const proj = byTitle.get(t);
      if (!proj) continue;
      const checklist = Object.fromEntries(r.items.map((k, i) => [k, { at: ago(Math.max(0, 3 - i * 0.3)), by: "Vadim" }]));
      const serials = { panel: [], inverter: [], battery: [], meter: [], ...r.serials };
      await admin.from("job_site").insert({ project_id: proj.id, company_id: companyId, record: { checklist, serials, signature: null }, version: 1, updated_by: "Vadim" });
    }
  } catch (e) {
    console.error("demo_jobs:", e?.message);
  }
}

const STAGE_OF = { submitted: "applied", approved: "approval", meter_installed: "meter", connected: "meter" };

async function seedGridFiles(admin, companyId, byTitle) {
  try {
    for (const g of GRID_FILES) {
      const proj = byTitle.get(g.t);
      if (!proj) continue;
      const [first] = g.steps, last = g.steps[g.steps.length - 1];
      const d = new Date(Date.now() - first[1] * DAY).toISOString().slice(2, 10).replace(/-/g, "");
      const reference = `VM-${g.op === "rednord" ? "R" : "P"}-${d}-${Math.floor(Math.random() * 0xffff).toString(16).toUpperCase().padStart(4, "0")}`;
      const row = { company_id: companyId, project_id: proj.id, operator: g.op, channel: "mock", reference, status: last[0], checklist: [], note: "", created_at: ago(first[1]), updated_at: ago(last[1]) };
      let ins = await admin.from("grid_submissions").insert({ ...row, rules_version: 1, overrides: g.override ? [{ ...g.override, by: "", at: ago(first[1]) }] : [] }).select("id").single();
      if (ins.error && /overrides|rules_version|meter_installed|check constraint/i.test(ins.error.message || "")) {
        // before add-grid-connection.sql: no exception and no meter step to store, so this file is left out
        if (g.override || g.steps.some((s) => s[0] === "meter_installed")) continue;
        ins = await admin.from("grid_submissions").insert(row).select("id").single();
      }
      if (ins.error) return;   // the grid tables are not there: the demo goes on without them
      const events = g.steps.map(([to, days, note], i) => ({
        submission_id: ins.data.id, company_id: companyId, from_status: i ? g.steps[i - 1][0] : "", to_status: to,
        source: i ? "installer" : "adapter", event_id: `demo-${i}`, note: i ? note || "" : "mock", created_at: ago(days),
      }));
      if (g.override) events.push({ submission_id: ins.data.id, company_id: companyId, from_status: "submitted", to_status: "submitted", source: "installer", event_id: "demo-override", note: `override: ${g.override.reason}`, created_at: ago(first[1]) });
      await admin.from("grid_submission_events").insert(events);
      // the grid file's stages on the quote follow the steps, on the day each happened
      const stages = {};
      for (const [to, days] of g.steps) if (STAGE_OF[to] && !stages[STAGE_OF[to]]) stages[STAGE_OF[to]] = agoDate(days);
      // a system on the grid has its panels up and its prosumer contract signed: the file reads complete, as the checklist does
      const live = g.steps.find(([to]) => to === "connected");
      if (live) { stages.installed = proj.install_progress?.install || stages.meter; stages.contract = agoDate(live[1]); }
      await admin.from("projects").update({ install_progress: { ...(proj.install_progress || {}), gridFile: { operator: g.op, stages } } }).eq("id", proj.id);
      if (g.lang) await admin.from("projects").update({ client_lang: g.lang }).eq("id", proj.id);   // add-grid-connection.sql
    }
  } catch (e) {
    console.error("demo_grid:", e?.message);
  }
}

// Mirrors INSTALL_STEPS in lib/dashboardMoves.js. Order matters: a project "in
// installation" is one with ≥1 and <6 steps done, so the prefix length below
// decides which deals show as jobs under way.
const INSTALL_STEPS = ["deposit", "permit", "order", "install", "grid", "commission"];
/** First `n` steps completed, back-dated so the timeline reads plausibly. */
function installProgress(n, startedAgo) {
  const out = {};
  for (let i = 0; i < n; i++) out[INSTALL_STEPS[i]] = agoDate(Math.max(0, startedAgo - i * 6));
  return out;
}

// ---------------------------------------------------------------- the team
// role is the PERMISSION (owner|member — the DB check constraint allows only
// those two). title is the SPECIALISATION the Team page colours and labels by.
// Four people fills the 5-seat "team" plan without maxing it, so the seat meter
// shows 4/5 rather than a full bar.
const TEAM = [
  { key: "owner", name: "Andrei Mocanu",   title: "",         role: "owner",  phone: "+373 69 210 884" },
  { key: "sales", name: "Elena Vasilache", title: "sales",    role: "member", phone: "+373 79 918 402" },
  { key: "eng",   name: "Radu Cebanu",     title: "engineer", role: "member", phone: "+373 68 445 130" },
  { key: "mgr",   name: "Cristina Lupu",   title: "manager",  role: "member", phone: "+373 60 662 977" },
];

// ------------------------------------------------------------- the pipeline
// Dates are all relative to "now", which is what makes the seeded workspace
// look alive whenever it is opened. Each field is chosen to light up a specific
// piece of the dashboard — see the comment on each group.
//
//   sent  = days ago the proposal was created  -> drives the 6-month trend bars
//   won   = days ago the client accepted       -> drives wins + avg time-to-close
//   opens / lastOpen                           -> drives the conversion funnel
//   install                                    -> drives the "in installation" card
//
// Follow-up rule (lib/proposalStats.js needsFollowUp): sent >7d ago AND not
// opened in the last 7d. Rows 3, 10 and 14 below are built to trip it, so the
// "Needs follow-up" strip is never empty on a fresh demo.
const PIPELINE = [
  // --- won and producing (6/6, commissioned; readings below feed monitoring) ---
  { t: "Casa Rusu, Chișinău",            c: "Andrei Rusu",      kw: 8,  cons: 6000,  batt: true,  o: 0, status: "won",   sent: 460, won: 450, opens: 6, lastOpen: 449, install: 6, startedAgo: 445, live: { months: 12, health: 1.0 } },
  { t: "Casa Grosu, Strășeni",           c: "Vasile Grosu",     kw: 7,  cons: 5400,  batt: true,  o: 0, status: "won",   sent: 400, won: 390, opens: 4, lastOpen: 389, install: 6, startedAgo: 385, live: { months: 10, health: 1.0, dropLast: 2 } },
  { t: "Vila Andrieș, Codru",            c: "Radu Andrieș",     kw: 9,  cons: 7200,  batt: false, o: 1, status: "won",   sent: 100, won: 92,  opens: 5, lastOpen: 91,  install: 6, startedAgo: 88,  live: { months: 1, health: 1.02 } },

  // --- won, mid-install (1..5 of 6 -> the install card); Ialoveni waits on Premier Energy, Orhei is on the roof
  //     today and tomorrow (VISITS), and Durlești has its first invoice still to pay (OPEN_STAGES) ---
  { t: "Casa Munteanu, Ialoveni",        c: "Vlad Munteanu",    kw: 5,  cons: 4000,  batt: false, o: 1, status: "won",   sent: 70,  won: 62,  opens: 3, lastOpen: 61,  install: 3, startedAgo: 55, grid: { operator: "premier", applied: 14 } },
  { t: "Casa Bejan, Ungheni",            c: "Sergiu Bejan",     kw: 6,  cons: 4600,  batt: true,  o: 2, status: "won",   sent: 45,  won: 38,  opens: 4, lastOpen: 37,  install: 5, startedAgo: 34 },
  { t: "Pensiunea Butuceni, Orhei",      c: "Ana Cojocaru",     kw: 15, cons: 12000, batt: true,  o: 0, status: "won",   sent: 30,  won: 22,  opens: 7, lastOpen: 21,  install: 3, startedAgo: 18 },
  { t: "Casa Damian, Durlești",          c: "Alina Damian",     os: 1, kw: 6, cons: 4800, batt: false, status: "won", sent: 14, won: 6, opens: 3, lastOpen: 5, install: 0, startedAgo: 4 },

  // --- sent, healthy engagement (the showcase proposal is the first) ---
  { t: "Vila Popescu, Chișinău",         c: "Ion Popescu",      kw: 6,  cons: 4800,  batt: true,  o: 1, status: "sent",  sent: 12,  opens: 4, lastOpen: 1 },
  { t: "Casa Sîrbu, Chișinău",           c: "Dumitru Sîrbu",    kw: 6,  cons: 4500,  batt: false, o: 3, status: "sent",  sent: 5,   opens: 3, lastOpen: 1 },
  { t: "Hala Industrială, Bălți",        c: "SC Metalux SRL",   kw: 30, cons: 26000, batt: false, o: 2, status: "sent",  sent: 9,   opens: 2, lastOpen: 2 },

  // --- sent but going cold (these three trip the follow-up strip) ---
  { t: "Pensiune Verde, Bălți",          c: "Maria Ciobanu",    kw: 12, cons: 9000,  batt: true,  o: 1, status: "sent",  sent: 26,  opens: 1, lastOpen: 20 },
  { t: "Depozit Agro, Cahul",            c: "Agroterra SRL",    kw: 25, cons: 21000, batt: false, o: 3, status: "sent",  sent: 35,  opens: 0, lastOpen: null },
  { t: "Vinăria Cricova, depozit",       c: "Vinuri de Cricova SRL", kw: 40, cons: 38000, batt: false, o: 2, status: "sent", sent: 18, opens: 1, lastOpen: 15 },

  // --- lost (so the win-rate KPI is a real number, not 100%) ---
  { t: "Casa Rotaru, Chișinău",          c: "Elena Rotaru",     kw: 7,  cons: 5500,  batt: false, o: 3, status: "lost",  sent: 88,  opens: 2, lastOpen: 80 },
  { t: "Vila Lazăr, Soroca",             c: "Cristian Lazăr",   kw: 10, cons: 8200,  batt: false, o: 1, status: "lost",  sent: 55,  opens: 1, lastOpen: 50 },

  // --- drafts (no proposal yet) ---
  { t: "Fermă Solar, Orhei",             c: "Petru Lungu",      kw: 20, cons: 15000, batt: false, o: 0, status: "draft", age: 3 },
  { t: "Casa Ciobanu, Hîncești",         c: "Mihai Ciobanu",    kw: 5,  cons: 3900,  batt: false, o: 2, status: "draft", age: 6 },
  { t: "Complex Comercial, Chișinău",    c: "Nord Group SRL",   kw: 50, cons: 44000, batt: false, o: 0, status: "draft", age: 1 },
];

// Catalog: the SAME real, manufacturer-verified SKUs as lib/supplierCatalog.js
// (brand/model matched exactly, on purpose — so findWarrantyInfo() recognizes
// these when the installer re-adds one to a new quote, and the demo catalog
// page has real product photos instead of the generic kind-icon placeholder).
// Previously a separate, fictional model list (JAM54S30-410/MR, SUN2000-6KTL-L1,
// etc.) that matched nothing real: no photo, no warranty lookup, and numbers
// nobody could check. Stock/tracking variety (one out-of-stock panel, one
// untracked inverter, untracked mounts) is preserved from the original list.
const PRODUCTS = [
  { kind: "panel",    brand: "JA Solar",       model: "JAM54D40 440W",              spec: "440 W",  unit_price: 76,   stock: 240, track_stock: true,  image_url: "https://www.jasolar.eu/fileadmin/_processed_/3/9/csm_JAM_54_D40_MB_frontal_vorne_1_368324eb73.webp" },
  { kind: "panel",    brand: "LONGi",          model: "Hi-MO 6 Explorer LR5-54HTH", spec: "435 W",  unit_price: 78,   stock: 160, track_stock: true,  image_url: "https://static.longi.com/Explorer_06_2c0e9cf07e.png" },
  { kind: "panel",    brand: "Canadian Solar", model: "HiHero CS6.5 445W",          spec: "445 W",  unit_price: 82,   stock: 0,   track_stock: true,  image_url: "https://www.canadiansolar.com/na/wp-content/uploads/sites/3/2026/02/LC%E5%AE%98%E7%BD%91%E7%9B%AE%E5%BD%95%E9%A1%B5Previous-600-x-700.png" },
  { kind: "inverter", brand: "Huawei",         model: "SUN2000-10KTL-M1",           spec: "10 kW",  unit_price: 980,  stock: 7,   track_stock: true,  image_url: "https://solar.huawei.com/admin/asset/v1/pro/view/bcf9419a00e44d1ea412454838446a1e.png" },
  { kind: "inverter", brand: "Deye",           model: "SUN-6K-SG04LP3",             spec: "6 kW hybrid", unit_price: 820, stock: 12, track_stock: true, image_url: "https://www.deyeinverter.com/deyeinverter/2026/08/05/sg061.jpg" },
  { kind: "inverter", brand: "Solis",          model: "S6-GR1P(3-10)K",             spec: "5 kW",   unit_price: 520,  stock: 3,   track_stock: false, image_url: "https://cmsdata.solisinverters.com/uploads/image/20230424/8lJjqfwOaAroVGzMFmM6B9Ay1ee4YCFcJPL0ABUP.png" },
  { kind: "battery",  brand: "Pylontech",      model: "US5000 × 2",                 spec: "9.6 kWh",unit_price: 2380, stock: 6,   track_stock: true,  image_url: "https://www.nkon.nl/media/catalog/product/cache/634f00c0cac7a25d9ea011187773489b/u/s/us5000c_1.png" },
  { kind: "battery",  brand: "Huawei",         model: "LUNA2000-5-E0",              spec: "5.0 kWh",unit_price: 1340, stock: 9,   track_stock: true,  image_url: "https://solar.huawei.com/admin/asset/v1/pro/view/f5e0c1c5666748f89154729f71fd9f6a.png" },
  { kind: "mounting", brand: "K2 Systems",     model: "SingleRail 48 / Speed Rail", spec: "roof, tile hooks", unit_price: 60, stock: 0, track_stock: false, image_url: "https://k2-systems.com/wp-content/uploads/2022/03/SingleRail-title.jpg" },
  { kind: "mounting", brand: "Schletter",      model: "Rapid16",                    spec: "roof, trapezoidal sheet", unit_price: 55, stock: 0, track_stock: false, image_url: "https://strapi.schletter-group.com/uploads/webloop_thumbnail_pitchedroof_d123154512.jpg" },
  // No real manufacturer SKU for a generic accessory — image_url stays "",
  // never a stock photo pretending to be a real product. Must still be
  // PRESENT (not omitted) though: PostgREST unions the key set across a
  // batch insert, so once any row in the batch sets image_url, a row that
  // omits the key entirely gets an explicit NULL instead of the column
  // default — and image_url is NOT NULL, which fails the whole batch.
  { kind: "other",    brand: "Generic",        model: "AC/DC protection kit",       spec: "per system", unit_price: 145, stock: 0, track_stock: false, image_url: "" },
];

// Phase 1 (lib/leadScore.js): when they want it, interest in instalments, the district, and what the estimate showed.
const LEAD_ESTIMATES = {
  "Grigore Cebotari": { timeline: "now", wants_financing: true, district: "chisinau", monthly_bill: 1400, estimate: { kw: 6, costLocal: 118000, currency: "MDL", paybackYears: 6.8, lat: 47.033, lon: 28.799 } },
  "Natalia Cazacu": { timeline: "soon", wants_financing: false, district: "chisinau", monthly_bill: 900, estimate: { kw: 5, costLocal: 99500, currency: "MDL", paybackYears: 7.4, lat: 46.9872, lon: 28.805 } },
  "Victor Ganea": { timeline: "later", wants_financing: false, monthly_bill: 350 },
};

const LEADS = [
  { name: "Grigore Cebotari", source: "manual", phone: "+373 69 122 145", email: "",                         channel: "viber",     status: "new",       hot: true,  note: "battery", days: 1 },
  { name: "Natalia Cazacu", source: "widget",   phone: "",                email: "natalia.cazacu@example.com", channel: "website",   status: "new",       hot: true,  note: "form", days: 2 },
  { name: "Sergiu Vasilache", source: "manual", phone: "+373 60 190 322", email: "",                         channel: "referral",  status: "contacted", hot: false, note: "neighbour", days: 4,
    address: "Str. Ștefan cel Mare 71, Bălți", visit: { inDays: 1, at: "10:00" } },
  { name: "Dumitru Sîrbu", source: "manual",    phone: "+373 67 841 208", email: "",                         channel: "coldcall",  status: "converted", hot: false, note: "spring", days: 6,
    project: "Casa Sîrbu, Chișinău" },
  { name: "Ion Bivol", source: "widget",        phone: "+373 68 512 003", email: "ion.bivol@example.com",        channel: "telegram",  status: "contacted", hot: false, note: "bill", days: 9,
    address: "Str. Costiujeni 14, Codru", visit: { inHours: 3 } },
  { name: "Victor Ganea", source: "manual",     phone: "+373 68 877 214", email: "",                         channel: "facebook",  status: "new",       hot: false, note: "post", days: 12 },
  { name: "Mihai Roșca", source: "proposal",    phone: "+373 79 908 441", email: "mihai.rosca@example.com",    channel: "instagram", status: "contacted", hot: false, note: "ev", days: 16,
    address: "Str. Mihai Eminescu 8, Ialoveni", visit: { inDays: -2, at: "11:00" } },
];

// Whoever has an offer was a contact first: "Ofertă nouă" keeps both. Phone and channel by the offer's title (Casa Sîrbu is
// above); the numbers are plainly sample ones. Two firms have none, so the demo also shows an offer nobody can call about.
const CLIENTS = {
  "Casa Rusu, Chișinău": ["+373 60 000 003", "referral"], "Casa Grosu, Strășeni": ["+373 60 000 001", "facebook"], "Vila Andrieș, Codru": ["+373 60 000 002", "referral"],
  "Casa Munteanu, Ialoveni": ["+373 60 000 006", "website"], "Casa Bejan, Ungheni": ["+373 60 000 005", "referral"], "Pensiunea Butuceni, Orhei": ["+373 60 000 012", "google"],
  "Casa Damian, Durlești": ["+373 60 000 013", "website"], "Vila Popescu, Chișinău": ["+373 60 000 004", "website"], "Hala Industrială, Bălți": ["+373 60 000 014", "referral"],
  "Pensiune Verde, Bălți": ["+373 60 000 009", "facebook"], "Vinăria Cricova, depozit": ["+373 60 000 008", "referral"], "Casa Rotaru, Chișinău": ["+373 60 000 017", "coldcall"],
  "Vila Lazăr, Soroca": ["+373 60 000 016", "website"], "Fermă Solar, Orhei": ["+373 60 000 011", "referral"], "Casa Ciobanu, Hîncești": ["+373 60 000 010", "viber"],
};

/**
 * Create a fully seeded demo tenant and return the owner's identity.
 * The caller (app/demo/route.js) signs the visitor in via a service-role
 * magic link (id + email) — not the password, which exists only so the
 * owner's real auth user has one, matching every other real account.
 *
 * @param {"en"|"ro"|"ru"|"uk"} lang  UI language for the workspace.
 * @returns {Promise<{id:string,email:string,password:string}>}
 */
export async function createDemoWorkspace(lang = "ro") {
  const admin = supabaseAdmin();
  const tag = shortCode(10);

  // ---- 1. the tenant -------------------------------------------------
  // plan "team" gives a 5-seat cap, so the Team page's seat meter reads 4/5
  // (a full bar would hide the invite flow we want to demo).
  const companyRow = {
    name: "SolarTech Chișinău",
    short_name: "SolarTech",
    default_market: "MD",
    currency: "MDL",
    lang,
    plan: "team",
    // Settings page has something real to show instead of empty inputs.
    legal_name: "SOLARTECH INSTAL SRL",
    reg_no: "1019600045678",
    vat_no: "0610123",
    legal_address: "bd. Ștefan cel Mare și Sfânt 162, Chișinău MD-2004, Republica Moldova",
    iban: "MD24AG000225100013104168",
    invoice_prefix: "STC",
    invoice_seq: 47,
    vat_rate: 20,
    referral_code: "solartech-" + tag.slice(0, 5),
  };
  let ins = await admin.from("companies").insert(companyRow).select("*").single();
  if (ins.error && /companies_lang_check/.test(ins.error.message || "")) {
    // a database without add-ukrainian.sql yet: the demo, in Romanian
    ins = await admin.from("companies").insert({ ...companyRow, lang: "ro" }).select("*").single();
  }
  if (ins.error) throw new Error("demo_company: " + ins.error.message);
  const co = ins.data;
  // the estimate page's own address and colour (add-quote-fast.sql); a database without them keeps the demo as before
  await admin.from("companies").update({ public_slug: "demo-" + tag.slice(0, 8), brand_color: "#1e6b4e" }).eq("id", co.id);
  // the workmanship warranty printed in every offer (add-install-warranty.sql); a database without it skips it
  await admin.from("companies").update({ install_warranty_years: 5 }).eq("id", co.id);

  // ---- 2. the people -------------------------------------------------
  // Team members must be real auth users: profiles.id is a FK to auth.users,
  // and the Team page reads last_sign_in_at off the auth record to tell
  // "joined" from "invited". Passwords are random and never surfaced except
  // for the owner, who is the one we sign in.
  const password = shortCode(24);
  const people = await Promise.all(TEAM.map(async (m, i) => {
    const email = `demo-${tag}-${m.key}@${DEMO_DOMAIN}`;
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password: i === 0 ? password : shortCode(24),
      email_confirm: true,
      user_metadata: { demo: true, name: m.name },
    });
    if (error) throw new Error("demo_user(" + m.key + "): " + error.message);
    return { ...m, id: data.user.id, email };
  }));

  const profileRows = people.map((p) => ({
    id: p.id, company_id: co.id, name: p.name, role: p.role,
    email: p.email, title: p.title, phone: p.phone,
    created_at: ago(180),
  }));
  const pErr = (await admin.from("profiles").insert(profileRows)).error;
  if (pErr) throw new Error("demo_profiles: " + pErr.message);

  // ---- 3. catalog ----------------------------------------------------
  await admin.from("products").insert(
    PRODUCTS.map((p) => ({ ...p, company_id: co.id, active: true, created_at: ago(120) }))
  );

  // ---- 4. pipeline ---------------------------------------------------
  const withoutBattery = { en: "Without a battery", ro: "Fără baterie", ru: "Без аккумулятора", uk: "Без акумулятора" }[lang] || "Fără baterie";
  // the tariff in force where each house is, as a new quote takes it (lib/retailPrice.js)
  const tariff = await priceSources();
  const projectRows = PIPELINE.map((p) => {
    // `o` indexes TEAM; a couple of rows use `os` for readability. Fall back to
    // the owner so a typo can never produce an unassigned project (which would
    // silently drop it out of the Team leaderboard).
    const ownerIdx = typeof p.o === "number" ? p.o : (typeof p.os === "number" ? p.os : 0);
    // an offer goes out the day after its client got in touch
    const createdAgo = p.sent != null ? p.sent + 1 : (p.age ?? 5);
    const updatedAgo = p.won != null ? p.won : (p.sent != null ? Math.min(p.sent, p.lastOpen ?? p.sent) : createdAgo);
    return {
      company_id: co.id,
      owner_id: people[ownerIdx].id,
      ...NEW_QUOTE_DEFAULTS,
      title: p.t,
      client_name: p.c,
      // A resolved pin (SHOWCASE, a real Durlești roof) on PDF_DEMO_PROJECT_TITLE
      // — so /demo?next=site-designer-demo can open Site Designer with its
      // "draw the roof" button already enabled, instead of asking the visitor
      // to type an address first. Every seeded project has an address (SITES), so every offer
      // shows its property from above; only Casa Sîrbu and the showcase are pinned.
      address: siteOfSeed(p.t).address || "",
      lat: siteOfSeed(p.t).lat ?? null,
      lon: siteOfSeed(p.t).lon ?? null,
      market: "MD",
      status: p.status,
      kw: p.kw,
      cons: p.cons,
      price: startingPrice("MD", { address: siteOfSeed(p.t).address, title: p.t, ...tariff }),
      // Chișinău's PVGIS yield, as a real quote stores once its address is set;
      // it is also the promise monitoring measures the readings against.
      yield_per_kwp: 1222,
      batt: !!p.batt,
      batt_kwh: p.batt ? 10 : 10,
      // Real supplier-catalog gear on every demo quote, so each offer shows the makers, the photos and the
      // verified warranties the way a real one does (lib/offerTerms.js)
      bom: autoBom(p.kw, p.batt ? 10 : 0),
      // the showcase lets the client compare it without the battery
      options: p.t === PDF_DEMO_PROJECT_TITLE ? [{ label: withoutBattery, kw: p.kw, battKwh: 0 }] : [],
      sample: true,
      install_progress: {
        ...(p.install ? installProgress(p.install, p.startedAgo ?? 10) : {}),
        // a connection request waiting on the operator: the dashboard's call reminder
        ...(p.grid ? { gridFile: { operator: p.grid.operator, stages: { applied: agoDate(p.grid.applied) } } } : {}),
      },
      commissioned_at: p.live ? agoDate(Math.max(0, (p.startedAgo ?? 10) - 30)) : null,
      created_at: ago(createdAgo),
      updated_at: ago(updatedAgo),
    };
  });
  const projIns = await admin.from("projects").insert(projectRows).select("*");
  if (projIns.error) throw new Error("demo_projects: " + projIns.error.message);
  const projects = projIns.data || [];

  // ---- 5. proposals (the tracking layer) ------------------------------
  // These drive the trend chart, the funnel, avg time-to-close and the
  // follow-up strip — every one of those reads `proposals`, not `projects`.
  const byTitle = new Map(projects.map((r) => [r.title, r]));
  // Today's official rate (BNM for lei), frozen with each proposal as a real
  // one is, so the client reads the same lei figure on every visit.
  // Every other setting is frozen with it too, as buildProposalSnapshot freezes them.
  const { tariffRules, ...engine } = await companyEngine(co);
  const proposalRows = [];
  for (const p of PIPELINE) {
    if (p.sent == null) continue;             // drafts have no share link yet
    const proj = byTitle.get(p.t);
    if (!proj) continue;
    proposalRows.push({
      code: shortCode(),
      project_id: proj.id,
      company_id: co.id,
      // Frozen snapshot, the shape lib/proposalSnapshot.js writes on send: a field left out here would read, in the editor, as
      // something changed since the offer went out (lib/proposalVersions.js versionChanges).
      snapshot: {
        title: proj.title, client: proj.client_name, address: proj.address || "",
        kw: Number(proj.kw), price: Number(proj.price), cons: Number(proj.cons),
        batt: proj.batt, battKwh: 10,
        options: Array.isArray(proj.options) ? proj.options : [],
        // Mirror the project's own BOM rather than hardcoding empty — a
        // frozen proposal that silently disagreed with its project's
        // equipment would be exactly the kind of drift this demo exists to
        // avoid. Every demo quote carries real catalog equipment.
        bom: Array.isArray(proj.bom) ? proj.bom : [], costOverride: 0,
        market: proj.market, useMonthly: false, consMonthly: null, tariffMode: proj.tariff_mode || "flat",
        yieldOverride: proj.yield_per_kwp ? Number(proj.yield_per_kwp) : undefined,
        offerCurrency: effectiveOfferCurrency(proj.offer_currency, co.currency, proj.market), vatRatePct: Math.max(0, Number(co.vat_rate) || 0),
        afmSubsidy: false, loanMonthly: Number(proj.loan_monthly) || 0,
        engine,
        ...(proj.market === "MD" ? { tariff: mdTariffFor(proj, tariffRules, mdDayKey(Date.now()), engine.fx?.MDL) || undefined } : {}),
      },
      opens: p.opens ?? 0,
      seconds: (p.opens ?? 0) * 47,
      batt_toggles: p.batt ? 2 : 0,
      last_open: p.lastOpen != null ? ago(p.lastOpen) : null,
      accepted_at: p.won != null ? ago(p.won) : null,
      signer_name: p.won != null ? p.c : null,
      created_at: ago(p.sent),
    });
  }
  const propErr = (await admin.from("proposals").insert(proposalRows)).error;
  if (propErr) throw new Error("demo_proposals: " + propErr.message);

  // ---- 5b. monitoring: monthly production for the systems already producing.
  // Chișinău's ~1,222 kWh/kWp a year spread over the engine's monthly curve,
  // a little noise, and one system (Casa Grosu) sagging in its last two months
  // so the dashboard's health check has something real to catch.
  const seasonSum = SOLAR_SEASON.reduce((a, b) => a + b, 0);
  const now = new Date();
  const readingRows = [];
  for (const p of PIPELINE.filter((x) => x.live)) {
    const proj = byTitle.get(p.t);
    if (!proj) continue;
    for (let k = p.live.months; k >= 1; k--) {
      const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - k, 1));
      const m = d.getUTCMonth();
      const expected = (p.kw * 1222 * SOLAR_SEASON[m]) / seasonSum;
      const sag = p.live.dropLast && k <= p.live.dropLast ? 0.74 : 1;
      const noise = 0.97 + ((m * 7 + p.kw) % 6) / 100;
      readingRows.push({ company_id: co.id, project_id: proj.id, month: d.toISOString().slice(0, 10), kwh: Math.round(expected * p.live.health * sag * noise), source: "manual" });
    }
  }
  if (readingRows.length) {
    const rErr = (await admin.from("production_readings").insert(readingRows)).error;
    if (rErr) console.error("demo_readings:", rErr.message); // monitoring stays empty, the rest of the demo works
  }

  // ---- 5c. grid connection files (Phase 2): two connected in the last 12 months for the average, one overdue
  // with Premier Energy, one approved, one with the meter fitted, one sent with an exception. Test mode ("mock"):
  // nothing in a demo reaches an operator. Best effort: a database without the tables keeps the rest.
  await seedGridFiles(admin, co.id, byTitle);

  // ---- 5d. the fee per won project (lib/jobFees.js): the demo's projects are samples, never charged or locked, but
  // the won ones carry a fee in each state so the fee card and Settings show them. Best effort.
  await seedJobFees(admin, co.id, byTitle, co.name);

  // ---- 5e. Phase 3: two crews, this week's visits, and what the crews recorded on two jobs. Best effort.
  await seedJobsBoard(admin, co.id, byTitle);

  // ---- 5f. Phase 4: the clients' payments in stages on the signed jobs (Încasări). Best effort.
  await seedMilestones(admin, co.id, byTitle);

  // ---- 5g. Phase 5: Service on the systems running: requests, a yearly check done, a warranty set by hand.
  await seedService(admin, co.id, byTitle);

  // ---- 6. leads ------------------------------------------------------
  // Three carry a site visit, so the dashboard shows one today, one tomorrow
  // and one that already happened (the quote is next). Times are on a
  // Chișinău clock; "in 3 hours" is rounded to the hour, and a demo opened in the
  // evening or at night has it on the next morning instead.
  const visitAt = (v) => {
    if (!v) return null;
    if (v.inHours) {
      const at = new Date(Math.ceil((Date.now() + v.inHours * 36e5) / 36e5) * 36e5), h = Number(fmtTime(at, "en-GB").slice(0, 2));
      return (h >= 8 && h <= 18 ? at : atLocal(mdDayKey(at.getTime() + (h > 18 ? DAY : 0)), "09:00")).toISOString();
    }
    return atLocal(mdDayKey(Date.now() + v.inDays * DAY), v.at).toISOString();
  };
  const leadRows = LEADS.map((l) => ({
    company_id: co.id, name: l.name, email: l.email, phone: l.phone,
    note: sampleNote(l.note, lang), hot: l.hot, source: l.source || "manual", channel: l.channel,
    status: l.status, sample: true, created_at: ago(l.days),
    ...(l.address ? { address: l.address } : {}),
    ...(l.visit ? { visit_at: visitAt(l.visit) } : {}),
    // A lead whose offer went out is linked to it, so Leads never calls it new while the client reads the offer.
    ...(l.project && byTitle.get(l.project) ? { project_id: byTitle.get(l.project).id } : {}),
  }));
  for (const [title, [phone, channel]] of Object.entries(CLIENTS)) {
    const p = byTitle.get(title);
    if (p) leadRows.push({ company_id: co.id, name: p.client_name, email: "", phone, note: "", hot: false, source: channel === "website" ? "widget" : "manual", channel, status: "converted", sample: true, address: p.address, project_id: p.id, created_at: p.created_at });
  }
  const lErr = (await admin.from("leads").insert(leadRows)).error;
  if (lErr) {
    // a database without add-lead-visits.sql yet: the leads, without visits
    await admin.from("leads").insert(leadRows.map(({ visit_at, ...r }) => r));
  }
  // what the estimate page learns about a lead, so Leads shows scores that differ (add-quote-fast.sql; best effort)
  for (const [name, x] of Object.entries(LEAD_ESTIMATES)) {
    await admin.from("leads").update(x).eq("company_id", co.id).eq("name", name);
  }

  // ---- 7. activity feed ----------------------------------------------
  // i18n `key` + `params` render through lib/activity.js, so the feed shows in
  // whichever language the workspace is set to. `text` is the legacy fallback.
  const owner = people[0], sales = people[1], eng = people[2];
  const feed = [
    { kind: "won",   key: "act_won",        params: { b: "Casa Damian, Durlești" },                           text: "Marked <b>Casa Damian, Durlești</b> as won",                     actor: owner, days: 6 },
    { kind: "lead",  key: "act_opened_hot", params: { b: "Ion Popescu", title: PDF_DEMO_PROJECT_TITLE, n: 4 }, text: `<b>Ion Popescu</b> opened “${PDF_DEMO_PROJECT_TITLE}” again, 4× total. Worth a call now.`, actor: null, days: 1 },
    { kind: "lead",  key: "act_lead_widget",params: { b: "Natalia Cazacu" },                                  text: "New lead from the website widget: <b>Natalia Cazacu</b>",         actor: null, days: 2 },
    { kind: "sent",  key: "act_sent",       params: { b: "Casa Sîrbu, Chișinău" },                            text: "Sent <b>Casa Sîrbu, Chișinău</b>",                               actor: sales, days: 5 },
    { kind: "sent",  key: "act_sent",       params: { b: "Hala Industrială, Bălți" },                         text: "Sent <b>Hala Industrială, Bălți</b>",                            actor: eng,   days: 9 },
    { kind: "won",   key: "act_won",        params: { b: "Pensiunea Butuceni, Orhei" },                       text: "Marked <b>Pensiunea Butuceni, Orhei</b> as won",                 actor: owner, days: 22 },
    { kind: "sent",  key: "act_sent",       params: { b: "Vinăria Cricova, depozit" },                        text: "Sent <b>Vinăria Cricova, depozit</b>",                           actor: eng,   days: 18 },
    { kind: "lead",  key: "act_lead_widget",params: { b: "Grigore Cebotari" },                                 text: "New lead from the website widget: <b>Grigore Cebotari</b>",       actor: null,  days: 1 },
  ];
  // each line about an offer opens it, and is part of that offer's own history (never null: the column takes none)
  const linkOf = (f) => { const p = byTitle.get(f.params.title || f.params.b); return p ? `/projects/${p.id}` : ""; };
  await admin.from("activity").insert(feed.map((f) => ({
    company_id: co.id, kind: f.kind, key: f.key, params: f.params, text: f.text, link: linkOf(f),
    actor_id: f.actor?.id ?? null, actor_name: f.actor?.name ?? "",
    created_at: ago(f.days),
  })));

  return { id: people[0].id, email: people[0].email, password };
}

/**
 * Where the "see the enriched proposal PDF" deep link (/demo?next=pdf-annex)
 * actually goes, for whichever demo tenant this visitor is signed into.
 *
 * Proposal codes are random per tenant (necessarily — see createProposal:
 * they're globally unique, so a fixed literal code would collide across
 * concurrent demo sessions), so a stable "next" VALUE can't be a hardcoded
 * path the way /catalog or /leads are. Instead this looks up, by the one
 * fixed and findable thing that IS stable — PDF_DEMO_PROJECT_TITLE — whatever
 * code this specific tenant's seed actually generated.
 *
 * Runs on the service role: the caller (app/demo/route.js) has only just
 * authenticated this user and there's no reason to fight RLS for a read this
 * narrowly scoped (by the user's own company_id) and this low-stakes (a
 * public proposal code the client is about to be handed anyway).
 *
 * @returns {Promise<string|null>} "/p/<code>?print=1", or null if this user
 *   has no demo company / no such project / no proposal yet (never thrown —
 *   the caller falls back to /dashboard exactly like an invalid `next` would).
 */
async function findDemoProposalCode(userId) {
  if (!userId) return null;
  const admin = supabaseAdmin();
  const { data: profile } = await admin.from("profiles").select("company_id").eq("id", userId).maybeSingle();
  if (!profile?.company_id) return null;
  const { data: proj } = await admin.from("projects").select("id")
    .eq("company_id", profile.company_id).eq("title", PDF_DEMO_PROJECT_TITLE).maybeSingle();
  if (!proj) return null;
  const { data: prop } = await admin.from("proposals").select("code")
    .eq("project_id", proj.id).maybeSingle();
  return prop?.code || null;
}

export async function resolvePdfDemoDest(userId) {
  const code = await findDemoProposalCode(userId);
  return code ? `/p/${code}?print=1` : null;
}

/**
 * Where the "see the live/mobile proposal" deep link
 * (/demo?next=proposal-demo) goes — the SAME proposal as resolvePdfDemoDest,
 * minus ?print=1: the page the CLIENT actually opens on their phone (real
 * charts, the live self-audit sliders, the cash/monthly financing toggle),
 * as opposed to the PDF a browser or Chromium renders for download.
 *
 * @returns {Promise<string|null>} "/p/<code>", or null (falls back to
 *   /dashboard) if this user has no demo company / no proposal yet.
 */
export async function resolveProposalDemoDest(userId) {
  const code = await findDemoProposalCode(userId);
  return code ? `/p/${code}` : null;
}

/**
 * Where the "see the hybrid-system editor UI" deep link
 * (/demo?next=hybrid-demo) goes — the SAME PDF_DEMO_PROJECT_TITLE project
 * (it already has a real BOM and, now, batt:true), just landing in the
 * editor instead of the printed proposal. Same lookup shape as
 * resolvePdfDemoDest, minus the proposal hop since a project id needs no
 * further resolution — /projects/[id] is a fixed, stable path per tenant.
 *
 * @returns {Promise<string|null>} "/projects/<id>", or null (falls back to
 *   /dashboard) if this user has no demo company / no such project yet.
 */
export async function resolveEditorDemoDest(userId) {
  if (!userId) return null;
  const admin = supabaseAdmin();
  const { data: profile } = await admin.from("profiles").select("company_id").eq("id", userId).maybeSingle();
  if (!profile?.company_id) return null;
  const { data: proj } = await admin.from("projects").select("id")
    .eq("company_id", profile.company_id).eq("title", PDF_DEMO_PROJECT_TITLE).maybeSingle();
  if (!proj) return null;
  return `/projects/${proj.id}`;
}

/**
 * Where the public quick-estimate widget demo (/demo?next=widget-demo) goes —
 * the widget is a public, unauthenticated page keyed by company id
 * (app/widget/page.jsx's `?c=`), and a fresh demo tenant's id is only known
 * after createDemoWorkspace() has actually run, so it can't be a fixed path
 * the way /catalog is. Same lookup shape as the other resolvers here, minus
 * the project hop — this only needs the visitor's own company id.
 *
 * No ?lang=: the widget answers in the company's own language, which is the
 * language the visitor started the demo in (it used to force Romanian).
 *
 * @returns {Promise<string|null>} "/widget?c=<company id>", or null
 *   (falls back to /dashboard) if this user has no demo company.
 */
export async function resolveWidgetDemoDest(userId) {
  if (!userId) return null;
  const admin = supabaseAdmin();
  const { data: profile } = await admin.from("profiles").select("company_id").eq("id", userId).maybeSingle();
  if (!profile?.company_id) return null;
  return `/widget?c=${profile.company_id}`;
}
