// app/my/settings/page.jsx: the account, kept simple: the e-mail address (read only), the language, the password (its own page), signing out, what is kept and where it lives,
// and the two ways to delete, with the limits of deletion stated plainly. No avatar, no profile score, no preferences beyond the language.
import { requireMy, myContext } from "../../../lib/my/server.js";
import { tFor, pick } from "../../../lib/my/copy.js";
import { PATHS } from "../../../lib/my/paths.js";
import { privacyFor } from "../../../lib/my/links.js";
import Shell, { PageHead } from "../_components/Shell.jsx";
import { LangSetting, DeleteData, DeleteAccount } from "../_components/SettingsActions.jsx";

export async function generateMetadata() {
  const { lang } = await myContext();
  return { title: tFor(lang)("st_meta") };
}

export default async function SettingsPage() {
  const ctx = await requireMy(PATHS.settings);
  const { lang, user } = ctx;
  const t = tFor(lang);
  const c = pick(lang, "st_*", "err_*", "cancel");
  return (
    <Shell ctx={ctx} t={t} active="settings">
      <PageHead eyebrow="My VoltMira" title={t("nav_settings")} lead={t("st_sub")} />
      <div className="stack-lg" style={{ maxWidth: 760 }}>
        <section className="card stack" aria-labelledby="acc-h">
          <h2 className="h3" id="acc-h">{t("nav_account")}</h2>
          <dl className="facts">
            <div><dt>{t("st_email")}</dt><dd>{user.email}<small>{t("st_email_note")}</small></dd></div>
          </dl>
          <LangSetting copy={c} lang={lang} />
        </section>

        {/* the password (2026-12-24, sign-in with e-mail and password): changed on its own page, which the e-mailed link also opens */}
        <section className="card stack" aria-labelledby="pw-h">
          <h2 className="h3" id="pw-h">{t("st_pw_h")}</h2>
          <p className="muted">{t("st_pw_p")}</p>
          <p><a className="btn btn-ghost" href={PATHS.password}>{t("st_pw_btn")}</a></p>
        </section>

        <section className="card stack" aria-labelledby="ses-h">
          <h2 className="h3" id="ses-h">{t("st_session_h")}</h2>
          <p className="muted">{t("st_signout_note")}</p>
          <form method="post" action="/api/my/auth/logout"><button className="btn btn-ghost" type="submit">{t("nav_signout")}</button></form>
        </section>

        <section className="card stack" aria-labelledby="pr-h">
          <h2 className="h3" id="pr-h">{t("st_priv_h")}</h2>
          <ul className="bullets">{[1, 2, 3, 4, 5, 6].map((n) => <li key={n}>{t("st_priv_" + n)}</li>)}</ul>
          <p><a className="link" href={privacyFor()}>{t("privacy_link")}</a></p>
        </section>

        <section className="card stack" aria-labelledby="del-h">
          <h2 className="h3" id="del-h">{t("st_del_h")}</h2>
          <DeleteData copy={c} />
          <hr style={{ border: 0, borderTop: "1px solid var(--line)", margin: "4px 0" }} />
          <DeleteAccount copy={c} email={user.email || ""} />
          <p className="fine">{t("st_del_limits")}</p>
        </section>
      </div>
    </Shell>
  );
}
