// studio/layout.jsx — shell for the Studio section.
//
// Server component: it resolves the workspace once from the company row and hands it down, so every surface renders in the right
// language on the first paint, and works out money at the workspace's own settings, currency and rates, with the prices of the quotes
// its jobs are linked to (jobs-data.js workspace()).
import { currentCompany, currentUser } from "../../../lib/session.js";
import { supabaseServer } from "../../../lib/supabase.js";
import { isDemoEmail } from "../../../lib/demo.js";
import { normLang } from "../../../lib/i18n.js";
import { companyEngine } from "../../../lib/engineSettings.js";
import { linkedQuotes } from "../../../lib/studioWorkspace.js";
import { scheduleOf } from "../../../lib/milestones.js";
import { StudioLangProvider } from "./studio-kit.jsx";
import StudioShell from "./studio-shell.jsx";

export default async function StudioLayout({ children }) {
  let co = null, user = null, engine = null, quotes = {}, crews = [];
  try { co = await currentCompany(); user = await currentUser(); } catch { /* unauthenticated preview */ }
  const lang = co ? normLang(co.lang) : "en";
  if (co) {
    const sb = await supabaseServer();
    engine = await companyEngine(co);
    quotes = await linkedQuotes(sb, co, user, engine);
    // absent table (the jobs board's SQL has not run): no crews
    crews = (await sb.from("crews").select("id, name, members, color, active").order("created_at")).data || [];
  }
  const ws = {
    // the sample clients are the demo's; a real workspace starts with its own blank job
    demo: isDemoEmail(user?.email),
    currency: co?.currency || "EUR", engine, quotes, defaultMarket: co?.default_market || "MD",
    crews: crews.filter((c) => c.active !== false).map(({ id, name, members, color }) => ({ id, name, members, color })),
    depPct: Number(scheduleOf(co?.pay_schedule)?.steps?.[0]?.pct) || 30,
    // printed on the documents: the firm that signs them, never VoltMira
    company: { name: co?.name || "", legal: co?.legal_name || co?.name || "", idno: co?.reg_no || co?.idno || "", address: co?.legal_address || "", warrantyYears: Number(co?.install_warranty_years) || null },
  };
  return (
    <StudioLangProvider lang={lang}>
      <StudioShell lang={lang} ws={ws}>{children}</StudioShell>
    </StudioLangProvider>
  );
}
