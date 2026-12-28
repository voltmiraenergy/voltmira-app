"use client";
// app/(app)/dashboard/InstallBoard.jsx — the signed jobs being installed, side by side: the seven steps of each on one line
// (lib/jobSteps.js, the same as on its own page and on the Jobs board), whose turn it is, and the next step with the button
// that records it. The change goes through the same question as everywhere else (lib/changeClient.js, runAction.js).
import Link from "next/link";
import ActionRow, { SaidAloud, useActions } from "./actions.jsx";

/**
 * @param {{ jobs: { key: string, title: string, client: string, href: string, count: string, who: string, next: string,
 *   steps: { id: string, state: string, label: string }[], actions: object[] }[], labels: { next: string, acts: object }, todayKey: string, lang: string }} p
 */
export default function InstallBoard({ jobs, labels, todayKey, lang }) {
  const acts = useActions({ lang, todayKey });
  return (
    <>
      <SaidAloud said={acts.said} labels={labels.acts} lang={lang} />
      <ul className="dx-jobs">
        {jobs.map((j) => (
          <li key={j.key} className="dx-job">
            <div className="dx-job-top">
              <div>
                <Link href={j.href} className="dx-job-title">{j.title}</Link>
                {j.client && <span className="dx-job-client">{j.client}</span>}
              </div>
              <span className="dx-job-n">{j.count}</span>
            </div>
            <ol className="dx-steps">
              {j.steps.map((s) => <li key={s.id} className={s.state} title={s.label}><span className="sr">{s.label}</span></li>)}
            </ol>
            <p className="dx-job-next">{labels.next}: <b>{j.next}</b>{j.who && <span>{j.who}</span>}</p>
            <ActionRow m={j} acts={acts} labels={labels.acts} lang={lang} />
          </li>
        ))}
      </ul>
      {acts.dialog}
    </>
  );
}
