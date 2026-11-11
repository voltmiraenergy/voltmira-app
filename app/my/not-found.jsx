// app/my/not-found.jsx: what a person sees when a saved item is not there: an analysis or property that was deleted, or an id that is not theirs.
// The two cases look the same on purpose (row level security answers both with "nothing"), so this page never says which one it is.
import Link from "next/link";
import { myContext } from "../../lib/my/server.js";
import { tFor } from "../../lib/my/copy.js";
import { PATHS } from "../../lib/my/paths.js";
import Shell from "./_components/Shell.jsx";

export const metadata = { title: "VoltMira", robots: { index: false, follow: false } };

export default async function MyNotFound() {
  const ctx = await myContext();
  const t = tFor(ctx.lang);
  const body = (
    <div className="empty">
      <h1 className="h2">{t("nf_h")}</h1>
      <p className="muted">{t("nf_p")}</p>
      <div className="row">
        {ctx.user ? (
          <>
            <Link className="btn btn-amber" href={PATHS.home}>{t("nf_home")}</Link>
            <Link className="btn btn-ghost" href={PATHS.analyses}>{t("nav_analyses")}</Link>
          </>
        ) : <Link className="btn btn-amber" href={PATHS.login}>{t("login_verify")}</Link>}
      </div>
    </div>
  );
  return ctx.user ? <Shell ctx={ctx} t={t} active="">{body}</Shell> : <main id="main" className="center">{body}</main>;
}
