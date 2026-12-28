"use server";
// lib/actions.js — server actions used by the app UI.
import { supabaseServer, supabaseAdmin } from "./supabase.js";
import { currentCompany, currentActor, currentUser } from "./session.js";
import { jobGate } from "./jobFeeServer.js";
import { holdFor } from "./feeHold.js";
import { cleanEngine } from "./engineClean.js";
import { changeCtx } from "./changeCtx.js";
import { runChange } from "./changeServer.js";
import { escapeHtml } from "./safe.js";
import { LANGS as I18N_LANGS, t } from "./i18n.js";
import { copyOfQuote } from "./quoteCopy.js";
import { logActivity } from "./activity.js";
import { MARKETS, FX } from "@voltmira/engine";
import { geocode, getSolarYield } from "@voltmira/engine/pvgis";
import { pvgisDbCache } from "./pvgisCache.js";
import { fieldsFromLead } from "./leadProject.js";
import { missingColumn, saveProjectRow, OPTIONAL_COLUMNS } from "./projectSave.js";
import { markSentWith, offerStateWith, SENT_VIA } from "./offerServer.js";
import { newQuotePrice, priceSources } from "./startingPriceServer.js";
import { startingPrice, isOldDefaultPrice } from "./retailPrice.js";
import { slopeAreaM2, project as projectLatLon, fitSidesFor, limitPanels, RACK_ROOFS } from "./roofLayout.js";
import { cleanSides, roofStatusOf } from "./roofSides.js";
import { designCheck } from "./designCheck.js";
import { getFxRates } from "./fx.js";
import { mdDayKey } from "./tz.js";
import { cleanCallbackDay } from "./leadCallback.js";
import { cleanStep } from "./contacts.js";
import { CHANNEL_SET } from "./leadChannels.js";
import { sendCrmWebhook } from "./crmWebhook.js";
import { normalizePolicy } from "./negotiation.js";
import { startYearOf, mdTariffFor } from "./quoteInput.js";
import { snapshotEngine, companyEngine } from "./engineSettings.js";
import { sampleNote } from "./sampleNotes.js";
import { loadTariffRules, loadSubsidyPrograms } from "./tariffStore.js";
import { offerQuoteInput } from "./offerInput.js";
import { supportSnapshot } from "./supportSnapshot.js";
import { effectiveOfferCurrency } from "./offerCurrency.js";
import { defaultQuoteTitle, autoQuoteTitle } from "./quoteTitle.js";
import { toIntlPhone, phoneInText } from "./phone.js";
import { cnedSnapshot, raionStats, raionBrief, raionFor } from "./cnedData.js";
import { SHAPES } from "./data/mdRaionShapes.js";
import { redirect } from "next/navigation";
import { deepestImageryZoom } from "./satZoom.js";
import { cleanPlace } from "./photoPlace.js";
import { siteOf } from "./roofSite.js";
import { siteFromAddress } from "./roofSiteServer.js";
import { alternatives, bomFor } from "./quoteOptions.js";
import { autoBom } from "./supplierCatalog.js";
import { qft } from "./quoteFastText.js";
import { priceInRange } from "./priceRange.js";
import { revalidatePath } from "next/cache";
import { projectVisibility } from "./projectAccess.js";
import { projectInvoice } from "./invoiceServer.js";
import { issueInvoiceFor } from "./invoiceIssue.js";
import { isOwnerRow } from "./rbac.js";
import { shortCode } from "./shortCode.js";
import { buildProposalSnapshot, starterBom } from "./proposalSnapshot.js";
import { latestVersion, recordVersion, versionOf } from "./proposalVersions.js";
import { NEW_QUOTE_DEFAULTS, BLANK_QUOTE } from "./newQuote.js";


/**
 * A quote with no equipment chosen gets the starter system before its offer is made (lib/proposalSnapshot.js
 * starterBom), kept on the quote, so the editor shows exactly what the client reads; the installer changes it there.
 * An offer said "~20 modules of 440 W" otherwise.
 */
async function equipmentFor(sb, p) {
  if (Array.isArray(p.bom) && p.bom.length) return p.bom;
  const bom = await starterBom(sb, p);
  if (Array.isArray(bom) && bom.length) await sb.from("projects").update({ bom }).eq("id", p.id);
  return bom || [];
}

/**
 * Issue a quote's proforma invoice: draw its number and fix its amounts (lib/invoiceIssue.js). The one explicit
 * step; opening the invoice page or its PDF never does it. @returns {{ok:boolean, invoiceNo?:string, fresh?:boolean, error?:string}}
 */
export async function issueInvoice(projectId, deposit = 0) {
  const user = await currentUser();
  const co = await currentCompany();
  if (!user || !co) return { ok: false, error: "unauthorized" };
  const sb = await supabaseServer();
  const { data: p } = await sb.from("projects").select("*").eq("id", String(projectId || "")).maybeSingle();
  if (!p || p.company_id !== co.id || !(await projectVisibility(user, co))(p)) return { ok: false, error: "not_found" };
  // a won job's paperwork waits on its fee once the 14 days to pay are over (lib/jobFees.js)
  const gate = await jobGate(supabaseAdmin(), { project: p, co, user, produce: "invoice" });
  if (gate.locked) return { ok: false, error: gate.error };
  const inv = await projectInvoice(p, co, { depositPct: Math.min(100, Math.max(0, Number(deposit) || 0)) });
  const r = await issueInvoiceFor({ sb, co, project: p, inv, webhook: (ev, payload) => sendCrmWebhook(co.id, ev, payload) });
  if (r.ok) revalidatePath(`/projects/${p.id}`);
  return r;
}

/**
 * May the signed-in person act on this quote? The row rules already keep it inside their company; when the owner has turned access control on,
 * a Sales title acts only on its own quotes (lib/projectAccess.js). The pages hid the others, but the actions behind the buttons did not ask.
 */
async function mayActOn(user, p) {
  return (await projectVisibility(user, await currentCompany()))(p);
}

/**
 * The offer's link: made on the first call, the same one ever after. Making it sends nothing and changes no status
 * (2026-12-26): the offer is sent when it leaves, see markOfferSent. @returns {Promise<string|{error: string}>} the code
 */
export async function createProposal(projectId) {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect("/login");

  const { data: p, error } = await sb.from("projects").select("*").eq("id", projectId).single();
  if (error || !p || !(await mayActOn(user, p))) throw new Error("Project not found");

  const { data: existing } = await sb.from("proposals")
    .select("code").eq("project_id", projectId).limit(1).maybeSingle();
  if (existing) return existing.code;

  // Offers are free and unlimited: VoltMira's one charge is a fee per won project (lib/jobFees.js). A statement 30
  // days late stops new ones until it is paid (lib/feeHold.js); answered, not thrown, so the page can say why.
  const hold = await holdFor(supabaseAdmin(), p.company_id);
  if (hold.level >= 2) return { error: hold.level >= 3 ? "fee_hold_readonly" : "fee_hold_offers", hold: hold.level };
  // every saving is worked out from the electricity price: one that is not a price for one kWh never reaches a client
  if (!priceInRange(p.price)) return { error: "price_range" };
  // a quote opens empty (lib/newQuote.js): no offer goes out before the system has a size
  if (!(Number(p.kw) > 0)) return { error: "no_system" };
  p.bom = await equipmentFor(sb, p);
  const snapshot = await buildProposalSnapshot(sb, p);
  snapshot.version = 1;

  const code = shortCode();
  const { error: e2 } = await sb.from("proposals").insert({
    code, project_id: p.id, company_id: p.company_id, snapshot,
  });
  if (e2) throw new Error(e2.message);
  // Two clicks at once both found no offer yet and both inserted one: the oldest stays, the other goes, and
  // only the one kept is logged.
  const { data: all } = await sb.from("proposals").select("code").eq("project_id", p.id).order("created_at", { ascending: true }).order("code", { ascending: true });
  if (all?.length > 1 && all[0].code !== code) {
    await supabaseAdmin().from("proposals").delete().eq("code", code);
    return all[0].code;
  }
  // version 1 of the offer, as the client will read it (lib/proposalVersions.js); before add-proposal-versions.sql
  // the table is missing and only the history is not kept
  await recordVersion(sb, { code, companyId: p.company_id, version: 1, snapshot, userId: user.id });

  return code;
}

/**
 * The link, showing the quote as it is now. A draft nobody has received is brought up to date quietly; an offer the
 * client already has gets a new version only with `update` (the editor's send buttons, which say so), never because
 * someone copied its link from a list. A signed offer is left as signed.
 * @returns {Promise<{code: string, updated?: boolean, version?: number, history?: string}|{error: string}>}
 */
export async function readyOffer(projectId, { update = false } = {}) {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect("/login");
  const { data: had } = await sb.from("proposals").select("code").eq("project_id", projectId).limit(1).maybeSingle();
  if (!had) {
    const made = await createProposal(projectId);
    return typeof made === "string" ? { code: made } : made;
  }
  const st = await offerStateWith(sb, projectId, buildProposalSnapshot);
  if (st.error) throw new Error("Project not found");
  if (!st.changes.length || !(update || st.status === "draft")) return { code: st.code };
  const next = await regenerateProposal(projectId);
  return next.error ? next : { ...next, updated: true };
}

/** What changed since the version the client reads: { at, version, changes }, for the editor's bar. */
export async function offerState(projectId) {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return { error: "unauthorized" };
  return offerStateWith(sb, projectId, buildProposalSnapshot);
}

/** The offer left for the client (lib/offerServer.js SENT_VIA): the first time, it becomes "sent" and says so once. */
export async function markOfferSent(projectId, via) {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect("/login");
  const r = await markSentWith(sb, projectId, via);
  if (!r.ok || r.already) return { ok: r.ok, already: !!r.already, sentAt: r.sentAt || null, error: r.error || null };
  const title = r.project.title || "";
  await logActivity(sb, {
    companyId: r.project.company_id, kind: "quote", key: r.key,
    params: { b: title, ...(SENT_VIA[via] ? { v: SENT_VIA[via] } : {}) },
    text: `Offer sent: <b>${escapeHtml(title)}</b>`,
    actor: await currentActor(), link: `/projects/${r.project.id}`,
  });
  await sendCrmWebhook(r.project.company_id, "proposal.sent", { projectId: r.project.id, title, code: r.code, via });
  revalidatePath("/projects"); revalidatePath("/dashboard");
  return { ok: true, already: false, sentAt: r.sentAt, error: null };
}

/**
 * The client's phone for a one-tap WhatsApp send, as wa.me wants it ("" when
 * none is known): the lead this quote came from, else the grid file's
 * applicant phone, else a "Tel: ..." line in the quote's notes.
 */
export async function offerPhone(projectId) {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return "";
  const [{ data: p }, { data: leads }] = await Promise.all([
    sb.from("projects").select("market, notes, install_progress, owner_id").eq("id", projectId).maybeSingle(),
    sb.from("leads").select("phone").eq("project_id", projectId).not("phone", "is", null).order("created_at", { ascending: true }).limit(3),
  ]);
  if (!p || !(await mayActOn(user, p))) return "";
  const raw = (leads || []).map((l) => l.phone).find((v) => String(v || "").trim())
    || p.install_progress?.gridFile?.details?.phone
    || phoneInText(p.notes);
  return toIntlPhone(raw, p.market || "MD");
}

/**
 * Refresh an EXISTING, NOT-YET-ACCEPTED proposal's frozen snapshot from the
 * project's current state — the roof just drawn, the BOM just edited, a
 * price change, all of it. createProposal() is deliberately idempotent (see
 * its own comment) so a client can never see numbers silently change under
 * them; this is the explicit, opt-in escape hatch for the period BEFORE a
 * client has actually signed, where "the installer's own edits never reach
 * the link they already shared" is a bug, not a safety feature. Once
 * accepted_at is set, this refuses — the SAME integrity guarantee
 * createProposal already protects, just enforced on the other action too.
 */
export async function regenerateProposal(projectId) {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect("/login");

  const { data: p, error } = await sb.from("projects").select("*").eq("id", projectId).single();
  if (error || !p || !(await mayActOn(user, p))) throw new Error("Project not found");

  const { data: existing } = await sb.from("proposals")
    .select("code, accepted_at, snapshot, created_at, company_id").eq("project_id", projectId).limit(1).maybeSingle();
  if (!existing) return { error: "no_proposal" };
  if (existing.accepted_at) return { error: "already_accepted" };
  const hold = await holdFor(supabaseAdmin(), p.company_id);
  if (hold.level >= 2) return { error: hold.level >= 3 ? "fee_hold_readonly" : "fee_hold_offers", hold: hold.level };
  if (!priceInRange(p.price)) return { error: "price_range" };
  // a quote opens empty (lib/newQuote.js): no offer goes out before the system has a size
  if (!(Number(p.kw) > 0)) return { error: "no_system" };

  p.bom = await equipmentFor(sb, p);
  const snapshot = await buildProposalSnapshot(sb, p);
  // A new version, not an overwrite (lib/proposalVersions.js): the number after the highest one recorded, or after
  // the one the offer carries. An offer made before versions existed gets its current text kept as version 1 first.
  const rec = await latestVersion(sb, existing.code);
  const shown = versionOf(existing.snapshot);
  let history = rec.missing ? "needs_db" : rec.error ? "failed" : "saved";
  if (history === "saved" && rec.version == null) {
    const r0 = await recordVersion(sb, { code: existing.code, companyId: existing.company_id, version: shown, snapshot: { ...existing.snapshot, version: shown }, at: existing.created_at });
    if (!r0.ok && r0.error !== "duplicate") history = r0.missing ? "needs_db" : "failed";
  }
  const version = Math.max(rec.version || 0, shown) + 1;
  snapshot.version = version;
  // A refreshed offer is a new offer: its validity runs from now. Left at the date the link was first
  // made, an offer refreshed late read "expired" to the client the moment it was updated.
  const { data: done, error: upErr } = await sb.from("proposals")
    .update({ snapshot, created_at: new Date().toISOString() })
    .eq("code", existing.code).is("accepted_at", null).select("code");
  if (upErr) throw new Error(upErr.message);
  if (!done?.length) return { error: "already_accepted" };
  if (history === "saved") {
    const r1 = await recordVersion(sb, { code: existing.code, companyId: p.company_id, version, snapshot, userId: user.id });
    if (!r1.ok) history = r1.missing ? "needs_db" : "failed";
  }

  await logActivity(sb, {
    companyId: p.company_id, kind: "quote", key: "act_proposal_refreshed",
    params: { b: p.title || "" },
    text: `Proposal link refreshed for <b>${escapeHtml(p.title || "")}</b>`,
    actor: await currentActor(), link: `/projects/${p.id}`,
  });
  // history: "saved" | "needs_db" (add-proposal-versions.sql not run: the earlier version was overwritten) | "failed"
  return { code: existing.code, version, history };
}

/** Create a project with company defaults; returns its id. */
export async function createProject() {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect("/login");
  // Reads `companies` (RLS via the security-definer my_company_id(), no
  // recursion) and self-heals a missing workspace via bootstrap. We deliberately
  // do NOT read `profiles` here — that table's RLS recurses; the company row
  // already carries everything New quote needs.
  const co = await currentCompany();
  if (!co) redirect("/login");
  const market = co.default_market || "MD";
  const { data, error } = await sb.from("projects").insert({
    company_id: co.id, owner_id: user.id,
    market, ...NEW_QUOTE_DEFAULTS, ...BLANK_QUOTE,
    title: defaultQuoteTitle(co.lang),
    // pre-fill the electricity price with the tariff in force (lib/retailPrice.js)
    price: await newQuotePrice(market),
  }).select("id").single();
  if (error) throw new Error(error.message);
  await logActivity(sb, { companyId: co.id, kind: "quote", key: "act_quote_created", text: "New quote created", actor: await currentActor(), link: `/projects/${data.id}` });
  return data.id;
}

/** Save company settings. Routed through here (service role, scoped to the
 *  caller's OWN company) because the companies_update RLS policy contains a
 *  profiles subquery that recurses — a direct client update currently errors. */
export async function saveCompany(patch) {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect("/login");
  const co = await currentCompany();
  if (!co) throw new Error("no_company");

  const A = (await import("./supabase.js")).supabaseAdmin();
  // Allow-list the writable columns; never let the client set arbitrary fields.
  const allowed = ["name", "short_name", "logo_url", "default_market", "currency",
    "lang", "subsidy_amount_ron", "prosumer_limit_kw", "notify_open", "notify_deadlines", "engine",
    // the call, acceptance and missing-reading emails (see add-notify-more.sql)
    "notify_calls", "notify_accepted", "notify_readings", "notify_open_mode", "notify_quiet",
    // the email the moment a new lead arrives (see add-lead-alerts.sql)
    "notify_leads",
    // company legal details for invoicing (see add-company-invoicing.sql)
    "legal_name", "reg_no", "vat_no", "legal_address", "iban", "invoice_prefix", "vat_rate",
    // the installer's own workmanship warranty (see add-install-warranty.sql)
    "install_warranty_years",
    // opt-in for the Make.com follow-up nudge automation (see add-proposal-nudges.sql)
    "nudge_enabled",
    // opt-in outbound webhook to an external CRM (see add-crm-webhook.sql)
    "crm_webhook_enabled", "crm_webhook_url",
    // white-label document wording (see add-custom-templates.sql)
    "contract_template_override", "commissioning_template_override",
    // real RBAC enforcement kill switch, owner-only, off by default (see add-rbac.sql)
    "rbac_enabled",
    // what the proposal assistant may concede, owner-only (see add-proposal-agent.sql)
    "negotiation"];
  // Every column from a migration recent enough that a not-yet-updated
  // database might not have it — dropped ONE AT A TIME on a missing-column
  // error (see below), never all together: a database missing an OLD
  // migration (say, nudge_enabled) must not also silently drop a brand-new,
  // perfectly valid one (crm_webhook_enabled) just because both happen to be
  // on this same "optional" list.
  const OPTIONAL_COLS = ["legal_name", "reg_no", "vat_no", "legal_address", "iban", "invoice_prefix", "vat_rate", "install_warranty_years", "nudge_enabled", "crm_webhook_enabled", "crm_webhook_url", "contract_template_override", "commissioning_template_override", "rbac_enabled", "negotiation", "notify_deadlines", "notify_calls", "notify_accepted", "notify_readings", "notify_open_mode", "notify_quiet", "notify_leads"];
  const clean = {};
  for (const k of allowed) if (k in (patch || {})) clean[k] = patch[k];
  // only the offered languages (lib/i18n.js LANGS; Ukrainian was removed on 2026-12-06)
  if ("lang" in clean && !I18N_LANGS.includes(clean.lang)) delete clean.lang;

  // logo_url: a real https:// Storage URL going forward (settings' upload
  // flow now uploads to the public-media bucket, see add-storage-media.sql,
  // instead of inlining a data: URL). Old rows saved before that change may
  // still carry a data: URL — keep accepting/re-saving one (capped, same
  // 300000-char ceiling as avatar_url below) so re-saving unrelated settings
  // doesn't silently wipe an existing company's logo; anything else invalid
  // clears the field rather than writing garbage.
  if ("logo_url" in clean) {
    clean.logo_url = cleanImageUrl(clean.logo_url)
      || (/^data:image\//i.test(clean.logo_url || "") ? String(clean.logo_url).slice(0, 300000) : "");
  }
  // crm_webhook_url: real https:// only, same shape check cleanImageUrl
  // already does (a URL, not necessarily an image, but the same
  // https://-and-length-cap rule applies) — sendCrmWebhook() re-checks this
  // again at call time regardless, this just keeps the stored value honest
  // for the Settings page to display back.
  if ("crm_webhook_url" in clean) clean.crm_webhook_url = cleanImageUrl(clean.crm_webhook_url);
  if ("notify_open_mode" in clean) clean.notify_open_mode = clean.notify_open_mode === "digest" ? "digest" : "instant";
  if ("notify_quiet" in clean) clean.notify_quiet = clean.notify_quiet === true;
  if ("notify_leads" in clean) clean.notify_leads = clean.notify_leads !== false;

  // RBAC: the calculation engine, subsidies and prosumer limit are the "hard
  // costs" — OWNER-ONLY. A Sales/Engineer/Manager can still save company identity,
  // but these financial fields are dropped server-side even if the UI is bypassed.
  // crm_webhook_url/_enabled belong on this list too: it's a destination for
  // every real lead/proposal/invoice event this company generates, so letting
  // any non-owner member repoint it is a real exfiltration path, not just a
  // cosmetic setting — the plan-gate below answers "can this plan use it at
  // all", not "who on this team may set where it points".
  // owner only when the profile was read and says so (lib/rbac.js isOwnerRow): a failed read is not an owner
  const isOwner = isOwnerRow(await A.from("profiles").select("role").eq("id", user.id).maybeSingle());
  if (!isOwner) {
    delete clean.engine; delete clean.subsidy_amount_ron; delete clean.prosumer_limit_kw; delete clean.rbac_enabled;
    delete clean.crm_webhook_enabled; delete clean.crm_webhook_url;
    // who the company is on paper: its name, legal details, IBAN, VAT and invoice prefix print on every
    // contract and proforma, so a member cannot repoint the IBAN clients are told to pay
    for (const k of ["name", "legal_name", "reg_no", "vat_no", "legal_address", "iban", "invoice_prefix", "vat_rate", "install_warranty_years"]) delete clean[k];
    // Pricing authority: how much of the company's margin a chat may give away.
    delete clean.negotiation;
  }
  // Stored exactly as lib/negotiation.js reads it: on/off, a capped ceiling.
  if ("negotiation" in clean) clean.negotiation = normalizePolicy(clean.negotiation);

  // Clamp the calculation inputs. The allowed-key filter above stopped unknown
  // COLUMNS, but nothing checked the VALUES — costPerKw 0 or horizon 0 saved
  // happily and produced quotes with a zero-cost system or an empty cash-flow
  // series. Bounds are generous; they only exclude the physically meaningless.
  if ("engine" in clean) clean.engine = cleanEngine(clean.engine);
  if ("subsidy_amount_ron" in clean) {
    const n = Number(clean.subsidy_amount_ron);
    clean.subsidy_amount_ron = Number.isFinite(n) ? Math.min(1000000, Math.max(0, n)) : 0;
  }
  if ("prosumer_limit_kw" in clean) {
    const n = Number(clean.prosumer_limit_kw);
    clean.prosumer_limit_kw = Number.isFinite(n) ? Math.min(1000, Math.max(0, n)) : 0;
  }

  // Graceful before add-company-invoicing.sql / add-install-warranty.sql /
  // add-proposal-nudges.sql / add-crm-webhook.sql run: PostgREST names the
  // exact missing column ("Could not find the 'X' column of 'companies' in
  // the schema cache") — drop only that one and retry, so a database that's
  // behind on ONE old migration doesn't lose every other optional field in
  // the same save, and a field whose own migration WAS run still gets
  // written. Capped at OPTIONAL_COLS.length retries (one per column, worst
  // case) so a genuinely different error can't loop forever.
  const core = { ...clean };
  let error;
  for (let attempt = 0; attempt <= OPTIONAL_COLS.length; attempt++) {
    ({ error } = await A.from("companies").update(core).eq("id", co.id));
    if (!error) break;
    const missing = OPTIONAL_COLS.find((k) => k in core && new RegExp(`'${k}'`).test(error.message || ""));
    if (!missing) break; // not a recognized missing-column error — stop retrying
    delete core[missing];
  }
  // A database from before add-ukrainian.sql refuses 'uk', 'UA' and 'UAH'.
  // Save the rest, and say what is missing instead of a raw constraint error.
  if (error && /companies_(lang|default_market|currency)_check/.test(error.message || "")) {
    for (const k of ["lang", "default_market", "currency"]) delete core[k];
    ({ error } = await A.from("companies").update(core).eq("id", co.id));
    if (!error) return { ok: true, partial: "ukraine_db" };
  }
  if (error) throw new Error(error.message);

  // Blame-shield: log exactly which hard-cost settings changed (old → new), so
  // the owner can see who altered the numbers instead of blaming the software.
  const num = (v) => Math.round(Number(v) || 0).toLocaleString("en-IE");
  const changes = [];
  if ("subsidy_amount_ron" in clean && +clean.subsidy_amount_ron !== +(co.subsidy_amount_ron || 0)) changes.push(`AFM subsidy ${num(co.subsidy_amount_ron)}→${num(clean.subsidy_amount_ron)} RON`);
  if ("prosumer_limit_kw" in clean && +clean.prosumer_limit_kw !== +(co.prosumer_limit_kw || 0)) changes.push(`prosumer limit ${num(co.prosumer_limit_kw)}→${num(clean.prosumer_limit_kw)} kW`);
  if ("engine" in clean) {
    const oe = co.engine || {}, ne = clean.engine || {};
    const F = [["costPerKw", "cost/kW €"], ["batteryCostPerKwh", "battery €/kWh"], ["baseYield", "yield kWh/kWp"], ["opexPct", "O&M %"], ["horizon", "horizon yr"], ["subsidyAmountMdl", "MD grant MDL"], ["quoteValidityDays", "validity days"]];
    for (const [k, label] of F) if (k in ne && +(ne[k] ?? 0) !== +(oe[k] ?? 0)) changes.push(`${label} ${num(oe[k])}→${num(ne[k])}`);
  }
  if (changes.length) {
    const summary = changes.slice(0, 4).join(", ") + (changes.length > 4 ? "…" : "");
    await logActivity(A, { companyId: co.id, kind: "sys", key: "act_settings_changed", params: { b: summary }, text: `Updated settings, <b>${escapeHtml(summary)}</b>`, actor: await currentActor(), link: "/settings" });
  }

  // Company identity (name, logo) and especially `lang` are read by the shared
  // (app) layout — the sidebar nav — and by every tab's server render. Bust the
  // whole app tree so a language change takes effect across the ENTIRE interface,
  // not just the Settings page. The client also calls router.refresh() to clear
  // its Router Cache for already-visited tabs.
  revalidatePath("/", "layout");
  return { ok: true };
}

/* ---------------- product catalog ---------------- */
const PRODUCT_KINDS = ["panel", "inverter", "battery", "mounting", "other"];

// Only allow an https image URL (or empty) — never javascript:/data: in a stored
// field that gets rendered as an <img src>. Length-capped.
function cleanImageUrl(u) {
  const s = String(u || "").trim().slice(0, 500);
  return /^https:\/\//i.test(s) ? s : "";
}

// Core fields that have always existed — safe to write even before the
// add-product-image.sql migration has run.
function cleanProduct(patch) {
  return {
    kind: PRODUCT_KINDS.includes(patch?.kind) ? patch.kind : "panel",
    brand: String(patch?.brand || "").slice(0, 80),
    model: String(patch?.model || "").slice(0, 80),
    spec: String(patch?.spec || "").slice(0, 60),
    unit_price: Math.max(0, Number(patch?.unit_price) || 0),
  };
}
function productWithImage(patch) {
  return { ...cleanProduct(patch), image_url: cleanImageUrl(patch?.image_url) };
}
// Full write incl. inventory (add-product-stock.sql). `track_stock` is the toggle;
// `stock` is physical units on hand (non-negative integer).
function productFull(patch) {
  return {
    ...productWithImage(patch),
    track_stock: !!patch?.track_stock,
    stock: Math.max(0, Math.round(Number(patch?.stock) || 0)),
  };
}
// Fullest write: adds the purchase price (add-product-cost.sql). `unit_price` is
// what the product is listed at; `cost_price` is what the installer pays for it,
// and the gap between them is the margin the catalog shows.
function productPriced(patch) {
  return { ...productFull(patch), cost_price: Math.max(0, Number(patch?.cost_price) || 0) };
}
// True when a write failed only because the image_url column isn't there yet, so
// the caller can retry with the core fields and degrade gracefully.
const missingImageCol = (e) => e && /image_url/i.test(e.message || "");
// True when the inventory columns aren't there yet (add-product-stock.sql not run).
const missingStockCol = (e) => e && /stock/i.test(e.message || "");
// True when the purchase-price column isn't there yet (add-product-cost.sql).
const missingCostCol = (e) => e && /cost_price/i.test(e.message || "");

// A curated starter catalog of real equipment RO/MD installers actually quote,
// with representative EUR unit prices (editable) and real product photos where a
// good one exists (others fall back to a kind icon in the UI). Loaded on demand
// from the Catalog tab so a new installer isn't staring at an empty library.
// Every starter product ships with a real, verified product photo (Unsplash /
// Wikimedia Commons, https). The installer swaps them for their own later.
const IMG = {
  panelGround:  "https://images.unsplash.com/photo-1509391366360-2e959784a276?auto=format&fit=crop&w=400&q=70",
  panelRoof:    "https://images.unsplash.com/photo-1613665813446-82a78c468a1d?auto=format&fit=crop&w=400&q=70",
  panelAerial:  "https://images.unsplash.com/photo-1497440001374-f26997328c1b?auto=format&fit=crop&w=400&q=70",
  inverterA:    "https://upload.wikimedia.org/wikipedia/commons/1/1c/SolarEdge-Inverter.jpg",
  inverterB:    "https://upload.wikimedia.org/wikipedia/commons/6/68/Onduleur_pour_photovolta%C3%AFque.jpg",
  inverterC:    "https://upload.wikimedia.org/wikipedia/commons/thumb/7/7a/Inverter_Fronius_%3D_Sunways_NT_6000-01ASD.jpg/500px-Inverter_Fronius_%3D_Sunways_NT_6000-01ASD.jpg",
  batteryTesla: "https://commons.wikimedia.org/wiki/Special:FilePath/Tesla%20Powerwall%202.jpg?width=400",
  batteryStack: "https://upload.wikimedia.org/wikipedia/commons/thumb/a/a3/Household_battery_storage.png/500px-Household_battery_storage.png",
  batteryHome:  "https://upload.wikimedia.org/wikipedia/commons/thumb/1/1d/Household_solar_energy_storage_system.jpg/500px-Household_solar_energy_storage_system.jpg",
  mountingRoof: "https://images.unsplash.com/photo-1559302504-64aae6ca6b6d?auto=format&fit=crop&w=400&q=70",
  mountingGnd:  "https://upload.wikimedia.org/wikipedia/commons/thumb/c/c6/Photovoltaic_mounting_system.jpg/500px-Photovoltaic_mounting_system.jpg",
  cableMc4:     "https://upload.wikimedia.org/wikipedia/commons/thumb/6/64/MC4_Connector_Front_and_Top_View.jpg/500px-MC4_Connector_Front_and_Top_View.jpg",
};
const STARTER_CATALOG = [
  { kind: "panel",    brand: "Jinko Solar",    model: "Tiger Neo N-type 60HL4", spec: "440 W",  unit_price: 82,   image_url: IMG.panelGround },
  { kind: "panel",    brand: "LONGi",          model: "Hi-MO 6 Explorer",       spec: "435 W",  unit_price: 85,   image_url: IMG.panelRoof },
  { kind: "panel",    brand: "Canadian Solar", model: "TOPHiKu6",               spec: "450 W",  unit_price: 88,   image_url: IMG.panelAerial },
  { kind: "inverter", brand: "Huawei",         model: "SUN2000-8KTL-M1",        spec: "8 kW hybrid",  unit_price: 1180, image_url: IMG.inverterA },
  { kind: "inverter", brand: "Deye",           model: "SUN-6K-SG04LP3",         spec: "6 kW hybrid",  unit_price: 980,  image_url: IMG.inverterB },
  { kind: "inverter", brand: "Fronius",        model: "Symo GEN24 10.0 Plus",   spec: "10 kW hybrid", unit_price: 1890, image_url: IMG.inverterC },
  { kind: "battery",  brand: "Tesla",          model: "Powerwall 2",            spec: "13.5 kWh", unit_price: 6900, image_url: IMG.batteryTesla },
  { kind: "battery",  brand: "Pylontech",      model: "US5000",                 spec: "4.8 kWh",  unit_price: 1480, image_url: IMG.batteryStack },
  { kind: "battery",  brand: "Huawei",         model: "LUNA2000-5-S0",          spec: "5 kWh",    unit_price: 2150, image_url: IMG.batteryHome },
  { kind: "mounting", brand: "K2 Systems",     model: "SingleRail set (per panel)", spec: "rail + clamps", unit_price: 42, image_url: IMG.mountingRoof },
  { kind: "mounting", brand: "Renusol",        model: "VarioSole+ end clamp set",   spec: "per panel",     unit_price: 9,  image_url: IMG.mountingGnd },
  { kind: "other",    brand: "Generic",        model: "DC cable + MC4 connectors",  spec: "per string",    unit_price: 35, image_url: IMG.cableMc4 },
];

/** Load the starter catalog into the company's library (one click from the
 *  Catalog tab). Returns the inserted rows so the UI can render them without a
 *  refetch. RLS scopes every row to the caller's own company. */
export async function seedStarterCatalog() {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect("/login");
  const co = await currentCompany();
  if (!co) throw new Error("no_company");
  const withImg = STARTER_CATALOG.map(p => ({ company_id: co.id, ...productWithImage(p) }));
  let { data, error } = await sb.from("products").insert(withImg).select("*");
  if (missingImageCol(error)) {  // pre-migration: seed without photos
    ({ data, error } = await sb.from("products")
      .insert(STARTER_CATALOG.map(p => ({ company_id: co.id, ...cleanProduct(p) }))).select("*"));
  }
  if (error) throw new Error(error.message);
  revalidatePath("/catalog");
  return data || [];
}

/** The caller's role — "owner" or "member". No profile row = the original owner
 *  (self-heal). Used to gate owner-only settings in the UI (server enforces too). */
export async function getMyRole() {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return "member";
  const A = (await import("./supabase.js")).supabaseAdmin();
  return isOwnerRow(await A.from("profiles").select("role").eq("id", user.id).maybeSingle()) ? "owner" : "member";
}

/* ---------------- individual user profile ---------------- */
// Personal details for the logged-in user (their own profile row only). Uses the
// service role scoped to the verified auth id because the profiles RLS policy
// recurses on a user-session read. Never lets a user change their own role.
export async function saveProfile(patch) {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect("/login");
  const co = await currentCompany();
  if (!co) throw new Error("no_company");
  const A = (await import("./supabase.js")).supabaseAdmin();
  const okTitle = ["sales", "engineer", "manager"];
  const fields = {
    name: String(patch?.name || "").slice(0, 120),
    phone: String(patch?.phone || "").slice(0, 40),
    avatar_url: cleanImageUrl(patch?.avatar_url) || (/^data:image\//i.test(patch?.avatar_url || "") ? String(patch.avatar_url).slice(0, 300000) : ""),
  };

  // Google-OAuth users can be profile-less (only email signup runs bootstrap), so
  // an UPDATE would silently touch 0 rows. Create the row if it's missing — this
  // user owns their own workspace. Retry without the newer columns if the
  // add-profile-fields migration hasn't run yet (name still persists).
  const { data: existing, error: readErr } = await A.from("profiles").select("id, role").eq("id", user.id).maybeSingle();
  if (readErr) throw new Error("profile_read_failed");
  // The job title decides what a person may see and do (lib/rbac.js): a member may not give themselves
  // "manager"; an owner sets titles from the team page, and their own here (a new row is the workspace's creator).
  if (okTitle.includes(patch?.title) && (!existing || existing.role === "owner")) fields.title = patch.title;
  let error;
  if (existing) {
    ({ error } = await A.from("profiles").update(fields).eq("id", user.id));
    if (error && /(phone|avatar_url|title|column|schema cache)/i.test(error.message || "")) {
      ({ error } = await A.from("profiles").update({ name: fields.name }).eq("id", user.id));
    }
  } else {
    const base = { id: user.id, company_id: co.id, email: user.email || "", role: "owner", name: fields.name };
    ({ error } = await A.from("profiles").insert({ ...base, ...fields }));
    if (error && /(phone|avatar_url|title|column|schema cache)/i.test(error.message || "")) {
      ({ error } = await A.from("profiles").insert(base));
    }
  }
  if (error) throw new Error(error.message);
  revalidatePath("/profile"); revalidatePath("/", "layout");
  return { ok: true };
}

/* ---------------- demo / sample data ---------------- */
const missingSampleCol = (e) => e && /sample/i.test(e.message || "");
const dropSample = (rows) => rows.map(({ sample, ...r }) => r);

// The activity table has no `sample` column, so we identify seeded feed rows by
// their exact text and remove them by that on clear (also cleans up leftovers
// from before this fix). Keep these texts identical in seed + clear.
const SAMPLE_ACTIVITY = [
  { kind: "won",  key: "act_won",         params: { b: "Casa Rusu, Chișinău" }, text: "Marked <b>Casa Rusu, Chișinău</b> as won" },
  { kind: "lead", key: "act_opened_hot",  params: { b: "Ion Popescu", title: "Vila Popescu, Chișinău", n: 4 }, text: "<b>Ion Popescu</b> opened “Vila Popescu, Chișinău” again, 4× total. Worth a call now." },
  { kind: "lead", key: "act_lead_widget", params: { b: "Natalia Cazacu" }, text: "New lead from the website widget: <b>Natalia Cazacu</b>" },
];
// texts an earlier version wrote, still cleared
const OLD_SAMPLE_TEXTS = ["<b>Ion Popescu</b> opened “Vila Popescu, Iași” again, 4× total. Worth a call now."];

/** Fill the workspace with a realistic sample pipeline so a live demo never
 *  shows an empty dashboard. Everything is flagged `sample:true` so it can be
 *  removed in one click. Degrades gracefully if the sample column isn't there
 *  yet (the rows just can't be auto-cleared until the migration runs). */
export async function seedSampleData() {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect("/login");
  const co = await currentCompany();
  if (!co) throw new Error("no_company");
  const now = Date.now();
  const ago = (d) => new Date(now - d * 86400000).toISOString();

  // examples from the workspace's own country, at the tariff in force there
  const lang = co.lang || "ro";
  const sources = await priceSources();
  const P = [
    { title: "Casa Rusu, Chișinău",     client_name: "Andrei Rusu",     market: "MD", kw: 8,  cons: 6000,  batt: true,  status: "won",   updated_at: ago(6),  created_at: ago(40) },
    { title: "Vila Popescu, Chișinău",  client_name: "Ion Popescu",     market: "MD", kw: 6,  cons: 4800,  batt: false, status: "sent",  updated_at: ago(5),  created_at: ago(12) },
    { title: "Pensiune Verde, Bălți",   client_name: "Maria Ciobanu",   market: "MD", kw: 12, cons: 9000,  batt: true,  status: "sent",  updated_at: ago(17), created_at: ago(26) },
    { title: "Casa Munteanu, Ialoveni", client_name: "Vlad Munteanu",   market: "MD", kw: 5,  cons: 4000,  batt: false, status: "won",   updated_at: ago(38), created_at: ago(62) },
    { title: "Fermă Solar, Orhei",      client_name: "Petru Lungu",     market: "MD", kw: 20, cons: 15000, batt: false, status: "draft", updated_at: ago(2),  created_at: ago(3) },
    { title: "Casa Rotaru, Chișinău",   client_name: "Elena Rotaru",    market: "MD", kw: 7,  cons: 5500,  batt: false, status: "lost",  updated_at: ago(72), created_at: ago(88) },
  ];
  const projRows = P.map(p => ({
    company_id: co.id, owner_id: user.id, sample: true, ...NEW_QUOTE_DEFAULTS, price: startingPrice(p.market, { title: p.title, ...sources }), yield_per_kwp: 1222, ...p,
  }));
  let pins = await sb.from("projects").insert(projRows).select("*");
  if (missingSampleCol(pins.error)) pins = await sb.from("projects").insert(dropSample(projRows)).select("*");
  if (pins.error) throw new Error(pins.error.message);
  const projects = pins.data || [];
  // example projects are never charged a fee per won project: only the server marks one (add-job-fees.sql)
  if (projects.length) await supabaseAdmin().from("projects").update({ is_sample: true }).in("id", projects.map((x) => x.id)).then(() => {}, () => {});

  // One sent quote gets a tracked proposal that's already been opened — lights up
  // the Opens column, the funnel, and the "Today" strip.
  const hot = projects.find(p => p.title.startsWith("Vila Popescu"));
  if (hot) {
    const snapshot = {
      title: hot.title, client: hot.client_name, address: "", kw: +hot.kw, price: +hot.price, cons: +hot.cons,
      batt: hot.batt, battKwh: 10, options: [], bom: [], costOverride: 0, market: hot.market,
      useMonthly: false, consMonthly: null, afmSubsidy: false, loanMonthly: 0,
      engine: await companyEngine(co),
    };
    await sb.from("proposals").insert({
      code: shortCode(), project_id: hot.id, company_id: co.id, snapshot,
      opens: 4, seconds: 214, last_open: ago(1), created_at: ago(5),
    });
  }

  const L = [
    { name: "Grigore Cebotari", phone: "+373 691 22 145", email: "",                          channel: "viber",    status: "new",       hot: true,  note: "battery" },
    { name: "Natalia Cazacu",   phone: "",                email: "natalia.cazacu@example.com",  channel: "facebook", status: "new",       hot: false, note: "form" },
    { name: "Sergiu Vasilache", phone: "+373 601 90 322", email: "",                          channel: "referral", status: "contacted", hot: false, note: "neighbour" },
    { name: "Dumitru Sîrbu",    phone: "+373 678 41 208", email: "",                          channel: "coldcall", status: "new",       hot: false, note: "spring" },
  ];
  const leadRows = L.map((l, i) => ({ company_id: co.id, source: "manual", sample: true, created_at: ago(i + 1), ...l, note: sampleNote(l.note, lang) }));
  let lins = await sb.from("leads").insert(leadRows);
  if (missingSampleCol(lins.error)) await sb.from("leads").insert(dropSample(leadRows));

  // A few feed entries so the activity feed reads as a real, active workspace.
  for (const a of SAMPLE_ACTIVITY) await logActivity(sb, { companyId: co.id, ...a });

  revalidatePath("/dashboard"); revalidatePath("/projects"); revalidatePath("/leads");
  return { ok: true };
}

/** Remove everything seedSampleData() added (proposals cascade with the project).
 *  Scoped to the caller's company via RLS; a no-op if the sample column is absent. */
export async function clearSampleData() {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect("/login");
  const co = await currentCompany();
  if (!co) throw new Error("no_company");
  for (const table of ["projects", "leads"]) {
    const { error } = await sb.from(table).delete().eq("company_id", co.id).eq("sample", true);
    if (error && !missingSampleCol(error)) { console.error("clear_sample:", table, error.message); throw new Error("clear_failed"); }
  }
  // Remove the seeded feed entries too (they have no sample column — match by text).
  await sb.from("activity").delete().eq("company_id", co.id).in("text", [...SAMPLE_ACTIVITY.map(a => a.text), ...OLD_SAMPLE_TEXTS]);
  revalidatePath("/dashboard"); revalidatePath("/projects"); revalidatePath("/leads");
  return { ok: true };
}

/** Add a product to the company's catalog. Returns the inserted row (with id)
 *  so the UI can append it without a refetch. RLS scopes to own company. */
export async function addProduct(patch) {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect("/login");
  const co = await currentCompany();
  if (!co) throw new Error("no_company");
  let { data, error } = await sb.from("products")
    .insert({ company_id: co.id, ...productPriced(patch) }).select("*").single();
  if (missingCostCol(error)) {  // pre add-product-cost.sql: drop the purchase price
    ({ data, error } = await sb.from("products")
      .insert({ company_id: co.id, ...productFull(patch) }).select("*").single());
  }
  if (missingStockCol(error)) {  // pre add-product-stock.sql: keep the photo, drop inventory
    ({ data, error } = await sb.from("products")
      .insert({ company_id: co.id, ...productWithImage(patch) }).select("*").single());
  }
  if (missingImageCol(error)) {  // pre-migration: save without the photo
    ({ data, error } = await sb.from("products")
      .insert({ company_id: co.id, ...cleanProduct(patch) }).select("*").single());
  }
  if (error) throw new Error(error.message);
  revalidatePath("/catalog");
  return data;
}

/** Edit a catalog product. RLS scopes to own company. */
export async function updateProduct(id, patch) {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect("/login");
  let { error } = await sb.from("products").update(productPriced(patch)).eq("id", id);
  if (missingCostCol(error)) {  // pre add-product-cost.sql: drop the purchase price
    ({ error } = await sb.from("products").update(productFull(patch)).eq("id", id));
  }
  if (missingStockCol(error)) {  // pre add-product-stock.sql: keep the photo, drop inventory
    ({ error } = await sb.from("products").update(productWithImage(patch)).eq("id", id));
  }
  if (missingImageCol(error)) {  // pre-migration: save without the photo
    ({ error } = await sb.from("products").update(cleanProduct(patch)).eq("id", id));
  }
  if (error) throw new Error(error.message);
  revalidatePath("/catalog");
}

/** Bulk-add products parsed from the installer's own CSV upload. Each row is
 *  re-normalized through the SAME productPriced()/cleanProduct() helpers
 *  addProduct() uses (never a separate, looser set of rules for a bulk
 *  write), and the same column-degrade cascade for a pre-migration table.
 *  Capped at 500 rows/call. Returns the inserted rows. RLS scopes every row
 *  to the caller's own company. */
export async function bulkAddProducts(rows) {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect("/login");
  const co = await currentCompany();
  if (!co) throw new Error("no_company");
  const list = (Array.isArray(rows) ? rows : []).slice(0, 500);
  if (!list.length) return [];
  let { data, error } = await sb.from("products")
    .insert(list.map((p) => ({ company_id: co.id, ...productPriced(p) }))).select("*");
  if (missingCostCol(error)) {  // pre add-product-cost.sql: drop the purchase price
    ({ data, error } = await sb.from("products")
      .insert(list.map((p) => ({ company_id: co.id, ...productFull(p) }))).select("*"));
  }
  if (missingStockCol(error)) {  // pre add-product-stock.sql: keep the photo, drop inventory
    ({ data, error } = await sb.from("products")
      .insert(list.map((p) => ({ company_id: co.id, ...productWithImage(p) }))).select("*"));
  }
  if (missingImageCol(error)) {  // pre-migration: save without the photo
    ({ data, error } = await sb.from("products")
      .insert(list.map((p) => ({ company_id: co.id, ...cleanProduct(p) }))).select("*"));
  }
  if (error) throw new Error(error.message);
  revalidatePath("/catalog");
  return data || [];
}

/** Remove a catalog product. RLS scopes to own company. */
export async function deleteProduct(id) {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect("/login");
  const { data, error } = await sb.from("products").delete().eq("id", id).select("id");
  if (error || !data?.length) return { error: "not_deleted" };
  revalidatePath("/catalog");
  return { ok: true };
}


/** Triage a lead: new → contacted → converted → archived. RLS scopes the write
 *  to the caller's company. Swallows the error if the `status` column isn't
 *  there yet (migration add-leads-status.sql), so the tab works before it runs. */
export async function setLeadStatus(id, status) {
  if (!["new", "contacted", "converted", "archived"].includes(status)) return;
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect("/login");
  const { data, error } = await sb.from("leads").update({ status }).eq("id", id).select("company_id, name").maybeSingle();
  // a database without the status column yet (add-leads-status.sql) keeps the tab working; any other failure is said
  if (error && !/status/i.test(error.message || "")) throw new Error(error.message);
  if (!error && !data) return { error: "not_found" };
  revalidatePath("/leads");
  if (data) await sendCrmWebhook(data.company_id, "lead.status_changed", { leadId: id, name: data.name, status });
}

/** A step ticked (or taken back) with no signal, sent when the signal is back (lib/offlineReplay.js); on screen the same
 *  change goes through changeJob (lib/changeActions.js), which asks first when it issues an invoice.
 *  @returns {Promise<object>} the merged install_progress map */
export async function setInstallStep(projectId, step, done, date = null) {
  return (await lateChange({ kind: "step", ids: [projectId], step, done: !!done, ...(date ? { date } : {}) })).progress;
}

/** Moldova's (or Ukraine's) grid-connection file on a quote, kept in install_progress.gridFile: the applicant's details
 *  (GridDetails.jsx), and a stage marked with no signal. On screen a stage goes through changeJob.
 *  @param {{ operator?: string, stage?: string, date?: string|null, details?: object }} patch
 *    date "YYYY-MM-DD" marks the stage done on that day; null clears it. */
export async function setGridFile(projectId, patch = {}) {
  return (await lateChange({ kind: "grid", ids: [projectId], patch })).progress.gridFile;
}

/** Not exported: runs a change that cannot be asked about any more; throws, so the caller keeps its old state. */
async function lateChange(change) {
  const ctx = await changeCtx();
  if (!ctx) redirect("/login");
  const r = await runChange(ctx, change, { confirmed: true, late: true });
  if (!r.ok) throw new Error(r.error);
  revalidatePath(`/projects/${change.ids[0]}`);
  revalidatePath("/dashboard");
  return r;
}

/** Edit a lead's contact details (name / email / phone), and optionally its
 *  address, note and site visit. RLS scopes the write to the caller's own
 *  company. Length-clamped; empty strings are allowed (clearing). */
export async function updateLead(id, patch) {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect("/login");
  const clean = {
    name:  String(patch?.name  || "").slice(0, 120),
    email: String(patch?.email || "").slice(0, 160),
    phone: String(patch?.phone || "").slice(0, 40),
  };
  // The note is optional in the patch, so only overwrite it when the caller
  // actually sent one — otherwise a save from a form that omits it would wipe
  // the origin note ("Requested the quote for …") the app wrote automatically.
  if (patch && "note" in patch) clean.note = String(patch.note || "").slice(0, 500);
  // Lets a phone-call lead (or one whose free-text address the widget couldn't
  // parse) get an address before "Generate offer" needs one.
  if (patch && "address" in patch) clean.address = String(patch.address || "").trim().slice(0, 200) || null;
  // where they came from, for the figures on channels
  if (CHANNEL_SET.has(patch?.channel)) clean.channel = patch.channel;
  // what they pay a month, in the market's currency: the offer is sized from it
  if (patch && "monthly_bill" in patch) clean.monthly_bill = cleanBill(patch.monthly_bill);
  // The site visit: an ISO instant, or null to cancel it.
  if (patch && "visit_at" in patch) {
    const v = patch.visit_at ? new Date(patch.visit_at) : null;
    clean.visit_at = v && !Number.isNaN(v.getTime()) ? v.toISOString() : null;
  }
  // The call-back day, "YYYY-MM-DD" or null (lib/leadCallback.js); a value that is not a day is left out.
  if (patch && "callback_on" in patch) {
    const d = cleanCallbackDay(patch.callback_on, mdDayKey(Date.now()));
    if (d !== undefined) clean.callback_on = d;
  }
  const missing = [];
  // a new address has a new place: the old pin would size the offer for the old roof
  if ("address" in clean) {
    const { data: was } = await sb.from("leads").select("address, lat, lon").eq("id", id).maybeSingle();
    if (was && was.lat != null && (was.address || "") !== (clean.address || "")) { clean.lat = null; clean.lon = null; }
  }
  let { error } = await sb.from("leads").update(clean).eq("id", id);
  if (error && missingColumn(error) === "monthly_bill") {
    // before add-lead-details.sql: save everything else, and say the bill was not kept
    delete clean.monthly_bill;
    missing.push("monthly_bill");
    ({ error } = await sb.from("leads").update(clean).eq("id", id));
  }
  if (error && /callback_on/i.test(error.message || "")) {
    // before add-lead-callback.sql: save everything else, and say the date was not kept
    delete clean.callback_on;
    missing.push("callback_on");
    ({ error } = await sb.from("leads").update(clean).eq("id", id));
  }
  if (error && /visit_at/i.test(error.message || "")) {
    // before add-lead-visits.sql: save everything else
    delete clean.visit_at;
    ({ error } = await sb.from("leads").update(clean).eq("id", id));
  }
  if (error && /address/i.test(error.message || "")) {
    // pre add-lead-details.sql: drop the one field that column can't take yet
    const { address, ...rest } = clean;
    ({ error } = await sb.from("leads").update(rest).eq("id", id));
  }
  if (error) return { ok: false, missing };
  revalidatePath("/leads");
  if ("visit_at" in clean || "callback_on" in clean || missing.length) revalidatePath("/dashboard");
  return { ok: true, missing };
}

/**
 * One step on the Contacte page (app/(app)/leads): answered, a visit booked, moved or cancelled, a call-back day, put away
 * or brought back. Everything the step changes is written at once, and what was there comes back, so "Undo" is the same
 * step the other way. RLS scopes the write to the caller's company.
 * @param {{ status?: string, visit_at?: string|null, callback_on?: string|null }} patch
 * @returns {Promise<{ ok: true, was: object } | { ok: false, needsDb?: true }>} needsDb: the date's column is not there yet; nothing was written
 */
export async function stepLead(id, patch) {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect("/login");
  const clean = cleanStep(patch, mdDayKey(Date.now()));
  if (!Object.keys(clean).length) return { ok: false };
  const { data: lead } = await sb.from("leads").select("*").eq("id", id).maybeSingle();
  if (!lead) return { ok: false };
  const { error } = await sb.from("leads").update(clean).eq("id", id);
  if (error) return /visit_at|callback_on/i.test(error.message || "") ? { ok: false, needsDb: true } : { ok: false };
  revalidatePath("/leads");
  revalidatePath("/dashboard");
  const was = Object.fromEntries(Object.keys(clean).map((k) => [k, k === "status" ? lead.status || "new" : lead[k] ?? null]));
  if (clean.status && clean.status !== was.status) await sendCrmWebhook(lead.company_id, "lead.status_changed", { leadId: id, name: lead.name, status: clean.status });
  return { ok: true, was };
}

/**
 * The day the installer comes back to an offer, set or cleared on the Oferte page (app/(app)/projects): until then it waits, on
 * the dashboard too (lib/dashboardMoves.js). It is the offer's own follow-up day, the one the editor has. RLS scopes the write
 * to the caller's company, and a salesperson only plans the offers they see (lib/projectAccess.js).
 * @param {string} id  @param {string|null} day  "YYYY-MM-DD", null to clear it
 * @returns {Promise<{ ok: true, was: string|null } | { ok: false }>} was: the day before, so "Undo" is the same step the other way
 */
export async function planOffer(id, day) {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect("/login");
  const d = cleanCallbackDay(day, mdDayKey(Date.now()));
  if (d === undefined) return { ok: false };
  const canSee = await projectVisibility(user, await currentCompany());
  const { data: p } = await sb.from("projects").select("id, owner_id, next_follow_up").eq("id", id).maybeSingle();
  if (!p || !canSee(p)) return { ok: false };
  const { error } = await sb.from("projects").update({ next_follow_up: d }).eq("id", id);
  if (error) return { ok: false };
  revalidatePath("/projects");
  revalidatePath("/dashboard");
  return { ok: true, was: p.next_follow_up || null };
}

/** Set or clear a lead's call-back day from one tap ("call back tomorrow", "move to tomorrow"): "YYYY-MM-DD" or
 *  null. RLS scopes the write to the caller's company. { ok:false, needsDb:true } before add-lead-callback.sql. */
export async function setLeadCallback(id, day) {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect("/login");
  const d = cleanCallbackDay(day, mdDayKey(Date.now()));
  if (d === undefined) throw new Error("bad_date");
  const { error } = await sb.from("leads").update({ callback_on: d }).eq("id", id);
  if (error && /callback_on/i.test(error.message || "")) return { ok: false, needsDb: true };
  if (error) throw new Error(error.message);
  revalidatePath("/leads");
  revalidatePath("/dashboard");
  return { ok: true };
}

/** The installer rang back as they said: the date is cleared and a new lead counts as contacted. */
export async function doneLeadCallback(id) {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect("/login");
  const { data: lead, error: readErr } = await sb.from("leads").select("*").eq("id", id).maybeSingle();
  if (readErr) throw new Error(readErr.message);
  if (!lead) return { ok: false };
  const patch = { callback_on: null, ...((lead.status || "new") === "new" ? { status: "contacted" } : {}) };
  let { error } = await sb.from("leads").update(patch).eq("id", id);
  if (error && /callback_on/i.test(error.message || "")) return { ok: false, needsDb: true };
  if (error && /status/i.test(error.message || "")) ({ error } = await sb.from("leads").update({ callback_on: null }).eq("id", id));
  if (error) throw new Error(error.message);
  revalidatePath("/leads");
  revalidatePath("/dashboard");
  if (patch.status) await sendCrmWebhook(lead.company_id, "lead.status_changed", { leadId: id, name: lead.name, status: "contacted" });
  return { ok: true };
}

/** A monthly bill as typed ("1 250", "1.250,50" is not guessed at): a positive number, or null. */
function cleanBill(v) {
  const n = Number(String(v ?? "").replace(/[\s\u00a0]/g, "").replace(",", "."));
  return Number.isFinite(n) && n > 0 ? Math.min(1_000_000, Math.round(n * 100) / 100) : null;
}

/** Add a lead by hand: the phone call, the walk-in, the neighbour's referral.
 *  Same row the widget writes, with source "manual" and the channel the
 *  installer picked, so attribution counts it like any other lead. Returns the
 *  new lead's id. RLS scopes the insert to the caller's company. */
export async function createLead(patch) {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect("/login");
  const co = await currentCompany();
  if (!co) throw new Error("no_company");
  const name = String(patch?.name || "").trim().slice(0, 120);
  if (!name) throw new Error("name_required");
  const base = {
    company_id: co.id, source: "manual", name,
    phone: String(patch?.phone || "").trim().slice(0, 40),
    email: String(patch?.email || "").trim().slice(0, 160),
    note: String(patch?.note || "").trim().slice(0, 500),
    hot: !!patch?.hot,
  };
  const channel = CHANNEL_SET.has(patch?.channel) ? patch.channel : null;
  const address = String(patch?.address || "").trim().slice(0, 200) || null;
  const bill = cleanBill(patch?.monthly_bill);
  const lat = Number(patch?.lat), lon = Number(patch?.lon);
  const placed = address && patch?.lat != null && patch?.lon != null && Math.abs(lat) <= 90 && Math.abs(lon) <= 180;
  // Everything we know, without the columns a workspace has not migrated yet (add-leads-status, add-leads-channel,
  // add-lead-details): only those are left out, one by one.
  const row = { ...base, status: "new", address, ...(channel ? { channel } : {}), ...(bill ? { monthly_bill: bill } : {}), ...(placed ? { lat, lon } : {}) };
  const newer = ["status", "address", "channel", "monthly_bill", "lat", "lon"];
  let data, error;
  for (let i = 0; i <= newer.length; i++) {
    ({ data, error } = await sb.from("leads").insert(row).select("id").single());
    const col = error && missingColumn(error);
    if (!col || !newer.includes(col) || !(col in row)) break;
    delete row[col];
  }
  if (error) throw new Error(error.message);
  await logActivity(sb, {
    companyId: co.id, kind: "lead", key: "act_lead_manual", params: { b: name },
    text: `New lead added by hand: <b>${escapeHtml(name)}</b>`,
    actor: await currentActor(), link: "/leads",
  });
  await sendCrmWebhook(co.id, "lead.created", { name, email: base.email, phone: base.phone, address, source: "manual" });
  revalidatePath("/leads");
  revalidatePath("/dashboard");
  return data?.id || null;
}

/** Tag a lead's marketing channel (website / facebook / … ) for attribution.
 *  Best-effort: no-op if the `channel` column isn't there yet (degrades to the
 *  auto-derived source in the UI until the migration runs). */
export async function setLeadChannel(id, channel) {
  // every channel the card offers (lib/leadChannels.js); Viber and Telegram were missing here and saved nothing
  if (!CHANNEL_SET.has(channel)) return;
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect("/login");
  const { error } = await sb.from("leads").update({ channel }).eq("id", id);
  if (error && !/channel/i.test(error.message || "")) throw new Error(error.message);
  revalidatePath("/leads");
}

/** Delete a lead outright (RLS scopes to own company). */
export async function deleteLead(id) {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect("/login");
  const { error } = await sb.from("leads").delete().eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/leads");
}

/** Turn a lead into a quote: create a project pre-filled with everything the
 *  lead already carries (lib/leadProject.js): its e-mail and address as they
 *  are, the roof's place and yield when they can be found, and a size from the
 *  bill. Link them, mark the lead converted, and return the new project id so
 *  the UI can open the editor. A lead that already has an offer returns it. */
export async function createProjectFromLead(id, { template = "" } = {}) {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect("/login");
  const co = await currentCompany();
  if (!co) redirect("/login");
  const { data: lead } = await sb.from("leads").select("*").eq("id", id).maybeSingle();
  if (!lead) throw new Error("lead_not_found");
  // the offer it already has, unless that offer was deleted since: the contact then gets a new one instead of a page that is not there
  if (lead.project_id) {
    const { data: has } = await sb.from("projects").select("id").eq("id", lead.project_id).maybeSingle();
    if (has) return has.id;
  }
  // started from a saved template: the system, the market and the price of electricity are the template's, the rest the client's
  const tpl = (template && (co.quote_templates || []).find((x) => x.id === template)) || null;
  const market = tpl?.market || co.default_market || "MD";
  const [{ data: products }, src] = await Promise.all([sb.from("products").select("*").eq("active", true), priceSources()]);
  // the tariff in force where the house is (lib/retailPrice.js); a price kept in the template stays, unless it is an earlier tariff's
  const price = tpl && Number(tpl.price) > 0 && !isOldDefaultPrice(market, tpl.price) ? Number(tpl.price)
    : startingPrice(market, { address: lead.address, title: lead.name, ...src });
  // the bill is typed in the market's own currency (RON, MDL, UAH), as on the estimate page
  const cur = (MARKETS[market] || MARKETS.MD).subsidyFx;
  const known = await fieldsFromLead(lead, {
    price, system: tpl, fx: Number(src.fx?.[cur]) || FX[cur] || 1, baseYield: Number((await companyEngine(co)).baseYield) || 1100,
    locate: (address) => geocode(address, { email: process.env.GEOCODER_EMAIL }),
    sun: (lat, lon) => getSolarYield(lat, lon, { angle: 35, aspect: 0, cache: pvgisDbCache(supabaseAdmin()) }),
    // the installer's own catalog when it has a panel and an inverter, else the starter kit (lib/quoteOptions.js)
    bom: (kw) => bomFor(kw, products || []),
  });
  // beside the recommended system, a smaller one and one with a battery, shown side by side on the offer
  const lang = co.lang || "ro";
  const options = !tpl && known.kw > 0 && known.cons > 0 && !known.batt ? alternatives(known.kw, known.cons, { essential: qft("opt_essential", lang), complete: qft("opt_complete", lang) }) : null;

  const base = {
    company_id: co.id, owner_id: user.id, market, ...NEW_QUOTE_DEFAULTS,
    kw: BLANK_QUOTE.kw,
    price,
    client_name: (lead?.name || "").slice(0, 120),
    // named after the client and the size it was given ("Ion Popescu, 6 kW"), lib/quoteTitle.js
    title: autoQuoteTitle({ client: lead?.name, kw: known.kw }, co.lang) || defaultQuoteTitle(co.lang),
  };
  // the language the lead read the estimate page in: their messages go out in it (add-grid-connection.sql)
  const langCol = I18N_LANGS.includes(lead.lang) ? { client_lang: lead.lang } : {};
  // one write; a column this database has not been given yet is left out, and only that one (lib/projectSave.js)
  let data = null;
  const { error } = await saveProjectRow(async (row) => {
    const r = await sb.from("projects").insert(row).select("id").single();
    data = r.data;
    return { error: r.error };
  }, { ...base, ...known, ...langCol, ...(options ? { options } : {}) },
  { optional: [...OPTIONAL_COLUMNS, "client_lang", "yield_per_kwp", "monthly_yield_shape", "notes"] });
  if (error) throw new Error(error.message);

  // Link the lead to its project and mark it converted. One update, not two: as separate writes the second could fail on its own,
  // leaving a lead linked to a project but still sitting in the "new" queue forever — converted in fact, unconverted in the UI.
  const { error: linkErr } = await sb.from("leads")
    .update({ project_id: data.id, status: "converted" }).eq("id", id);
  if (linkErr) console.error("[lead->project] link failed:", linkErr.message);
  await logActivity(sb, { companyId: co.id, kind: "quote", key: "act_quote_from_lead", text: "Quote created from a lead", actor: await currentActor(), link: `/projects/${data.id}` });
  revalidatePath("/leads"); revalidatePath("/projects");
  return data.id;
}

/**
 * "New offer" from the short window: the person on the phone becomes a contact, and the contact an offer already sized
 * from what they said, or with the system of a saved template (f.template). Never loses the contact: if only the offer
 * fails, says so, and it waits in Contacts.
 * @returns {Promise<{id: string}|{error: "name"|"contact"|"offer"}>}
 */
export async function startOffer(f) {
  if (!String(f?.name || "").trim()) return { error: "name" };
  let lead = null;
  try {
    lead = await createLead({ name: f.name, phone: f.phone, address: f.address, lat: f.lat, lon: f.lon, monthly_bill: f.monthly_bill, channel: f.channel });
  } catch (e) {
    if (String(e?.digest || "").startsWith("NEXT_REDIRECT")) throw e;
    console.error("[new offer] contact not saved:", e?.message || e);
    return { error: "contact" };
  }
  if (!lead) return { error: "contact" };
  try {
    return { id: await createProjectFromLead(lead, { template: String(f.template || "") }) };
  } catch (e) {
    if (String(e?.digest || "").startsWith("NEXT_REDIRECT")) throw e;
    console.error("[new offer] offer not made:", e?.message || e);
    return { error: "offer", lead };
  }
}

/** Save the current quote's core inputs as a reusable template (max 20).
 *  Stored on companies.quote_templates (JSONB); scoped to the caller's company. */
export async function saveQuoteTemplate(tpl) {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect("/login");
  const co = await currentCompany();
  if (!co) throw new Error("no_company");
  const list = Array.isArray(co.quote_templates) ? co.quote_templates.slice() : [];
  // a template with no market or price takes the market's own (Moldova by default), not Romania's 0.21
  const market = MARKETS[tpl?.market] ? tpl.market : "MD";
  // the day's tariff is not kept (null): a template then follows the next tariff change; a price the installer chose is
  const start = await newQuotePrice(market);
  const own = Number(tpl?.price) > 0 && !isOldDefaultPrice(market, tpl.price) && Math.abs(Number(tpl.price) - start) > 0.0005;
  list.push({
    id: shortCode(6),
    name: (String(tpl?.name || "Template")).slice(0, 40),
    kw: Number(tpl?.kw) || 6,
    market,
    batt: !!tpl?.batt,
    battKwh: tpl?.batt && Number(tpl?.battKwh) > 0 ? Number(tpl.battKwh) : null,
    price: own ? Number(tpl.price) : null,
    cons: Number(tpl?.cons) || 5000,
  });
  const A = (await import("./supabase.js")).supabaseAdmin();
  const { error } = await A.from("companies").update({ quote_templates: list.slice(-20) }).eq("id", co.id);
  if (error) throw new Error(error.message);
  revalidatePath("/projects");   // so the new template shows up on the Projects page immediately
  return { ok: true };
}

/** Remove a saved template by id. */
export async function deleteQuoteTemplate(id) {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect("/login");
  const co = await currentCompany();
  if (!co) return;
  const list = (Array.isArray(co.quote_templates) ? co.quote_templates : []).filter(t => t.id !== id);
  const A = (await import("./supabase.js")).supabaseAdmin();
  const { error } = await A.from("companies").update({ quote_templates: list }).eq("id", co.id);
  if (error) throw new Error(error.message);
  revalidatePath("/projects");
}

/** New quote pre-filled from a saved template (or blank if not found). */
export async function createProjectFromTemplate(templateId) {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect("/login");
  const co = await currentCompany();
  if (!co) redirect("/login");
  const tpl = (co.quote_templates || []).find(t => t.id === templateId);
  const market = (tpl?.market) || co.default_market || "MD";
  const { data, error } = await sb.from("projects").insert({
    company_id: co.id, owner_id: user.id, market, ...NEW_QUOTE_DEFAULTS,
    kw: tpl?.kw ?? 6,
    // a price kept in the template stays, unless it is the default of an earlier tariff
    price: await newQuotePrice(market, {}, tpl?.price),
    cons: tpl?.cons ?? 5000,
    batt: tpl?.batt ?? false,
    ...(tpl?.batt && Number(tpl?.battKwh) > 0 ? { batt_kwh: Number(tpl.battKwh) } : {}),
    title: tpl?.name || defaultQuoteTitle(co.lang),
  }).select("id").single();
  if (error) throw new Error(error.message);
  await logActivity(sb, { companyId: co.id, kind: "quote", key: "act_quote_created", text: "New quote created", actor: await currentActor(), link: `/projects/${data.id}` });
  revalidatePath("/projects");
  return data.id;
}

/** Duplicate a project: the client, the home and the system go into a fresh draft; nothing that happened to the original does. */
export async function duplicateProject(id) {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect("/login");
  const { data: p } = await sb.from("projects").select("*").eq("id", id).single();
  if (!p || !(await mayActOn(user, p))) return null;
  const lang = (await currentCompany())?.lang;
  const { data, error } = await sb.from("projects").insert({
    ...copyOfQuote(p),
    title: `${p.title || t("untitled", lang)} (${t("copy_suffix", lang)})`.slice(0, 200),
  }).select("id").single();
  if (error) throw new Error(error.message);
  return data.id;
}

/**
 * Portfolios (app/(app)/portfolios): quotes grouped as one investment for a
 * lender. RLS scopes every row to the caller's company; company_id defaults to
 * theirs in the database (supabase/add-portfolios.sql).
 */
export async function createPortfolio(formData) {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect("/login");
  const name = String(formData.get("name") || "").trim().slice(0, 160) || "Portfolio";
  const market = formData.get("market") === "UA" ? "UA" : "MD";
  const { data, error } = await sb.from("portfolios").insert({ name, market }).select("id").single();
  if (error || !data) throw new Error(error?.message || "portfolio_not_created");
  revalidatePath("/portfolios");
  redirect(`/portfolios/${data.id}`);
}

export async function deletePortfolio(id) {
  const sb = await supabaseServer();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) redirect("/login");
  if (!/^[0-9a-f-]{36}$/i.test(String(id))) throw new Error("bad_id");
  const { error } = await sb.from("portfolios").delete().eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/portfolios");
}
