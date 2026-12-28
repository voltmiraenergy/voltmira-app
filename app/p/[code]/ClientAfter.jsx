// app/p/[code]/ClientAfter.jsx — the client's own page once they have signed.
// While the installation runs: how far along it is, each step with the date
// the installer recorded and what the step means, and who to ask. Once the
// system runs: what it has produced against what the offer said, what that
// energy is worth at the offer's prices, the steps folded away. Always: a way
// to recommend the installer (RecommendShare.jsx). Data from the offer
// route's `after` (lib/clientJourney.js). Server-rendered.
// The bills and papers (lib/clientPapers.js): what is paid and what is due,
// each stage's invoice and its pay page (app/pay/[token]); the signed offer's
// PDF, the documents the installer put here, and the offer's warranties.
import { ppt, kwhUnit } from "./text.js";
import { fmtDate } from "../../../lib/tz.js";
import { toIntlPhone } from "../../../lib/phone.js";
import RecommendShare from "./RecommendShare.jsx";
import ProdBars from "./ProdBars.jsx";
import { svt } from "../../../lib/serviceText.js";
import { pt, money, dayName } from "../../../lib/payText.js";

const LOC = { en: "en-GB", ro: "ro-RO", ru: "ru-RU", uk: "uk-UA" };

export default function ClientAfter({ after, lang, code, referral = null, company, nf, fmt, preparedBy = null, market = "MD",
  pdfHref = null, signedName = null, signedDay = null, wRows = [], preview = false }) {
  const loc = LOC[lang] || LOC.en;
  const day = (d) => fmtDate(`${d}T12:00:00Z`, loc, { day: "numeric", month: "long" });
  const monthLong = (m) => fmtDate(`${m}-15T12:00:00Z`, loc, { month: "long", year: "numeric" });
  const { steps = [], next = null, production, facts = {} } = after || {};
  const rows = production?.rows || [];
  const live = !next;
  const co = company.shortName || company.name || "";
  const nowIdx = steps.findIndex((s) => s.id === next);

  const stepList = (
    <ol className="pp-jsteps">
      {steps.map((s, i) => {
        const cls = s.at ? "done" : s.id === next ? "now" : "";
        return (
          <li key={s.id} className={cls}>
            <span className="pp-step-dot" aria-hidden="true">{s.at ? "" : i + 1}</span>
            <span className="pp-step-b">
              <span className="pp-step-t">{ppt("af_s_" + s.id, lang)}</span>
              {s.id === next && <span className="pp-step-x">{ppt("af_d_" + s.id, lang, { co })}</span>}
            </span>
            <span className="pp-step-d">{s.at ? day(s.at) : s.id === next ? ppt("af_next", lang) : ""}</span>
          </li>
        );
      })}
    </ol>
  );

  // ---- payments: every stage of the job, each issued one with its invoice and pay link
  const pay = after?.payments || null;
  const M = (v) => money(v, pay?.currency, lang);
  const stateLine = (s) => {
    if (s.state === "planned") return ppt("af_pay_planned", lang);
    if (s.state === "paid") return s.paidOn ? ppt("af_pay_paid", lang, { d: dayName(s.paidOn, lang) }) : ppt("af_pay_paid_nd", lang);
    return s.dueOn ? ppt(s.state === "overdue" ? "af_pay_overdue" : "af_pay_open", lang, { d: dayName(s.dueOn, lang) }) : "";
  };
  // part of an issued stage already paid: on a line of its own
  const partLine = (s) => (s.paid > 0 && s.owed > 0 ? ppt("af_pay_part", lang, { paid: M(s.paid), owed: M(s.owed) }) : "");
  const payCard = pay && pay.stages.length ? (
    <div className="pp-card pp-af-pay">
      <div className="pp-af-pay-top">
        <h3>{ppt("af_pay_h", lang)}</h3>
        <p>
          {ppt("af_pay_sum", lang, { paid: M(pay.paid), total: M(pay.total) })}{" "}
          {pay.due > 0 ? ppt("af_pay_due", lang, { due: M(pay.due) }) : pay.later > 0 ? ppt("af_pay_later", lang, { later: M(pay.later) }) : ppt("af_pay_all", lang)}
        </p>
      </div>
      <div className="pp-af-bar" aria-hidden="true"><span style={{ width: `${pay.total > 0 ? Math.round((pay.paid / pay.total) * 100) : 0}%` }} /></div>
      <ol className="pp-af-pays">
        {pay.stages.map((s) => (
          <li key={s.seq} className={"st-" + s.state}>
            <span className="pp-af-pct">{s.pct}%</span>
            <span className="pp-af-pay-b">
              <b>{pt("tr_" + s.trigger, lang)}</b>
              {stateLine(s) && <small className="st">{stateLine(s)}</small>}
              {partLine(s) && <small>{partLine(s)}</small>}
              {s.invoiceNo && <small>{ppt("af_pay_inv", lang, { no: s.invoiceNo })}</small>}
            </span>
            <span className="pp-af-amt">{M(s.amount)}</span>
            {s.url && !preview && (s.owed > 0
              ? <a className="pp-btn pp-btn-accept" href={s.url}>{ppt("af_pay_go", lang)}</a>
              : <a className="pp-btn pp-btn-ghost" href={s.url}>{ppt("af_pay_see", lang)}</a>)}
          </li>
        ))}
      </ol>
    </div>
  ) : null;

  // ---- documents: the signed offer, what the installer put here, and the offer's warranties
  const docs = Array.isArray(after?.docs) ? after.docs : [];
  const liveAt = steps.find((s) => s.id === "live")?.at || null;
  const docsCard = (
    <div className="pp-card pp-af-docs">
      <h3>{ppt("af_docs_h", lang)}</h3>
      <ul className="pp-af-doclist">
        <li>
          <span className="pp-af-doc-b">
            <b>{ppt("af_doc_offer", lang)}</b>
            {signedDay && <small>{signedName ? ppt("af_doc_signed_by", lang, { name: signedName, d: signedDay }) : ppt("signed_on", lang, { d: signedDay })}</small>}
          </span>
          {pdfHref && (
            <a className="pp-btn pp-btn-ghost" href={pdfHref} target="_blank" rel="noopener noreferrer">
              {ppt("af_doc_pdf", lang)}<span className="pp-sr"> ({ppt("new_tab", lang)})</span>
            </a>
          )}
        </li>
        {docs.map((d) => (
          <li key={d.kind}>
            <span className="pp-af-doc-b">
              <b>{ppt("af_doc_" + d.kind, lang)}</b>
              <small>{d.at ? ppt("af_doc_from", lang, { co, d: dayName(d.at, lang) }) : ppt("af_doc_from_nd", lang, { co })}</small>
            </span>
            {!preview && <a className="pp-btn pp-btn-ghost" href={`/p/${code}/doc/${d.kind}`}>{ppt("af_doc_open", lang)}</a>}
          </li>
        ))}
      </ul>
      {wRows.length > 0 && (
        <div className="pp-af-war">
          <h4>{ppt("af_war_h", lang)}</h4>
          <dl>
            {wRows.map((w, i) => (
              <div key={i}>
                <dt>{w.what}{w.product ? <small>{w.product}</small> : null}</dt>
                <dd>{w.len || ppt("af_war_tbc", lang)}<small>{w.by === "installer" ? co : ppt("af_war_maker", lang)}</small></dd>
              </div>
            ))}
          </dl>
          <p className="pp-af-foot">
            {liveAt && <>{ppt("af_war_live", lang, { d: day(liveAt) })} </>}
            <a href="#po-4">{ppt("af_war_more", lang)}</a>
          </p>
        </div>
      )}
    </div>
  );

  const phone = toIntlPhone(preparedBy?.phone, market);
  const ask = preparedBy?.name && phone ? (
    <div className="pp-card pp-af-ask">
      <div>
        <h3>{ppt("af_ask", lang)}</h3>
        <p>{ppt("af_ask_who", lang, { name: preparedBy.name, co })}</p>
      </div>
      <div className="pp-af-ask-btns">
        <a className="pp-btn pp-btn-ghost" href={`tel:+${phone}`}>{ppt("af_call", lang)}</a>
        <a className="pp-btn pp-wapp" href={`https://wa.me/${phone}`} target="_blank" rel="noopener noreferrer">WhatsApp</a>
      </div>
    </div>
  ) : null;

  return (
    <section className="pp-sec pp-after" aria-labelledby="pp-after-h">
      <header className="pp-af-head">
        <h2 className="pp-h2" id="pp-after-h">{ppt(live ? "af_h_live" : "af_h", lang)}</h2>
        <p className="pp-lead">{live ? ppt("af_sub_live", lang) : ppt("af_sub", lang, { step: ppt("af_s_" + next, lang) })}</p>
      </header>

      {!live && (
        <div className="pp-card pp-af-prog">
          <div className="pp-af-prog-top">
            <b>{ppt("af_progress", lang, { n: nowIdx + 1, t: steps.length })}</b>
            <span>{ppt("af_s_" + next, lang)}</span>
          </div>
          <div className="pp-af-track" aria-hidden="true">
            {steps.map((s) => <span key={s.id} className={s.at ? "on" : s.id === next ? "now" : ""} />)}
          </div>
          {stepList}
        </div>
      )}

      {live && (
        <div className="pp-card pp-prod">
          <h3>{ppt("af_prod_h", lang)}</h3>
          {rows.length ? (
            <>
              <dl className="pp-af-tiles">
                <div><dt>{ppt("af_t_total", lang)}</dt><dd>{nf(production.total, 0)} <small>{kwhUnit(lang)}</small></dd><dd className="s">{ppt("af_t_total_s", lang, { n: rows.length })}</dd></div>
                {production.pct != null && (
                  <div className={production.pct >= 100 ? "up" : ""}><dt>{ppt("af_t_pct", lang)}</dt><dd>{nf(production.pct, 0)}%</dd><dd className="s">{ppt("af_t_pct_s", lang)}</dd></div>
                )}
                {facts.valueEur != null && fmt && (
                  <div><dt>{ppt("af_t_value", lang)}</dt><dd>{fmt(facts.valueEur)}</dd><dd className="s">{ppt("af_t_value_s", lang)}</dd></div>
                )}
                {facts.best && (
                  <div><dt>{ppt("af_t_best", lang)}</dt><dd>{nf(facts.best.kwh, 0)} <small>{kwhUnit(lang)}</small></dd><dd className="s">{monthLong(facts.best.month)}</dd></div>
                )}
              </dl>
              <ProdBars rows={rows} lang={lang} nf={nf} best={facts.best} />
              <p className="pp-af-foot">
                {facts.last && ppt("af_last", lang, { m: monthLong(facts.last) })}
                {facts.days != null && <> {ppt("af_days", lang, { d: facts.days })}</>}
              </p>
            </>
          ) : (
            <p className="pp-prod-none">{ppt("af_prod_none", lang)}</p>
          )}
        </div>
      )}

      {payCard}
      {docsCard}

      {ask}

      {/* something wrong with the system: the client tells the installer from their own page (Phase 5) */}
      {live && after?.serviceUrl && (
        <div className="pp-card pp-rec">
          <h3>{svt("cp_card_h", lang)}</h3>
          <p>{svt("cp_card_p", lang, { company: co })}</p>
          <a className="pp-btn pp-btn-ghost" href={after.serviceUrl}>{svt("cp_title", lang)}</a>
        </div>
      )}

      <div className="pp-card pp-rec">
        <h3>{ppt("rec_h", lang)}</h3>
        <p>{ppt("rec_p", lang, { co })}</p>
        <RecommendShare code={referral || code} lang={lang} company={co} />
        <p className="pp-rec-note">{ppt("rec_get", lang)}</p>
      </div>

      {live && (
        <details className="pp-card pp-af-done">
          <summary>
            <span>{ppt("af_h", lang)}</span>
            <small>{ppt(facts.days != null ? "af_done_days" : "af_done", lang, { n: facts.done ?? steps.length, d: facts.days })}</small>
          </summary>
          {stepList}
        </details>
      )}
    </section>
  );
}
