// app/my/_components/Shell.jsx: the frame of every signed-in page: skip link, top navigation (dashboard, properties, analyses, reports, account
// menu), language switch, and the main area. A server component: nothing here needs the browser except the language buttons.
import Link from "next/link";
import Logo from "./Logo.jsx";
import Icon from "./Icon.jsx";
import LangSwitch from "./LangSwitch.jsx";
import { PATHS } from "../../../lib/my/paths.js";
import { homeFor } from "../../../lib/my/links.js";

const NAV = [["home", PATHS.home, "nav_home"], ["properties", PATHS.properties, "nav_properties"], ["analyses", PATHS.analyses, "nav_analyses"], ["reports", PATHS.reports, "nav_reports"]];

/**
 * @param {{ ctx: { lang: string, user: { email?: string } }, t: Function, active?: string, busy?: boolean, children: any }} p
 * busy: the page is still on its way (app/my/loading.jsx): the top bar stays, the main area holds the loader.
 */
export default function Shell({ ctx, t, active, busy = false, children }) {
  const email = (ctx.user && ctx.user.email) || "";
  return (
    <>
      <a className="skip" href="#main">{t("skip")}</a>
      <header className="my-head">
        <div className="my-head-in">
          <Logo href={homeFor(ctx.lang)} />
          <nav className="my-nav" aria-label={t("nav_label")}>
            {NAV.map(([id, href, key]) => (
              <Link key={id} href={href} aria-current={active === id ? "page" : undefined}>{t(key)}</Link>
            ))}
          </nav>
          <div className="my-tools">
            <LangSwitch lang={ctx.lang} label={t("lang_label")} />
            <details className="acct">
              <summary aria-label={t("nav_account")}>
                <span>{email}</span>
                <Icon name="chevron" className="chev" />
              </summary>
              <div className="acct-menu">
                <Link href={PATHS.settings}>{t("nav_settings")}</Link>
                <a href={homeFor(ctx.lang)}>{t("nav_site")}</a>
                <hr />
                {/* a plain form: it signs out with no script at all (lib/my/auth.js answers a form post with a redirect) */}
                <form method="post" action="/api/my/auth/logout"><button type="submit">{t("nav_signout")}</button></form>
              </div>
            </details>
          </div>
        </div>
      </header>
      <main id="main" className={busy ? "my-main my-loading" : "my-main"} aria-busy={busy ? "true" : undefined}>{children}</main>
    </>
  );
}

/** The heading block every page opens with. */
export function PageHead({ eyebrow, title, lead, children }) {
  return (
    <div className="ph">
      {eyebrow ? <p className="eyebrow">{eyebrow}</p> : null}
      <h1 className="h1">{title}</h1>
      {lead ? <p className="lead">{lead}</p> : null}
      {children}
    </div>
  );
}
