// app/(app)/layout.jsx — authenticated app shell: ink sidebar (icon nav, amber
// active, profile card), themed canvas. Same visual language as the live demo
// via <AppTheme/>. Responsive (collapses to a bottom bar on mobile).
import { redirect } from "next/navigation";
import Link from "next/link";
import { ChevronRight, Receipt, BarChart3 } from "lucide-react";
import SignOut from "./signout.jsx";
import ThemeToggle from "./ThemeToggle.jsx";
import SideNav from "./SideNav.jsx";
import AppTheme from "./AppTheme.jsx";
import { PRO_BRAND, PRO_NAME } from "../../lib/brand.js";
import OfflineReady from "./OfflineReady.jsx";
import MobileBack from "../../components/MobileBack.jsx";
import KeepSignedIn from "../../components/KeepSignedIn.jsx";
import SignupSeen from "../../components/SignupSeen.jsx";
import Logo from "../../lib/Logo.jsx";
import HtmlLang from "../../lib/HtmlLang.jsx";
import "./rows.css";
import { t, normLang } from "../../lib/i18n.js";
import { dt } from "../../lib/dashText.js";
import { pt } from "../../lib/portfolioText.js";
import { et } from "../../lib/energyText.js";
import { oft } from "../../lib/offersText.js";
import { dec } from "../../lib/decimals.js";
import { kwUnit } from "../p/[code]/text.js";
import { currentUser, currentCompany } from "../../lib/session.js";
import { supabaseAdmin, supabaseServer } from "../../lib/supabase.js";
import { menuGroups } from "../../lib/studioMenu.js";
import { isDemoEmail } from "../../lib/demo.js";
import { isPlatformAdmin } from "../../lib/platformAdmin.js";
import { holdFor } from "../../lib/feeHold.js";
import { feePaywallOn } from "../../lib/jobFees.js";
import { monthName } from "../../lib/feeText.js";
import FeeHoldBanner from "../../components/FeeHoldBanner.jsx";
import DemoChip from "../../components/DemoChip.jsx";
import CommandPalette from "../../components/CommandPalette.jsx";
import SearchButton from "../../components/SearchButton.jsx";
import ChangeHost from "../../components/ChangeHost.jsx";
import NewOfferHost from "../../components/NewOfferHost.jsx";
import { catalogOn } from "../../lib/stockFollow.js";


// Initials for the profile avatar — first letters of the first two words, or the
// first two characters of an email local-part. Matches the demo's initialsOf().
function initialsOf(name) {
  const s = (name || "").trim();
  if (!s) return "?";
  if (s.includes("@")) return s.slice(0, 2).toUpperCase();
  const parts = s.split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] || "") + (parts[1]?.[0] || "")).toUpperCase() || s.slice(0, 2).toUpperCase();
}

export default async function AppLayout({ children }) {
  const user = await currentUser();
  if (!user) redirect("/login");
  const co = await currentCompany();
  const lang = normLang(co?.lang);

  // The logged-in user's own profile (name + personal avatar) for the sidebar card.
  const { data: prof } = await supabaseAdmin().from("profiles").select("name, avatar_url").eq("id", user.id).maybeSingle();
  // NB: never fall back to the company name here — the card already shows it on
  // the line underneath, so a user with no profile name got it printed twice.
  const who = prof?.name || user.user_metadata?.full_name || user.user_metadata?.name || user.email || "";
  // Personal avatar wins; then the company logo; then initials.
  const avatar = prof?.avatar_url || co?.logo_url || "";
  // a VoltMira statement unpaid past its date: what is held, on every page (lib/feeHold.js)
  const hold = await holdFor(supabaseAdmin(), co?.id).catch(() => ({ level: 0 }));


  // Portfolios are for larger plants and lenders: the page shows in the menu once the workspace has one (lib/studioMenu.js);
  // before that it opens from the search and from Settings. No table yet reads as none.
  const { data: anyPortfolio } = await (await supabaseServer()).from("portfolios").select("id").limit(1);
  // the menu in the order of the work: the dashboard, Selling, After signing, Company
  const groups = menuGroups({ lang, market: co?.default_market || "MD", portfolios: !!anyPortfolio?.length, catalog: catalogOn() });
  const items = groups.flatMap((g) => g.items);

  // the Ctrl+K search on every page (components/CommandPalette.jsx): every page, including the ones
  // that live only in Settings or the profile, and the labels it needs
  const searchPages = [...items, { href: "/dashboard/map", label: dt("map_btn", lang) }, { href: "/portfolios", label: pt("nav", lang) }, { href: "/energy", label: et("nav", lang) }, { href: "/profile", label: t("pf_title", lang) }].filter((p, i, a) => a.findIndex((x) => x.href === p.href) === i);
  const searchLabels = {
    trigger: t("dx_search", lang), placeholder: t("dx_pal_ph", lang), actions: t("dx_pal_actions", lang),
    quotes: t("nav_projects", lang), jobs: t("nav_jobs", lang), leads: t("nav_leads", lang), pages: t("dx_pal_pages", lang),
    none: t("dx_pal_none", lang), hint: t("dx_pal_hint", lang), close: t("close", lang), newQuote: t("btn_new_quote", lang), untitled: t("untitled", lang),
  };
  // the saved templates ("Save as template" in the editor), a list in the "New offer" window
  const templates = (Array.isArray(co?.quote_templates) ? co.quote_templates : []).map((x) => ({
    id: x.id, name: x.name,
    sys: [`${dec(Number(x.kw), Number.isInteger(Number(x.kw)) ? 0 : 1, lang)}\u00a0${kwUnit(lang)}`, x.batt && oft("batt", lang), x.market !== (co.default_market || "MD") && x.market].filter(Boolean).join(", "),
  }));
  const statusLabels = Object.fromEntries(["draft", "sent", "won", "lost"].map((s) => [s, t("st_" + s, lang)]));

  return (
    <div className="app">
      <AppTheme />
      <CommandPalette pages={searchPages} labels={searchLabels} statusLabels={statusLabels} />
      {/* the question before a change with consequences, and the payment link after it (lib/changeClient.js) */}
      <ChangeHost lang={lang} />
      {/* "New offer", the short window every button opens (components/NewOfferHost.jsx) */}
      <NewOfferHost lang={lang} market={co?.default_market || "MD"} templates={templates} />
      {/* also keeps the workspace language on the device, for the error page and /login (lib/HtmlLang.jsx) */}
      <HtmlLang lang={lang} persist />
      <a className="skip-link" href="#main">{lang === "ro" ? "Sari la conținut" : lang === "ru" ? "К содержимому" : lang === "uk" ? "До вмісту" : "Skip to content"}</a>
      <aside className="sidebar">
        {/* the one VoltMira logo, and the product's name beside it as plain text (lib/brand.js) */}
        <Link className="logo" href="/dashboard" aria-label={PRO_BRAND}><Logo size={32} /><span className="logo-sub" aria-hidden="true">{PRO_NAME}</span></Link>
        <SearchButton className="side-search side-search-desk" label={t("dx_search_short", lang)} />
        <SideNav groups={groups} moreLabel={t("nav_more", lang)}
          sheetSearch={<SearchButton className="side-search" label={t("dx_search_short", lang)} kbd={false} />}
          sheetFooter={
            <>
              <Link className="more-foot-profile" href="/profile">
                {avatar
                  ? <img className="avatar" src={avatar} alt="" />
                  : <div className="avatar">{initialsOf(who)}</div>}
                <div className="who"><b>{who}</b><span>{co?.name}</span></div>
              </Link>
              {/* VoltMira's own team: the CEO overview, on a phone too */}
              {isPlatformAdmin(user.email) && (
                <Link className="more-admin" href="/admin"><BarChart3 size={20} strokeWidth={1.85} aria-hidden="true" />{t("side_admin_short", lang)}</Link>
              )}
              <ThemeToggle lang={lang} />
              <SignOut lang={lang} />
            </>
          } />
        <div className="side-foot">
          <div className="side-card">
            <Link className="profile" href="/profile" style={{ textDecoration: "none", color: "inherit" }} title={t("pf_title", lang)}>
              {avatar
                ? <img className="avatar" src={avatar} alt="" style={{ objectFit: "cover", background: "var(--paper-2)" }} />
                : <div className="avatar">{initialsOf(who)}</div>}
              <div className="who"><b>{who}</b><span>{co?.name}</span></div>
            </Link>
            {/* VoltMira is free. The fee per won project (lib/jobFees.js) is dormant: its card shows only with JOB_FEES on */}
            {feePaywallOn() && <Link className="side-plan" href="/settings?tab=fees">
              <i className="sp-ico"><Receipt size={15} strokeWidth={2} aria-hidden="true" /></i>
              <span className="sp-tx">
                <b>{t("side_fees", lang)}</b>
                <small>{t("side_fees_sub", lang)}</small>
              </span>
              <ChevronRight className="sp-go" size={15} strokeWidth={2} aria-hidden="true" />
            </Link>}
            {/* VoltMira's own team (PLATFORM_ADMIN_EMAILS): the admin screens, starting with who signs up */}
            {isPlatformAdmin(user.email) && (
              <Link className="side-admin" href="/admin">{t("side_admin", lang)}</Link>
            )}
          </div>
          {/* theme and sign-out on one line, so a short screen still shows both */}
          <div className="side-acts">
            <ThemeToggle lang={lang} />
            <SignOut lang={lang} />
          </div>
        </div>
      </aside>
      <main className="main" id="main">
        {/* Demo tenants are real workspaces (see lib/demoSeed.js), so without this
            strip there is nothing telling a visitor the data is invented. */}
        {/* Offline mode: keeps opened pages and recent quotes for places
            with no signal, and says so when there is none. */}
        <OfflineReady lang={lang} demo={isDemoEmail(user.email)} />
        <MobileBack lang={lang} />
        {/* renews this device's 30-day sign-in once a day (lib/authCookie.js) */}
        <KeepSignedIn />
        {/* the first visit puts the person's country on their sign-up (app/api/signup-seen) */}
        {!isDemoEmail(user.email) && <SignupSeen />}
        {isDemoEmail(user.email) && (
          <DemoChip badge={t("demo_badge", lang)} note={t("demo_note", lang)} cta={t("demo_cta", lang)} />
        )}
        <FeeHoldBanner lang={lang} level={hold.level} daysLate={hold.daysLate || 0} month={monthName(hold.month, lang)}
          href={hold.invoiceId ? `/fees/invoice/${hold.invoiceId}` : "/settings?tab=fees"} />
        {children}
      </main>
    </div>
  );
}
