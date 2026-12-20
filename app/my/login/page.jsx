// app/my/login/page.jsx: the way into My VoltMira. A visitor gives an e-mail address and gets a code and a link; nothing else is asked.
// With MY_GOOGLE=on there is also "Continue with Google" (lib/my/auth.js handleGoogleStart). A person who is already signed in goes straight to where they were heading. When the workspace is not switched on in this environment the page
// says so and offers the public tools, which need no account; it never shows a form that cannot work.
// The heading lives in the form (LoginForm), so each step has exactly one: "Welcome home.", then "Check your email".
//
// Redrawn 2026-12-15 as the homepage's first screen: the white bar (the logo, where it is drawn to sit, and the language), then one
// photograph under the homepage's shade, with the white field and the amber button on it. Short on purpose: one heading, one line, the
// form, one line on what happens. The way back to the site and the privacy policy wait in the foot.
// The photograph since 2026-12-16, chosen by the user from sharp, copyright-free renewable-energy pictures in place of the wind turbines:
// a giant solar canopy against a deep blue evening sky.
import { redirect } from "next/navigation";
import { myContext } from "../../../lib/my/server.js";
import { tFor, pick } from "../../../lib/my/copy.js";
import { safeMyNext } from "../../../lib/my/paths.js";
import { testInboxUrl, myGoogleOn } from "../../../lib/my/env.js";
import { homeFor, discoverFor, verifyFor, privacyFor } from "../../../lib/my/links.js";
import Logo from "../_components/Logo.jsx";
import LoginForm from "../_components/LoginForm.jsx";
import LoginLang from "../_components/LoginLang.jsx";

export async function generateMetadata() {
  const { lang } = await myContext();
  return { title: tFor(lang)("login_meta") };
}

// "Barcelona, Spain" (Biel Morro, via Wikimedia Commons, CC0; listed on /credits), resized from the 5959 px original, without its camera
// data. A phone shows a tall slice of a wide picture, so it may take the larger file.
const PHOTO = "/landing/v17/photo/canopy";
const SIZES = "(max-width: 899px) 300vw, 100vw";

export default async function LoginPage({ searchParams }) {
  const sp = (await searchParams) || {};
  const ctx = await myContext();
  const next = safeMyNext(sp.next);
  if (ctx.user) redirect(next);
  const t = tFor(ctx.lang);
  const home = homeFor(ctx.lang);
  const error = ["expired", "rate", "google"].includes(sp.error) ? sp.error : null;
  const inbox = ctx.available ? testInboxUrl() : null;   // local test mode only: where to read the code, since nothing is e-mailed

  return (
    <div className="si">
      <header className="si-bar">
        <Logo href={home} />
        <div className="si-bar-r">
          <a className="si-back" href={home}>{t("nav_site")}</a>
          <LoginLang lang={ctx.lang} label={t("lang_label")} />
        </div>
      </header>
      <main className="si-stage">
        <picture className="si-pic">
          <source type="image/avif" srcSet={`${PHOTO}-1000.avif 1000w, ${PHOTO}-1800.avif 1800w, ${PHOTO}-2800.avif 2800w`} sizes={SIZES} />
          <source type="image/webp" srcSet={`${PHOTO}-1000.webp 1000w, ${PHOTO}-1800.webp 1800w, ${PHOTO}-2800.webp 2800w`} sizes={SIZES} />
          <img className="si-photo" src={`${PHOTO}-1800.webp`} width="2800" height="1862" alt="" fetchPriority="high" decoding="async" />
        </picture>
        <div className="si-in">
          <div className="si-col">
            <p className="si-kicker">My VoltMira</p>
            {ctx.available ? (
              <LoginForm copy={pick(ctx.lang, "login_*", "err_*", "working")} next={next} initialError={error} inbox={inbox} google={myGoogleOn()} />
            ) : (
              <div className="si-step" role="status">
                <h1 className="si-h1">{t("login_h")}</h1>
                <h2 className="si-h2">{t("login_unavailable_h")}</h2>
                <p className="si-sub">{t("login_unavailable_p")}</p>
                <div className="si-more">
                  <a className="btn btn-amber si-go" href={discoverFor(ctx.lang)}>{t("act_discover")}</a>
                  <a className="si-ghost" href={verifyFor(ctx.lang)}>{t("act_verify")}</a>
                </div>
              </div>
            )}
          </div>
        </div>
        <footer className="si-foot">
          <a className="si-foot-back" href={home}>{t("nav_site")}</a>
          <a className="si-priv" href={privacyFor()}>{t("login_privacy")}</a>
        </footer>
      </main>
    </div>
  );
}
