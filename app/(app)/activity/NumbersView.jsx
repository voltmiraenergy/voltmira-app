// app/(app)/activity/NumbersView.jsx — "Figures", the second tab of Activity (?view=numbers): the whole book in seven
// numbers and the last 30 days against the 30 before (figures.js, the same as the dashboard's tab), and the contracts by
// the month they were signed (SignedChart.jsx, on the dashboard until 2026-12-27). Server component: every number is
// computed from rows the workspace already has; nothing is illustrative.
import { supabaseServer } from "../../../lib/supabase.js";
import { currentUser } from "../../../lib/session.js";
import { projectVisibility } from "../../../lib/projectAccess.js";
import { companyEngine } from "../../../lib/engineSettings.js";
import { t } from "../../../lib/i18n.js";
import { proposalStatsByProject, sentOnly } from "../../../lib/proposalStats.js";
import { agreedEngines, rowFigures } from "../../../lib/agreedFigures.js";
import { signedDay, signedLog, signedMonths } from "../../../lib/dashboardFigures.js";
import { stagesFor } from "../../../lib/milestoneServer.js";
import { moneyFormatter } from "../../../lib/money.js";
import { mdDayKey } from "../../../lib/tz.js";
import { LOCALE } from "../../../lib/relTime.js";
import { dt } from "../../../lib/dashText.js";
import { bookFigures } from "./figures.js";
import Numbers from "./Numbers.jsx";
import SignedChart from "./SignedChart.jsx";
import LeadAttribution from "../leads/LeadAttribution.jsx";

// the moment the page was asked for, read once per request
const requestTime = () => Date.now();

export default async function NumbersView({ co, lang }) {
  const sb = await supabaseServer();
  const [user, { data: projects }, allStats, linkedRes, E, stages, signedRes, allLeads] = await Promise.all([
    currentUser(),
    sb.from("projects").select("*").order("updated_at", { ascending: false }),
    proposalStatsByProject(sb),
    sb.from("leads").select("*").not("project_id", "is", null).limit(1000),
    companyEngine(co),
    stagesFor(sb),
    // when each job turned signed, for the ones no other record dates (lib/dashboardFigures.js signedDay)
    sb.from("activity").select("link, created_at").eq("kind", "won").order("created_at", { ascending: false }).limit(1000),
    // every contact, for the channels they come from (on the Contacte page until 2026-12-28)
    sb.from("leads").select("*"),
  ]);
  // when the owner has turned access control on, a salesperson's figures are of their own offers, as on the dashboard
  const list = (projects || []).filter(await projectVisibility(user || {}, co));
  const stats = sentOnly(allStats, list);
  const leads = linkedRes?.error ? [] : (linkedRes?.data || []);
  const fmt = moneyFormatter({ currency: co?.currency, lang, fx: E?.fx });
  const now = requestTime();
  // a signed job keeps the prices its client agreed to, whatever Settings say today (lib/agreedFigures.js)
  const agreed = await agreedEngines(sb, co);
  const Q = new Map(list.map((r) => [r.id, rowFigures(r, E, agreed, fmt.currency)]));
  const gross = new Map([...Q].map(([id, q]) => [id, q.grossCost]));

  const logged = signedLog(signedRes?.error ? [] : signedRes?.data);
  const stagesBy = Map.groupBy(stages, (m) => m.project_id);
  const signed = signedMonths(list.filter((r) => r.status === "won").map((r) => ({ eur: gross.get(r.id) || 0,
    day: signedDay(r, { acceptedAt: stats.get(r.id)?.acceptedAt, stages: stagesBy.get(r.id), loggedAt: logged.get(r.id) }) })), mdDayKey(now));
  const monthName = (k, month) => new Date(k + "-15T12:00:00Z").toLocaleDateString(LOCALE[lang] || LOCALE.en, { month, timeZone: "UTC", ...(month === "long" ? { year: "numeric" } : {}) });
  const months = signed.months.map((m) => ({ ...m, short: monthName(m.month, "short").replace(".", ""), long: monthName(m.month, "long"),
    value: fmt(m.eur), compact: fmt.compact(m.eur), count: dt("ch_n", lang, { n: m.n }) }));

  return (
    <>
      <section className="dx-card">
        <Numbers {...bookFigures({ list, stats, leads, Q, gross, E, fmt, lang, now })} vitalsTitle={t("dx_vitals", lang)} lang={lang} fmt={fmt} />
      </section>
      {signed.any && <SignedChart months={months} undated={signed.undated} lang={lang} />}
      <LeadAttribution leads={allLeads?.data || []} lang={lang} />
    </>
  );
}
