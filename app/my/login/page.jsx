// app/my/login/page.jsx: the way into My VoltMira, with an e-mail address and a password since 2026-12-24 ("Intră în cont" and "Cont nou",
// like the installers' sign-in; a new account confirms its address once, by an e-mailed link). Nothing else is asked.
// With MY_GOOGLE=on there is also "Continue with Google" (lib/my/auth.js handleGoogleStart). A person who is already signed in goes straight to where they were heading. When the workspace is not switched on in this environment the page
// says so and offers the public tools, which need no account; it never shows a form that cannot work.
// The heading lives in the form (LoginForm), so each step has exactly one: "Welcome home.", then "Check your email".
//
// Redrawn 2026-12-15 as the homepage's first screen: the white bar (the logo, where it is drawn to sit, and the language), then one
// photograph under the homepage's shade, with the white field and the amber button on it. Short on purpose: one heading, one line, the
// form, one line on what happens. The way back to the site and the privacy policy wait in the foot.
// The photograph since 2026-12-23: a quiet street in the evening sun, and a house whose whole roof is panels. The canopy before it is also
// the homepage's first picture, and the user found it repeated too often.
// Laid out like the installers' sign-in since the evening of 2026-12-23 (the user: "make the page like the studio login"): the sentence
// on the photograph at the left, the form in a white card at the right, every corner square ("i dont like the round edges").
import { redirect } from "next/navigation";
import { myContext } from "../../../lib/my/server.js";
import { tFor, pick } from "../../../lib/my/copy.js";
import { safeMyNext } from "../../../lib/my/paths.js";
import { testInboxUrl, myGoogleOn, myCaptchaKey } from "../../../lib/my/env.js";
import { homeFor, discoverFor, verifyFor, privacyFor, termsFor } from "../../../lib/my/links.js";
import { MY_LANGS } from "../../../lib/my/lang.js";
import HtmlLang from "../../../lib/HtmlLang.jsx";
import Logo from "../_components/Logo.jsx";
import LoginForm from "../_components/LoginForm.jsx";
import LoginLang from "../_components/LoginLang.jsx";

// ?lang= (the homepage's links carry the language being read) wins for this page; LoginLang then remembers it, so the account, if this
// is the first sign-in, is created in that language (lib/my/auth.js reads the cookie)
const langOf = (sp, ctx) => (MY_LANGS.includes(sp && sp.lang) ? sp.lang : ctx.lang);
// a hyphenated word ("într-un") is never split at its hyphen when the sentence wraps on a phone
const unbroken = (s) => String(s).split(/(\S+-\S+)/).map((part, i) => (i % 2 ? <span key={i} className="si-nw">{part}</span> : part));

export async function generateMetadata({ searchParams }) {
  const sp = (await searchParams) || {};
  return { title: tFor(langOf(sp, await myContext()))("login_meta") };
}

// "GER Aichach, Grubetstraße 004" (-wuppertaler, via Wikimedia Commons, CC BY 4.0; listed on /credits), resized from the 3865 px original,
// without its camera data. A phone shows it as a band under the bar, as wide as the screen, so the screen's width is all it needs.
const PHOTO = "/landing/v20/photo/street";
const SIZES = "100vw";

export default async function LoginPage({ searchParams }) {
  const sp = (await searchParams) || {};
  const ctx = await myContext();
  const next = safeMyNext(sp.next);
  if (ctx.user) redirect(next);
  const lang = langOf(sp, ctx);
  const t = tFor(lang);
  const home = homeFor(lang);
  const error = ["expired", "rate", "google"].includes(sp.error) ? sp.error : null;
  const inbox = ctx.available ? testInboxUrl() : null;   // local test mode only: where to read the code, since nothing is e-mailed

  return (
    // its own lang: the layout's comes from the cookie or the profile, and this page may be in the language of the link (?lang=)
    <div className="si" lang={lang}>
      <HtmlLang lang={lang} />
      <header className="si-bar">
        <Logo href={home} />
        <div className="si-bar-r">
          <a className="si-back" href={home}>{t("nav_site")}</a>
          <LoginLang lang={lang} label={t("lang_label")} />
        </div>
      </header>
      <main className="si-stage">
        <picture className="si-pic">
          <source type="image/avif" srcSet={`${PHOTO}-1000.avif 1000w, ${PHOTO}-1800.avif 1800w, ${PHOTO}-2800.avif 2800w`} sizes={SIZES} />
          <source type="image/webp" srcSet={`${PHOTO}-1000.webp 1000w, ${PHOTO}-1800.webp 1800w, ${PHOTO}-2800.webp 2800w`} sizes={SIZES} />
          <img className="si-photo" src={`${PHOTO}-1800.webp`} width="2800" height="2100" alt="" fetchPriority="high" decoding="async" />
        </picture>
        <div className="si-in">
          {/* the sentence on the photograph, as on the installers' sign-in: the product, what the account holds, who it is for */}
          <section className="si-copy" aria-label="My VoltMira">
            <p className="si-kicker"><span>My VoltMira<span className="si-for">, {t("login_for")}</span></span></p>
            <h1 className="si-pitch">{unbroken(t("login_pitch_h"))}</h1>
            <p className="si-lead">{t("login_pitch_p")}</p>
          </section>
          {/* the form in a white card beside it (each step's own heading is an h2 there) */}
          <div className="si-card">
            {ctx.available ? (
              <LoginForm copy={pick(lang, "login_*", "err_*", "working")} next={next} initialError={error} inbox={inbox} google={myGoogleOn()} lang={lang}
                mode={sp.mode === "signup" ? "signup" : "signin"} terms={termsFor()} privacy={privacyFor()} captchaKey={myCaptchaKey()} />
            ) : (
              <div className="si-step" role="status">
                <h2 className="si-h1">{t("login_h")}</h2>
                <h3 className="si-h2">{t("login_unavailable_h")}</h3>
                <p className="si-sub">{t("login_unavailable_p")}</p>
                <div className="si-more">
                  <a className="btn btn-amber si-go" href={discoverFor(lang)}>{t("act_discover")}</a>
                  <a className="si-ghost" href={verifyFor(lang)}>{t("act_verify")}</a>
                </div>
                <p className="si-pro">{t("login_pro")} <a href={`/login?lang=${lang}`}>{t("login_pro_a")}</a></p>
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
