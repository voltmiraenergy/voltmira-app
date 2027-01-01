// app/p/[code]/OfferView.jsx — the offer your installer's CLIENT opens, usually on a phone (page.jsx loads it; the
// installer's preview, app/offer-preview/[id], shows the same view of a draft or an earlier version).
// Server-renders the proposal (lib/proposalPublic.js), then small client components send real tracking events
// (open, heartbeat every 15s, accept, request, reading time per section) and run the interactive parts (signing,
// the call request, checking the numbers on their own figures).
//
// The same four parts as the PDF the client keeps (PrintSheet.jsx), in the same order and with the same figures,
// both read from offerFigures.js:
//   1  the offer: who it is from, the reference and dates, the photograph, who it is for, the system in four facts,
//      the total price, VAT, the two estimates, and any optional variants kept apart from the total;
//   2  the system: the property from above, the technical summary, each component (maker's data or the quote's own
//      words), the production month by month;
//   3  the investment: the key figures, where the saving comes from, three scenarios, the position year by year,
//      financing only when the installer entered it, the assumptions;
//   4  warranties (maker and installer apart), what is included and what is not, the stages, the payment schedule,
//      and accepting the offer here.
// What only the web can carry sits inside the part it belongs to: the design checks, the year-by-year and month-by-
// month tables, Ukraine's outage plan, support programmes and partner loans (each behind its own switch), and the
// tool to re-run the numbers. From 1040px a sticky summary keeps price and button in view; below that a bar at the
// bottom of the screen does the same job. Words: ./text.js and lib/i18n.js. Styles: ./proposal.css.
import "./proposal.css";
import Tracker from "./tracker.jsx";
import ClientAfter from "./ClientAfter.jsx";
import SupportOffer, { supportLine } from "./SupportOffer.jsx";
import LoanCalculator from "./LoanCalculator.jsx";
import AutoPrint from "./AutoPrint.jsx";
import PrintSheet, { RoofSnapshotSVG } from "./PrintSheet.jsx";
import RoofSatellite from "../../../components/RoofSatellite.jsx";
import RoofPhotoPlan from "../../../components/RoofPhotoPlan.jsx";
import ClientAudit from "./ClientAudit.jsx";
import { MonthlySVG, CashflowSVG, CHART, monthNames } from "./charts.jsx";
import RoofSides from "./RoofSides.jsx";
import { ft as feeT } from "../../../lib/feeText.js";
import OfferBanner from "./OfferBanner.jsx";
import UaSection from "./UaSection.jsx";
import LivePrice from "./LivePrice.jsx";
import AcceptLink from "./AcceptLink.jsx";
import StickyCta from "./StickyCta.jsx";
import HtmlLang from "../../../lib/HtmlLang.jsx";
import { t, normLang } from "../../../lib/i18n.js";
import { marketKey } from "../../../lib/roScheme.js";
import { ct } from "../../../lib/cnedText.js";
import { raionName } from "../../../lib/mdRaions.js";
import { gridTimingVars } from "../../../lib/gridTiming.js";
import { fmtDate } from "../../../lib/tz.js";
import { productOf } from "../../../lib/offerTerms.js";
import { pt } from "../../../lib/payText.js";
import { inlinePhotos } from "../../../lib/photoInline.js";
import { backupHours } from "../../../lib/batteryBackup.js";
import { designCheckRows } from "../../../lib/designCheck.js";
import { ppt, yearsN } from "./text.js";
import { offerFigures } from "./offerFigures.js";
import { offerRef } from "../../../lib/proposalVersions.js";
import { introParas } from "../../../lib/offerIntro.js";
import { ArrowUpRight, BatteryCharging, ChevronDown, Download, MapPin, Moon, Package, Phone, Plug, Scale, Snowflake, SolarPanel, ThermometerSun, TriangleAlert, Wrench, Zap, Award } from "lucide-react";
import { LogoMark } from "../../../lib/Logo.jsx";
import SectionTracker from "./SectionTracker.jsx";

const KIND_ICON = { panel: SolarPanel, inverter: Zap, battery: BatteryCharging, mounting: Wrench };
// the representative photographs (CC0, StockSnap, credited on /credits), as on the PDF's first page
const REP_HOME = "/landing/v15/photo/bldg-1800.webp";
const REP_FIELD = "/landing/v15/photo/solar-1800.webp";
const requestTime = () => Date.now();

/**
 * The client's offer: the page and, with ?print=1, the sheet the PDF is printed from. Drawn from the payload of
 * lib/proposalPublic.js. `preview` (the installer's draft or an earlier version, app/offer-preview/[id]) keeps the
 * same page but signs nothing and records nothing: {pdfHref, note}.
 */
export default async function OfferView({ data, code, searchParams = {}, preview = null }) {
  const params = { code };
  // ?print=1 = the PDF (the PDF route prints it; an installer can also open it): no tracking, no buttons.
  const printMode = searchParams?.print === "1";
  const { after = null, company, inputs, quote: q, accepted, sentAt, preparedBy = null, options = [], bom = [], signedName = null, signedAt = null, fx = null,
    offer = null, chosenOption = null, cned = null, support = null, tariff = null, referral = null, financing = null, signature = null, qsign = null,
    roofAreaM2 = null, roofOrientation = null, roofPlanes = null, roofSat = null, roofSite = null, roofPhoto = null, roofPhotoPlace = null, roofSides = null, roofStatus = null,
    nearby = null, tracking = false, demo = false, legal = null, vatRatePct = 0, paySchedule = null, terms = null, expired: offerExpired = false, version = 1, intro = null, gridTiming = null } = data;
  // The client reads this in the installer's language, not always English.
  const lang = normLang(company.lang);
  // the reference the client reads and signs: the code, and the version from the second one on (lib/proposalVersions.js)
  const refCode = preview?.ref || offerRef(params.code, version);
  const signedDate = signedAt
    ? fmtDate(signedAt, { en: "en-GB", ro: "ro-RO", ru: "ru-RU", uk: "uk-UA" }[lang] || "en-GB", { day: "numeric", month: "short", year: "numeric" })
    : null;

  if (printMode) {
    return (
      <main lang={lang} style={{ background: "#FFFFFF", minHeight: "100vh" }}>
        <HtmlLang lang={lang} />
        <PrintSheet code={refCode} draft={!!preview?.ref} intro={intro} company={company} inputs={inputs} quote={q} lang={lang} sentAt={sentAt} preparedBy={preparedBy} bom={bom}
          roofAreaM2={roofAreaM2} roofOrientation={roofOrientation} roofPlanes={roofPlanes} roofSat={roofSat} roofSite={roofSite} roofPhoto={roofPhoto} roofPhotoPlace={roofPhotoPlace} roofSides={roofSides} roofStatus={roofStatus}
          acceptUrl={`${(process.env.NEXT_PUBLIC_APP_URL || "https://voltmira.com").replace(/\/+$/, "")}/p/${params.code}`} fx={fx} support={support} tariff={tariff}
          signed={accepted && signedName ? { name: signedName, date: signedDate, ...signature } : null}
          legal={legal} vatRatePct={vatRatePct} options={options} paySchedule={paySchedule} terms={terms} expired={offerExpired} gridTiming={gridTiming} photos={await inlinePhotos(bom.map((l) => productOf(l)?.photoUrl))} />
        {/* The PDF route drives printing through CDP and passes auto=0:
            window.print() inside headless Chromium blocks rather than returns. */}
        {searchParams?.auto !== "0" && <AutoPrint />}
      </main>
    );
  }

  // ---- every figure from offerFigures.js, the same module the PDF reads
  const now = requestTime();
  const F = offerFigures({ code: params.code, company, inputs, quote: q, lang, sentAt, bom, roofOrientation, roofPlanes, vatRatePct, options, paySchedule, terms, fx, now });
  const { loc, fmt, nf, E, hz, bands, rowsE, lifeNet, mSave, loan, loanNet, kwU, kwhU, kwp, kwh, consEff, priceY, inflPct, battKwh, items, dc,
    acKw, ratio, panelQty, orient, config, sysType, yieldUsed, pvgis, prodMonthly, consMonthly, selfPct, selfKwh, coverPct, expKwh, expPct, impKwh,
    parts, expPrice, validUntil, issuedOn, validTs, headline, vatRate, vatEur, sched, stageAmts, scope, wRows, opts } = F;
  const p = (k, v) => ppt(k, lang, v);
  const tr = (k, v) => t(k, lang, v);
  const yrsF = (n) => n === null ? p("q4_not_paid", { y: yearsN(Number(hz) || 25, lang) }) : n === 0 ? t("pp_immediate", lang) : `${nf(n, 1)}\u00a0${tr("years_w")}`;
  const tbc = <i className="po-tbc">{p("q4_tbc")}</i>;
  const rowsP = bands.pess.rows || [], rowsO = bands.opti.rows || [];
  const months = monthNames(lang);

  // the dates: a signed offer no longer expires, it says when it was signed instead
  const signedDay = accepted && signedAt ? fmtDate(new Date(signedAt), loc, { day: "numeric", month: "long", year: "numeric" }) : null;
  const expired = !signedDay && now > validTs;
  const validShort = signedDay ? ppt("signed_on", lang, { d: signedDay }) : expired ? ppt("expired_on", lang, { d: validUntil }) : ppt("valid_until", lang, { d: validUntil });
  const dateLabel = signedDay ? p("q4_signed") : expired ? p("q4_expired") : p("q4_valid");

  const coName = company.name || "";
  const coShort = company.shortName || coName;
  const hasLogo = company.logoUrl && /^(https?:\/\/|data:image\/)/i.test(company.logoUrl);
  const initials = coName.split(/\s+/).filter((w) => /\p{L}/u.test(w)).slice(0, 2).map((w) => w.match(/\p{L}/u)[0]).join("").toUpperCase();
  const phone = preparedBy?.phone || "";
  const tel = phone.replace(/[^\d+]/g, "");
  const pdfHref = preview?.pdfHref || `/api/proposal/${params.code}/pdf`;

  // the photograph: the installer's own of this roof, else a representative one, said so under it (as the PDF)
  const roofCount = (r) => r.quoted || r.planes.reduce((s, pl) => s + pl.panels.length, 0);
  // no photo of their own, but the roof was drawn: the client's own house from above, with the panels on it (offers from 2026-12-20)
  const satCover = !roofPhoto && !!roofSat?.cover;
  const cover = roofPhoto && roofPhotoPlace && roofSat
    ? { el: <RoofPhotoPlan photo={roofPhoto} place={roofPhotoPlace} roof={roofSat} />, cap: tr("pdf_roof_photo_plan_note", { n: roofCount(roofSat) }), own: true }
    : roofPhoto
      // eslint-disable-next-line @next/next/no-img-element
      ? { el: <img src={roofPhoto} alt={tr("pdf_roof_photo_note")} />, cap: tr("pdf_roof_photo_note"), own: true }
      : satCover
        ? { el: <RoofSatellite roof={roofSat} width={640} height={280} boost={1.5} />, cap: tr("pdf_roof_sat_note", { n: roofCount(roofSat) }), own: true }
        // eslint-disable-next-line @next/next/no-img-element
        : { el: <img src={F.kw > 30 ? REP_FIELD : REP_HOME} alt="" />, cap: p("q4_photo_rep") };
  // part 2: the property from above (the drawn roof, else the pin, else the area of the address)
  const hasRoof = Array.isArray(roofPlanes) && roofPlanes.length > 0;
  // (when the roof from above is already the first picture, this part shows the plan of the panels instead)
  const above = roofSat && !(roofPhoto && roofPhotoPlace) && !satCover
    ? { el: <RoofSatellite roof={roofSat} width={900} height={400} />, cap: tr("pdf_roof_sat_note", { n: roofCount(roofSat) }) }
    : hasRoof
      ? { el: <RoofSnapshotSVG planes={roofPlanes} />, cap: tr("pdf_roof_snap_note", { n: roofPlanes.reduce((s, pl) => s + pl.panels.length, 0) }) }
      : roofSite
        ? { el: <RoofSatellite roof={{ planes: [], center: roofSite, tileZoom: roofSite.tileZoom }} width={900} height={400} />, cap: tr(roofSite.approx ? "pdf_roof_area_note" : "pdf_roof_site_note") }
        : null;

  // battery hours at the household's own average draw (Ukraine has its own outage plan instead)
  const backupHrs = battKwh > 0 && inputs.market !== "UA" ? backupHours(battKwh, consEff) : null;
  // the design checks, only with real equipment chosen (the web carries them; the PDF has no room)
  const dcRows = designCheckRows(dc, { lang, battKwh });
  const realGear = Boolean(dc.fromBom?.panel && dc.fromBom?.inverter);
  const battIdx = 2 + (dc.stringRangeInfo ? 1 : 0);
  const fit = realGear ? [
    { icon: Scale, ok: dcRows[0].ok, warn: dcRows[0].warn, title: tr("pdf2_fit_match"), line: tr("pdf2_fit_match_l", { dc: nf(dc.dcKw, 1), ac: nf(dc.acKw, 1) }) },
    { icon: Snowflake, ok: dcRows[1].ok, warn: dcRows[1].warn, title: tr("pdf2_fit_cold"), line: tr("pdf2_fit_cold_l", { v: Math.round(dc.vString), t: dc.coldT, max: dc.maxDcV }) },
    ...(dc.stringRangeInfo ? [{ icon: ThermometerSun, ok: dcRows[2].ok, warn: dcRows[2].warn, title: tr("pdf2_fit_hot"), line: tr("pdf2_fit_hot_l", { n: dc.perString, t: dc.hotT }) }] : []),
    // the battery row is information, never a fault (lib/designCheck.js): one smaller than the estimated evening says it
    // covers part of it, never that it covers the evenings
    ...(battKwh > 0 ? [{ icon: Moon, ok: dcRows[battIdx].ok, warn: dcRows[battIdx].warn, title: tr(dc.battSmall ? "pdf2_fit_batt_part" : "pdf2_fit_batt"), line: tr("pdf2_fit_batt_l", { b: nf(battKwh, 1), e: nf(dc.eveningKwh, 1) }) }] : []),
  ] : [];

  // what doing nothing costs over the horizon: the client's own consumption bought from the grid at today's price,
  // rising at the expected scenario's rate (the same inputs the engine used)
  const infl = inflPct / 100;
  const doNothing = consEff > 0 && priceY > 0 ? consEff * priceY * (infl === 0 ? hz : ((Math.pow(1 + infl, hz) - 1) / infl)) : 0;
  const withSolar = Math.max(0, doNothing - (lifeNet + q.cost)) + q.cost;
  const vsMax = Math.max(doNothing, withSolar, 1);

  const priceProps = { costEur: q.cost, offer, currency: fmt.currency, rate: fmt.rate, lang };
  const acceptLabel = ppt("cta_accept", lang), doneLabel = ppt("cta_done", lang);
  const nav = [["po-1", p("w4_nav_offer")], ["po-2", p("w4_nav_sys")], ["po-3", p("w4_nav_money")], ["po-4", p("w4_nav_terms")]];

  return (
    <main className="pp po" lang={lang}>
      <HtmlLang lang={lang} />
      <div className="pp-wrap">
        {/* an offer made in /demo is an example: said at the top, and it cannot be signed (lib/demoServer.js) */}
        {demo && (
          <div className="pp-demo" role="note"><b>{feeT("demo_offer_h", lang)}</b> {feeT("demo_offer_p", lang)}</div>
        )}

        {/* the letterhead: who the offer is from, and the document's own reference and dates */}
        <header className="po-top">
          <div className="po-from">
            <div className="po-brand">
              {hasLogo
                // eslint-disable-next-line @next/next/no-img-element
                ? <span className="pp-logo"><img src={company.logoUrl} alt="" /></span>
                : initials ? <span className="po-mono" aria-hidden="true">{initials}</span> : null}
              <span className="po-co">{coName}</span>
              {/* only from CNED's own register (lib/cnedInstallers.js), never typed */}
              {cned?.qualified && <span className="po-badge" title={ct("badge_t", lang)}><Award className="pp-ic" aria-hidden="true" />{ct("badge", lang)}</span>}
            </div>
            <p className="po-contact">
              {preparedBy?.name && <>{p("q4_contact")}: <b>{preparedBy.name}</b>{tel ? <>, <a href={`tel:${tel}`} aria-label={ppt("call_aria", lang, { phone })}>{phone}</a></> : null}<br /></>}
              {legal?.address || null}
            </p>
          </div>
          <div className="po-doc">
            <h2>{p("q4_doc")}</h2>
            <dl>
              <div><dt>{p("q4_ref")}</dt><dd className="po-m">{refCode}</dd></div>
              <div><dt>{p("q4_issued")}</dt><dd>{issuedOn}</dd></div>
              <div className={expired ? "is-over" : ""}><dt>{dateLabel}</dt><dd>{signedDay || validUntil}</dd></div>
            </dl>
            {/* an updated offer says so: the client is never shown a changed offer as if it were the first */}
            {version > 1 && <p className="po-ver">{p("w4_ver", { n: version })}</p>}
            <a className="po-pdf" href={pdfHref} target="_blank" rel="noopener noreferrer">
              <Download className="pp-ic" aria-hidden="true" />{p("w4_pdf")}<span className="pp-sr"> ({ppt("new_tab", lang)})</span>
            </a>
          </div>
        </header>

        <nav className="po-nav" aria-label={p("w4_contents")}>
          <ol>{nav.map(([id, label], i) => <li key={id}><a href={"#" + id}><span>{i + 1}</span>{label}</a></li>)}</ol>
        </nav>

        <div className="pp-layout">
          <div className="pp-main">

            {/* signed: the client's own page, their installation and their production */}
            {accepted && after && <ClientAfter after={after} lang={lang} code={params.code} referral={referral || params.code} company={company} nf={nf} fmt={fmt} preparedBy={preparedBy} market={inputs.market}
              pdfHref={pdfHref} signedName={signedName} signedDay={signedDay} wRows={wRows} preview={!!preview} />}

            {/* ================= 1  the offer ================= */}
            <section id="pp-hero" className="po-part po-offer" aria-labelledby="pp-hero-h">
              <span id="po-1" className="po-anchor" />
              <figure className="po-photo">
                {cover.el}
                <figcaption>{cover.cap}</figcaption>
              </figure>
              <h1 className="po-h1" id="pp-hero-h">{headline}</h1>
              {/* the installer's own introduction when written (lib/offerIntro.js), else the standard sentence */}
              {introParas(intro).length > 0
                ? <div className="po-intro">{introParas(intro).map((t, i) => <p key={i} className="po-lead">{t}</p>)}</div>
                : <p className="po-lead">{p("q4_intro")}</p>}
              {(inputs.client || inputs.address) && (
                <p className="po-for">{[inputs.client ? p("q4_for", { c: inputs.client }) : "", inputs.address || ""].filter(Boolean).join(", ")}</p>
              )}
              {/* one line from CNED's register about the client's area, frozen with the offer (RaionCard) */}
              {cned?.raionLine && (
                <p className="po-local"><MapPin className="pp-ic" aria-hidden="true" />
                  <span>{ct("pp_line", lang, { raion: raionName(cned.raionLine.raion, lang), h: nf(cned.raionLine.households, 0) })}{" "}
                    <small>{ct("pp_src", lang, { date: fmtDate(cned.raionLine.dataTo + "T12:00:00Z", loc, { day: "numeric", month: "long", year: "numeric" }).replace(/\.$/, "") })}</small></span>
                </p>
              )}

              <dl className={"po-facts" + (battKwh > 0 ? " is-4" : "")}>
                <div><dt>{p("q4_power")}</dt><dd className="po-m">{kwp}</dd></div>
                <div><dt>{p("q4_type")}</dt><dd className="po-w">{sysType}</dd></div>
                {battKwh > 0 && <div><dt>{p("q4_batt")}</dt><dd className="po-m">{nf(battKwh, 1)} {kwhU}</dd></div>}
                <div><dt>{p("q4_prod")} <i className="po-tag">{p("pv_est")}</i></dt><dd className="po-m">{kwh(q.prod0)}</dd></div>
              </dl>

              {/* the offer in money: the total first and largest, the two estimates beside it */}
              <div className="po-deal">
                <div className="po-price">
                  <span className="po-k">{p("q4_total")}</span>
                  <LivePrice {...priceProps} />
                  {vatRate > 0 && <p className="po-vat">{p("q4_vat", { r: nf(vatRate, 0), v: fmt(vatEur) })}</p>}
                  <p>{p("q4_turnkey")}</p>
                  <div className="po-cta">
                    <AcceptLink className="pp-btn pp-btn-accept" label={acceptLabel} doneLabel={doneLabel} accepted={accepted} />
                  </div>
                </div>
                <dl className="po-est">
                  <div>
                    <dt>{p("q4_save_y")} <i className="po-tag">{p("pv_est")}</i></dt>
                    <dd>{fmt(q.year1)}</dd>
                    <dd className="po-sub">{p("q4_save_y_s", { v: fmt(mSave) })}</dd>
                  </div>
                  <div>
                    <dt>{p("q4_payback")} <i className="po-tag">{p("pv_est")}</i></dt>
                    <dd>{yrsF(bands.expc.payback)}</dd>
                    {bands.opti.payback != null && bands.pess.payback != null && (
                      <dd className="po-sub">{p("q4_payback_s", { a: nf(bands.opti.payback, 1), b: nf(bands.pess.payback, 1) })}</dd>
                    )}
                  </div>
                  <p className="po-note">{p("w4_est_note")}</p>
                </dl>
              </div>
            </section>

            {opts.length > 0 && (
              <section className="po-part po-sub-part" aria-labelledby="pp-opt-h">
                <h2 className="po-h3" id="pp-opt-h">{p("q4_opt_h")}</h2>
                <div className="po-tw">
                  <table className="po-t po-opts">
                    <thead><tr><td /><th scope="col">{p("q4_power")}</th><th scope="col" className="r">{ppt("k_price", lang)}</th><th scope="col" className="r">{p("q4_payback")}</th></tr></thead>
                    <tbody>
                      {opts.map((o, i) => (
                        <tr key={i} data-opt={String(o.label || ppt("opt_n", lang, { n: i + 2 })).slice(0, 40)}>
                          <td>{o.label || ppt("opt_n", lang, { n: i + 2 })}</td>
                          <td className="po-m">{nf(o.kw, 1)} {kwU}{Number(o.battKwh) > 0 ? `, ${nf(o.battKwh, 1)} ${kwhU}` : ""}</td>
                          <td className="r num">{fmt(o.cost)}</td>
                          <td className="r">{o.payback != null ? yrsF(o.payback) : ""}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {/* Ukraine: outages first, the way a Ukrainian household decides. */}
            {inputs.market === "UA" && (
              <section className="po-part po-sub-part">
                <UaSection inputs={inputs} quote={q} assumptions={E} fx={fx} money={fmt} lang={lang} />
              </section>
            )}

            {/* ================= 2  the system ================= */}
            <section className="po-part" aria-labelledby="pp-buy-h">
              <span id="po-2" className="po-anchor" />
              <div className="po-head">
                <span className="po-n">2</span>
                <h2 className="po-h2" id="pp-buy-h">{p("q4_p2_h")}</h2>
                <p>{p("q4_p2_s")}</p>
              </div>

              <div className={above ? "po-site" : ""}>
                {above && (
                  <figure className="po-map">
                    {above.el}
                    <figcaption>{above.cap}</figcaption>
                  </figure>
                )}
                <dl className="po-spec">
                  <div><dt>{p("q4_dc")}</dt><dd className="po-m">{kwp}</dd></div>
                  <div><dt>{p("q4_ac")}</dt><dd className="po-m">{acKw ? `${nf(acKw, 1)} ${kwU}` : tbc}</dd></div>
                  <div><dt>{p("q4_ratio")}</dt><dd className="po-m">{ratio ? nf(ratio, 2) : tbc}</dd></div>
                  <div><dt>{p("q4_npanels")}</dt><dd className="po-m">{panelQty || tbc}</dd></div>
                  <div><dt>{p("q4_orient")}</dt><dd className="po-m">{orient || tbc}</dd></div>
                  <div><dt>{p("q4_config")}</dt><dd>{config || tbc}</dd></div>
                  <div><dt>{battKwh > 0 ? p("q4_batt") : p("q4_type")}</dt><dd className={battKwh > 0 ? "po-m" : ""}>{battKwh > 0 ? `${nf(battKwh, 1)} ${kwhU}` : sysType}</dd></div>
                  {roofAreaM2 > 0 && <div><dt>{tr("pdf_roof_real")}</dt><dd className="po-m">~{Math.round(roofAreaM2)} m²</dd></div>}
                </dl>
              </div>

              <RoofSides sides={roofSides} status={roofStatus} lang={lang} company={coShort} nf={nf}
                day={roofStatus?.at ? fmtDate(roofStatus.at + "T12:00:00Z", loc, { day: "numeric", month: "long", year: "numeric" }) : null} />

              <div className="po-block">
                <h3 className="po-h3">{p("q4_eq_h")}</h3>
                {items.length > 0 ? (
                  <ul className="po-eq">
                    {items.map((it, i) => {
                      const Icon = KIND_ICON[it.kind] || Package;
                      return (
                        <li key={i}>
                          <span className="po-img" aria-hidden="true">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            {it.photoUrl ? <img src={it.photoUrl} alt="" loading="lazy" /> : <Icon className="pp-ic" />}
                          </span>
                          <div className="po-eq-n">
                            <small>{it.label}</small>
                            <b>{it.name}</b>
                            {it.spec && <span><span className="po-m">{it.spec}</span> <em>{it.fromCat ? p("q4_src_cat") : p("q4_src_quote")}</em></span>}
                            {it.productUrl && (
                              <a className="pp-link" href={it.productUrl} target="_blank" rel="noopener noreferrer">
                                {ppt("product_page", lang)}<ArrowUpRight className="pp-ic" aria-hidden="true" />
                                <span className="pp-sr"> ({ppt("new_tab", lang)})</span>
                              </a>
                            )}
                          </div>
                          <span className="po-eq-w">{it.warranty ? tr("pdf_warranty_v", { n: it.warranty }) : <i>{p("q4_war_tbc")}</i>}</span>
                          <span className="po-eq-q po-m"><span className="pp-sr">{ppt("qty", lang)}: </span>{it.qtyText}</span>
                        </li>
                      );
                    })}
                  </ul>
                ) : <p className="po-note">{p("q4_eq_none")}</p>}
                {items.length > 0 && <p className="po-note">{p("q4_eq_src")}</p>}
              </div>

              {backupHrs != null && (
                <div className="po-callout">
                  <Plug className="pp-ic" aria-hidden="true" />
                  <div>
                    <h3 className="po-h3">{ppt("backup_h", lang, { h: Math.round(backupHrs) })}</h3>
                    <p>{ppt("backup_p", lang, { b: nf(battKwh, 1) })}</p>
                  </div>
                </div>
              )}

              {fit.length > 0 && (
                <div className="po-block">
                  <h3 className="po-h3">{ppt("fit_h", lang)}</h3>
                  <p className="po-note">{tr("pdf2_fit_p")}</p>
                  <ul className="po-fit">
                    {fit.map((f, i) => {
                      const Icon = f.ok ? f.icon : TriangleAlert;
                      return (
                        <li key={i} className={f.ok ? "" : "is-warn"}>
                          <Icon className="pp-ic" aria-hidden="true" />
                          <div><b>{f.title}</b><span>{f.line}</span>{!f.ok && f.warn ? <em>{f.warn}</em> : null}</div>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              )}
            </section>

            <section className="po-part po-sub-part" aria-labelledby="pp-en-h">
              <h3 className="po-h3" id="pp-en-h">{p("q4_prod_h")}<small>{ppt("energy_h", lang)}</small></h3>
              <div className="po-prod">
                <figure className="po-chart">
                  <div className="pp-legend">
                    <span className="pp-key"><i className="pp-sw" style={{ background: CHART.prod }} aria-hidden="true" />{tr("pdf_m_prod")}</span>
                    <span className="pp-key"><i className="pp-sw" style={{ background: CHART.cons }} aria-hidden="true" />{tr("pdf_m_cons")}</span>
                  </div>
                  <div className="pp-cw"><MonthlySVG prod={prodMonthly} cons={consMonthly} lang={lang} loc={loc} legend={false} labelScale={1.35} title={ppt("ch_monthly", lang, { u: kwhU })} /></div>
                  <div className="pp-cn"><MonthlySVG prod={prodMonthly} cons={consMonthly} lang={lang} loc={loc} legend={false} narrow title={ppt("ch_monthly", lang, { u: kwhU })} /></div>
                </figure>
                <dl className="po-side">
                  <div><dt>{p("q4_prod")}</dt><dd className="po-m">{kwh(q.prod0)}</dd></div>
                  <div><dt>{p("q4_yield")}</dt><dd className="po-m">{tr("as_yield_v", { n: nf(yieldUsed, 0) })}</dd></div>
                  {consEff > 0 && <div><dt>{p("q4_selfc")}</dt><dd className="po-m">{selfPct}%</dd></div>}
                  <p className="po-note">{p(pvgis ? "q4_src_pvgis" : "q4_src_std")} {p("q4_prod_note")}</p>
                </dl>
              </div>
              <details className="pp-disc">
                <summary>{ppt("table_show", lang)}<ChevronDown className="pp-ic" aria-hidden="true" /></summary>
                <div className="pp-tbl-wrap">
                  <table className="pp-tbl">
                    <caption className="pp-sr">{ppt("ch_monthly", lang, { u: kwhU })}</caption>
                    <thead><tr><th scope="col">{ppt("month", lang)}</th><th scope="col">{tr("pdf_m_prod")}, {kwhU}</th><th scope="col">{tr("pdf_m_cons")}, {kwhU}</th></tr></thead>
                    <tbody>
                      {months.map((m, i) => (
                        <tr key={i}><th scope="row" style={{ fontWeight: 500 }}>{m}</th><td>{Math.round(prodMonthly[i]).toLocaleString(loc)}</td><td>{Math.round(consMonthly[i]).toLocaleString(loc)}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
              {/* what monitored systems in this district really produced (lib/nearbyProof.js) */}
              {nearby && (
                <div className="po-callout">
                  <SolarPanel className="pp-ic" aria-hidden="true" />
                  <div>
                    <h3 className="po-h3">{ppt("near_h", lang)}</h3>
                    <p>{ppt("near_body", lang, { d: nearby.name?.[lang] || nearby.name?.ro || nearby.district, n: nearby.systems, y: nf(nearby.kwhPerKwp, 0) })}</p>
                    {nearby.ownYield > 0 && <p>{ppt("near_own", lang, { y: nf(nearby.ownYield, 0) })}</p>}
                    <small>{ppt("near_src", lang)}</small>
                  </div>
                </div>
              )}
            </section>

            {/* ================= 3  the investment ================= */}
            <section className="po-part" aria-labelledby="pp-money-h">
              <span id="po-3" className="po-anchor" />
              <div className="po-head">
                <span className="po-n">3</span>
                <h2 className="po-h2" id="pp-money-h">{p("q4_p3_h")}</h2>
              </div>

              <div className="po-block po-block-first">
                <h3 className="po-h3">{p("q4_ind_h")}<small>{p("q4_y1")}, {p("pv_est")}</small></h3>
                <dl className="po-kpi">
                  <div><dt>{p("q4_total")}</dt><dd>{fmt(q.cost)}</dd><dd className="po-sub">{vatRate > 0 ? p("q4_vat", { r: nf(vatRate, 0), v: fmt(vatEur) }) : p("q4_inv_h")}</dd></div>
                  <div><dt>{p("q4_mo")}</dt><dd>{fmt(mSave)}</dd><dd className="po-sub">{fmt(q.year1)} / {p("q4_y1")}</dd></div>
                  <div><dt>{p("q4_selfc")}</dt><dd className="po-m">{kwh(selfKwh)}</dd><dd className="po-sub">{p("q4_of_prod", { p: selfPct })}</dd></div>
                  <div><dt>{p("q4_exp")}</dt><dd className="po-m">{kwh(expKwh)}</dd><dd className="po-sub">{p("q4_of_prod", { p: expPct })}</dd></div>
                  <div><dt>{p("q4_imp")}</dt><dd className="po-m">{consEff > 0 ? kwh(impKwh) : tbc}</dd>{consEff > 0 && <dd className="po-sub">{p("q4_of_use", { p: 100 - coverPct })}</dd>}</div>
                  <div><dt>{p("q4_payback")}</dt><dd>{yrsF(bands.expc.payback)}</dd><dd className="po-sub">{p("q4_expc")}</dd></div>
                </dl>
              </div>

              {parts && (
                <div className="po-block">
                  <h3 className="po-h3">{p("pv_parts_h")}<small>{p("q4_expc")}</small></h3>
                  <div className="po-tw">
                    <table className="po-t po-stmt">
                      <thead><tr><td /><th scope="col" className="r">{p("pv_y1")}</th><th scope="col" className="r">{p("pv_life", { y: yearsN(hz, lang) })}</th></tr></thead>
                      <tbody>
                        <tr><th scope="row">{p("pv_bill")}</th><td className="r num">+{fmt(parts.year1.bill)}</td><td className="r num">+{fmt(parts.total.bill)}</td></tr>
                        {parts.total.export > 0.5 && (
                          <tr><th scope="row">{p("pv_exp")}{expPrice ? <span className="po-dim">, {expPrice}</span> : null}</th><td className="r num">+{fmt(parts.year1.export)}</td><td className="r num">+{fmt(parts.total.export)}</td></tr>
                        )}
                        {parts.total.opex > 0.5 && (
                          <tr><th scope="row">{p("pv_opex")}</th><td className="r num">{fmt(-parts.year1.opex)}</td><td className="r num">{fmt(-parts.total.opex)}</td></tr>
                        )}
                        <tr><th scope="row">{p("pv_invest")}</th><td className="r num" /><td className="r num">{fmt(-q.cost)}</td></tr>
                        <tr className="tot"><th scope="row">{p("pv_net_row")}</th><td className="r num">{fmt(q.year1)}</td><td className="r num">{fmt(lifeNet)}</td></tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              )}

              <div className="po-block">
                <h3 className="po-h3">{p("q4_sc_h")}<small>{p("q4_sc_s")}</small></h3>
                <div className="po-tw">
                  <table className="po-t po-scen">
                    <thead>
                      <tr>
                        <td />
                        {F.SC.map((s) => (
                          <th key={s.k} scope="col" className={"r" + (s.k === "expc" ? " on" : "")}>
                            <i className={"pp-ln" + (s.dashed ? " is-dash" : "")} style={{ color: CHART[s.k] }} aria-hidden="true" />{s.label}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      <tr><th scope="row">{p("q4_sc_yield")}</th>{F.SC.map((s) => <td key={s.k} className={"r po-m" + (s.k === "expc" ? " on" : "")}>{s.yld}</td>)}</tr>
                      <tr><th scope="row">{p("q4_sc_degr")}</th>{F.SC.map((s) => <td key={s.k} className={"r po-m" + (s.k === "expc" ? " on" : "")}>{s.degr}</td>)}</tr>
                      <tr><th scope="row">{p("q4_sc_infl")}</th>{F.SC.map((s) => <td key={s.k} className={"r po-m" + (s.k === "expc" ? " on" : "")}>{s.infl}</td>)}</tr>
                      <tr className="res sep"><th scope="row">{p("q4_sc_save")}</th>{F.SC.map((s) => <td key={s.k} className={"r num" + (s.k === "expc" ? " on" : "")}>{s.save1 != null ? fmt(s.save1) : ""}</td>)}</tr>
                      <tr className="res"><th scope="row">{p("q4_sc_pay")}</th>{F.SC.map((s) => <td key={s.k} className={"r num" + (s.k === "expc" ? " on" : "")}>{yrsF(s.payback)}</td>)}</tr>
                      <tr className="res"><th scope="row">{p("q4_sc_net", { y: yearsN(hz, lang) })}</th>{F.SC.map((s) => <td key={s.k} className={"r num" + (s.k === "expc" ? " on" : "")}>{s.net != null ? fmt(s.net) : ""}</td>)}</tr>
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="po-block">
                <h3 className="po-h3">{p("ch_cash")}<span className="po-be"><i aria-hidden="true" />{tr("lg_break")}</span></h3>
                <figure className="po-chart">
                  <div className="pp-cw"><CashflowSVG bands={bands} cost={q.cost} horizon={hz} lang={lang} money={fmt} labelScale={1.35} title={ppt("ch_cash", lang)} /></div>
                  <div className="pp-cn"><CashflowSVG bands={bands} cost={q.cost} horizon={hz} lang={lang} money={fmt} narrow title={ppt("ch_cash", lang)} /></div>
                </figure>
                <details className="pp-disc">
                  <summary>{ppt("table_show", lang)}<ChevronDown className="pp-ic" aria-hidden="true" /></summary>
                  <div className="pp-tbl-wrap">
                    <table className="pp-tbl">
                      <caption className="pp-sr">{ppt("ch_cash", lang)}</caption>
                      <thead><tr><th scope="col">{ppt("year", lang)}</th>{F.SC.map((s) => <th key={s.k} scope="col">{s.label}</th>)}</tr></thead>
                      <tbody>
                        {rowsE.map((v, i) => (
                          <tr key={i}><th scope="row" style={{ fontWeight: 500 }}>{i + 1}</th><td>{fmt(rowsP[i] ?? 0)}</td><td className="is-exp">{fmt(v)}</td><td>{fmt(rowsO[i] ?? 0)}</td></tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </details>
              </div>

              {doNothing > 0 && (
                <div className="po-block">
                  <h3 className="po-h3">{ppt("vs_h", lang, { y: yearsN(hz, lang) })}</h3>
                  <div className="po-vs">
                    <div><span>{ppt("vs_without", lang)}</span><b className="num">{fmt(doNothing)}</b><i style={{ width: `${(doNothing / vsMax) * 100}%`, background: CHART.cons }} aria-hidden="true" /></div>
                    <div><span>{ppt("vs_with", lang)}</span><b className="num">{fmt(withSolar)}</b><i style={{ width: `${(withSolar / vsMax) * 100}%`, background: CHART.prod }} aria-hidden="true" /></div>
                  </div>
                  <p className="po-note">{ppt("vs_note", lang, { i: nf(inflPct, 1) })}</p>
                </div>
              )}
            </section>

            {/* financing on its own, apart from the cash price, only when the installer entered it for this quote */}
            {loan > 0 && (
              <section className="po-part po-sub-part" aria-labelledby="pp-fin-h">
                <h3 className="po-h3" id="pp-fin-h">{p("q4_fin_h")}</h3>
                <dl className="po-fin">
                  <div><dt>{tr("pdf_loan_h")}</dt><dd>{fmt(loan)}</dd></div>
                  <div><dt>{tr("pdf_save_h")}</dt><dd>{fmt(mSave)}</dd></div>
                  <div><dt>{tr("pdf_net_h")}</dt><dd className={loanNet >= 0 ? "is-pos" : "is-neg"}>{(loanNet >= 0 ? "+" : "") + fmt(loanNet)}</dd></div>
                </dl>
                <p className="po-say">{loanNet >= 0 ? p("fin_good", { v: fmt(loanNet) }) : p("fin_bad", { v: fmt(-loanNet) })}</p>
                <p className="po-note">{p("q4_fin_only")}</p>
                {(() => {
                  const sl = supportLine(support, lang, { costMdl: q.cost * (Number(fx?.MDL) || 0) });
                  return sl ? <p className="pp-sup-total">{sl.head}{sl.net ? <><br />{sl.net}</> : null}</p> : null;
                })()}
              </section>
            )}

            {/* partner banks' loans on this offer, and applying to one (docs/FINANCING.md); off unless switched on */}
            {financing?.offers?.length > 0 && <LoanCalculator code={params.code} lang={lang} financing={financing} clientName={inputs.client || ""} />}
            {/* the support programmes frozen with this offer (Moldova); off unless switched on */}
            <SupportOffer support={support} lang={lang} costMdl={q.cost * (Number(fx?.MDL) || 0)} />

            <section className="po-part po-sub-part" aria-labelledby="pp-asm-h">
              <h3 className="po-h3" id="pp-asm-h">{tr("pdf_assump_h")}<small>{tr("pdf2_assump_s")}</small></h3>
              <p className="po-asl">
                {[
                  [p("as_price_now"), fmt.perKwh(priceY)],
                  [tr("as_export_scheme"), t(marketKey(inputs.market, E), lang)],
                  ...(inputs.tariffMode === "differentiated" ? [[tr("as_md_tariff"), tr("as_md_tariff_v", { d: nf(E.mdDayRateMdl, 2), n: nf(E.mdNightRateMdl, 2) })]] : []),
                  [tr("as_yield_exp"), tr("as_yield_v", { n: nf(yieldUsed, 0) })],
                  [p("pv_opex"), p("q4_pyr", { n: nf(Number(E.opexPct) || 0, 1) })],
                  [tr("pdf_horizon"), tr("as_horizon_v", { n: hz })],
                ].map(([k, v], i, all) => <span key={k}>{k}: <b>{v}</b>{i < all.length - 1 ? "; " : "."}</span>)}
              </p>
              <p className="po-note">{p("q4_inv_one")} {p("pv_unc")} {p("q4_not_model")}</p>
              {/* the client re-runs the same calculation on their own price and price growth */}
              <ClientAudit inputs={inputs} assumptions={E} lang={lang} currency={fmt.currency} rate={fmt.rate} />
            </section>

            {/* ================= 4  warranties, scope, payment and acceptance ================= */}
            <section className="po-part" aria-labelledby="pp-terms-h">
              <span id="po-4" className="po-anchor" />
              <div className="po-head">
                <span className="po-n">4</span>
                <h2 className="po-h2" id="pp-terms-h">{p("q4_p4_h")}</h2>
                <p>{p("q4_p4_s")}</p>
              </div>

              <div className="po-block po-block-first">
                <h3 className="po-h3">{p("q4_war_h")}</h3>
                <div className="po-tw">
                  <table className="po-t po-war">
                    <thead><tr><th scope="col">{p("war_what")}</th><th scope="col">{p("war_len")}</th><th scope="col">{p("q4_war_prod")}</th><th scope="col">{p("war_by")}</th></tr></thead>
                    <tbody>
                      {wRows.map((w, i) => (
                        <tr key={i}>
                          <th scope="row">{w.what}</th>
                          <td className={"w-len" + (w.len ? "" : " po-dim")}>{w.len || p("q4_war_tbc")}</td>
                          <td className="w-prod">{w.product || coName}</td>
                          <td className="w-by">{w.by === "installer" ? p("q4_war_inst") : p("q4_war_maker")}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="po-note">{p("q4_war_note")}</p>
              </div>

              <div className="po-block po-two">
                <div>
                  <h3 className="po-h3">{p("inc_h")}</h3>
                  <ul>{scope.include.map((s, i) => <li key={i}>{s}</li>)}</ul>
                </div>
                <div>
                  <h3 className="po-h3 is-out">{p("exc_h")}</h3>
                  <ul>{scope.exclude.map((s, i) => <li key={i}>{s}</li>)}</ul>
                </div>
              </div>

              <div className="po-block">
                <h3 className="po-h3">{p("q4_tl_h")}<small>{p("q4_tl_note")}</small></h3>
                <ol className="po-steps">
                  {[1, 2, 3, 4, 5, 6].map((i) => <li key={i}><span className="po-m">{i}</span>{p("q4_s" + i)}</li>)}
                </ol>
                {/* the installer's own record near the client, frozen with the offer (lib/gridTiming.js); experience, not a promise */}
                {gridTiming && <p className="po-note">{p("q4_grid_typical", gridTimingVars(gridTiming, lang))}</p>}
              </div>

              <div className="po-block">
                <h3 className="po-h3">{p("q4_pay_h")}</h3>
                <div className="po-tw">
                  <table className="po-t po-pay">
                    <tbody>
                      {sched.steps.map((s, i) => (
                        <tr key={s.trigger}><td className="po-m">{s.pct}%</td><th scope="row">{pt("tr_" + s.trigger, lang)}</th><td className="r num">{fmt(stageAmts[i])}</td></tr>
                      ))}
                      <tr className="tot"><td className="po-m">100%</td><th scope="row">{p("q4_pay_total")}</th><td className="r num">{fmt(q.cost)}</td></tr>
                    </tbody>
                  </table>
                </div>
                <p className="po-note">{p("pay_lead").replace(/:\s*$/, ".")} {p("q4_term", { n: sched.termDays })}</p>
              </div>
            </section>

            {/* Accept and sign: the entire point of the LIVE offer versus the PDF is that the client can act on it here. */}
            <section id="accept" className="po-part po-accept" aria-labelledby="pp-acc-h">
              <h2 className="po-h2" id="pp-acc-h" tabIndex={-1}>{p("q4_acc_h")}</h2>
              <p className="po-lead">{preview?.ref ? p("w4_acc_stmt_np") : p("w4_acc_stmt", { r: refCode })}</p>
              <div className="po-sum">
                <div>
                  <span className="po-k">{p("q4_total")}</span>
                  <LivePrice {...priceProps} />
                </div>
                <span className={"po-valid" + (expired ? " is-over" : "")}>{validShort}</span>
              </div>
              {preview ? (
                // the installer's preview: the client signs here; nothing is signed, sent or recorded from a preview
                <p className="po-preview-note" role="note">{preview.note}</p>
              ) : (
                <>
                  <OfferBanner lang={lang} accepted={accepted} offer={offer} chosenOption={chosenOption} currency={fmt.currency} rate={fmt.rate}
                    optionLabels={Object.fromEntries(options.map((o, i) => [i + 2, o.label || ppt("opt_n", lang, { n: i + 2 })]))} />
                  <Tracker code={params.code} accepted={accepted} lang={lang} demo={demo} signedName={signedName} signedDate={signedDate}
                    signature={signature} qsign={qsign} qsignOutcome={["declined", "invalid", "pending"].includes(searchParams?.qsign) ? searchParams.qsign : null} />
                </>
              )}
              <div className="po-acc-foot">
                <div className="po-contact-b">
                  <h3 className="po-h3">{ppt("contact_h", lang)}</h3>
                  {preparedBy?.name && <span className="po-who">{preparedBy.name}</span>}
                  <span className="po-dim">{coName}</span>
                  {tel && (
                    <a className="pp-btn pp-btn-ghost" href={`tel:${tel}`} aria-label={ppt("call_aria", lang, { phone })}>
                      <Phone className="pp-ic" aria-hidden="true" /><span className="pp-num">{phone}</span>
                    </a>
                  )}
                </div>
                <div className="po-contact-b">
                  <h3 className="po-h3">{p("w4_pdf_h")}</h3>
                  <span className="po-dim">{p("w4_pdf_s")}</span>
                  <a className="pp-btn pp-btn-ghost" href={pdfHref} target="_blank" rel="noopener noreferrer">
                    <Download className="pp-ic" aria-hidden="true" />{p("w4_pdf")}<span className="pp-sr"> ({ppt("new_tab", lang)})</span>
                  </a>
                </div>
              </div>
            </section>
          </div>

          {/* Wide screens: the offer stays in view while the client reads. */}
          <aside className="pp-rail" aria-label={ppt("rail_h", lang)}>
            <div className="po-rail">
              <span className="po-k">{p("q4_total")}</span>
              <LivePrice {...priceProps} />
              {vatRate > 0 && <p className="po-vat">{p("q4_vat", { r: nf(vatRate, 0), v: fmt(vatEur) })}</p>}
              <dl className="po-rail-dl">
                <div><dt>{p("q4_save_y")}</dt><dd>{fmt(q.year1)}</dd></div>
                <div><dt>{p("q4_payback")}</dt><dd>{yrsF(bands.expc.payback)}</dd></div>
              </dl>
              <AcceptLink className="pp-btn pp-btn-accept pp-btn-block" label={acceptLabel} doneLabel={doneLabel} accepted={accepted} />
              <p className={"po-valid" + (expired ? " is-over" : "")}>{validShort}</p>
              <a className="po-pdf" href={pdfHref} target="_blank" rel="noopener noreferrer">
                <Download className="pp-ic" aria-hidden="true" />{p("w4_pdf")}<span className="pp-sr"> ({ppt("new_tab", lang)})</span>
              </a>
              {preparedBy?.name && (
                <div className="po-rail-who">
                  <div><small>{ppt("contact_h", lang)}</small><b>{preparedBy.name}</b></div>
                  {tel && (
                    <a className="pp-call" href={`tel:${tel}`} aria-label={ppt("call_aria", lang, { phone })}>
                      <Phone className="pp-ic" aria-hidden="true" />
                    </a>
                  )}
                </div>
              )}
            </div>
          </aside>
        </div>

        <footer className="pp-foot">
          <p>{signedDay ? ppt("signed_on", lang, { d: signedDay }) : expired ? ppt("expired_full", lang, { d: validUntil }) : ppt("valid_full", lang, { d: validUntil })}</p>
          {/* the reading time per section, said plainly, with the way out (OFFER_TRACKING) */}
          {tracking && !accepted && !preview && <SectionTracker code={params.code} lang={lang} company={coName} />}
          {/* Every offer a homeowner opens carries a tasteful VoltMira credit. The mark is drawn exactly as the brand's. */}
          <a className="pp-credit" href="https://voltmira.com" target="_blank" rel="noopener noreferrer">
            <span>
              <LogoMark size={22} />
              {t("powered_by", lang)}
            </span>
            <small>{t("powered_by_sub", lang)}</small>
          </a>
          {/* This page tracks real opens/time-viewed on a real homeowner (see Privacy Policy's "Proposal analytics"):
              the disclosure is always reachable. */}
          <a className="pp-privacy" href="https://voltmira.com/privacy" target="_blank" rel="noopener noreferrer">
            {ppt("privacy", lang)}
          </a>
        </footer>
      </div>

      {/* Phones: price and button in reach once the first part has scrolled away. */}
      {!accepted && (
        <StickyCta label={ppt("rail_h", lang)}>
          <LivePrice {...priceProps} note={p("q4_total")} />
          <AcceptLink className="pp-btn pp-btn-accept" label={acceptLabel} doneLabel={doneLabel} accepted={false} />
        </StickyCta>
      )}
    </main>
  );
}
