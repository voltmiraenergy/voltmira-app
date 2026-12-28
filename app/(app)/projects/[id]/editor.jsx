"use client";
// app/(app)/projects/[id]/editor.jsx — the quote editor, powered by the shared
// engine. Autosaves to Supabase (debounced 600ms). PVGIS button pulls real yield
// for the address. Proposal button creates the tracked link. Visual language
// matches the live demo (editor grid, cards, bands, financing, modal).
//
// Batch 14 (2026-12-07): the quote is filled in five steps (steps/EditorSteps.jsx: client and home, consumption, system,
// price, offer), each input in one place, and every figure the inputs produce (price, system, production, payback,
// saving, the installer's margin) in one summary beside them (steps/SummaryPanel.jsx), once. This file keeps the
// quote's state, its saving and the actions; the steps only lay the inputs out.
import "../../dx.css";
import "./builder.css";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { supabaseBrowser } from "../../../../lib/supabase-browser.js";
import { saveProjectRow, NO_ROW } from "../../../../lib/projectSave.js";
import { createSaveQueue } from "../../../../lib/saveQueue.js";
import { offerState } from "../../../../lib/offerStateActions.js";
import { quoteMargin } from "../../../../lib/margin.js";
import { startingPrice, priceUpdate, operatorOf } from "../../../../lib/retailPrice.js";
import { regenerateProposal, saveQuoteTemplate, markProjectWon, offerPhone, issueInvoice } from "../../../../lib/actions.js";
import { sendOffer, feeHoldAnswer } from "../../../../lib/sendOffer.js";
import { isStandalone, openPdfInApp } from "../../../../lib/openPdf.js";
import { showPreparing } from "../../../../lib/preparingTab.js";
import { aiOn } from "../../../../lib/featureFlags.js";
import SiteDesigner from "../../../../components/SiteDesigner.jsx";
import BackLink from "../../../../components/BackLink.jsx";
import { productionPower } from "../../../../lib/gridPower.js";
import MoreMenu from "../../../../components/MoreMenu.jsx";
import { useBuyback } from "../../../../components/SurplusPanel.jsx";
import InstallChecklist from "./InstallChecklist.jsx";
import GridFile from "./GridFile.jsx";
import FoldColumn from "../../../../components/FoldColumn.jsx";
import StudioJobLine from "./StudioJobLine.jsx";
import WorkflowRail from "../../../../components/WorkflowRail.jsx";
import AddToPortfolio from "../../../../components/AddToPortfolio.jsx";
import SignedContract from "./SignedContract.jsx";
import ShareCard from "./ShareCard.jsx";
import LegalDocsModal from "./LegalDocsModal.jsx";
import FeeCard from "../../../../components/FeeCard.jsx";
import { ft as feeT } from "../../../../lib/feeText.js";
import { feeLei, FREE_JOBS } from "../../../../lib/jobFees.js";
import { useRouter } from "next/navigation";
import SiteRecord from "./SiteRecord.jsx";

// how many panels, inverters and batteries the quote sells, beside the serial numbers typed on site
const quoteCounts = (bom) => {
  const n = (k) => (Array.isArray(bom) ? bom : []).filter((l) => l?.kind === k).reduce((s, l) => s + (Number(l.qty) || 0), 0);
  return { panel: n("panel"), inverter: n("inverter"), battery: n("battery") };
};
import { quote, MARKETS, FX, effectiveConsumption } from "@voltmira/engine";
import { financials } from "../../../../lib/quoteAnalysis.js";
import { optionFigures } from "../../../../lib/offerOptions.js";
import { startYearOf, mdFeedInputs, offerPriceInput } from "../../../../lib/quoteInput.js";
import { t } from "../../../../lib/i18n.js";
import { dec } from "../../../../lib/decimals.js";
import { xt } from "../../../../lib/integrationText.js";
import { autoBom, recommendMount, findPanel } from "../../../../lib/supplierCatalog.js";
import { catalogBom } from "../../../../lib/quoteOptions.js";
import { fmtDate } from "../../../../lib/tz.js";
import { blendYields, fetchSideYield } from "../../../../lib/sideYield.js";
import { withLoss } from "../../../../lib/skyShare.js";
import { roofSummaryFor, roofForCount } from "../../../../lib/roofWiring.js";
import { matchSpec } from "../../../../lib/designCheck.js";
import { moneyFormatter, numFor } from "../../../../lib/money.js";
import { effectiveOfferCurrency, currencyOnMarketChange, betterCurrencyFor, normCurrency } from "../../../../lib/offerCurrency.js";
import { saveOutbox, readOutbox, clearOutbox, isNetworkError } from "../../../../lib/offline.js";
import LinkLabels from "../../../../components/LinkLabels.jsx";
import { ovt, changeText } from "../../../../lib/offerVersionText.js";
import { isPlaceholderTitle, nextAutoTitle } from "../../../../lib/quoteTitle.js";
import { panelPower, powerAgrees, powerPatch, sizeToTarget } from "../../../../lib/panelSizing.js";
import EditorSteps, { StepPane, StepFoot, useEditorStep } from "./steps/EditorSteps.jsx";
import SummaryPanel from "./steps/SummaryPanel.jsx";
import JobSummary from "./steps/JobSummary.jsx";
import ClientStep from "./steps/ClientStep.jsx";
import ConsumptionStep from "./steps/ConsumptionStep.jsx";
import SystemStep from "./steps/SystemStep.jsx";
import PriceStep from "./steps/PriceStep.jsx";
import OfferStep from "./steps/OfferStep.jsx";
import { Qi, t3 } from "./steps/shared.jsx";
import { st } from "./steps/text.js";

// System-size slider range — raised to 500 kW: Site Designer's own real,
// drawn-roof panel counts can land well past a "residential" size for a large
// commercial roof, and the slider must be able to show whatever it applied.
const KW_MIN = 2, KW_MAX = 500;

// `currency` is the WORKSPACE's (companies.currency); the offer may name its
// own (p.offerCurrency, null = follow the workspace), see lib/offerCurrency.js.
export default function Editor({ initial, engineSettings: E, prosumerLimitKw, lang, currency: workspaceCurrency = "EUR", team = [], catalog = [], proposalSentAt = null, companyName = "VoltMira", companyLogo = "", companyLegal = {}, signed = null, signedOffer = null, agreedFeed = null, canEditTechnical = true, vatRatePct = 0, cnedOn = false, loans = [], gridSub = null, jobFee = null, feeOpen = null, meName = "" }) {
  const tr = (k, v) => t(k, lang, v);
  const router = useRouter();
  const [p, setP] = useState({
    title: initial.title, client: initial.client_name, clientEmail: initial.client_email || "", address: initial.address,
    // Coordinates of the resolved address pick. Null until someone picks a
    // suggestion (or until add-project-coords.sql has been run); PVGIS then
    // uses them directly instead of re-geocoding the text every time.
    lat: initial.lat != null ? +initial.lat : null,
    lon: initial.lon != null ? +initial.lon : null,
    market: initial.market, status: initial.status,
    kw: +initial.kw, price: +initial.price, cons: +initial.cons,
    batt: initial.batt, battKwh: initial.batt_kwh != null ? +initial.batt_kwh : 10,
    options: Array.isArray(initial.options) ? initial.options : [],
    bom: Array.isArray(initial.bom) ? initial.bom : [],
    siteDesign: initial.site_design && typeof initial.site_design === "object" ? initial.site_design : {},
    loan: +initial.loan_monthly,
    yieldOverride: initial.yield_per_kwp ? +initial.yield_per_kwp : undefined,
    monthlyYieldShape: initial.monthly_yield_shape || undefined,
    useMonthly: initial.use_monthly, consMonthly: initial.cons_monthly,
    tariffMode: initial.tariff_mode || "flat",
    ownerId: initial.owner_id || null,
    nextFollowUp: initial.next_follow_up || "",
    notes: initial.notes || "",
    // Ukraine: outage length, what stays on, generator, Energy Credit term (UaPanel)
    uaPlan: initial.ua_plan && typeof initial.ua_plan === "object" ? initial.ua_plan : {},
    // The currency this offer is written in; null follows the workspace.
    offerCurrency: normCurrency(initial.offer_currency),
    // The installer's own price for this client, in EUR (supabase/add-offer-price.sql); 0 follows the rate in Settings.
    offerPrice: Number(initial.offer_price) > 0 ? +initial.offer_price : 0,
  });
  // The newest state, for handlers that run after an await (a PVGIS lookup, the designer closing):
  // merging into the render's copy of `p` would put back whatever was typed in the meantime.
  const pRef = useRef(null);
  if (pRef.current === null) pRef.current = p;
  // The status the database is known to hold. The autosave never writes a status it read at page
  // load: a client who signed meanwhile turned the job to won, and writing "sent" back undid it.
  const statusRef = useRef(initial.status);
  // Columns this database does not have yet (a migration not run): the autosave stops sending them (lib/projectSave.js)
  const missingCols = useRef(new Set());
  // What a market change did to the offer's currency, said once under the
  // selects: { kind: "switched" | "suggest", currency } (lib/offerCurrency.js).
  const [curNote, setCurNote] = useState(null);
  const [saved, setSaved] = useState("saved");     // saved | saving | error
  // the price typed for this offer could not be kept: the database has not had add-offer-price.sql yet
  const [priceNotKept, setPriceNotKept] = useState(false);
  // what went wrong with sending, the PDF or the sun data, said under the action buttons with the way to try again
  // ({ text, retry? }); it replaces the browser alerts and the failures that used to close a tab without a word
  const [flowMsg, setFlowMsg] = useState(null);
  const [pvgisBusy, setPvgisBusy] = useState(false);
  const [propUrl, setPropUrl] = useState(null);
  const [sendingVia, setSendingVia] = useState(null);   // "viber" | "wa" while the header's one-tap send works
  const [refreshing, setRefreshing] = useState(false);
  const [refreshMsg, setRefreshMsg] = useState(null);
  // Emailing the PDF: the recipient isn't stored on the project (only the client's
  // NAME is), so this always starts empty rather than guessing an address.
  const [emailTo, setEmailTo] = useState("");
  // Deposit % for the proforma. The invoice page has supported ?deposit= since
  // it was written, but nothing ever passed it — so the single most useful part
  // of a proforma (asking for money up front) was reachable only by hand-editing
  // the URL. 0 = invoice the full amount.
  const [invOpen, setInvOpen] = useState(false);
  // an invoice is for a signed job: on a quote not signed yet, "mark signed first" (lib/feeText.js sign_*)
  const [signAsk, setSignAsk] = useState(feeOpen === "sign");
  // a document refused for a job not signed (the documents window, the grid file) asks to mark it signed
  useEffect(() => {
    const ask = () => setSignAsk(true);
    window.addEventListener("vm-sign-needed", ask);
    return () => window.removeEventListener("vm-sign-needed", ask);
  }, []);
  const [signBusy, setSignBusy] = useState(false);
  // what the workflow rail last saved (a ticked step, a grid-file stage), so the
  // checklist and grid-file cards below show it without a reload
  const [railProg, setRailProg] = useState(null);
  // Which tab of a signed job is open: the job itself by default (that is what a signed job is opened for), the
  // quote otherwise; a fee link opens the job. Remembered per quote for this browser tab.
  const [view, setView] = useState(feeOpen || initial.status === "won" ? "job" : "offer");
  const viewKey = "vm_qview_" + initial.id;
  const pickView = (v) => {
    setView(v);
    try { sessionStorage.setItem(viewKey, v); } catch { /* not remembered, still switches */ }
    // switched from far down the page: back to the top of the new tab (the switch itself stays pinned)
    const panel = document.querySelector(".qb-pin");
    if (panel && panel.getBoundingClientRect().top < 0) panel.scrollIntoView({ block: "start" });
  };
  useEffect(() => {
    // after the first paint: the tab this browser had open on this quote, then a link's card
    const restore = () => {
      try {
        const saved = sessionStorage.getItem(viewKey);
        if (!feeOpen && (saved === "offer" || saved === "job")) setView(saved);
      } catch { /* storage blocked: the default tab */ }
      toHash();
    };
    // a link to a card (#portfolio), the fee asked for, or another part of the page asking: that card's tab
    const toHash = () => {
      try {
        const el = location.hash && document.querySelector(location.hash);
        if (el?.closest("#q-job")) setView("job");
        else if (el?.closest("#q-offer")) setView("offer");
      } catch { /* not a selector */ }
    };
    const toJob = () => setView("job");
    const ask = (e) => { if (e.detail === "job" || e.detail === "offer") setView(e.detail); };
    const first = setTimeout(restore, 0);
    window.addEventListener("hashchange", toHash);
    window.addEventListener("vm-fee-locked", toJob);
    window.addEventListener("vm-quote-view", ask);
    return () => {
      clearTimeout(first);
      window.removeEventListener("hashchange", toHash);
      window.removeEventListener("vm-fee-locked", toJob);
      window.removeEventListener("vm-quote-view", ask);
    };
  }, [viewKey, feeOpen]);
  // after the grid card sends or records a step the page is refreshed: what the server now holds replaces what the
  // rail last saved here, or the grid-file and checklist cards kept showing the stages from before
  useEffect(() => { setRailProg(null); }, [initial.install_progress]);
  const [legalDocsOpen, setLegalDocsOpen] = useState(false);
  const [legalTab, setLegalTab] = useState("contract");
  const [siteDesignerOpen, setSiteDesignerOpen] = useState(false);
  const [siteDesignApplying, setSiteDesignApplying] = useState(false);
  const [depPct, setDepPct] = useState(30);
  const [invTo, setInvTo] = useState("");
  const [invBusy, setInvBusy] = useState(false);
  const [invMsg, setInvMsg] = useState(null);
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailMsg, setEmailMsg] = useState(null);
  const [copied, setCopied] = useState(false);
  const [tplSaved, setTplSaved] = useState(false);
  const [tplOpen, setTplOpen] = useState(false);
  const [tplName, setTplName] = useState("");
  const [tplBusy, setTplBusy] = useState(false);
  const [disc, setDisc] = useState(6);   // % real discount rate, for NPV/LCOE
  // one save at a time, the newest last (lib/saveQueue.js); persist is defined below, so the queue reaches it through a ref
  const persistRef = useRef(null);
  const saver = useRef(null);
  if (saver.current === null) saver.current = createSaveQueue({ write: (next) => persistRef.current(next) });
  // the row's own updated_at after our last save: an edit kept while the page was closing is put back only on the row it was made on
  const rowStamp = useRef(initial.updated_at || null);
  // the client can still see an earlier version of the offer: what changed since (lib/offerStateActions.js), or null
  const [offerOld, setOfferOld] = useState(null);
  // the same, read whenever the quote is opened or saved, for the notice on the page: it was said only after pressing Send, so a price
  // changed after sending looked as if the client had it
  const [behind, setBehind] = useState(null);
  // the open step, kept in the address (#sistem); a link into a step opens it (steps/EditorSteps.jsx)
  const [step, goStep] = useEditorStep("client");
  // The power follows the panels (lib/panelSizing.js). An older quote whose typed power and panels disagreed when it was
  // opened is never moved on its own: the notice under the header asks which one stands.
  const [follow, setFollow] = useState(() => powerAgrees(+initial.kw, panelPower(initial.bom)));
  const [mmAnswered, setMmAnswered] = useState(false);
  // the client's own loan: on only when they take one (a quote no longer starts with an invented monthly payment)
  const [loanOn, setLoanOn] = useState(() => Number(initial.loan_monthly) > 0);

  function openTemplate() { setTplName(p.title || "Template"); setTplOpen(true); }
  async function saveTemplate() {
    const name = tplName.trim();
    if (!name) return;
    setTplBusy(true);
    try {
      await saveQuoteTemplate({ name, kw: p.kw, market: p.market, batt: p.batt, battKwh: p.batt ? p.battKwh : null, price: p.price, cons: p.cons });
      setTplOpen(false); setTplSaved(true); setTimeout(() => setTplSaved(false), 2200);
    } catch { /* non-fatal */ } finally { setTplBusy(false); }
  }

  // Moldova's exported surplus is bought back at the operator's published
  // monthly price, weighted by the months this system actually exports in — not
  // the market's flat constant. Same figure Studio and the bankability export
  // use, so an offer and its supporting documents never disagree.
  const buyback = useBuyback(Number(p.price) || 0.18, FX.MDL);
  const isMD = p.market === "MD";
  const isUA = p.market === "UA";
  // the versioned tariff rule in force today for this job's operator
  // (lib/tariffRules.js, E.tariffRules from companyEngine): the same price an
  // offer issued now freezes, so the screen and the offer agree
  const feed = useMemo(() => (isMD && agreedFeed ? agreedFeed : isMD
    ? mdFeedInputs({ install_progress: initial.install_progress, address: p.address, title: p.title }, E)
    : {}), [isMD, initial.install_progress, p.address, p.title, E, agreedFeed]);
  // who the client is (the Price step's support card): it decides how much of the use falls in daylight (engine USE_SHARES)
  const [clientKind, setClientKind] = useState(initial.client_kind || undefined);
  // Ukraine's green tariff ends with 2029, so the year the system starts decides
  // how many years of it the client gets (engine: startYear).
  const startYear = useMemo(() => startYearOf(initial.created_at), [initial.created_at]);

  // Quote price is driven by system size (kW × rate + battery), unless the installer typed their own price for
  // this client in the Price step (offerPriceInput, lib/quoteInput.js); the bill of materials is the installer's
  // cost, never a price override.
  const q = useMemo(
    () => quote({ ...p, startYear, clientKind, ...offerPriceInput(p.offerPrice), ...feed }, E),
    [p, E, feed, startYear, clientKind]);
  // the same system at the rate in Settings: what the typed price is compared with, and where "back to Settings" goes
  const rateGross = useMemo(
    () => (Number(p.offerPrice) > 0 ? quote({ ...p, startYear, costOverride: 0, ...feed }, E).e.grossCost : q.e.grossCost),
    [p, E, feed, startYear, q]);
  // Money in the OFFER's currency (by default the workspace's: lei in Moldova)
  // at today's rate; the engine and the stored quote stay in EUR
  // (lib/money.js). Every figure below, and every panel handed `fmt`, follows it.
  const offerCur = effectiveOfferCurrency(p.offerCurrency, workspaceCurrency, p.market);
  const fmt = moneyFormatter({ currency: offerCur, lang, fx: E?.fx });
  const nf = numFor(lang);
  const num = n => Math.round(Number(n) || 0).toLocaleString({ en: "en-GB", ro: "ro-RO", ru: "ru-RU", uk: "uk-UA" }[lang] || "en-GB");
  // not paid back within the years the offer is worked out for (Settings): "20+" when that is 20, it always read "25+"
  const yrs = n => n == null ? (Number(E.horizon) || 25) + "+" : n === 0 ? tr("pp_immediate") : nf(n, 1);
  // per-kWh prices need decimals, and 0.036 must not print as "0.04"
  const eurKwh = v => fmt.local ? fmt.perKwh(v) : "€" + Number(v).toFixed(3).replace(/0+$/, "").replace(/\.$/, "");
  // the system price per watt, in the offer's currency: "1,10 €/W", "21,78 lei/W"
  const perW = v => fmt.local ? `${nf(fmt.toLocal(v), 2)} ${fmt.unit}/W` : `${nf(v, 2)} €/W`;
  // The message that goes with the proposal link on Viber, WhatsApp and the share image.
  const shareMsg = tr("wa_message", { client: p.client || tr("your_client"), company: companyName, url: propUrl || "" });

  // How far the array overshoots what the client can actually use, and the size
  // that would roughly match their annual consumption. Honours the monthly
  // profile via the engine's own helper so the two never disagree.
  const consEff = Math.max(0, Number(effectiveConsumption(p)) || 0);
  const oversize = consEff > 0 ? q.e.prod0 / consEff : 0;
  const yieldPerKwp = Number(p.yieldOverride) || Number(E.baseYield) || 1100;
  const suggestKw = consEff > 0 ? consEff / yieldPerKwp : 0;

  /* ---- headline derivations for the System & investment card ---- */
  // Share of the client's OWN use the array covers (distinct from self-consumption,
  // which is the share of PRODUCTION used on site — see Donut).
  const coverage = consEff > 0 ? Math.min(1, (q.e.self * q.e.prod0) / consEff) : 0;
  // grossCost, NOT cost: €/W is the benchmark an installer checks against market
  // rates (~1.0-1.2 €/W), so it has to be the system price. Using the
  // after-grant figure rendered a subsidised 6 kW job at 0.38 €/W — a number
  // that looks broken next to any real quote.
  const costPerW = Number(p.kw) > 0 ? q.e.grossCost / (Number(p.kw) * 1000) : 0;
  // `rows` is cumulative cashflow seeded at -cost, so the final element is the
  // net profit over the horizon and lifetime savings = net + cost.
  const netProfit = q.e.rows.length ? q.e.rows[q.e.rows.length - 1] : 0;
  const lifetime = netProfit + q.e.cost;
  // What the grant knocked off: grossCost is the invoice, cost is out-of-pocket.
  const grants = Math.max(0, q.e.grossCost - q.e.cost);

  /* ---- commercial metrics: what payback alone doesn't answer ---- */
  const fin = useMemo(() => financials(q.e, q.e.grossCost, disc, E), [q.e, disc, E]);

  // Inputs for the battery sweep: the same project WITHOUT a battery, so the
  // curve measures what each added kWh is worth rather than re-stating the
  // current pick.
  const sweepBase = useMemo(() => {
    const { batt, battKwh, ...rest } = p;
    return { ...rest, startYear, clientKind, costOverride: 0, ...feed };
  }, [p, feed, startYear, clientKind]);
  // the other versions compared on the offer, at the prices the client will read (lib/offerOptions.js)
  const optFigs = useMemo(() => p.options.map((o) => (Number(o?.kw) > 0
    ? optionFigures({ ...p, startYear, clientKind, ...offerPriceInput(p.offerPrice), ...feed }, [o], E)[0] : null)),
    [p, E, feed, startYear, clientKind]);

  /* debounced autosave — MUST surface failure: a false "Saved" while the write
     was rejected (expired session, offline, RLS) silently loses the edit. */
  async function persist(next) {
    setSaved("saving");
    try {
      const sb = supabaseBrowser();
      // ONE write with every column (lib/projectSave.js): a column a migration has not added yet is left out, and only that one;
      // any other failure is a failure. It used to be one write plus nine unchecked ones, so "Saved" could show while the BOM,
      // the roof design or the coordinates were lost.
      const { error, dropped, rows } = await saveProjectRow((row) => sb.from("projects").update(row).eq("id", initial.id).select("id, updated_at"), {
        title: next.title, client_name: next.client, address: next.address,
        market: next.market,
        kw: next.kw, price: next.price, cons: next.cons,
        batt: next.batt,
        loan_monthly: next.loan,
        use_monthly: !!next.useMonthly,
        cons_monthly: (next.useMonthly && Array.isArray(next.consMonthly) && next.consMonthly.length === 12)
          ? next.consMonthly : null,
        yield_per_kwp: next.yieldOverride ?? null,
        monthly_yield_shape: next.monthlyYieldShape ?? null,
        owner_id: next.ownerId ?? null,
        next_follow_up: next.nextFollowUp || null,
        notes: next.notes ?? "",
        batt_kwh: next.battKwh,
        options: next.options,
        bom: next.bom,
        lat: next.lat ?? null, lon: next.lon ?? null,
        site_design: next.siteDesign || {},
        client_email: next.clientEmail || "",
        tariff_mode: next.tariffMode || "flat",
        ...(next.market === "UA" ? { ua_plan: next.uaPlan || {} } : {}),
        offer_currency: normCurrency(next.offerCurrency),
        offer_price: Number(next.offerPrice) > 0 ? Math.round(Number(next.offerPrice) * 100) / 100 : null,
      }, { skip: missingCols.current });
      setPriceNotKept(dropped.includes("offer_price") && Number(next.offerPrice) > 0);
      // a missing column stays missing until its migration runs: said once, and not sent again on every save
      for (const c of dropped) if (!missingCols.current.has(c)) { missingCols.current.add(c); console.warn(`${c} not stored: this database has not had its migration yet`); }
      // The one status change the editor makes itself, draft to sent when the offer goes out: written
      // only while the job is still a draft, so a job won, lost or signed meanwhile keeps its status.
      if (!error && next.status === "sent" && statusRef.current === "draft") {
        const { data: sr, error: se } = await sb.from("projects").update({ status: "sent" }).eq("id", initial.id).eq("status", "draft").select("updated_at");
        if (!se) statusRef.current = "sent";
        if (sr?.[0]?.updated_at) rowStamp.current = sr[0].updated_at;
      }
      // No signal: keep the edit on this device and save it when the signal
      // is back (lib/offline.js), instead of calling it a failure.
      if (error && isNetworkError(error)) { if (saveOutbox(initial.id, next)) { setSaved("device"); return false; } }
      // Ukraine before supabase/add-ukrainian.sql has run: the database still
      // refuses the UA market. Say that, not "check your connection".
      if (error && /projects_market_check/.test(error.message || "")) { setSaved("db"); return false; }
      // the database wrote no row: the sign-in has ended, or the quote was deleted or is no longer theirs. It answers without an error,
      // so this used to read "Saved" while every edit was lost. The edit is kept on this device until it can be saved.
      if (error?.message === NO_ROW) { saveOutbox(initial.id, next); setSaved("signin"); return false; }
      // "Saved" only now that everything this database can hold is written; the edit kept on the device is cleared only then
      setSaved(error ? "error" : "saved");
      if (error) { console.error("autosave failed:", error.message); return false; }
      if (rows?.[0]?.updated_at) rowStamp.current = rows[0].updated_at;
      clearOutbox(initial.id);
      return true;
    } catch (e) {
      if (isNetworkError(e) && saveOutbox(initial.id, next)) { setSaved("device"); return false; }
      setSaved("error");
      console.error("autosave threw:", e?.message || e);
      return false;
    }
  }
  useEffect(() => { persistRef.current = persist; });
  // Everything typed so far, in the database now. The offer, its PDF and the invoice are made from what the database holds, so each waits
  // for this first; when it cannot be saved nothing goes out, and the person is told why.
  async function saveNow() {
    if (!(await saver.current.flush())) throw new Error("not_saved");
  }
  // A quote that was just created has nothing in it yet: put the cursor in the client's name, so the
  // first thing typed lands there instead of after a click. Desktop only (a phone's keyboard would
  // cover the page the moment it opens), and never on a quote that already has a client.
  const clientRef = useRef(null);
  useEffect(() => {
    if (initial.client_name || !isPlaceholderTitle(initial.title)) return;
    if (typeof window === "undefined" || !window.matchMedia("(pointer: fine)").matches) return;
    clientRef.current?.focus({ preventScroll: true });
  }, [initial.id]); // eslint-disable-line react-hooks/exhaustive-deps
  // Edits made with no signal wait on the device (see persist). When this quote
  // opens with some still waiting, they are the engineer's latest: show them
  // and save them as soon as there is a network, now or when it comes back.
  useEffect(() => {
    const flush = () => {
      const box = readOutbox(initial.id);
      if (!box) return;
      // kept only in case the page closed before the save answered: once the row has moved on, that save (or a newer one) went through
      if (box.closing && box.stamp !== rowStamp.current) { clearOutbox(initial.id); return; }
      pRef.current = box.data;
      setP(box.data);
      setSaved(navigator.onLine === false ? "device" : "saving");
      saver.current.push(box.data);
      if (navigator.onLine !== false) saver.current.flush();
    };
    flush();
    window.addEventListener("online", flush);
    return () => window.removeEventListener("online", flush);
    // persist reads only initial.id and the edit it is handed
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initial.id]);
  function update(patch) {
    const prev = pRef.current;
    const next = { ...prev, ...patch };
    // a quote the app named follows its client and size ("Ion Popescu, 6 kW"); a typed title stays (lib/quoteTitle.js)
    if (!("title" in patch)) { const auto = nextAutoTitle(prev, next, lang); if (auto) next.title = auto; }
    pRef.current = next;
    setP(next); setSaved("saving");
    if (Object.keys(patch).some((k) => k !== "status")) setOfferOld(null);
    saver.current.push(next);
  }
  // Leaving within the 600 ms after the last keystroke used to lose it. Going to another page of the app saves it at once; closing the
  // tab or putting the phone away also keeps a copy on the device, in case the save does not get through.
  useEffect(() => {
    const queue = saver.current;
    const away = () => {
      if (!queue.dirty()) return;
      saveOutbox(initial.id, pRef.current, { closing: true, stamp: rowStamp.current });
      queue.flush();
    };
    const hidden = () => { if (document.visibilityState === "hidden") away(); };
    window.addEventListener("pagehide", away);
    document.addEventListener("visibilitychange", hidden);
    return () => {
      window.removeEventListener("pagehide", away);
      document.removeEventListener("visibilitychange", hidden);
      if (queue.dirty()) queue.flush();
    };
  }, [initial.id]);
  // side-by-side comparison options (max 2 alternatives beyond the base quote)
  const setOption = (i, patch) => update({ options: p.options.map((o, j) => j === i ? { ...o, ...patch } : o) });
  const addOption = () => { if (p.options.length < 2) update({ options: [...p.options, { label: "", kw: p.kw, battKwh: 0 }] }); };
  const removeOption = (i) => update({ options: p.options.filter((_, j) => j !== i) });
  // /projects/<id>?docs=contract (from the Documents page) opens the legal
  // documents straight on that tab.
  useEffect(() => {
    const d = new URLSearchParams(window.location.search).get("docs");
    if (d) { setLegalTab(d); setLegalDocsOpen(true); }
  }, []);

  // A row picked from Design Suggestions replaces whatever inverter line(s)
  // are already in the BOM — never adds a second, competing one alongside it.
  // Supplier-sourced, like autoBom's own lines: no productId, since this isn't
  // the installer's own stocked catalog.
  function applyInverterChoice(row) {
    const kept = (Array.isArray(p.bom) ? p.bom : []).filter((l) => l.kind !== "inverter");
    const line = {
      kind: "inverter", brand: row.inverter.brand, model: row.inverter.model,
      spec: `${row.inverter.kw} kW ${row.inverter.type}`,
      qty: row.count, unit_price: row.inverter.price, source: "supplier",
    };
    update({ bom: [...kept, line] });
  }

  // The design checks' one-click fixes (components/DesignChecks.jsx). Each changes one thing on the quote's first line of
  // that kind and nothing else: its quantity, its price and the rest of the line stay as the installer set them.
  const firstLine = (bom, kind) => bom.findIndex((l) => l?.kind === kind && (Number(l.qty) || 0) > 0);
  // the exact register model for a line whose own name was only close to it (the installer picked it)
  function setLineModel({ kind, brand, model }) {
    const bom = Array.isArray(pRef.current.bom) ? pRef.current.bom : [];
    const at = firstLine(bom, kind);
    if (at < 0 || !model) return;
    setBom(bom.map((l, i) => (i === at ? { ...l, brand: brand || l.brand, model } : l)));
  }
  // as many of the quote's inverter as end the clipping
  function setInverterQty(n) {
    const bom = Array.isArray(pRef.current.bom) ? pRef.current.bom : [];
    const at = firstLine(bom, "inverter");
    if (at < 0 || !(n >= 1)) return;
    setBom(bom.map((l, i) => (i === at ? { ...l, qty: Math.round(n) } : l)));
  }
  // as many panels as the quote's inverters take; a roof set to its own count follows the quote again, so the two agree
  function setPanelQty(n) {
    const cur = pRef.current;
    const bom = Array.isArray(cur.bom) ? cur.bom : [];
    const at = firstLine(bom, "panel");
    if (at < 0 || !(n >= 1)) return;
    const next = bom.map((l, i) => (i === at ? { ...l, qty: Math.round(n) } : l));
    const patch = { bom: next, ...powerPatch(next, { follow }) };
    // the roof follows the quote's new count; where that would leave a panel on no string, its sides are planned again
    // (lib/roofWiring.js roofForCount)
    const sd = cur.siteDesign;
    if (sd && Array.isArray(sd.planes) && sd.planes.length && sd.layout) {
      const nextSd = roofForCount(sd, { bom: next, kw: patch.kw ?? cur.kw, market: cur.market }, Math.round(n));
      if (nextSd && (sd.layout.fill !== "target" || nextSd.planes !== sd.planes)) patch.siteDesign = nextSd;
    }
    update(patch);
  }

  // Picking a different place invalidates a PVGIS yield fetched for the old one
  // — keeping it would quote this roof with another town's sunshine. Moving the
  // pin within ~1 km is the same PVGIS cache cell, so that keeps the yield.
  function pickAddress(a) {
    const moved = p.lat == null || p.lon == null
      || Math.abs(p.lat - a.lat) > 0.01 || Math.abs(p.lon - a.lng) > 0.01;
    update({
      address: a.address, lat: a.lat, lon: a.lng,
      ...(moved && p.yieldOverride ? { yieldOverride: undefined, monthlyYieldShape: undefined } : {}),
      ...operatorPrice(a.address),
    });
  }
  // An address typed by hand is another place until a suggestion is picked: the pin goes, and the sun data found for the old pin with it
  function typeAddress(s) {
    const cur = pRef.current;
    update({ address: s, lat: null, lon: null, ...(cur.lat != null && cur.yieldOverride ? { yieldOverride: undefined, monthlyYieldShape: undefined } : {}) });
  }
  // Premier Energy and FEE-Nord sell at different regulated prices: a quote still on the first one's price takes the other's when its
  // address moves to the other's area. A price the installer typed stays.
  function operatorPrice(address) {
    const cur = pRef.current;
    if (cur.market !== "MD") return {};
    const where = { title: cur.title, install_progress: initial.install_progress };
    const from = operatorOf({ ...where, address: cur.address }), to = operatorOf({ ...where, address });
    const src = { rules: E.tariffRules, fx: E.fx, ...where };
    if (from === to || Math.abs(Number(cur.price) - startingPrice("MD", { ...src, address: cur.address })) > 0.0015) return {};
    return { price: startingPrice("MD", { ...src, address }) };
  }
  // the app's own starting price from before the tariff of 27 November 2026, still on this quote (lib/retailPrice.js)
  const [oldPriceKept, setOldPriceKept] = useState(false);
  const newTariff = !oldPriceKept && (p.status === "draft" || p.status === "sent")
    ? priceUpdate({ market: p.market, price: p.price, address: p.address, title: p.title, install_progress: initial.install_progress }, { rules: E.tariffRules, fx: E.fx }) : null;

  // A side's fresh PVGIS yield has no shade in it: the side's saved shade, month by month, is taken off again
  // (lib/skyShare.js), so the quote never loses the shade the roof designer counted.
  function shadedAgain(s) {
    const w = Array.isArray(s.shadeLoss) ? withLoss(s, s.shadeLoss) : null;
    return w ? { ...s, ...w } : s;
  }

  async function fetchPVGIS() {
    if (!p.address && p.lat == null) { setFlowMsg({ text: tr("add_address") }); return; }
    setPvgisBusy(true);
    setFlowMsg(null);
    try {
      // a roof drawn side by side has the yield of those sides (their own pitch and facing, weighted by what each
      // holds); this button used to replace it with 35 degrees facing south and call it "this exact roof"
      const sides = (Array.isArray(p.siteDesign?.sides) ? p.siteDesign.sides : []).filter((s) => s.count > 0);
      if (sides.length && p.lat != null && p.lon != null) {
        const got = await Promise.all(sides.map(async (s) => shadedAgain({ ...s, ...(await fetchSideYield({ lat: p.lat, lon: p.lon, tiltDeg: s.tiltDeg, azimuthDeg: s.azimuthDeg })) })));
        const b = blendYields(got);
        if (b.yieldOverride) {
          update({ yieldOverride: b.yieldOverride, ...(b.monthlyYieldShape ? { monthlyYieldShape: b.monthlyYieldShape } : {}) });
          if (b.failed) setFlowMsg({ text: t3(lang, `Pentru ${b.failed} parte/părți nu s-au găsit date solare: randamentul le numără pe celelalte.`, `No solar data for ${b.failed} side(s): the yield counts the others.`, `Нет данных о солнце для скатов: ${b.failed}. В выработке учтены остальные.`, `Немає даних про сонце для схилів: ${b.failed}. У виробітку враховано решту.`) });
          return;
        }
      }
      // Coordinates from a picked address beat re-geocoding its text: the same
      // street name exists in several towns, and the text lookup can resolve to
      // a different one than the installer saw on the pin.
      const query = p.lat != null && p.lon != null
        ? `lat=${p.lat}&lon=${p.lon}`
        : `address=${encodeURIComponent(p.address)}`;
      const r = await fetch(`/api/pvgis?${query}`);
      const j = await r.json();
      if (j.yieldPerKwp) { setPvgisDown(false); update({ yieldOverride: j.yieldPerKwp, monthlyYieldShape: j.monthlyShape }); }
      // the service itself does not answer (it closes for days for maintenance): nothing to correct in the address
      else if (j.error === "pvgis_failed") { setPvgisDown(true); setFlowMsg({ text: st("pvgis_down", lang), retry: fetchPVGIS }); }
      else setFlowMsg({ text: tr("pvgis_fail"), retry: fetchPVGIS });
    } catch {
      setFlowMsg({ text: tr("pvgis_fail"), retry: fetchPVGIS });
    } finally { setPvgisBusy(false); }
  }

  // The solar data comes by itself (Studio review, 2026-12-20): a draft quote with a place on the map and no PVGIS yield yet
  // asks for it in the background as soon as the address is picked (or the quote opens), and quietly tries again later if
  // PVGIS does not answer: 4 tries, after 0 s, 8 s, 30 s and 90 s, never a message. A roof drawn side by side gets its
  // yield from its sides (the designer), not from this south-facing default, so it is left alone. The button stays for a
  // fresh lookup by hand, and a new place clears the old yield (pickAddress), which starts this again.
  const [pvgisTick, setPvgisTick] = useState(0);
  const [pvgisDown, setPvgisDown] = useState(false);   // the solar service did not answer: said in the System step, with what is used meanwhile
  const pvgisAuto = useRef({ key: "", tries: 0 });
  useEffect(() => {
    const cur = pRef.current;
    if (cur.lat == null || cur.lon == null || cur.yieldOverride || cur.status !== "draft") return;
    if ((Array.isArray(cur.siteDesign?.sides) ? cur.siteDesign.sides : []).some((x) => x.count > 0)) return;
    const key = `${Number(cur.lat).toFixed(5)},${Number(cur.lon).toFixed(5)}`;
    const auto = pvgisAuto.current;
    if (auto.key !== key) { auto.key = key; auto.tries = 0; }
    if (auto.tries >= 4) return;
    let gone = false;
    const timer = setTimeout(async () => {
      auto.tries += 1;
      let j = null;
      try { const r = await fetch(`/api/pvgis?lat=${cur.lat}&lon=${cur.lon}`); j = r.ok ? await r.json() : null; } catch { j = null; }
      if (gone) return;
      const now = pRef.current;
      const same = now.lat === cur.lat && now.lon === cur.lon && !now.yieldOverride;
      if (same && j?.yieldPerKwp) { setPvgisDown(false); update({ yieldOverride: j.yieldPerKwp, monthlyYieldShape: j.monthlyShape }); }
      else if (same) { setPvgisDown(true); setPvgisTick((n) => n + 1); }
    }, [0, 8000, 30000, 90000][auto.tries]);
    return () => { gone = true; clearTimeout(timer); };
  }, [p.lat, p.lon, p.yieldOverride, p.status, pvgisTick]); // eslint-disable-line react-hooks/exhaustive-deps

  // The Site Designer hands back a real, physical panel count per roof plane
  // (lib/roofLayout.js's fitPanels), each with its own drawn tilt/azimuth —
  // so this is the one place that actually exercises /api/pvgis's angle/
  // aspect params instead of always taking the route's 35°/south default.
  // Per-plane yields are combined panel-count-weighted into the single
  // yieldOverride/monthlyYieldShape the engine already consumes.
  // Lets the Site Designer preview real payback/ROI/CO2 for whatever kW its
  // current drawn layout implies — same engine call as the main quote above,
  // just with kw swapped for the layout's, so the two can never disagree.
  const computeSiteDesignQuote = useCallback((kw, extra) =>
    quote({ ...p, kw, startYear, clientKind, ...offerPriceInput(p.offerPrice), ...(extra || {}), ...feed }, E),
    [p, E, feed, startYear, clientKind]);

  // the roof side that holds most of the panels: the one the structural loads read (they read
  // the first side drawn, which on a roof with a small dormer drawn first was the wrong one)
  const mainPlane = useMemo(() => {
    const planes = Array.isArray(p.siteDesign?.planes) ? p.siteDesign.planes : [];
    const sides = Array.isArray(p.siteDesign?.sides) ? p.siteDesign.sides : [];
    const best = [...sides].sort((a, b) => (b.count || 0) - (a.count || 0))[0];
    return (best && planes.find((pl) => pl.id === best.id)) || planes[0] || null;
  }, [p.siteDesign]);

  async function applySiteDesignLayout(layout) {
    if (!layout || !layout.totalCount) return;
    setSiteDesignApplying(true);
    try {
      // each side's own yield: the designer already looked it up while it was open; any side still without one is
      // looked up now
      const results = await Promise.all(layout.perPlane.filter((pl) => pl.count > 0).map(async (pl) =>
        (pl.yieldPerKwp > 0 ? pl : shadedAgain({ ...pl, ...(await fetchSideYield(pl)) }))));
      const blend = blendYields(results);
      let patch = { kw: layout.kw };
      if (blend.yieldOverride) {
        patch.yieldOverride = blend.yieldOverride;
        if (blend.monthlyYieldShape) patch.monthlyYieldShape = blend.monthlyYieldShape;
      }
      // a side that got no solar data is counted in the roof's yield by the others: said, not dropped in silence
      if (blend.failed) setFlowMsg({ text: t3(lang, `Pentru ${blend.failed} parte/părți nu s-au găsit date solare: randamentul acoperișului le numără pe celelalte.`, `No solar data for ${blend.failed} side(s): the roof's yield counts the others.`, `Нет данных о солнце для скатов: ${blend.failed}. В выработке крыши учтены остальные.`, `Немає даних про сонце для схилів: ${blend.failed}. У виробітку даху враховано решту.`) });
      // the sides' own figures stay with the roof: the offer shows them
      if (Array.isArray(layout.sides)) patch.siteDesign = { ...(pRef.current.siteDesign || {}), sides: layout.sides };
      // The roof material the most panels actually sit on, so a building with
      // one small trapezoidal-sheet dormer and one large tile main roof still
      // gets the mount that matches where the array actually is.
      const dominantPlane = layout.perPlane.reduce((best, pl) => (!best || pl.count > best.count) ? pl : best, null);
      const roofType = dominantPlane?.roofType;
      const matchedMount = recommendMount(roofType);

      const bomArr = Array.isArray(p.bom) ? p.bom : [];
      const hasPanelLine = bomArr.some((l) => l.kind === "panel");
      patch.bom = hasPanelLine
        ? bomArr.map((l) => {
            if (l.kind === "panel") {
              // a different model brings its own rating and list price; the same model (by any of its names, lib/designCheck.js
              // matchSpec) keeps the installer's own name and price
              const cat = findPanel(layout.panelId);
              const same = (l.brand === layout.panelBrand && l.model === layout.panelModel) || (!!cat && matchSpec([cat], l) === cat);
              if (same) return { ...l, qty: layout.totalCount };
              return { ...l, qty: layout.totalCount, brand: layout.panelBrand, model: layout.panelModel, ...(cat ? { spec: `${cat.watt} W`, unit_price: cat.price } : {}) };
            }
            // Only swap an EXISTING mount line's product, never add or
            // remove one — an installer's custom BOM keeps its own shape.
            if (l.kind === "mounting" && matchedMount) return { ...l, brand: matchedMount.brand, model: matchedMount.model, spec: matchedMount.type, unit_price: matchedMount.eurPerKw };
            return l;
          })
        : bomArr.length === 0
          ? autoBom(layout.kw, p.battKwh, roofType).map((l) => l.kind === "panel" ? { ...l, qty: layout.totalCount } : l)
          : bomArr; // has other lines but no panel line, an unusual manual BOM; leave it rather than guess
      // the power is the panels the designer placed, read the same way as everywhere else (lib/panelSizing.js)
      Object.assign(patch, powerPatch(patch.bom, { follow }));
      update(patch);
      setSiteDesignerOpen(false);
    } finally {
      setSiteDesignApplying(false);
    }
  }

  // An offer is never sent without makes and models: a quote with no equipment gets the starter system (the
  // installer's catalog first, else the supplier catalog), saved before the offer is made and said in the share panel.
  const [equipNote, setEquipNote] = useState(false);
  const [makingOffer, setMakingOffer] = useState(false);
  async function ensureEquipment() {
    const cur = pRef.current;
    if (Array.isArray(cur.bom) && cur.bom.length) return;
    const battKwh = cur.batt ? Number(cur.battKwh) || 0 : 0;
    const bom = catalogBom(Number(cur.kw) || 0, battKwh, catalog) || autoBom(Number(cur.kw) || 0, battKwh);
    if (!bom?.length) return;
    const next = { ...cur, bom, ...powerPatch(bom, { follow }) };
    pRef.current = next; setP(next);
    saver.current.push(next);
    setEquipNote(true);
  }

  // an offer refused because the electricity price is not a price for one kWh (lib/priceRange.js) says so; anything else
  // keeps the message of the button that asked
  // refusals the installer fixes in the editor (no retry button): a price that is not one for a kWh, or a quote with no system yet
  const refused = (e) => e?.message === "price_range" || e?.message === "no_system";
  const offerFail = (e, fallback) => (e?.message === "price_range" ? tr("elec_price_offer") : e?.message === "no_system" ? st("no_system_offer", lang)
    : e?.message === "not_saved" ? st("not_saved_offer", lang) : /^fee_hold/.test(e?.message || "") ? feeT("e_hold_offers", lang) : fallback);
  // the offer's link, made from what is on screen now: the last edit is saved first. The link never changes and what it shows was fixed when
  // it was sent, so the state says whether the client still reads an earlier version.
  async function readyOffer() {
    await ensureEquipment();
    await saveNow();
    const code = await sendOffer(initial.id);
    const state = await offerState(initial.id).catch(() => null);
    const old = state?.changes?.length && !state.accepted ? state : null;
    setOfferOld(old);
    return { code, old };
  }

  async function makeProposal() {
    if (makingOffer) return null;
    setMakingOffer(true);
    setFlowMsg(null);
    try {
      const { code } = await readyOffer();
      setPropUrl(`${location.origin}/p/${code}`);
      if (pRef.current.status === "draft") update({ status: "sent" });
      return code;
    } catch (e) {
      setFlowMsg({ text: offerFail(e, tr("send_fail")), retry: refused(e) ? null : makeProposal });
      return null;
    } finally { setMakingOffer(false); }
  }

  // One tap from the header to the client's messenger, the way Moldovan
  // clients actually get links: makes (or reuses) the offer link, marks the
  // quote sent, and opens Viber or WhatsApp with the message and link written.
  // WhatsApp goes straight to the client's chat when their phone is known
  // (lib/actions.js offerPhone); Viber always lets you pick the contact.
  async function sendVia(app) {
    // the WhatsApp tab opens inside the click, before any await, or a phone's popup blocker eats it
    const tab = app === "wa" ? window.open("", "_blank") : null;
    setSendingVia(app);
    setFlowMsg(null);
    try {
      const { code, old } = await readyOffer();
      // the link would show the client an earlier version: the window with the link opens instead, with what changed and the way to update it
      if (old) { if (tab) tab.close(); setPropUrl(`${location.origin}/p/${code}`); return; }
      const phone = app === "wa" ? await offerPhone(initial.id).catch(() => "") : "";
      if (pRef.current.status === "draft") update({ status: "sent" });
      const msg = tr("wa_message", { client: p.client || tr("your_client"), company: companyName, url: `${location.origin}/p/${code}` });
      if (app === "wa") {
        const url = `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`;
        if (tab) { tab.opener = null; tab.location.href = url; } else window.location.href = url;
      } else {
        window.location.href = `viber://forward?text=${encodeURIComponent(msg)}`;
      }
    } catch (e) {
      if (tab) tab.close();
      setFlowMsg({ text: offerFail(e, tr("send_fail")), retry: refused(e) ? null : () => sendVia(app) });
    } finally {
      setSendingVia(null);
    }
  }

  // The link itself never changes (createProposal is idempotent by design —
  // never bait-and-switch a client), but everything the link SHOWS is frozen
  // at first-generate time. Edited the BOM, drawn the roof, changed the price
  // since then? Nothing reaches the client until this runs. Refuses server-side
  // once the client has actually accepted — see regenerateProposal's own comment.
  async function refreshProposal() {
    setRefreshing(true); setRefreshMsg(null);
    try {
      await ensureEquipment();
      await saveNow();
      const r = feeHoldAnswer(await regenerateProposal(initial.id));
      // the offer is now version n; the earlier ones are kept once add-proposal-versions.sql has run (lib/proposalVersions.js)
      const key = { saved: "upd_saved", needs_db: "upd_needs_db", failed: "upd_failed" }[r?.history];
      setRefreshMsg({ ok: r?.history === "saved", text: key ? ovt(key, lang, { n: r.version }) : tr("prop_refreshed") });
      setHistTick((n) => n + 1);
      setOfferOld(null);
      setFlowMsg(null);
    } catch (e) {
      setRefreshMsg({ ok: false, text: e.message === "already_accepted" ? tr("prop_refresh_accepted") : /^fee_hold/.test(e.message) ? feeT("e_hold_offers", lang) : offerFail(e, tr("prop_refresh_err")) });
    } finally {
      setRefreshing(false);
    }
  }

  const [histTick, setHistTick] = useState(0);
  useEffect(() => {
    if (p.status !== "sent" || saved !== "saved") return undefined;
    let alive = true;
    const id = setTimeout(async () => {
      const s = await offerState(initial.id).catch(() => null);
      if (alive) setBehind(s?.changes?.length && !s.accepted ? s : null);
    }, 900);
    return () => { alive = false; clearTimeout(id); };
  }, [p, saved, histTick, initial.id]);
  const behindText = p.status === "sent" && behind ? st("old_offer", lang, { list: behind.changes.map((ch) => changeText(ch, lang, nf)).join(", ") }) : "";

  // The preview (app/offer-preview/[id]): the offer and its PDF exactly as the client would receive them if sent now,
  // with the earlier versions. The tab opens inside the click (popup blockers), the last edit is saved first, then the
  // tab goes to the preview. Nothing is sent or recorded.
  async function openPreview() {
    const tab = window.open("", "_blank");
    showPreparing(tab, { title: ovt("preparing", lang), note: ovt("preparing_note", lang), lang });
    if (!(await saver.current.flush())) { if (tab) tab.close(); setFlowMsg({ text: st("not_saved_offer", lang), retry: openPreview }); return; }
    const url = `/offer-preview/${initial.id}`;
    if (tab) { tab.opener = null; tab.location.href = url; } else router.push(url);
  }

  // A tab opened inside the click (or a phone's popup blocker eats it) is blank while the PDF is made: it shows the logo writing itself and
  // a page being put together instead (lib/preparingTab.js).
  function preparing(tab) {
    showPreparing(tab, { title: tr("pdf_preparing"), note: tr("pdf_preparing_note"), lang });
  }

  async function downloadPdf() {
    // The installed app: the PDF opens in the app's own viewer, with an X and
    // Save (lib/openPdf.js). Opened like a page, it used to fill the app with
    // no way back.
    if (isStandalone()) {
      setFlowMsg(null);
      let code;
      try { code = (await readyOffer()).code; } catch (e) { setFlowMsg({ text: offerFail(e, tr("pdf_fail")), retry: refused(e) ? null : downloadPdf }); return; }
      if (pRef.current.status === "draft") update({ status: "sent" });
      openPdfInApp(`/api/proposal/${code}/pdf`, p.title || "");
      return;
    }
    // Open the tab synchronously, inside the click gesture, so mobile popup
    // blockers don't swallow it — they do when window.open runs after an await,
    // which is why "Download PDF" appeared to do nothing on a phone.
    const tab = window.open("", "_blank");
    preparing(tab);
    setFlowMsg(null);
    let code;
    try {
      // createProposal is idempotent (returns the existing code), so this does
      // NOT open the share modal — that's why it no longer mirrors "Generate".
      code = (await readyOffer()).code;
    } catch (e) {
      if (tab) tab.close();
      setFlowMsg({ text: offerFail(e, tr("pdf_fail")), retry: refused(e) ? null : downloadPdf });
      return;
    }
    if (pRef.current.status === "draft") update({ status: "sent" });
    // Clean, server-rendered PDF: headless Chromium with displayHeaderFooter:false,
    // so there's NO browser header/footer stamp (page title, URL, date) the way
    // a client-side window.print() leaves. Chromium is pre-warmed when the share
    // panel opens (see the effect below), so this is a short wait, and the tab
    // shows the actual PDF — saveable on desktop and on a phone.
    const url = `/api/proposal/${code}/pdf`;
    if (tab) tab.location.href = url; else window.location.href = url;
  }

  // Chromium's cold launch is ~3.5s. Kick it off when the share modal appears so
  // it finishes while the installer is still reading the link — fire-and-forget,
  // because a failed warm-up must never affect the UI.
  useEffect(() => {
    if (!propUrl && !invOpen) return;
    fetch("/api/proposal/warm", { method: "POST", keepalive: true }).catch(() => { });
  }, [propUrl, invOpen]);

  // Signed (from the rail, or before an invoice): record it (activity, CRM hook, the fee), then save the status
  // through this editor's own autosave, so a pending edit still waiting on its timer cannot write the old status back.
  async function markSigned() {
    await markProjectWon(initial.id);
    const next = { ...pRef.current, status: "won" };
    pRef.current = next;
    statusRef.current = "won";
    setP(next);
    saver.current.push(next);
    await saver.current.flush();
    router.refresh();
  }
  // an invoice is issued for a signed job; a quote still out asks to mark it signed first
  function openInvoice() {
    if (pRef.current.status === "won") setInvOpen(true);
    else setSignAsk(true);
  }

  // The PDF is of an issued invoice: Download issues it first (the one click that draws the number), then opens it.
  async function downloadProforma() {
    const w = window.open("", "_blank");
    preparing(w);
    setInvMsg(null);
    try {
      await saveNow();
      const r = await issueInvoice(initial.id, depPct);
      if (!r?.ok) throw new Error("issue");
      const url = `/api/projects/${initial.id}/invoice${depPct > 0 ? `?deposit=${depPct}` : ""}`;
      if (w) w.location.href = url; else window.open(url, "_blank", "noopener");
    } catch (e) {
      w?.close();
      setInvMsg({ ok: false, text: e?.message === "not_saved" ? st("not_saved_inv", lang) : tr("inv_issue_fail") });
    }
  }

  async function sendProforma() {
    if (!invTo.trim()) return;
    setInvBusy(true); setInvMsg(null);
    try {
      await saveNow();
      const r = await fetch(`/api/projects/${initial.id}/invoice`, {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ to: invTo.trim(), deposit: depPct }),
      });
      const d = await r.json().catch(() => ({}));
      if (r.ok) setInvMsg({ ok: true, text: tr("email_sent_to", { to: invTo.trim() }) });
      else setInvMsg({ ok: false, text: d.error === "email_not_configured" ? tr("email_off") : d.error === "demo_only" ? feeT("demo_only", lang) : tr("email_failed") });
    } catch (e) {
      setInvMsg({ ok: false, text: e?.message === "not_saved" ? st("not_saved_inv", lang) : tr("email_failed") });
    } finally { setInvBusy(false); }
  }

  async function sendByEmail() {
    const code = propUrl ? propUrl.split("/p/")[1] : null;
    if (!code || !emailTo.trim()) return;
    setEmailBusy(true); setEmailMsg(null);
    try {
      const r = await fetch(`/api/proposal/${code}/email`, {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ to: emailTo.trim() }),
      });
      const d = await r.json().catch(() => ({}));
      if (r.ok) setEmailMsg({ ok: true, text: tr("email_sent_to", { to: emailTo.trim() }) });
      else setEmailMsg({ ok: false, text: d.error === "email_not_configured" ? tr("email_off") : d.error === "fee_hold_offers" ? feeT("e_hold_offers", lang) : d.error === "demo_only" ? feeT("demo_only", lang) : tr("email_failed") });
    } catch {
      setEmailMsg({ ok: false, text: tr("email_failed") });
    } finally { setEmailBusy(false); }
  }

  const mkt = MARKETS[p.market] || MARKETS.RO;
  const prosumerWarn = mkt.prosumer && p.kw > prosumerLimitKw;

  // Proposal validity: a sent quote is valid for `quoteValidityDays` from when the
  // link was created; older = stale (panel/inverter prices drift — flag it).
  const validityDays = E.quoteValidityDays || 30;
  const validUntilDate = proposalSentAt ? new Date(new Date(proposalSentAt).getTime() + validityDays * 86400000) : null;
  const quoteStale = validUntilDate ? validUntilDate.getTime() < Date.now() : false;
  // app timezone, so this matches the date printed on the client's PDF
  const validUntilStr = validUntilDate ? fmtDate(validUntilDate, { en: "en-GB", ro: "ro-RO", ru: "ru-RU", uk: "uk-UA" }[lang] || "en-GB") : null;

  // Switching market pre-fills the electricity price with the new market's
  // regional default — but only when the user hasn't typed a custom price yet
  // (i.e. it still equals the old market's default).
  // The offer's currency follows the market by the same rule
  // (lib/offerCurrency.js): only while it is still on the default or on the old
  // market's own currency. Lei for a client in Ukraine is never right, so a lei
  // workspace switches the offer to hryvnia and says so; a euro workspace keeps
  // euro (a fair choice anywhere) and is offered the local currency in one click.
  function changeMarket(m) {
    const patch = { market: m };
    const src = { rules: E.tariffRules, fx: E.fx, address: p.address, title: p.title, install_progress: initial.install_progress };
    if (MARKETS[m] && Math.abs((p.price || 0) - startingPrice(p.market, src)) < 0.0015) patch.price = startingPrice(m, src);
    const c = currencyOnMarketChange({ offerCurrency: p.offerCurrency, workspaceCurrency, from: p.market, to: m });
    patch.offerCurrency = c.offerCurrency;
    setCurNote(c.note);
    update(patch);
  }
  function changeOfferCurrency(c) {
    setCurNote(null);
    update({ offerCurrency: normCurrency(c) });
  }
  // Under the selects: what a market change just did, or, for a quote still on
  // the default, a workspace currency that belongs to another country than the
  // client's (an older Ukrainian quote in a lei workspace).
  const curHint = curNote || (p.offerCurrency == null && betterCurrencyFor(offerCur, p.market)
    ? { kind: "mismatch", currency: betterCurrencyFor(offerCur, p.market) } : null);

  // A demo-style .check toggle row.

  // The margin behind the price, from the same bill-of-materials total BomCard shows.
  // without the VAT the installer passes on, and marked when the work itself is not among the costs (lib/margin.js)
  const mg = quoteMargin({ grossEur: q.e.grossCost, bom: p.bom, vatPct: vatRatePct });
  const materials = mg.costs, margin = mg.margin, marginPct = mg.pct;
  const clientLine = [p.client, String(p.address || "").split(",").slice(0, 2).join(",").trim()].filter(Boolean).join(", ");

  // The job's own cards (lib/jobFees.js fee, the install steps, on site, the grid file, the portfolio). In their
  // own tab once the job is signed or its grid file is under way; under the results before that.
  const gridShown = (isMD || isUA) && (p.status !== "draft" || !!initial.install_progress?.gridFile);
  const jobTab = p.status === "won" || gridShown;
  // each card that always draws something sits in a section with its own id, so the job's summary can lead to it (#job-grid ...)
  const signedShown = !!(signed && (signed.signature || signed.signerName));
  const jobCards = [
    signedShown && <div key="signed" id="job-signed" className="qj-sec"><SignedContract signed={signed} lang={lang} /></div>,
    /* VoltMira's fee for this job: what it will cost, free, on a statement, paid, or nothing when the client gave up (lib/jobFees.js) */
    jobFee && <div key="fee" id="job-fee" className="qj-sec"><FeeCard projectId={initial.id} lang={lang} status={p.status} state={jobFee} open={feeOpen}
      onGaveUp={() => { const next = { ...pRef.current, status: "lost" }; pRef.current = next; statusRef.current = "lost"; setP(next); }} /></div>,
    p.status === "won" && <div key="steps" id="job-steps" className="qj-sec"><InstallChecklist key={"steps" + (railProg ? JSON.stringify(railProg) : "init")} projectId={initial.id}
      initial={railProg || initial.install_progress} lang={lang} /></div>,
    /* The grid-connection file, Moldova's or Ukraine's: from the moment the offer is out (some installers apply
       for the approval before the client signs). */
    gridShown && <div key="grid" id="job-grid" className="qj-sec"><GridFile key={"grid" + p.market + (railProg?.gridFile ? JSON.stringify(railProg.gridFile) : "")} projectId={initial.id}
      market={p.market} address={[p.address, p.title].filter(Boolean).join(", ")}
      initial={(railProg || initial.install_progress)?.gridFile} lang={lang}
      client={{ client_name: p.client || "", client_email: p.clientEmail || "", address: p.address || "", client_kind: initial.client_kind || null }} submission={{ ...gridSub, installedKw: productionPower({ kw: p.kw, bom: p.bom, batt: p.batt, batt_kwh: p.battKwh }).kw }} /></div>,
    /* on site: checklist, serial numbers, photos and the client's signature, with no signal too (Phase 3) */
    p.status === "won" && <div key="site" id="job-site" className="qj-sec"><SiteRecord projectId={initial.id} companyId={initial.company_id} lang={lang} me={meName}
      clientName={p.client || ""} clientLang={initial.client_lang || null} quoteCounts={quoteCounts(p.bom)} /></div>,
    /* A signed job in Moldova or Ukraine goes into a portfolio for a lender (renders nothing otherwise). */
    <AddToPortfolio key="portfolio" projectId={initial.id} lang={lang} status={p.status} market={p.market} />,
    /* the Studio job this quote belongs to, when one is linked */
    <StudioJobLine key="studio" projectId={initial.id} kw={p.kw} lang={lang} />,
  ].filter(Boolean);
  // on a phone these job cards stay open (the fee, the install steps, the grid file, the on-site record); the
  // contract details, the portfolio and the Studio line fold (components/FoldColumn.jsx)
  const keepJobCard = (c) => /^(fee|steps|grid|site)/.test(String(c.key || ""));
  // A signed job (or one whose grid file is under way) has two pages, the quote and the job, laid out alike (2026-12-08): the cards
  // in the wide column, the summary beside them. The switch between them is pinned at the top.
  const jobSections = [
    signedShown && ["job-signed", st("js_signed", lang)],
    jobFee && ["job-fee", st("js_fee", lang)],
    p.status === "won" && ["job-steps", st("js_steps", lang)],
    gridShown && ["job-grid", st("js_grid", lang)],
    p.status === "won" && ["job-site", st("js_site", lang)],
  ].filter(Boolean);
  /* ---- the power from the panels (lib/panelSizing.js) ---- */
  const pp = useMemo(() => panelPower(p.bom), [p.bom]);
  const fromPanels = !!(pp && pp.known && pp.kwp > 0 && follow);
  // the equipment list changed: the power follows its panels
  const setBom = (bom) => update({ bom, ...powerPatch(bom, { follow }) });
  // "Putere țintă": the panel count for the power asked
  const setTarget = (v) => { const r = sizeToTarget(pRef.current.bom, v); if (r) update({ bom: r.bom, kw: r.kw }); };
  const setTypedKw = (v) => update({ kw: v });
  const takePanels = () => {
    const cur = panelPower(pRef.current.bom);
    setFollow(true); setMmAnswered(true);
    if (cur?.known && cur.kwp > 0) update({ kw: cur.kwp });
  };
  // the answer "keep" holds for these two figures, on this device: the question used to come back at every opening of the quote
  const mmKey = `voltmira_kw_kept_${initial.id}`, mmPair = `${Number(p.kw)}|${pp?.kwp ?? 0}`;
  const [mmKept, setMmKept] = useState("");
  useEffect(() => { try { setMmKept(localStorage.getItem(mmKey) || ""); } catch { /* asked again */ } }, [mmKey]);
  const keepTyped = () => { setMmAnswered(true); setMmKept(mmPair); try { localStorage.setItem(mmKey, mmPair); } catch { /* asked again next time */ } };
  // never on a signed job: its power is what the client signed
  const mismatch = p.status !== "won" && !mmAnswered && mmKept !== mmPair && !follow && pp?.known && pp.kwp > 0 && !powerAgrees(p.kw, pp);
  const mainPanel = pp?.lines?.length ? pp.lines.reduce((a, b) => (b.qty * b.watt > a.qty * a.watt ? b : a), pp.lines[0]) : null;

  // what each step needs before it counts as filled: its number turns green (no tick)
  const sent = !!(proposalSentAt || propUrl || p.status !== "draft");
  // A new quote starts at the database's 5,000 kWh (supabase/schema.sql). Left there, the step reads "to check", never done:
  // an offer must not go out on a consumption nobody looked at.
  const consDefault = !p.useMonthly && Number(p.cons) === 5000;
  // a new quote opens empty (lib/newQuote.js BLANK_QUOTE): 0 kW reads "choose the system", never a 0 lei offer
  const noSystem = !(Number(p.kw) > 0);
  const done = {
    client: !!String(p.client || "").trim() && (p.lat != null || !!String(p.address || "").trim()),
    consum: consEff > 0 && Number(p.price) > 0 && !consDefault,
    sistem: !!(pp?.known && pp.count > 0) && (Array.isArray(p.bom) ? p.bom : []).some((l) => l?.kind === "inverter"),
    pret: materials > 0,
    oferta: sent,
  };
  const openHistory = () => {
    goStep("oferta", { scroll: false });
    setTimeout(() => document.getElementById("offer-history")?.scrollIntoView({ block: "start" }), 30);
  };
  const toCosts = () => {
    goStep("sistem", { scroll: false });
    setTimeout(() => document.getElementById("bom")?.scrollIntoView({ block: "start" }), 30);
  };

  // where the job is in the workflow and the one next thing to do (lib/workflow.js): in the Offer step while the offer is
  // out, at the head of the Job tab once the job is signed; one instance, so #workflow always finds it
  const rail = (
    <WorkflowRail projectId={initial.id} lang={lang} status={p.status} hideSend
      onAction={async (a) => {
        if (a.type === "send" || a.type === "copy_link") { makeProposal(); return true; }
        if (a.type === "invoice") { openInvoice(); return true; }
        if (a.type === "won") { await markSigned(); return true; }
        return false;
      }}
      onChange={({ installProgress, gridFile }) => {
        if (installProgress || gridFile) setRailProg((cur) => ({
          ...(cur || initial.install_progress || {}),
          ...(installProgress || {}),
          ...(gridFile ? { gridFile } : {}),
        }));
      }} />
  );

  // what every step reads: the quote, its money format and the editor's own handlers
  const c = {
    consDefault,
    lang, tr, p, pRef, update, fmt, nf, num, yrs, E, q, initial, team, catalog, canEditTechnical,
    clientRef, pickAddress, typeAddress, optFigs, clientKind, setClientKind, pvgisDown, makingOffer, feedEur: feed.feedOverride, openDesigner: () => setSiteDesignerOpen(true), changeMarket, changeOfferCurrency, curHint, offerCur, workspaceCurrency,
    designRoof: () => setSiteDesignerOpen("auto"), setLineModel, setInverterQty, setPanelQty,
    prosumerWarn, prosumerLimitKw,
    consEff, mkt, isMD, isUA, buyback, sweepBase, applyInverterChoice, fetchPVGIS, pvgisBusy, mainPlane, oversize, suggestKw, eurKwh,
    pp, follow, setBom, setTarget, setTypedKw, takePanels, KW_MIN, KW_MAX,
    fin, disc, setDisc, lifetime, netProfit, grants, vatRatePct, setOption, addOption, removeOption, loanOn, setLoanOn,
    rateGross, priceNotKept, noSystem,
    cnedOn, validityDays, validUntilStr, quoteStale, proposalSentAt, openPreview, makeProposal, sendVia, sendingVia, histTick, rail, jobTab, jobCards, sent, behindText, refreshProposal, refreshing, refreshMsg,
  };

  const viewTabs = jobTab ? (
    <div className="qb-switch" role="tablist" aria-label={tr("q_views_label")}>
      {[["offer", tr("q_view_offer")], ["job", tr("q_view_job")]].map(([id, label]) => (
        <button key={id} type="button" role="tab" id={"q-tab-" + id} aria-selected={view === id} aria-controls={"q-" + id}
          onClick={() => pickView(id)}>{label}</button>
      ))}
    </div>
  ) : null;
  // the job's summary: what it is worth, the system, the client and where, and when it was signed or sent
  const dateLoc = { en: "en-GB", ro: "ro-RO", ru: "ru-RU", uk: "uk-UA" }[lang] || "en-GB";
  const jobWhen = signed?.acceptedAt ? { signed: true, date: fmtDate(signed.acceptedAt, dateLoc) }
    : proposalSentAt ? { signed: false, date: fmtDate(proposalSentAt, dateLoc),
      valid: p.status !== "won" && p.status !== "lost" && validUntilStr ? tr("q_valid_until", { d: validUntilStr }) + (quoteStale ? ", " + tr("q_stale").toLowerCase() : "") : "" }
    : null;
  const jobValue = noSystem ? st("sum_empty", lang) : fmt(q.e.cost);
  const jobValueSub = grants > 0 ? st("sum_grant", lang, { v: fmt(q.e.grossCost) }) : costPerW > 0 ? perW(costPerW) : "";

  return (
    <div className="qb">
      <header className="qb-head">
        <BackLink href="/projects">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5 8 12l7 7" /></svg>
          {tr("nav_projects")}
        </BackLink>
        <div className="qb-head-main">
          <div className="qb-id">
            <div className="qb-title-row">
              {/* A hidden copy of the title sizes the field (see .qb-title-wrap), so the
                  status and save state sit right after the name at any length. */}
              <span className="qb-title-wrap" data-value={p.title || " "}>
                <input className="proj-title qb-title" value={p.title} aria-label={tr("col_project")} size={1}
                  onChange={e => update({ title: e.target.value })} />
              </span>
              <span className={"chip static " + p.status}>{tr("st_" + p.status)}</span>
              <span className={"qb-saved s-" + saved} role="status">
                {saved === "saving" ? tr("saving") : saved === "error" ? tr("save_failed") : saved === "device" ? tr("saved_device") : saved === "db" ? tr("save_needs_ua_db") : saved === "signin" ? st("save_signin", lang) : tr("saved")}
                {(saved === "error" || saved === "signin") && (
                  <button className="btn sm danger" style={{ marginLeft: 8 }} onClick={() => { saver.current.push(pRef.current); saver.current.flush(); }}>{tr("retry")}</button>
                )}
                {saved === "signin" && <a className="btn sm ghost" style={{ marginLeft: 6 }} href="/login" target="_blank" rel="noopener">{st("signin", lang)}</a>}
              </span>
            </div>
            <p className="qb-sub">
              {clientLine}
              {/* once the client has signed, the offer's validity no longer matters */}
              {proposalSentAt && p.status !== "won" && p.status !== "lost" && (
                <span className={"qb-valid" + (quoteStale ? " stale" : "")}>
                  {tr("q_valid_until", { d: validUntilStr })}{quoteStale ? ", " + tr("q_stale").toLowerCase() : ""}
                </span>
              )}
            </p>
            {behindText && step !== "oferta" && <p className="qb-behind" role="status">{behindText} <button type="button" onClick={refreshProposal} disabled={refreshing}>{refreshing ? tr("prop_refreshing") : ovt("upd_btn", lang)}</button></p>}
            {/* the client's loan applications from this offer (docs/FINANCING.md) */}
            {loans.length > 0 && (
              <p className="qb-loans">{loans.map((l) => <span key={l.id} className={"qb-loan s-" + l.status}>{l.text}</span>)}</p>
            )}
          </div>
          {/* two actions and one menu: preview, send, and the rest (template, PDF, invoice, documents, history); Viber and WhatsApp
              are in the Offer step and in the window sending opens */}
          <div className="qb-actions">
            {tplOpen && (
              <span className="qb-tpl">
                <input autoFocus className="input" value={tplName} maxLength={40}
                  onChange={e => setTplName(e.target.value)}
                  onKeyDown={e => { if (e.key === "Enter") saveTemplate(); if (e.key === "Escape") setTplOpen(false); }}
                  placeholder={tr("tpl_name_ph")} aria-label={tr("tpl_save")} />
                <button className="btn primary sm" disabled={tplBusy || !tplName.trim()} onClick={saveTemplate}>{tr("tpl_save_confirm")}</button>
                <button className="btn ghost sm" onClick={() => setTplOpen(false)} aria-label={tr("tpl_cancel")}>✕</button>
              </span>
            )}
            <button type="button" className="btn ghost qb-prev" onClick={openPreview} title={ovt("btn_preview_t", lang)}><Qi d="eye" />{ovt("btn_preview", lang)}</button>
            {/* hidden on the Offer step, which has its own, and on a phone, where sending comes last, after the steps */}
            <button type="button" className={"btn amber qb-go" + (step === "oferta" ? " is-here" : "")} onClick={makeProposal} disabled={makingOffer} aria-busy={makingOffer}><Qi d="link" w={2.2} />{st("send", lang)}</button>
            <MoreMenu text={st("more", lang)} label={tr("more_actions")} items={[
              { label: tplSaved ? tr("tpl_saved") : tr("tpl_save"), onClick: openTemplate },
              { label: tr("dl_pdf"), onClick: downloadPdf },
              { label: tr("inv_button"), onClick: openInvoice },
              { label: tr("ld_open"), onClick: () => { setLegalTab("contract"); setLegalDocsOpen(true); } },
              { label: st("m_hist", lang), onClick: openHistory },
            ]} />
          </div>
          {flowMsg && (
            <p className="qb-flow-msg" role="alert">
              <span>{flowMsg.text}</span>
              {flowMsg.retry && <button type="button" className="btn ghost sm" onClick={() => { const again = flowMsg.retry; setFlowMsg(null); again(); }}>{tr("try_again")}</button>}
              <button type="button" className="qb-flow-x" onClick={() => setFlowMsg(null)} aria-label={tr("close")}>✕</button>
            </p>
          )}
        </div>
      </header>

      {/* an older quote whose power and panels disagree: the installer says which one stands, once */}
      {mismatch && (
        <div className="qs-mm" role="status">
          <div>
            <b>{st("mm_h", lang)}</b>
            <p>{st("mm_p", lang, { kw: dec(p.kw, 2, lang), n: pp.count, w: mainPanel?.watt || "", kwp: dec(pp.kwp, 2, lang) })}</p>
          </div>
          <div className="qs-mm-acts">
            <button type="button" className="btn amber sm" onClick={takePanels}>{st("mm_use", lang, { kwp: dec(pp.kwp, 2, lang) })}</button>
            <button type="button" className="btn ghost sm" onClick={keepTyped}>{st("mm_keep", lang, { kw: dec(p.kw, 2, lang) })}</button>
          </div>
        </div>
      )}

      {/* a price the app itself filled in before the tariff changed: the saving on this quote is measured against it */}
      {newTariff && (
        <div className="qs-mm" role="status">
          <div>
            <b>{st("np_h", lang)}</b>
            <p>{st("np_p", lang, { a: dec(newTariff.oldMdl, 2, lang), b: dec(newTariff.newMdl, 2, lang) })}</p>
          </div>
          <div className="qs-mm-acts">
            <button type="button" className="btn amber sm" onClick={() => update({ price: newTariff.price })}>{st("np_use", lang, { b: dec(newTariff.newMdl, 2, lang) })}</button>
            <button type="button" className="btn ghost sm" onClick={() => setOldPriceKept(true)}>{st("np_keep", lang)}</button>
          </div>
        </div>
      )}

      {/* a signed job has two pages, the quote and the job itself: the switch stays pinned */}
      {viewTabs && <div className="qb-pin has-switch">{viewTabs}</div>}

      <LinkLabels root="#q-offer" />
      <div className="qb-flow q-pane" id="q-offer" hidden={jobTab && view !== "offer"} role={jobTab ? "tabpanel" : undefined} aria-labelledby={jobTab ? "q-tab-offer" : undefined}>
        <div className="qb-main">
          <EditorSteps step={step} onStep={goStep} done={done} check={{ consum: consDefault, sistem: noSystem }} lang={lang} />
          <StepPane id="client" step={step}><ClientStep c={c} /><StepFoot id="client" onStep={goStep} lang={lang} /></StepPane>
          <StepPane id="consum" step={step}><ConsumptionStep c={c} /><StepFoot id="consum" onStep={goStep} lang={lang} /></StepPane>
          <StepPane id="sistem" step={step}><SystemStep c={c} /><StepFoot id="sistem" onStep={goStep} lang={lang} /></StepPane>
          <StepPane id="pret" step={step}><PriceStep c={c} /><StepFoot id="pret" onStep={goStep} lang={lang} /></StepPane>
          <StepPane id="oferta" step={step}><OfferStep c={c} /><StepFoot id="oferta" onStep={goStep} lang={lang} /></StepPane>
        </div>
        <SummaryPanel lang={lang} yearsWord={tr("yrs")} fmt={fmt} num={num} nf={nf} yrs={yrs} q={q}
          kwp={Number(p.kw) || 0} panels={fromPanels && mainPanel ? { count: pp.count, watt: mainPanel.watt } : null}
          batt={!!p.batt} battKwh={Number(p.battKwh) || 0} consEff={consEff} coverage={coverage}
          perW={costPerW > 0 ? perW(costPerW) : ""} grants={grants} materials={materials} margin={margin} marginPct={marginPct} marginVat={mg.vatPct} marginLabour={mg.labour}
          yieldFromPvgis={!!p.yieldOverride} onAddCosts={toCosts} empty={noSystem} onChoose={() => goStep("sistem")} />
      </div>

      {/* the job: where it is first, then its cards in the wide column and its summary beside them, as on the offer */}
      {jobTab && (
        <div className="q-pane q-job-wrap" id="q-job" hidden={view !== "job"} role="tabpanel" aria-labelledby="q-tab-job">
          {rail}
          <div className="qb-flow q-job-flow">
            <div className="qb-main">
              <FoldColumn className="qs-cards" lang={lang} keep={keepJobCard}>{jobCards}</FoldColumn>
            </div>
            <JobSummary lang={lang} nf={nf} num={num} value={jobValue} valueSub={jobValueSub}
              kwp={Number(p.kw) || 0} panels={fromPanels && mainPanel ? { count: pp.count, watt: mainPanel.watt } : null}
              batt={!!p.batt} battKwh={Number(p.battKwh) || 0} client={p.client} email={p.clientEmail}
              address={String(p.address || "").trim()} when={jobWhen} sections={jobSections} />
          </div>
        </div>
      )}

      {/* site designer: draw the roof on satellite imagery, full screen */}
      {siteDesignerOpen && p.lat != null && p.lon != null && (
        <SiteDesigner lang={lang} lat={p.lat} lon={p.lon} address={p.address} siteDesign={p.siteDesign} projectId={initial.id}
          onChange={(sd) => {
            // the designer sends the photo and its place with the roof; no photo, no place
            const next = { ...sd };
            if (!next.photoUrl) { delete next.photoUrl; delete next.photoPlace; }
            else if (!next.photoPlace) delete next.photoPlace;
            update({ siteDesign: next });
          }}
          onApply={applySiteDesignLayout} applying={siteDesignApplying} autoStart={siteDesignerOpen === "auto"}
          projectInputs={p} onComputeQuote={computeSiteDesignQuote} money={fmt}
          // the roof plan PDF reads what is saved: the last edit goes now, not after the autosave's pause
          onFlush={async () => { await saver.current.flush(); }}
          onClose={() => setSiteDesignerOpen(false)} />
      )}

      {/* proforma modal: pick a deposit, then open the document */}
      {signAsk && (
        <div className="overlay" onClick={() => setSignAsk(false)}>
          <div className="modal fee-sign" role="dialog" aria-modal="true" aria-labelledby="fee-sign-h" onClick={(e) => e.stopPropagation()}>
            <h3 id="fee-sign-h">{feeT("sign_h", lang)}</h3>
            <p>{feeT("sign_p", lang)}</p>
            {jobFee?.preview && (
              <p className="fee-sign-fee">{jobFee.preview.free ? feeT("before_free", lang, { t: FREE_JOBS }) : feeT("sign_fee", lang, { v: feeLei(jobFee.preview.minorMdl, lang) })}</p>
            )}
            <div className="modal-acts">
              <button type="button" className="btn ghost" onClick={() => setSignAsk(false)}>{feeT("not_now", lang)}</button>
              <button type="button" className="btn amber" disabled={signBusy} aria-busy={signBusy}
                onClick={async () => { setSignBusy(true); try { await markSigned(); setSignAsk(false); setInvOpen(true); } finally { setSignBusy(false); } }}>
                {feeT("sign_yes", lang)}
              </button>
            </div>
            <style>{`.app .fee-sign{max-width:440px;display:grid;gap:10px}.app .fee-sign h3{margin:0;font-size:19px}.app .fee-sign p{margin:0;line-height:1.5}.app .fee-sign-fee{padding:10px 12px;border-radius:6px;background:var(--paper);border:1px solid var(--line);font-weight:650;font-variant-numeric:tabular-nums}`}</style>
          </div>
        </div>
      )}

      {invOpen && (
        <div className="overlay" onClick={() => setInvOpen(false)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <h4>{tr("inv_dep_title")}</h4>
            <p className="sub">{tr("inv_dep_sub")}</p>
            <div className="dep-seg" role="radiogroup" aria-label={tr("inv_dep_title")}>
              {[0, 30, 50].map(v => (
                <button key={v} type="button" role="radio" aria-checked={depPct === v}
                  className={"dep-opt" + (depPct === v ? " on" : "")}
                  onClick={() => setDepPct(v)}>
                  {v === 0 ? tr("inv_dep_full") : v + "%"}
                </button>
              ))}
            </div>
            <div className="dep-amount">
              {depPct > 0
                ? <>{fmt(q.e.grossCost * depPct / 100)} <span>/ {fmt(q.e.grossCost)}</span></>
                : fmt(q.e.grossCost)}
            </div>
            <div className="email-row">
              <input type="email" inputMode="email" autoComplete="email"
                placeholder={tr("email_ph")} value={invTo}
                onChange={e => { setInvTo(e.target.value); setInvMsg(null); }} />
              <button className="btn sm primary" onClick={sendProforma}
                disabled={invBusy || !invTo.trim()}>
                {invBusy ? tr("email_sending") : tr("inv_email")}
              </button>
            </div>
            {invMsg && <div className={"email-msg" + (invMsg.ok ? " ok" : " bad")}>{invMsg.text}</div>}
            <div className="modal-acts">
              <button className="btn ghost" onClick={() => setInvOpen(false)}>{tr("close")}</button>
              {/* Server-rendered: the browser print path stamped Chrome's header
                  and the internal /projects/<uuid> URL onto a financial document. */}
              <button type="button" className="btn ghost" onClick={downloadProforma}>{tr("inv_dl")}</button>
              <a className="btn primary" target="_blank" rel="noopener noreferrer"
                href={`/projects/${initial.id}/invoice${depPct > 0 ? `?deposit=${depPct}` : ""}`}
                onClick={() => setInvOpen(false)}>{tr("inv_dep_open")}</a>
            </div>
            {/* e-Factura and the client's payments: their own page (billing/) */}
            <a className="btn ghost sm" style={{ marginTop: 10, width: "100%", justifyContent: "center" }} href={`/projects/${initial.id}/billing`}>{xt("bl_link", lang)}</a>
          </div>
        </div>
      )}

      {/* The contract states the price in the offer's currency, the same
          amount the client read on the proposal (it used to say EUR always). */}
      {legalDocsOpen && (
        <LegalDocsModal lang={lang} onClose={() => setLegalDocsOpen(false)} initialTab={legalTab}
          feeLocked={!!jobFee?.locked}
          signNeeded={!!jobFee?.on && !jobFee?.sample && p.status !== "won"}
          docsNote={!!jobFee?.on && !jobFee?.sample && jobFee?.fee?.status === "due" && !jobFee?.fee?.docs_at}
          company={{ name: companyName, ...companyLegal }}
          project={{ id: initial.id, clientName: signedOffer?.clientName ?? p.client, address: signedOffer?.address ?? p.address, kw: signedOffer?.kw ?? p.kw, price: signedOffer?.price ?? fmt.toLocal(q.e.cost), currency: signedOffer?.currency ?? fmt.currency, batt: signedOffer ? signedOffer.batt : p.batt, battKwh: signedOffer?.battKwh ?? p.battKwh, market: p.market, bom: signedOffer?.bom ?? p.bom, gridOperator: initial.install_progress?.gridFile?.operator, title: p.title,
            // the roof's strings: the ones frozen with the signed offer (none on an offer sent before they were kept), else the roof as drawn now
            roof: signedOffer ? signedOffer.roofWiring || null : roofSummaryFor(p.siteDesign, { bom: p.bom, kw: p.kw, market: p.market }) }} />
      )}

      {/* proposal modal */}
      {propUrl && (
        <div className="overlay" onClick={() => setPropUrl(null)}>
          <div className="modal" onClick={e => e.stopPropagation()}>
            <h4>{tr("prop_title")}</h4>
            <p className="sub">{tr("prop_desc", { client: p.client || tr("your_client") })}</p>
            {/* the link shows the version sent before the last changes: said first, with the way to send the new one */}
            {offerOld && (
              <div className="warn-card" role="alert" style={{ marginBottom: 10 }}>
                <p style={{ margin: 0 }}>{st("old_offer", lang, { list: offerOld.changes.map((ch) => changeText(ch, lang, nf)).join(", ") })}</p>
                <button type="button" className="btn amber sm" style={{ marginTop: 8 }} disabled={refreshing} onClick={refreshProposal}>{refreshing ? tr("prop_refreshing") : ovt("upd_btn", lang)}</button>
                {refreshMsg && !refreshMsg.ok && <p style={{ margin: "8px 0 0" }}>{refreshMsg.text}</p>}
              </div>
            )}
            {equipNote && <p className="warn-card" role="status" style={{ marginBottom: 10 }}>{tr("equip_autofilled")}</p>}
            <div className="link-row">
              <code>{propUrl}</code>
              <button className="btn sm amber" onClick={() => {
                navigator.clipboard?.writeText(propUrl);
                setCopied(true); setTimeout(() => setCopied(false), 1800);
              }}>{copied ? tr("t_copied") : tr("copy")}</button>
            </div>
            {/* a quote with no address shows the client no picture of their house from above */}
            {!String(p.address || "").trim() && p.lat == null && <p className="sub" role="note">{tr("offer_site_hint")}</p>}
            {/* The link stays the same; this refreshes what it SHOWS from the
                project's current state — the escape hatch for edits made after
                the first "Generate" click, which createProposal() itself will
                never pick up. Server refuses once the client has accepted; the
                status check here just avoids showing a button that would fail. */}
            {p.status !== "won" && !offerOld && (
              <div className="prop-refresh-row">
                <button className="btn sm ghost" disabled={refreshing} onClick={refreshProposal}>
                  {refreshing ? tr("prop_refreshing") : ovt("upd_btn", lang)}
                </button>
                {!offerOld && refreshMsg && <span className={"email-msg " + (refreshMsg.ok ? "ok" : "bad")} style={{ margin: 0 }}>{refreshMsg.text}</span>}
              </div>
            )}
            {/* Where Moldovan clients actually read messages: Viber first, then
                WhatsApp and Telegram. Each opens the app with the message and the
                tracked link already written. */}
            <div className="share-lbl">{tr("share_on")}</div>
            <div className="share-row">
              <a className="btn viber" href={`viber://forward?text=${encodeURIComponent(shareMsg)}`}>Viber</a>
              <a className="btn wapp" href={`https://wa.me/?text=${encodeURIComponent(shareMsg)}`} target="_blank" rel="noopener noreferrer">WhatsApp</a>
              <a className="btn tg" href={`https://t.me/share/url?url=${encodeURIComponent(propUrl)}&text=${encodeURIComponent(tr("share_msg_nolink", { client: p.client || tr("your_client"), company: companyName }))}`} target="_blank" rel="noopener noreferrer">Telegram</a>
            </div>
            {/* Email the PDF. Rendering happens server-side, so this takes a
                couple of seconds — the button states say so rather than looking
                dead. */}
            <div className="email-row">
              <input type="email" inputMode="email" autoComplete="email"
                placeholder={tr("email_ph")} value={emailTo}
                onChange={e => { setEmailTo(e.target.value); setEmailMsg(null); }} />
              <button className="btn sm primary" onClick={sendByEmail}
                disabled={emailBusy || !emailTo.trim()}>
                {emailBusy ? tr("email_sending") : tr("send_email")}
              </button>
            </div>
            {emailMsg && (
              <div className={"email-msg" + (emailMsg.ok ? " ok" : " bad")}>{emailMsg.text}</div>
            )}

            <ShareCard lang={lang} companyName={companyName} companyLogo={companyLogo}
              client={p.client || tr("your_client")}
              systemLabel={`${nf(p.kw, 1)} kW${p.batt && Number(p.battKwh) > 0 ? " + " + nf(Number(p.battKwh) || 0, Number.isInteger(Number(p.battKwh) || 0) ? 0 : 1) + " kWh" : ""}`}
              bands={[
                { label: tr("pessimistic"), years: yrs(q.p.payback) + " " + tr("yrs") },
                { label: tr("expected"), years: yrs(q.e.payback) + " " + tr("yrs") },
                { label: tr("optimistic"), years: yrs(q.o.payback) + " " + tr("yrs") },
              ]}
              savings={fmt(lifetime)}
              waText={shareMsg} />
            <div className="modal-acts">
              <button className="btn ghost" onClick={() => setPropUrl(null)}>{tr("close")}</button>
              <a className="btn primary" href={propUrl} target="_blank" rel="noopener noreferrer">{tr("open_as_client")}</a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
