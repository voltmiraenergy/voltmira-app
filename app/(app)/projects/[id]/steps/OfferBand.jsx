"use client";
// app/(app)/projects/[id]/steps/OfferBand.jsx: the top of the offer (2026-12-28, the drawing the user picked): the house from above with
// the roof drawn on it, whose offer it is and where it stands, and its five figures, once. The price, the system, the payback, the
// year's saving and the installer's margin are printed here and in no step (the job's tab has its own summary, JobSummary.jsx).
// A figure that cannot be worked out yet is a word, or the button that fills it in; never a zero.
import { useEffect, useMemo, useState } from "react";
import { ChevronLeft, Ellipsis, House } from "lucide-react";
import BackLink from "../../../../../components/BackLink.jsx";
import MoreMenu from "../../../../../components/MoreMenu.jsx";
import HouseView from "../../../../../components/side/HouseView.jsx";
import { usePlaces } from "../../../../../components/side/page.js";
import { roofDrawn } from "../../../../../lib/roofDrawn.js";
import { roofTile } from "../../../../../lib/roofTile.js";
import { lct } from "../../../../../lib/contactText.js";
import { dt } from "../../../../../lib/dashText.js";
import { plt } from "../../../../../lib/plantText.js";
import { st } from "./text.js";

/**
 * Where the house is, how sure that is, and what would make it surer. Only a roof drawn over the photograph, or a place somebody
 * pointed at, is the house; an address is its area, and says so.
 * @param {{ id: string, p: object, was: { address: string, lat: number|null, lon: number|null }, place: object, lang: string }} o
 *   place: what the server knew when the page opened (page.jsx): { at, how, words, ask }; was: the address it knew it for
 */
export function useHouse({ id, p, was, place, lang }) {
  const { siteDesign, bom, kw } = p, drawn = Array.isArray(siteDesign?.planes) && siteDesign.planes.some((s) => s?.polygon?.length >= 3);
  const roof = useMemo(() => {
    if (!drawn) return null;
    try { return roofTile(roofDrawn({ design: siteDesign, bom, kw })); } catch { return null; }
  }, [drawn, siteDesign, bom, kw]);
  // the photograph it was drawn on
  const [z, setZ] = useState(18);
  useEffect(() => {
    if (!drawn) return undefined;
    let over = false;
    fetch(`/api/client-map?roof=${id}`).then((r) => (r.ok ? r.json() : null)).then((d) => { if (!over && d?.roof?.z) setZ(d.roof.z); }).catch(() => { /* the usual level */ });
    return () => { over = true; };
  }, [id, drawn]);

  const same = String(p.address || "") === String(was.address || "") && (p.lat ?? null) === was.lat && (p.lon ?? null) === was.lon;
  const found = usePlaces(same && !roof ? place : null);
  const spot = roof ? { at: roof.at, how: "pin" } : found ? { at: found.at, how: found.how }
    : same ? (place.at ? { at: place.at, how: place.how } : null) : p.lat != null && p.lon != null ? { at: [p.lat, p.lon], how: "street" } : null;
  const sure = spot?.how === "pin";
  return {
    spot, roof, z: roof ? z : undefined, sure,
    words: sure ? "" : same && !found ? place.words : lct(spot ? "pic_street" : "pic_none", lang),
    fix: sure ? "" : dt(String(p.address || "").trim() ? "mp_mark" : "mp_add", lang),
  };
}

/**
 * @param {object} o
 * @param {ReturnType<typeof useHouse>} o.house  @param {() => void} o.onHouse  the button on the picture
 * @param {{ text: string, tone: string, retry?: () => void }} o.saved
 * @param {any[]} o.items  the menu  @param {any} o.tabs  Offer and Job, once there is a job  @param {any} o.sub  the line under the title
 * @param {boolean} o.figures  the offer is open, not the job
 */
export default function OfferBand({ lang, tr, title, onTitle, back, house, onHouse, saved, items, tabs, sub, extra, figures, f }) {
  const [all, setAll] = useState(false);
  return (
    <header className="eb-band" id="qb-top">
      <div className={"eb-pic" + (house.spot ? "" : " none")}>
        <div className="eb-cut">{house.spot
          ? <HouseView key={house.spot.how + (house.roof ? "roof" : house.spot.at) + (house.z || "")} at={house.spot.at} how={house.spot.how} roof={house.roof} z={house.z} />
          : <House size={52} strokeWidth={1.3} aria-hidden="true" />}</div>
        {house.words ? (
          <p className="ct-where"><span>{house.words}</span>{house.fix ? <button type="button" onClick={onHouse}>{house.fix}</button> : null}</p>
        ) : null}
        {house.spot ? <small>{plt("ly_attr", lang)}</small> : null}
      </div>
      <div className="eb-in">
        <div className="eb-bar">
          {/* back-link: the phone's own Back stands aside for it (AppTheme.jsx) */}
          <BackLink href="/projects" className="back-link eb-b"><ChevronLeft size={20} aria-hidden="true" />{back}</BackLink>
          <span className={"qb-saved s-" + saved.tone} role="status">{saved.text}{saved.retry ? <button type="button" onClick={saved.retry}>{tr("retry")}</button> : null}{saved.signin ? <a href="/login" target="_blank" rel="noopener">{saved.signin}</a> : null}</span>
          {tabs}
          <MoreMenu label={tr("more_actions")} trigger={{ className: "eb-b eb-dots", children: <><Ellipsis size={20} aria-hidden="true" /><span className="sr">{tr("more_actions")}</span></> }} items={items} />
        </div>
        {extra}
        {/* the title is written where it is read; a hidden copy gives the field its size, so a long one wraps like any other title */}
        <h1 className="qb-title-wrap" data-value={title || " "}>
          <textarea id="q-title" className="qb-title" rows={1} value={title} maxLength={200} aria-label={tr("col_project")} spellCheck={false}
            onChange={(e) => onTitle(e.target.value.replace(/\s*\n\s*/g, " "))} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); e.currentTarget.blur(); } }} />
        </h1>
        <div className="eb-sub">{sub}</div>
        {figures && <Figures lang={lang} all={all} onAll={() => setAll((v) => !v)} {...f} />}
      </div>
    </header>
  );
}

function Figures({ lang, all, onAll, fmt, num, nf, yrs, yearsWord, q, kwp, panels, batt, battKwh, perW, grants, materials, margin, marginPct, marginVat = 0, marginLabour = true, consGuess, onAddCosts, empty, onChoose }) {
  const none = st("sum_empty", lang);
  // what the margin is worked out from: without the VAT that goes to the state, and before the work when nobody added it to the costs
  const marginSmall = <>{st("fig_margin", lang, { p: marginPct })}{marginVat > 0 ? "; " + st("sum_margin_vat", lang, { n: nf(marginVat, 0) }) : ""}
    {!marginLabour && <>{"; "}<button type="button" onClick={onAddCosts}>{st("sum_margin_nolabour", lang)}</button></>}</>;
  const rows = [
    ["price", st("fig_price", lang), empty ? "" : fmt(q.e.cost), empty ? "" : grants > 0 ? st("sum_grant", lang, { v: fmt(q.e.grossCost) }) : perW, null],
    ["system", st("sum_system", lang), empty ? "" : `${nf(kwp, kwp >= 100 ? 0 : 2)}\u00a0${st("u_kwp", lang)}`,
      empty ? "" : [panels ? st("sum_panels", lang, { n: num(panels.count), w: panels.watt }) : st("sum_typed", lang), batt && battKwh > 0 && st("sum_batt", lang, { v: nf(battKwh, Number.isInteger(+battKwh) ? 0 : 1) })].filter(Boolean).join(", "),
      empty ? [st("sum_choose", lang), onChoose] : null],
    ["pay", st("sum_payback", lang), empty ? "" : `${yrs(q.e.payback)} ${yearsWord}`, empty ? "" : consGuess ? st("fig_guess", lang) : st("sum_range", lang, { a: yrs(q.o.payback), b: yrs(q.p.payback) }), null],
    ["save", st("sum_y1", lang), empty ? "" : fmt(q.e.year1), empty ? "" : consGuess ? st("fig_guess", lang) : st("sum_month", lang, { v: fmt(q.e.year1 / 12) }), null],
    ["margin", st("sum_margin", lang), !empty && materials > 0 ? fmt(margin) : "", empty ? "" : materials > 0 ? marginSmall : st("sum_private", lang), !empty && !(materials > 0) ? [st("fig_costs", lang), onAddCosts] : null],
  ];
  return (
    <>
      <dl className={"eb-fig" + (all ? " all" : "")}>
        {rows.map(([k, name, value, small, act]) => (
          <div key={k} data-k={k}>
            <dt>{name}</dt>
            <dd className={value ? (k === "margin" && margin < 0 ? "neg" : undefined) : "no"}>{value || (act ? <button type="button" onClick={act[1]}>{act[0]}</button> : none)}</dd>
            {small ? <dd className="s">{small}</dd> : null}
          </div>
        ))}
      </dl>
      <button type="button" className="eb-all" aria-expanded={all} onClick={onAll}>{all ? st("fig_less", lang) : st("fig_all", lang)}</button>
    </>
  );
}
