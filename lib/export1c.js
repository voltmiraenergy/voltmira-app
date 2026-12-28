// lib/export1c.js — customers, invoices and payments in a format 1C imports
// (docs/INTEGRATIONS.md: "1C export"). Two forms:
//   CSV  one file per entity, for 1C's "load data from a spreadsheet"
//        processing (Загрузка данных из табличного документа): the column
//        headers, delimiter, decimal mark and date format come from the
//        installer's saved mapping, so they match the 1C configuration.
//   XML  one file, <VoltMiraExport version="1">, documented in the docs, for a
//        1C developer's import processing.
// Pure. Money is integer minor units in, a decimal string out.

import { dayKeyOf } from "./tz.js";
import { payOf } from "./milestones.js";
import { stageAmounts } from "./invoiceMath.js";

export const ENTITIES = ["customers", "invoices", "payments"];

/** The fields of each entity, in order; the mapping only renames them. */
export const FIELDS = {
  customers: ["code", "name", "kind", "idno", "address", "phone", "email"],
  invoices: ["number", "date", "customer_code", "customer", "net", "vat_rate", "vat", "gross", "currency", "fiscal_number"],
  payments: ["date", "invoice_number", "customer_code", "amount", "currency", "method", "reference"],
};

export const DEFAULT_MAPPING = {
  delimiter: ";", decimal: ",", dateFormat: "DD.MM.YYYY", bom: true,
  headers: {
    customers: { code: "Cod", name: "Denumire", kind: "Tip", idno: "IDNO/IDNP", address: "Adresa", phone: "Telefon", email: "E-mail" },
    invoices: { number: "Numar", date: "Data", customer_code: "Cod client", customer: "Client", net: "Suma fara TVA", vat_rate: "Cota TVA", vat: "TVA", gross: "Suma cu TVA", currency: "Valuta", fiscal_number: "Nr. e-Factura" },
    payments: { date: "Data", invoice_number: "Factura", customer_code: "Cod client", amount: "Suma", currency: "Valuta", method: "Metoda", reference: "Referinta" },
  },
};

/** A mapping from the browser, kept to what the export understands. */
export function cleanMapping(m = {}) {
  const out = { ...DEFAULT_MAPPING, headers: {} };
  if ([";", ",", "\t"].includes(m.delimiter)) out.delimiter = m.delimiter;
  if ([",", "."].includes(m.decimal)) out.decimal = m.decimal;
  if (["DD.MM.YYYY", "YYYY-MM-DD", "DD/MM/YYYY"].includes(m.dateFormat)) out.dateFormat = m.dateFormat;
  if (typeof m.bom === "boolean") out.bom = m.bom;
  if (out.delimiter === out.decimal) out.decimal = out.delimiter === "," ? "." : ",";
  for (const ent of ENTITIES) {
    out.headers[ent] = {};
    for (const f of FIELDS[ent]) {
      const v = String(m.headers?.[ent]?.[f] ?? DEFAULT_MAPPING.headers[ent][f]).replace(/[\r\n]/g, " ").trim().slice(0, 60);
      out.headers[ent][f] = v || DEFAULT_MAPPING.headers[ent][f];
    }
  }
  return out;
}

export function fmtDate(iso, format) {
  const [y, mo, d] = String(iso || "").slice(0, 10).split("-");
  if (!y || !mo || !d) return "";
  return format === "YYYY-MM-DD" ? `${y}-${mo}-${d}` : format === "DD/MM/YYYY" ? `${d}/${mo}/${y}` : `${d}.${mo}.${y}`;
}

export function fmtMoney(minor, decimal = ",") {
  const n = Math.round(Number(minor) || 0);
  const s = `${n < 0 ? "-" : ""}${Math.floor(Math.abs(n) / 100)}.${String(Math.abs(n) % 100).padStart(2, "0")}`;
  return decimal === "," ? s.replace(".", ",") : s;
}

const MONEY = new Set(["net", "vat", "gross", "amount"]);
const DATES = new Set(["date"]);

function cell(v, delim) {
  const s = String(v ?? "");
  // a formula-looking cell is defused, and anything with the delimiter, a quote or a break is quoted
  const safe = /^[=+\-@\t\r]/.test(s) && !/^[+-]?[\d\s().,-]+$/.test(s) ? `'${s}` : s;
  return safe.includes(delim) || /["\r\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

/** One entity's rows as CSV text, in the mapping's form. */
export function toCsv(entity, rows, mapping = DEFAULT_MAPPING) {
  const m = cleanMapping(mapping);
  const f = FIELDS[entity];
  const head = f.map((k) => cell(m.headers[entity][k], m.delimiter)).join(m.delimiter);
  const body = rows.map((r) => f.map((k) => {
    const v = r[k];
    if (MONEY.has(k)) return cell(fmtMoney(v, m.decimal), m.delimiter);
    if (DATES.has(k)) return cell(fmtDate(v, m.dateFormat), m.delimiter);
    if (k === "vat_rate") return cell(String(v ?? "").replace(".", m.decimal), m.delimiter);
    return cell(v, m.delimiter);
  }).join(m.delimiter));
  return (m.bom ? "\uFEFF" : "") + [head, ...body].join("\r\n") + "\r\n";
}

const x = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** All three entities as one XML document (documented in docs/INTEGRATIONS.md). Money with a dot, dates ISO. */
export function toXml({ customers = [], invoices = [], payments = [] }, { from, to, company = "" } = {}) {
  const el = (tag, row, fields) => `    <${tag} ${fields.map((k) => `${k}="${x(MONEY.has(k) ? fmtMoney(row[k], ".") : DATES.has(k) ? String(row[k] || "").slice(0, 10) : row[k])}"`).join(" ")}/>`;
  return [
    `<?xml version="1.0" encoding="UTF-8"?>`,
    `<VoltMiraExport version="1" company="${x(company)}" from="${x(from)}" to="${x(to)}">`,
    `  <Customers>`, ...customers.map((r) => el("Customer", r, FIELDS.customers)), `  </Customers>`,
    `  <Invoices>`, ...invoices.map((r) => el("Invoice", r, FIELDS.invoices)), `  </Invoices>`,
    `  <Payments>`, ...payments.map((r) => el("Payment", r, FIELDS.payments)), `  </Payments>`,
    `</VoltMiraExport>`, "",
  ].join("\n");
}

/** Inside [from, to], both YYYY-MM-DD inclusive. */
export const inRange = (iso, from, to) => { const d = dayKeyOf(iso); return !!d && (!from || d >= from) && (!to || d <= to); };

/** A stable customer code for a quote's client: the client's email when there is one, else the quote. */
export function customerCode(p) {
  const email = String(p.client_email || "").trim().toLowerCase();
  if (email) {
    let h = 0;
    for (const ch of email) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    return `VM-C${h.toString(36).toUpperCase().padStart(7, "0")}`;
  }
  return `VM-P${String(p.id || "").replace(/-/g, "").slice(0, 8).toUpperCase()}`;
}

/**
 * Every row of a query, in pages: one read stops at 1,000 rows. A table that is not there gives []; any other
 * failure throws, so an export is whole or not made at all.
 * @param {() => object} query  builds the query afresh, ordered by a unique column
 */
export async function allRows(query) {
  const out = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await query().range(from, from + 999);
    if (error) {
      if (error.code === "42P01" || error.code === "PGRST205" || /does not exist|schema cache/i.test(error.message || "")) return [];
      throw new Error(error.message || "read failed");
    }
    out.push(...(data || []));
    if (!data || data.length < 1000) return out;
  }
}

/** The jobs with an invoice: those with the older proforma number and those with an issued stage. */
export async function billedProjects(sb, stages) {
  const list = await allRows(() => sb.from("projects").select("*").not("invoice_no", "is", null).order("id", { ascending: true }));
  const have = new Set(list.map((p) => p.id));
  const more = [...new Set(stages.filter((m) => m.invoice_no && m.status !== "void").map((m) => m.project_id))].filter((id) => !have.has(id));
  for (let i = 0; i < more.length; i += 100) list.push(...(await allRows(() => sb.from("projects").select("*").in("id", more.slice(i, i + 100)).order("id", { ascending: true }))));
  return list;
}

/**
 * The invoices of one job, one kind only: each stage issued, or the older single proforma when it has no stages.
 * @param {object[]} stages  this job's stages
 * @param {{net, vat, gross, rate, cur}|null} proforma  the proforma's amounts (lib/invoiceServer.js), whole units
 * @returns {{ number, date, trigger, pct, stageId, net, vat, gross, rate, cur }[]}
 */
export function invoicesOf(p, stages, proforma, vatRate) {
  const pay = payOf(stages);
  if (pay) return pay.issued.map((m) => ({ number: m.invoice_no, date: dayKeyOf(m.issued_at), trigger: m.trigger, pct: Number(m.pct), stageId: m.id, ...stageAmounts(m.amount_minor, vatRate), cur: m.currency }));
  return p.invoice_no && proforma ? [{ number: p.invoice_no, date: dayKeyOf(p.invoiced_at), trigger: "", pct: 100, stageId: null, ...proforma }] : [];
}

export const byProject = (stages) => { const m = new Map(); for (const s of stages || []) m.set(s.project_id, [...(m.get(s.project_id) || []), s]); return m; };

/**
 * The three entities for one date range.
 * @param {object} a
 * @param {object[]} a.projects   rows with invoice_no, invoiced_at, client_name, client_email, client_kind, address, client_phone, client_profile
 * @param {Map<string, {net, vat, gross, rate, cur}>} a.amounts  per project, whole units in the invoice's currency (lib/invoiceMath.js)
 * @param {object[]} a.payments   rows of the payments table (a stage's payment names its stage in milestone_id)
 * @param {object[]} a.stages     the jobs' stages; a job that has them is exported stage by stage, not as one proforma
 * @param {number} a.vatRate      the workspace's VAT rate, for the stages
 * @param {Map<string, string>} a.fiscal  invoice number -> accepted e-Factura fiscal number
 * @returns {{ customers: object[], invoices: object[], payments: object[] }}
 */
export function buildExportRows({ projects = [], amounts = new Map(), payments = [], stages = [], vatRate = 0, fiscal = new Map(), from, to }) {
  const byId = new Map(projects.map((p) => [p.id, p]));
  const mine = byProject(stages);
  const minor = (v) => Math.round(v * 100);
  const invoices = projects
    .flatMap((p) => invoicesOf(p, mine.get(p.id), amounts.get(p.id), vatRate).map((a) => ({ p, a })))
    .filter(({ a }) => inRange(a.date, from, to))
    .map(({ p, a }) => ({ number: a.number, date: a.date, customer_code: customerCode(p), customer: p.client_name || p.title || "", net: minor(a.net), vat_rate: a.rate, vat: minor(a.vat), gross: minor(a.gross), currency: a.cur, fiscal_number: fiscal.get(a.number) || "" }))
    .sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : x.number < y.number ? -1 : 1));
  // the invoice a payment is for: its stage's; on a job in stages, one recorded without a stage names none
  const stageNo = new Map((stages || []).map((m) => [m.id, m.invoice_no || ""]));
  const invoiceOf = (m, p) => (m.milestone_id ? stageNo.get(m.milestone_id) || "" : payOf(mine.get(p.id)) ? "" : p.invoice_no || "");
  const pays = payments
    .filter((m) => inRange(m.paid_at, from, to) && byId.has(m.project_id))
    .map((m) => { const p = byId.get(m.project_id); return { date: m.paid_at, invoice_number: invoiceOf(m, p), customer_code: customerCode(p), amount: m.amount_minor, currency: m.currency, method: m.method, reference: m.reference || "" }; })
    .sort((x, y) => (x.date < y.date ? -1 : x.date > y.date ? 1 : 0));
  // every customer an invoice or a payment in the range names, once
  const used = new Set([...invoices.map((i) => i.customer_code), ...pays.map((m) => m.customer_code)]);
  const customers = [];
  const seen = new Set();
  for (const p of projects) {
    const code = customerCode(p);
    if (!used.has(code) || seen.has(code)) continue;
    seen.add(code);
    const company = ["sme", "company"].includes(p.client_kind);
    customers.push({ code, name: p.client_name || p.title || "", kind: company ? "company" : "person", idno: company ? (p.client_profile?.buyerIdno || "") : "", address: p.address || "", phone: p.client_phone || "", email: p.client_email || "" });
  }
  return { customers, invoices, payments: pays };
}

/** A range the export accepts: both days, in order, at most a year apart. */
export function rangeOk(from, to) {
  const DAY = /^\d{4}-\d{2}-\d{2}$/;
  if (!DAY.test(from || "") || !DAY.test(to || "") || from > to || Number.isNaN(Date.parse(from)) || Number.isNaN(Date.parse(to))) return false;
  return (Date.parse(to) - Date.parse(from)) / 864e5 <= 366;
}
