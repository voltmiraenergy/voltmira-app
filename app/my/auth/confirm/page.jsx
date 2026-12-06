// app/my/auth/confirm/page.jsx: where the e-mailed link lands. It shows a button and signs nobody in by itself: the one-time token is only used
// when the person presses it (a form post to /api/my/auth/confirm). That is on purpose: mail scanners and link previewers open every link in a
// message, and a token used up by a robot would leave the person with "expired". The token travels in the address once, in a page that shows no
// third-party content and sends no referrer.
import { myContext } from "../../../../lib/my/server.js";
import { tFor } from "../../../../lib/my/copy.js";
import { safeMyNext, PATHS } from "../../../../lib/my/paths.js";
import { homeFor } from "../../../../lib/my/links.js";
import Logo from "../../_components/Logo.jsx";

const TOKEN_HASH = /^[A-Za-z0-9_-]{16,160}$/;

export async function generateMetadata() {
  const { lang } = await myContext();
  return { title: tFor(lang)("confirm_meta") };
}

export default async function ConfirmPage({ searchParams }) {
  const sp = (await searchParams) || {};
  const { lang } = await myContext();
  const t = tFor(lang);
  const token = typeof sp.token_hash === "string" && TOKEN_HASH.test(sp.token_hash) ? sp.token_hash : null;
  return (
    <div className="center">
      <div className="card card-lift stack" style={{ width: "min(440px, 100%)" }}>
        <Logo href={homeFor(lang)} />
        {token ? (
          <>
            <h1 className="h1" style={{ fontSize: "1.8rem" }}>{t("confirm_h")}</h1>
            <p className="muted">{t("confirm_p")}</p>
            <form method="post" action="/api/my/auth/confirm" className="stack">
              <input type="hidden" name="token_hash" value={token} />
              <input type="hidden" name="next" value={safeMyNext(sp.next)} />
              <button className="btn btn-amber btn-lg" type="submit">{t("confirm_btn")}</button>
            </form>
          </>
        ) : (
          <>
            <h1 className="h1" style={{ fontSize: "1.8rem" }}>{t("confirm_bad_h")}</h1>
            <p className="muted">{t("confirm_bad_p")}</p>
            <a className="btn btn-amber" href={PATHS.login}>{t("login_send")}</a>
          </>
        )}
      </div>
    </div>
  );
}
