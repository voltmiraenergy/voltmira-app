// lib/studioMenu.js — Studio's menu, in the order of the work (Studio rework, 2026-12-26): the dashboard, then Selling
// (contacts, offers), After signing (jobs, grid connections, service) and Company. Pure: the layout says what the
// workspace has, this says what it sees. The phone's bar and its "More" sheet read the same list (app/(app)/SideNav.jsx).
import { t } from "./i18n.js";
import { pt } from "./portfolioText.js";

/**
 * @param {object} a
 * @param {string} a.lang
 * @param {string} a.market      the workspace's own market: grid connections are Moldova's operators only
 * @param {boolean} a.portfolios the workspace has at least one portfolio
 * @param {boolean} a.catalog    the catalog page is on (lib/stockFollow.js catalogOn)
 * @returns {{ id: string, label: string|null, items: { href: string, label: string }[] }[]}
 */
export function menuGroups({ lang, market = "MD", portfolios = false, catalog = true }) {
  const page = (href, key) => ({ href, label: t(key, lang) });
  return [
    { id: "home", label: null, items: [page("/dashboard", "nav_dashboard")] },
    { id: "sell", label: t("nav_g_sell", lang), items: [page("/leads", "nav_leads"), page("/projects", "nav_projects")] },
    { id: "after", label: t("nav_g_after", lang), items: [
      page("/jobs", "nav_jobs"),
      ...(market === "MD" ? [page("/grid", "nav_grid")] : []),
      page("/service", "nav_service"),
      ...(portfolios ? [{ href: "/portfolios", label: pt("nav", lang) }] : []),
    ] },
    { id: "firm", label: t("nav_g_firm", lang), items: [
      ...(catalog ? [page("/catalog", "nav_catalog")] : []),
      page("/documents", "nav_documents"), page("/activity", "nav_activity"), page("/team", "nav_team"),
      page("/settings", "nav_settings"), page("/guide", "nav_guide"),
    ] },
  ];
}
