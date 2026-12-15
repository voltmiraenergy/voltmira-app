// app/my/login/page.jsx: "Welcome to My VoltMira". A visitor gives an e-mail address and gets a code and a link; nothing else is asked.
// A person who is already signed in goes straight to where they were heading. When the workspace is not switched on in this environment the page
// says so and offers the public tools, which need no account; it never shows a form that cannot work.
// The heading lives in the form (LoginForm), so each step has exactly one: "Welcome to My VoltMira", then "Check your email".
import { redirect } from "next/navigation";
import { myContext } from "../../../lib/my/server.js";
import { tFor, pick } from "../../../lib/my/copy.js";
import { safeMyNext } from "../../../lib/my/paths.js";
import { testInboxUrl } from "../../../lib/my/env.js";
import { homeFor, discoverFor, verifyFor, privacyFor } from "../../../lib/my/links.js";
import Logo from "../_components/Logo.jsx";
import LoginForm from "../_components/LoginForm.jsx";
import LoginLang from "../_components/LoginLang.jsx";

export async function generateMetadata() {
  const { lang } = await myContext();
  return { title: tFor(lang)("login_meta") };
}

// a hyphenated word ("într-un") is never split across two lines of the big photo headline
function keepHyphens(s) {
  return s.split(/(\S+-\S+)/).map((part, i) => (i % 2 ? <span key={i} className="nb">{part}</span> : part));
}

export default async function LoginPage({ searchParams }) {
  const sp = (await searchParams) || {};
  const ctx = await myContext();
  const next = safeMyNext(sp.next);
  if (ctx.user) redirect(next);
  const t = tFor(ctx.lang);
  const home = homeFor(ctx.lang);
  const error = ["expired", "rate"].includes(sp.error) ? sp.error : null;
  const inbox = ctx.available ? testInboxUrl() : null;   // local test mode only: where to read the code, since nothing is e-mailed

  return (
    <div className="auth">
      {/* the same white bar as every public page: the logo on white, where it is drawn to sit, never laid over the photograph */}
      <header className="auth-bar">
        <Logo href={home} />
        <div className="auth-bar-r">
          <a className="link auth-back" href={home}>{t("nav_site")}</a>
          <LoginLang lang={ctx.lang} label={t("lang_label")} />
        </div>
      </header>
      {/* the picture: wind turbines on a green hill above the sea, with the page's one sentence set on the grass */}
      <aside className="auth-pic">
        <picture>
          <source type="image/avif" srcSet="/landing/v15/photo/wind-800.avif 800w, /landing/v15/photo/wind-1300.avif 1300w, /landing/v15/photo/wind-2000.avif 2000w" sizes="52vw" />
          <source type="image/webp" srcSet="/landing/v15/photo/wind-800.webp 800w, /landing/v15/photo/wind-1300.webp 1300w, /landing/v15/photo/wind-2000.webp 2000w" sizes="52vw" />
          <img className="auth-photo" src="/landing/v15/photo/wind-1300.webp" width="2000" height="2566" alt="" decoding="async" />
        </picture>
        <div className="quote">
          <p>{keepHyphens(t("login_sub"))}</p>
        </div>
      </aside>
      <section className="auth-form">
        <div className="auth-col">
          <div className="auth-card">
            {ctx.available ? (
              <LoginForm copy={pick(ctx.lang, "login_*", "err_*", "working")} next={next} initialError={error} inbox={inbox} />
            ) : (
              <div className="auth-step" role="status">
                <h1 className="h1">{t("login_h")}</h1>
                <h2 className="h2">{t("login_unavailable_h")}</h2>
                <p className="muted">{t("login_unavailable_p")}</p>
                <div className="row">
                  <a className="btn btn-amber" href={discoverFor(ctx.lang)}>{t("act_discover")}</a>
                  <a className="btn btn-ghost" href={verifyFor(ctx.lang)}>{t("act_verify")}</a>
                </div>
              </div>
            )}
            {ctx.available ? (
              <div className="auth-alt">
                <p>{t("login_no_account")}</p>
                <div className="auth-alt-row">
                  <a className="btn btn-ghost btn-sm" href={discoverFor(ctx.lang)}>{t("act_discover")}</a>
                  <a className="btn btn-ghost btn-sm" href={verifyFor(ctx.lang)}>{t("act_verify")}</a>
                </div>
              </div>
            ) : null}
          </div>
          <p className="auth-legal">
            {t("login_privacy")} <a className="link" href={privacyFor()}>{t("privacy_link")}</a>
          </p>
        </div>
      </section>
    </div>
  );
}
