"use client";
// app/(app)/projects/[id]/steps/JobSummary.jsx: the job's own summary, beside its cards (2026-12-08). The Job tab used to put its cards in
// two columns, and a job with one card (an offer out, its grid file under way) left the right half of the page empty. It is now laid out
// like the offer: the cards in the wide column, and this panel beside them with what an installer looks up while the job runs (what it is
// worth, the system, the client and where, when it was sent or signed) and a way to each section of the page. On a computer it stays
// beside the cards while they scroll; below 1100 px it sits above them.
import { emptyText } from "../../../../../lib/emptyValue.js";
import { st } from "./text.js";

export default function JobSummary({ lang, nf, num, value, valueSub, kwp, panels, batt, battKwh, client, email, address, when, sections }) {
  return (
    <aside className="qsum qsum-job" aria-labelledby="qj-h">
      <div className="qsum-body">
        <h2 className="qsum-h" id="qj-h">{st("job_h", lang)}</h2>
        <dl className="qsum-list">
          <div className="qsum-row is-key">
            <dt>{st("job_value", lang)}</dt>
            <dd className="qsum-v">{value}</dd>
            {valueSub ? <dd className="qsum-s">{valueSub}</dd> : null}
          </div>
          <div className="qsum-row">
            <dt>{st("sum_system", lang)}</dt>
            <dd className="qsum-v">{nf(kwp, kwp >= 100 ? 0 : 2)} <small>kWp</small></dd>
            <dd className="qsum-s">
              {panels ? st("sum_panels", lang, { n: num(panels.count), w: panels.watt }) : st("sum_typed", lang)}
              {batt && battKwh > 0 ? <>; {st("sum_batt", lang, { v: nf(battKwh, Number.isInteger(+battKwh) ? 0 : 1) })}</> : null}
            </dd>
          </div>
          <div className="qsum-row">
            <dt>{st("job_client", lang)}</dt>
            <dd className="qsum-v qsum-text">{client || emptyText(lang)}</dd>
            {email ? <dd className="qsum-s"><a className="qj-mail" href={"mailto:" + email}>{email}</a></dd> : null}
          </div>
          {address ? (
            <div className="qsum-row">
              <dt>{st("job_addr", lang)}</dt>
              <dd className="qsum-s qj-addr">{address}</dd>
            </div>
          ) : null}
          {when ? (
            <div className="qsum-row">
              <dt>{when.signed ? st("job_signed", lang) : st("job_sent", lang)}</dt>
              <dd className="qsum-v qsum-text">{when.date}</dd>
              {when.valid ? <dd className="qsum-s">{when.valid}</dd> : null}
            </div>
          ) : null}
        </dl>
        {/* the way to each section of the job, when there is more than one */}
        {sections.length > 1 ? (
          <nav className="qj-nav" aria-label={st("job_on_page", lang)}>
            <p className="qj-nav-h">{st("job_on_page", lang)}</p>
            <ul>
              {sections.map(([id, label]) => <li key={id}><a href={"#" + id}>{label}</a></li>)}
            </ul>
          </nav>
        ) : null}
      </div>
    </aside>
  );
}
