// lib/proposalSnapshot.js: what an offer freezes when it is made, and the starter equipment of a quote with none.
// Moved out of lib/actions.js (a "use server" file, which may export only actions) so the installer's preview
// (lib/proposalPreview.js) builds its draft with exactly the code that builds the offer the client receives.
// Server only.
import { supabaseAdmin } from "./supabase.js";
import { slopeAreaM2, project as projectLatLon, fitSidesFor, limitPanels, RACK_ROOFS } from "./roofLayout.js";
import { cleanSides, roofStatusOf } from "./roofSides.js";
import { designCheck, matchSpec } from "./designCheck.js";
import { getFxRates } from "./fx.js";
import { startYearOf, mdTariffFor } from "./quoteInput.js";
import { snapshotEngine, engineBase } from "./engineSettings.js";
import { loadTariffRules, loadSubsidyPrograms } from "./tariffStore.js";
import { offerQuoteInput } from "./offerInput.js";
import { supportSnapshot } from "./supportSnapshot.js";
import { effectiveOfferCurrency } from "./offerCurrency.js";
import { cnedSnapshot, raionStats, raionBrief, raionFor } from "./cnedData.js";
import { SHAPES } from "./data/mdRaionShapes.js";
import { imageryLevel } from "./satZoom.js";
import { wiringGear, roofWiring as roofWiringOf, wiringSummary, roofCountFor } from "./roofWiring.js";
import { cleanPlace } from "./photoPlace.js";
import { siteOf } from "./roofSite.js";
import { siteFromAddress } from "./roofSiteServer.js";
import { pvgisDbCache } from "./pvgisCache.js";
import { catalogBom } from "./quoteOptions.js";
import { autoBom, PANELS } from "./supplierCatalog.js";
import { cleanIntro } from "./offerIntro.js";
import { loadGridTiming } from "./gridTiming.js";
import { mdDayKey } from "./tz.js";

/**
 * Create (or return existing) public proposal link for a project.
 * Freezes a snapshot of the inputs — professional integrity: later edits
 * never change what the client was shown.
 */
/** Today's FX, or undefined so the engine falls back to its static table.
 *  Never throws: a proposal must be creatable with the exchange market down. */
async function currentFx() {
  try { return (await getFxRates()).rates; } catch { return undefined; }
}

/**
 * Build a proposal's frozen snapshot from a project's CURRENT state. Shared by
 * createProposal (first "Generate offer" click) and regenerateProposal (an
 * installer explicitly refreshing a not-yet-accepted link) so the two can
 * never compute this differently. Never called for an accepted proposal —
 * that integrity check lives in the two callers, not here, since this
 * function has no idea whether the proposal it's about to feed even exists
 * yet.
 */
/**
 * The one line about the job's area a client may read ("Households in
 * Ialoveni that already produce their own electricity: 523"), frozen with the
 * offer. Only when the installer switched it on for this quote
 * (projects.show_raion), the quote has a position, and CNED's register is
 * enabled (CNED_DATA, a local preview until CNED confirms its reuse).
 */
function raionLineFor(p) {
  const snap = cnedSnapshot();
  if (!snap || !p.show_raion || p.market !== "MD" || p.lat == null || p.lon == null) return undefined;
  const id = raionFor(p.lat, p.lon, SHAPES);
  const b = id ? raionBrief(raionStats(snap), id) : null;
  return b ? { raion: id, households: b.householdsN, dataTo: snap.source.dataTo } : undefined;
}

/**
 * The starter system for a quote with no equipment chosen: the installer's own catalog first (lib/quoteOptions.js
 * catalogBom), else the supplier catalog (autoBom). Nothing is written here: lib/actions.js keeps it on the quote when
 * the offer is made, the preview only shows it.
 */
export async function starterBom(sb, p) {
  if (Array.isArray(p.bom) && p.bom.length) return p.bom;
  const battKwh = p.batt ? Number(p.batt_kwh) || 0 : 0;
  const { data: products } = await sb.from("products").select("*").eq("company_id", p.company_id);
  return catalogBom(Number(p.kw) || 0, battKwh, products || []) || autoBom(Number(p.kw) || 0, battKwh) || [];
}

export async function buildProposalSnapshot(sb, p) {
  // The engine settings must be frozen WITH the inputs: recomputing an old
  // proposal with today's settings would silently change what the client was
  // shown, breaking the "frozen snapshot" promise the product is sold on.
  // select("*"): the payment stages (pay_schedule) come from a later migration; absent, they are simply not frozen
  const { data: co } = await sb.from("companies")
    .select("*").eq("id", p.company_id).single();

  // Real, drawn roof area replaces the PDF's flat kw*5.5 rule of thumb once
  // Site Designer has been used. Orientation is only printed for a single
  // plane — a multi-plane roof has no one true tilt/azimuth to show, and
  // guessing at an "average" would just trade one fabricated number for
  // another; PrintSheet falls back to a neutral phrase in that case.
  const planes = Array.isArray(p.site_design?.planes) ? p.site_design.planes : [];
  // measured on the slope: the outline is drawn from above, a pitched side is larger than it looks
  const roofAreaM2 = planes.reduce((s, pl) => s + (Array.isArray(pl.polygon) ? slopeAreaM2(pl.polygon, RACK_ROOFS.includes(pl.roofType) ? 0 : pl.tiltDeg) : 0), 0) || undefined;
  const roofOrientation = planes.length === 1 && planes[0].polygon?.length >= 3
    ? { tiltDeg: Number(planes[0].tiltDeg) || 0, azimuthDeg: Number(planes[0].azimuthDeg) || 0 }
    : undefined;

  // Roof/panel-layout snapshot for the PDF: the SAME real polygons Site
  // Designer draws and the SAME fitPanels() math it uses for the BOM count,
  // projected to local meters once, here, at send-time — so the frozen
  // proposal never re-derives geometry from live project data later, exactly
  // like every other number in this snapshot. undefined (no section on the
  // PDF, not an empty one) when nothing was ever drawn. Real BOM panel
  // dimensions when the BOM names one (designCheck's own resolution — same
  // panel the engineering annex already checked against), else the same
  // recommended-panel fallback Site Designer's own auto-layout button uses.
  const validPlanes = planes.filter((pl) => Array.isArray(pl.polygon) && pl.polygon.length >= 3);
  let roofSides;
  const roofStatus = roofStatusOf(p.site_design);
  let roofPlanes;
  let roofSat;
  let roofWiring;
  if (validPlanes.length > 0) {
    const obstacles = Array.isArray(p.site_design?.obstacles)
      ? p.site_design.obstacles.map((o) => o.polygon).filter((o) => Array.isArray(o) && o.length >= 3)
      : [];
    const dc = designCheck({ bom: Array.isArray(p.bom) ? p.bom : [], kw: Number(p.kw) || 0 });
    const dcPanel = dc.panel;
    // The strings on the roof (lib/roofWiring.js: the designer's, set by hand where they were), frozen with the offer so
    // its engineering annex shows the strings of the day it was sent; an offer sent before this has none and keeps the
    // even split it always showed.
    try {
      const gear = wiringGear({ bom: Array.isArray(p.bom) ? p.bom : [], kw: Number(p.kw) || 0, market: p.market, panelId: p.site_design?.layout?.panelId });
      roofWiring = wiringSummary(roofWiringOf(p.site_design, gear, { count: roofCountFor(p.site_design, p.bom) }), gear) || undefined;
    } catch { roofWiring = undefined; }
    roofSides = cleanSides(p.site_design?.sides, dc.modules);
    // the panel's size from its supplier-catalog entry (the equipment register holds electrical values only)
    const catalogPanel = matchSpec(PANELS, (Array.isArray(p.bom) ? p.bom : []).find((l) => l?.kind === "panel" && (Number(l.qty) || 0) > 0));
    const { w, h } = (catalogPanel && catalogPanel.dimensionsMm) || dcPanel.dimensionsMm || { w: 1909, h: 1134 };
    const originLat = validPlanes[0].polygon[0][0], originLon = validPlanes[0].polygon[0][1];
    const projectedObstacles = obstacles.map((o) => projectLatLon(o, originLat, originLon));
    // the orientation, gaps and setback the installer chose in Site Designer; only
    // the panels the quote sells, the sides facing nearest south first (as the designer places them)
    // (the same fit as the designer: obstacles with their clearance and shadows, the shade of a higher level)
    const fitted = limitPanels(fitSidesFor(p.site_design, { w, h }), Math.max(0, Number(dc.modules) || 0)).map((f) => f.panels);
    roofPlanes = validPlanes.map((pl, i) => ({
      outline: projectLatLon(pl.polygon, originLat, originLon),
      obstacles: projectedObstacles,
      panels: fitted[i].map((ring) => projectLatLon(ring, originLat, originLon)),
    }));
    // The satellite view of the roof for the offer (components/RoofSatellite.jsx):
    // the real positions, and only as many panels as the quote sells (the BOM's
    // panel count, else kWp over the panel's watts), taken in the order they
    // were fitted, so the picture never shows more panels than the price pays for.
    let left = Math.max(0, Number(dc.modules) || 0);
    roofSat = {
      planes: validPlanes.map((pl, i) => {
        const take = Math.min(left, fitted[i].length);
        left -= take;
        return { outline: pl.polygon, panels: fitted[i].slice(0, take) };
      }),
      obstacles,
      quoted: Math.max(0, Number(dc.modules) || 0),
      // the client's own roof with the panels on it is the offer's first picture (2026-12-20, "your house with panels"):
      // set only on offers made from now on, so an offer already sent keeps the picture it was sent with
      cover: true,
      // the photograph the roof was drawn on (lib/satZoom.js imageryLevel, the roof designer's own pick): its zoom level
      tileZoom: await imageryLevel(originLat, originLon),
    };
  }

  // No roof drawn: the offer still shows the property from above, so its place goes with the snapshot (the quote's
  // pin, else the address looked up now, best effort and quick). Frozen like the rest.
  let roofSite;
  if (!roofSat) {
    // pinned by the installer (exact), else found from the address (approximate: the offer then shows the area)
    const site = siteOf({ lat: p.lat, lon: p.lon }) || await siteFromAddress(p.address, { cache: pvgisDbCache(supabaseAdmin()) });
    if (site) roofSite = siteOf({ ...site, tileZoom: await imageryLevel(site.lat, site.lon) });
  }

  const snap = {
    title: p.title, client: p.client_name, clientEmail: p.client_email || "", address: p.address,
    kw: Number(p.kw), price: Number(p.price), cons: Number(p.cons),
    batt: p.batt, battKwh: p.batt_kwh != null ? Number(p.batt_kwh) : 10,
    options: Array.isArray(p.options) ? p.options : [],
    bom: Array.isArray(p.bom) ? p.bom : [],
    // The quote price follows the system size, not the BOM (the BOM is the
    // installer's equipment cost / margin, not the client price), so proposals
    // are never overridden by the materials total. The installer's own price for this offer, when typed
    // (projects.offer_price), is the contract value and is frozen here; priceIsTotal says the battery is inside it.
    ...(Number(p.offer_price) > 0 ? { costOverride: Math.round(Number(p.offer_price) * 100) / 100, priceIsTotal: true } : { costOverride: 0 }),
    market: p.market, useMonthly: p.use_monthly, consMonthly: p.cons_monthly,
    tariffMode: p.tariff_mode || "flat",
    // no grant in the price (see lib/quoteInput.js): the offer states the contract value
    afmSubsidy: false, loanMonthly: Number(p.loan_monthly),
    yieldOverride: p.yield_per_kwp ? Number(p.yield_per_kwp) : undefined,
    monthlyYieldShape: p.monthly_yield_shape || undefined,
    roofAreaM2, roofOrientation, roofPlanes, roofSat, roofSite,
    // what each side produces, and how the roof was designed (lib/roofSides.js); left off when stale
    roofSides, roofStatus,
    // the strings laid out on the roof, per inverter input (no geometry): the engineering annex checks these
    roofWiring,
    // the installer's own roof photo, when one was added (RoofPhoto.jsx): the offer's picture
    roofPhoto: /^https:\/\/[^\s"']+$/.test(String(p.site_design?.photoUrl || "")) ? p.site_design.photoUrl : undefined,
    // where that photo lies on the ground, when the installer laid it over the map: the offer then draws the panels on it
    roofPhotoPlace: /^https:\/\/[^\s"']+$/.test(String(p.site_design?.photoUrl || "")) ? cleanPlace(p.site_design?.photoPlace) || undefined : undefined,
    raionLine: raionLineFor(p),
    // When the system starts producing (a month from the offer): Ukraine's
    // green tariff ends with 2029, so this sets how much of it the offer counts.
    startYear: startYearOf(Date.now()),
    // Ukraine: the outage plan and Energy Credit term chosen in the editor.
    ...(p.market === "UA" && p.ua_plan && typeof p.ua_plan === "object" ? { uaPlan: p.ua_plan } : {}),
    // The currency the client reads every amount in, resolved now (the
    // quote's own, else the workspace's) and frozen like the rate below, so a
    // later change in Settings never re-labels a proposal already sent. The
    // proposal API serves it as company.currency (lib/offerCurrency.js).
    offerCurrency: effectiveOfferCurrency(p.offer_currency, co?.currency, p.market),
    // The VAT rate the price includes (prices are VAT-inclusive, lib/invoiceMath.js; 0 = not VAT-registered),
    // frozen so the offer's "includes VAT" line keeps the rate it was issued with.
    vatRatePct: Math.max(0, Number(co?.vat_rate) || 0),
    // Freeze the FX rate alongside the settings. Grants are stored in local
    // currency and converted to EUR, so without this a rate move would silently
    // re-price a proposal the client had already been shown — exactly what the
    // frozen snapshot exists to prevent.
    engine: {
      // every setting, the defaults included: an offer that froze only what the workspace had changed followed each later
      // change of a default (lib/engineSettings.js snapshotEngine keeps those older offers on the old defaults)
      ...engineBase(co),
      subsidyAmountRon: Number(co?.subsidy_amount_ron ?? 20000),
      fx: await currentFx(),
    },
    // who the client is, for the share of the use that falls in daylight (engine USE_SHARES)
    clientKind: p.client_kind || undefined,
  };
  // the payment stages, frozen with the offer like its price (the job's own, else the workspace's): edited later, they
  // reach the client only in a new version of the offer (lib/proposalVersions.js)
  const pay = p.pay_schedule || co?.pay_schedule;
  if (pay && typeof pay === "object") snap.paySchedule = pay;
  // the installer's own introduction (projects.offer_intro, add-proposal-versions.sql)
  const intro = cleanIntro(p.offer_intro);
  if (intro) snap.intro = intro;

  // Moldova: the tariff rule in force today for this job's operator, and the
  // support programmes it may get, frozen with the offer
  // (docs/TARIFFS_AND_SUBSIDIES.md). The offer keeps computing with this rule
  // after newer versions are published (lib/offerInput.js).
  if (p.market === "MD") {
    const today = mdDayKey(Date.now());
    const [{ rows: rules }, { rows: programs }] = await Promise.all([loadTariffRules(), loadSubsidyPrograms()]);
    const tariff = mdTariffFor(p, rules, today, snap.engine.fx?.MDL);
    if (tariff) snap.tariff = tariff;
    const support = supportSnapshot({
      programs, input: offerQuoteInput(snap), E: snapshotEngine(snap.engine, co),
      clientKind: p.client_kind || null, profile: p.client_profile || {},
      vatRatePct: Number(co?.vat_rate) || 0, date: today,
    });
    if (support) snap.support = support;
    // how long the grid connection took on this installer's own jobs near the client (lib/gridTiming.js), frozen
    // with the offer; left off under three connected jobs in the area
    const gridTiming = await loadGridTiming(sb, p);
    if (gridTiming) snap.gridTiming = gridTiming;
  }
  return snap;
}
