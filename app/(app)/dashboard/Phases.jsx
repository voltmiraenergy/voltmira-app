"use client";
// app/(app)/dashboard/Phases.jsx — "Jobs by phase": the four parts of the planned line (lib/workflow.js PHASES: sell, close,
// build, run), one row each with how many jobs sit there, their contract value and how many have stood too long. Tapping a
// phase opens its jobs, most urgent first, each with its stage and its next step as a button that does it (actions.jsx).
// Under the phases, one line says what could go in a portfolio. The numbers come from the server; nothing is illustrative.
import { useState } from "react";
import Link from "next/link";
import { ChevronDown } from "lucide-react";
import { dt } from "../../../lib/dashText.js";
import ActionRow, { SaidAloud, useActions } from "./actions.jsx";

/**
 * @param {{ phases: { id: string, label: string, n: number, value: string, stuck: number, jobs: object[], more: { href: string, label: string }|null }[],
 *   pack: { line: string, cta: string }|null, labels: object, todayKey: string, lang: string }} p
 */
export default function Phases({ phases, pack, labels, todayKey, lang }) {
  const [open, setOpen] = useState(null);
  const acts = useActions({ lang, todayKey });

  return (
    <section className="dx-card dx-phases" aria-labelledby="dx-phases-h">
      <header className="dx-card-head">
        <div><h2 id="dx-phases-h">{dt("ph_h", lang)}</h2><p>{dt("ph_p", lang)}</p></div>
      </header>
      <SaidAloud said={acts.said} labels={labels} lang={lang} />

      {phases.some((p) => p.n > 0) && (
        <div className="dx-ph-bar" aria-hidden="true">
          {phases.filter((p) => p.n > 0).map((p) => <span key={p.id} className={"ph-" + p.id} style={{ flexGrow: p.n }} />)}
        </div>
      )}

      <ul className={"dx-ph-list" + (lang === "ru" ? " is-long" : "")}>
        {phases.map((p) => {
          const isOpen = open === p.id && p.n > 0;
          return (
            <li key={p.id} className={"dx-ph ph-" + p.id + (p.n ? "" : " zero")}>
              <button type="button" className="dx-ph-row" aria-expanded={isOpen} aria-controls={isOpen ? "dx-ph-" + p.id : undefined}
                onClick={() => setOpen(isOpen ? null : p.id)} disabled={!p.n}>
                <span className="dx-ph-sw" aria-hidden="true" />
                <span className="dx-ph-name">{p.label}</span>
                <span className="dx-ph-n">{dt("ph_n", lang, { n: p.n })}</span>
                <span className="dx-ph-v">{p.value}</span>
                {p.stuck > 0 ? <span className="dx-ph-stuck">{dt("stuck_n", lang, { n: p.stuck })}</span> : <span />}
                <ChevronDown size={16} strokeWidth={2.2} aria-hidden="true" />
              </button>
              {isOpen && (
                <div id={"dx-ph-" + p.id} className="dx-ph-jobs">
                  <ul>
                    {p.jobs.map((j) => (
                      <li key={j.key} className={j.stuck ? "stuck" : ""}>
                        <div className="dx-ph-job-top">
                          <Link href={j.href} className="dx-ph-job-t">{j.title}</Link>
                          <span className="dx-ph-stage">{j.stage}</span>
                        </div>
                        {(j.sub || j.when) && (
                          <p className="dx-ph-job-s">
                            {j.sub && <span>{j.sub}</span>}
                            {j.when && <span className={j.stuck ? "late" : ""}>{j.when}</span>}
                          </p>
                        )}
                        <ActionRow m={j} acts={acts} labels={labels} lang={lang} />
                      </li>
                    ))}
                  </ul>
                  {p.more && <Link className="dx-link dx-ph-more" href={p.more.href}>{p.more.label}</Link>}
                </div>
              )}
            </li>
          );
        })}
      </ul>

      {pack && <div className="dx-pack"><p>{pack.line}</p><Link className="dx-btn" href="/portfolios">{pack.cta}</Link></div>}
      {acts.dialog}
    </section>
  );
}
