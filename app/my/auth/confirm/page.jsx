// app/my/auth/confirm/page.jsx: where the e-mailed link lands. It shows a button and signs nobody in by itself: the one-time token is only used
// when the person presses it (a form post to /api/my/auth/confirm). That is on purpose: mail scanners and link previewers open every link in a
// message, and a token used up by a robot would leave the person with "expired". The token travels in the address once, in a page that shows no
// third-party content and sends no referrer.
// Three kinds of link land here (2026-12-24): type=signup confirms a new account, type=recovery leads to choosing a new password, and
// type=email is the sign-in link of the e-mailed codes (switched off unless MY_EMAIL_CODE=on). Each has its own words and goes on as itself.
import { myContext } from "../../../../lib/my/server.js";
import { tFor } from "../../../../lib/my/copy.js";
import { safeMyNext, PATHS } from "../../../../lib/my/paths.js";
import { homeFor } from "../../../../lib/my/links.js";
import Logo from "../../_components/Logo.jsx";
import ForgetLoginWait from "../../_components/ForgetLoginWait.jsx";

const TOKEN_HASH = /^[A-Za-z0-9_-]{16,160}$/;
// the words for each kind of link: a new account, a new password, or (the default) a sign-in
const WORDS = {
  signup: ["confirm_up_h", "confirm_up_p", "confirm_up_btn"],
  recovery: ["confirm_rec_h", "confirm_rec_p", "confirm_rec_btn"],
  email: ["confirm_h", "confirm_p", "confirm_btn"],
};

export async function generateMetadata() {
  const { lang } = await myContext();
  return { title: tFor(lang)("confirm_meta") };
}

export default async function ConfirmPage({ searchParams }) {
  const sp = (await searchParams) || {};
  const { lang } = await myContext();
  const t = tFor(lang);
  const token = typeof sp.token_hash === "string" && TOKEN_HASH.test(sp.token_hash) ? sp.token_hash : null;
  const type = sp.type === "signup" || sp.type === "recovery" ? sp.type : "email";
  const [h, p, btn] = WORDS[type];
  return (
    <div className="center">
      <div className="card card-lift stack" style={{ width: "min(440px, 100%)" }}>
        <Logo href={homeFor(lang)} />
        <ForgetLoginWait />
        {token ? (
          <>
            <h1 className="h1" style={{ fontSize: "1.8rem" }}>{t(h)}</h1>
            <p className="muted">{t(p)}</p>
            <form method="post" action="/api/my/auth/confirm" className="stack">
              <input type="hidden" name="token_hash" value={token} />
              <input type="hidden" name="type" value={type} />
              <input type="hidden" name="next" value={safeMyNext(sp.next)} />
              <button className="btn btn-amber btn-lg" type="submit">{t(btn)}</button>
            </form>
          </>
        ) : (
          <>
            <h1 className="h1" style={{ fontSize: "1.8rem" }}>{t("confirm_bad_h")}</h1>
            <p className="muted">{t("confirm_bad_p")}</p>
            <a className="btn btn-amber" href={PATHS.login}>{t("login_tab_in")}</a>
          </>
        )}
      </div>
    </div>
  );
}
