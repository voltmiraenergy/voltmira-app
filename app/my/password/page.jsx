// app/my/password/page.jsx: choosing a new password (2026-12-24, sign-in with e-mail and password). Two ways here, both signed in:
//   from the e-mailed "new password" link (/my/auth/confirm with type=recovery opens a session and lands here with ?reset=1), or
//   from the settings ("Schimbă parola"). One field, shown or hidden, the same strength advice as the sign-up, one green button that saves.
import { requireMy, myContext } from "../../../lib/my/server.js";
import { tFor, pick } from "../../../lib/my/copy.js";
import { PATHS } from "../../../lib/my/paths.js";
import Shell, { PageHead } from "../_components/Shell.jsx";
import PasswordForm from "../_components/PasswordForm.jsx";

export async function generateMetadata() {
  const { lang } = await myContext();
  return { title: tFor(lang)("pw_meta") };
}

export default async function PasswordPage({ searchParams }) {
  const sp = (await searchParams) || {};
  const ctx = await requireMy(PATHS.password);
  const { lang } = ctx;
  const t = tFor(lang);
  const reset = sp.reset === "1";
  return (
    <Shell ctx={ctx} t={t} active="settings">
      <PageHead eyebrow="My VoltMira" title={t(reset ? "pw_h_reset" : "pw_h")} lead={t("pw_p")} />
      <div className="stack-lg" style={{ maxWidth: 560 }}>
        <section className="card stack" aria-label={t(reset ? "pw_h_reset" : "pw_h")}>
          <PasswordForm copy={pick(lang, "pw_*", "login_pw_*", "err_*", "working")} done={reset ? PATHS.home : PATHS.settings} back={reset ? null : PATHS.settings} />
        </section>
      </div>
    </Shell>
  );
}
