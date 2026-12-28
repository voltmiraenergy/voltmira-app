// app/(app)/team/page.jsx — Team plan attribute: member list + seats + invites.
// RLS lets any member read teammates; invite/remove happen via /api/team
// (owner-gated server-side — the UI hiding is convenience, not security).
import "../dx.css";
import "./team.css";
import { supabaseServer, supabaseAdmin } from "../../../lib/supabase.js";
import { currentCompany } from "../../../lib/session.js";
import { t, normLang } from "../../../lib/i18n.js";
import { seatCap as planSeatCap, seatsOpen as planSeatsOpen } from "../../../lib/plans.js";
import { companyEngine } from "../../../lib/engineSettings.js";
import { rowFigures, agreedEngines } from "../../../lib/agreedFigures.js";
import { canViewTeamPerformance } from "../../../lib/rbac.js";
import TeamActions from "./TeamActions.jsx";
import { moneyFormatter } from "../../../lib/money.js";
import { appTitle } from "../../../lib/pageTitle.js";

export const dynamic = "force-dynamic";
export const generateMetadata = appTitle("nav_team");

export default async function Team() {
  const sb = await supabaseServer();
  const [co, { data: { user } }] = await Promise.all([currentCompany(), sb.auth.getUser()]);
  const lang = normLang(co?.lang);
  // Members + project owner counts via the service role, scoped to the caller's
  // own company id — the `profiles` RLS recurses, so a user-session read errors.
  const admin = supabaseAdmin();
  const [{ data: members }, { data: projs }] = co
    ? await Promise.all([
        // select("*") so the optional `title` column is included when present but
        // never errors on a workspace that hasn't run the add-profile-title migration.
        admin.from("profiles").select("*").eq("company_id", co.id).order("created_at"),
        admin.from("projects").select("*").eq("company_id", co.id),
      ])
    : [{ data: [] }, { data: [] }];

  // Per-member breakdown: quotes, wins, win rate and the € pipeline they own, so
  // clicking a teammate shows who's actually closing vs whose pipeline is stuck.
  const E = await companyEngine(co);
  const agreed = await agreedEngines(await supabaseServer(), co);
  const counts = {};
  const stats = {};
  for (const p of projs || []) {
    const o = p.owner_id; if (!o) continue;
    counts[o] = (counts[o] || 0) + 1;
    const s = (stats[o] ||= { total: 0, won: 0, lost: 0, pipelineEur: 0, wonEur: 0 });
    s.total++;
    let gc = 0; try { gc = rowFigures(p, E, agreed, co?.currency).grossCost || 0; } catch { gc = 0; }
    if (p.status === "won") { s.won++; s.wonEur += gc; }
    else if (p.status === "lost") s.lost++;
    else if (p.status === "sent") s.pipelineEur += gc;
  }
  for (const o of Object.keys(stats)) {
    const s = stats[o];
    s.winRate = (s.won + s.lost) ? Math.round((s.won / (s.won + s.lost)) * 100) : null;
  }

  // Who has actually accepted? A profile row exists the moment they're invited,
  // so without this the owner can't tell "joined" from "never opened the email".
  // last_sign_in_at is the honest signal, and it only lives on the auth user.
  const pending = [];
  await Promise.all((members || []).map(async (m) => {
    try {
      const { data } = await admin.auth.admin.getUserById(m.id);
      if (data?.user && !data.user.last_sign_in_at) pending.push(m.id);
    } catch { /* auth lookup is a nicety — never break the page over it */ }
  }));

  // top-of-page stats: seats (plan-aware cap, matches /api/team), members, and
  // quotes still in play (anything not yet won or lost).
  const memberCount = (members || []).length;
  // Single source of truth (lib/plans.js), and it matches what /api/team will
  // actually enforce — the meter used to promise five seats on every plan.
  const capRaw = planSeatCap(co?.plan, memberCount);
  const seatCap = capRaw === Infinity ? null : capRaw;    // null = unlimited
  const seatPct = seatCap ? Math.min(100, Math.round((memberCount / seatCap) * 100)) : 100;
  const seatsOpen = planSeatsOpen(co?.plan, memberCount) ?? 0;
  const staff = Math.max(0, memberCount - (members || []).filter(m => m.role === "owner").length);
  const inPlay = (projs || []).filter(p => p.status !== "won" && p.status !== "lost").length;

  // RBAC (lib/rbac.js, off by default): once an owner turns this on, a
  // non-manager/non-owner only ever sees their OWN row's numbers — never a
  // teammate's pipeline or win rate. Filtered here, server-side, before
  // anything reaches the client, rather than hidden with CSS on a page that
  // already has the real numbers in its props.
  const me = (members || []).find((m) => m.id === user?.id) || null;
  const restrictedView = !canViewTeamPerformance(me, co?.rbac_enabled);
  const visibleStats = restrictedView
    ? (user?.id && stats[user.id] ? { [user.id]: stats[user.id] } : {})
    : stats;
  const visibleCounts = restrictedView
    ? (user?.id ? { [user.id]: counts[user.id] || 0 } : {})
    : counts;

  // Team-wide money, so the header answers "is this team actually producing?"
  // (blank for a restricted viewer — see visibleStats above; the header tile
  // itself is hidden in that case, not shown with someone else's total).
  const teamWonEur = Object.values(visibleStats).reduce((s, x) => s + (x.wonEur || 0), 0);
  const fmt = moneyFormatter({ currency: co?.currency, lang, fx: E?.fx });

  // Who leads on won value, named only when this viewer may see teammates'
  // numbers and someone has actually closed something.
  const leader = restrictedView ? null : Object.entries(visibleStats)
    .filter(([, x]) => x.wonEur > 0)
    .sort((a, b) => b[1].wonEur - a[1].wonEur)[0] || null;
  const leaderName = leader ? ((members || []).find((m) => m.id === leader[0])?.name || "").trim().split(/\s+/)[0] : "";

  return (
    <div className="dx tmx">
      <header className="dx-head">
        <div className="dx-hello">
          <h1>{t("team_title", lang)}</h1>
          <p className="dx-summary">
            {t("team_sub", lang, { co: co?.name || "" })}
            {leader && leaderName ? " " + t("team_leader", lang, { name: leaderName, v: fmt(leader[1].wonEur) }) : ""}
          </p>
        </div>
      </header>

      {/* One measured strip instead of three floating tiles — seats read as
          discrete pips (you can count what's left at a glance), and the money
          column gives the team a scoreboard rather than just a headcount. */}
      <section className="team-hero">
        <div className="th-item">
          <div className="th-lbl">{t("team_seats_label", lang)}</div>
          {seatCap ? (
            <>
              <div className="th-val">{memberCount}<span className="th-of">/ {seatCap}</span></div>
              <div className="seat-pips" aria-hidden="true">
                {Array.from({ length: seatCap }).map((_, i) => (
                  <span key={i} className={"pip" + (i < memberCount ? " on" : "")} />
                ))}
              </div>
              <div className="th-sub">{t(seatsOpen === 1 ? "team_seats_open_1" : "team_seats_open", lang, { n: seatsOpen })}</div>
            </>
          ) : (
            <>
              <div className="th-val">{memberCount}</div>
              <div className="th-sub" style={{ marginTop: 12 }}>{t("team_seats_unlimited", lang)}</div>
            </>
          )}
        </div>

        <div className="th-item">
          <div className="th-lbl">{t("members", lang)}</div>
          <div className="th-val">{memberCount}</div>
          <div className="th-sub">{t("team_members_sub", lang, { n: staff })}</div>
        </div>

        <div className="th-item">
          <div className="th-lbl">{t("team_stat_quotes", lang)}</div>
          <div className="th-val">{inPlay}</div>
          <div className="th-sub">{t("team_quotes_sub", lang)}</div>
        </div>

        <div className="th-item">
          <div className="th-lbl">{restrictedView ? t("tm_st_wonval_own", lang) : t("tm_st_wonval", lang)}</div>
          <div className="th-val th-money">{fmt(teamWonEur)}</div>
          <div className="th-sub">{restrictedView ? "" : t("team_won_sub", lang)}</div>
        </div>
      </section>

      <TeamActions lang={lang} meId={user?.id} me={me} restrictedView={restrictedView}
        members={members || []} counts={visibleCounts} pending={pending} stats={visibleStats}
        currency={co?.currency || "EUR"} seatCap={seatCap} rbacEnabled={!!co?.rbac_enabled} />
    </div>
  );
}
