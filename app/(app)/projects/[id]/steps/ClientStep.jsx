"use client";
// app/(app)/projects/[id]/steps/ClientStep.jsx: step 1, the client and the home (Batch 14, 2026-12-07). Who the offer is for, where
// the house is (the address with its map), the roof drawn on the satellite picture and the roof photo, the country and the
// currency the client reads the offer in, then the installer's own follow-up: who owns the quote, when to call back, notes.
// The inputs and handlers are the editor's own (editor.jsx keeps the quote's state and its saving); this file only lays them out.
import AddressField from "../../../../../components/AddressField.jsx";
import RoofPhoto from "../RoofPhoto.jsx";
import SurveyPart from "../SurveyPart.jsx";
import EditorGroup from "../../../../../components/EditorGroup.jsx";
import { Qi, t3, curTxt } from "./shared.jsx";
import { st } from "./text.js";
import { normCurrency } from "../../../../../lib/offerCurrency.js";

export default function ClientStep({ c }) {
  const { lang, tr, p, update, clientRef, pickAddress, typeAddress, openDesigner, initial, team, changeMarket, changeOfferCurrency, curHint, offerCur, workspaceCurrency, manyMarkets, meName } = c;
  const drawn = Array.isArray(p.siteDesign?.planes) && p.siteDesign.planes.length > 0;
  const noPin = p.lat == null || p.lon == null;
  // the country and the currency the client reads every amount in (offer, PDF, proforma), side by side
  const where = (
    <>
        <div className="qs-2" style={manyMarkets ? { marginTop: 15 } : undefined}>
          <div className="field"><label>{tr("market")}</label>
            <select className="input" value={p.market} onChange={(e) => changeMarket(e.target.value)}>
              <option value="MD">{tr("market_md")}</option>
              <option value="UA">{tr("market_ua")}</option>
              <option value="RO">{tr("market_ro")}</option>
            </select></div>
          <div className="field">
            <label htmlFor="offer-currency">{t3(lang, "Moneda ofertei", "Currency of the offer", "Валюта оферты", "Валюта пропозиції")}</label>
            <select id="offer-currency" className="input" value={p.offerCurrency || ""} onChange={(e) => changeOfferCurrency(e.target.value)}>
              <option value="">{t3(lang, "Ca în setări", "As in Settings", "Из настроек", "Як у налаштуваннях")} ({curTxt(lang, normCurrency(workspaceCurrency) || "EUR", "short")})</option>
              {["MDL", "UAH", "EUR", "RON"].map((cc) => <option key={cc} value={cc}>{curTxt(lang, cc, "opt")}</option>)}
            </select></div>
        </div>
        {curHint && (
          <div className="cal-note" style={{ marginBottom: 4 }} role="status">
            <div className="cal-h" style={{ fontWeight: 500 }}>
              {curHint.kind === "switched"
                ? t3(lang,
                  `Am trecut oferta pe ${curTxt(lang, curHint.currency, "acc")}, pentru ${curTxt(lang, curHint.currency, "who")}. Poți alege altă monedă oricând.`,
                  `Switched the offer to ${curTxt(lang, curHint.currency, "acc")} for ${curTxt(lang, curHint.currency, "who")}. You can pick another currency any time.`,
                  `Оферта переведена в ${curTxt(lang, curHint.currency, "acc")} для ${curTxt(lang, curHint.currency, "who")}. Валюту можно сменить в любой момент.`,
                  `Пропозицію переведено в ${curTxt(lang, curHint.currency, "acc")} для ${curTxt(lang, curHint.currency, "who")}. Валюту можна змінити будь-коли.`)
                : curHint.kind === "suggest"
                  ? t3(lang,
                    `Oferta e în euro, ca în setări. Pentru ${curTxt(lang, curHint.currency, "who")} o poți trece pe ${curTxt(lang, curHint.currency, "acc")}.`,
                    `The offer is in euro, as in your settings. For ${curTxt(lang, curHint.currency, "who")} you can switch it to ${curTxt(lang, curHint.currency, "acc")}.`,
                    `Оферта в евро, как в настройках. Для ${curTxt(lang, curHint.currency, "who")} её можно перевести в ${curTxt(lang, curHint.currency, "acc")}.`,
                    `Пропозиція в євро, як у налаштуваннях. Для ${curTxt(lang, curHint.currency, "who")} її можна перевести в ${curTxt(lang, curHint.currency, "acc")}.`)
                  : t3(lang,
                    `Oferta e în ${offerCur}, pentru ${curTxt(lang, curHint.currency, "who")}.`,
                    `This offer is in ${offerCur}, for ${curTxt(lang, curHint.currency, "who")}.`,
                    `Оферта в ${offerCur} для ${curTxt(lang, curHint.currency, "who")}.`,
                    `Пропозиція в ${offerCur} для ${curTxt(lang, curHint.currency, "who")}.`)}
            </div>
            {curHint.kind !== "switched" && (
              <button type="button" className="btn ghost sm" style={{ marginTop: 8 }} onClick={() => changeOfferCurrency(curHint.currency)}>
                {t3(lang, `Treci pe ${curHint.currency}`, `Switch to ${curHint.currency}`, `Перевести в ${curHint.currency}`, `Перевести в ${curHint.currency}`)}
              </button>
            )}
          </div>
        )}
    </>
  );
  return (
    <div className="qs-cards">
      <section className="card">
        <h3>{tr("client_site")}</h3>
        <div className="qs-2" id="q-client">
          <div className="field"><label>{tr("client_name")}</label>
            <input ref={clientRef} className="input" value={p.client} autoComplete="off" onChange={(e) => update({ client: e.target.value })} /></div>
          {/* where the follow-up reminders go, when they are switched on in Settings; optional */}
          <div className="field"><label>{tr("client_email")}</label>
            <input type="email" className="input" value={p.clientEmail || ""} placeholder={tr("client_email_ph")}
              onChange={(e) => update({ clientEmail: e.target.value })} /></div>
        </div>
        <div className="field" id="q-house"><label>{tr("address")}</label>
          <AddressField lang={lang} value={p.address} lat={p.lat} lng={p.lon} mapSize={300}
            onText={typeAddress} onPick={pickAddress} />
        </div>
        {/* the roof drawn on the satellite picture (components/SiteDesigner.jsx) needs the pin; the photo is the offer's picture */}
        <div className="qb-tools">
          <button type="button" className={"qb-tool" + (drawn ? " done" : "")} disabled={noPin}
            title={noPin ? tr("site_designer_need_address") : undefined} onClick={openDesigner}>
            <span className="qb-tool-ic"><Qi d="roof" size={17} /></span>
            <span className="qb-tool-tx"><b>{tr("site_designer_open")}</b><small>{noPin ? tr("site_designer_need_address") : tr("qb_tool_roof_sub")}</small></span>
            <Qi d="chev" size={15} />
          </button>
          <RoofPhoto projectId={initial.id} url={p.siteDesign?.photoUrl || null} lang={lang}
            onChange={(url) => { const sd = { ...(p.siteDesign || {}) }; delete sd.photoPlace; if (url) sd.photoUrl = url; else delete sd.photoUrl; update({ siteDesign: sd }); }} />
        </div>
        {manyMarkets && where}
      </section>

      {/* a workspace that sells in one country has nothing to choose here: folded, one line */}
      {!manyMarkets && (
        <EditorGroup id="q-market" title={st("market_h", lang)} summary={`${tr("market_" + String(p.market || "MD").toLowerCase())}, ${curTxt(lang, offerCur, "short")}`} used={!!curHint}>
          <div className="qs-sub">{where}</div>
        </EditorGroup>
      )}

      {/* the technical visit before signing: its day, and what was found; for the crew, never on the client's offer */}
      <EditorGroup id="q-survey" title={st("survey_h", lang)} summary={st("survey_s", lang)} lazy>
        <div className="qs-sub"><SurveyPart projectId={initial.id} companyId={initial.company_id} lang={lang} me={meName} /></div>
      </EditorGroup>

      {/* the installer's own follow-up: never on the client's offer */}
      <section className="card">
        <h3>{tr("next_followup")}</h3>
        <div className="qs-2">
          <div className="field"><label>{tr("next_followup")}</label>
            <input className="input" type="date" value={p.nextFollowUp || ""} onChange={(e) => update({ nextFollowUp: e.target.value })} /></div>
          {team.length >= 1 && (
            <div className="field"><label>{tr("proj_owner")}</label>
              <select className="input" value={p.ownerId || ""} onChange={(e) => update({ ownerId: e.target.value || null })}>
                <option value="">{tr("proj_owner_none")}</option>
                {team.map((m) => <option key={m.id} value={m.id}>{m.name || m.email}</option>)}
              </select>
            </div>
          )}
        </div>
        <div className="field"><label>{tr("notes_label")}</label>
          <textarea className="input" rows={3} value={p.notes} placeholder={tr("notes_ph")} onChange={(e) => update({ notes: e.target.value })} /></div>
        {initial.referral_source && (
          <div className="field" style={{ marginBottom: 0 }}><label>{tr("ref_source_label")}</label>
            <div className="qs-ref">{tr("ref_opt_" + initial.referral_source)}</div></div>
        )}
      </section>
    </div>
  );
}
