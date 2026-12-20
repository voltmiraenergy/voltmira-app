// app/my/loading.jsx: what a person sees in My VoltMira between a click and the page, while their own rows come in: the VoltMira mark
// writing its three strokes over the red, amber and green band (components/LogoLoader.jsx), centred where the page will be. A signed-in
// person keeps the top bar (the pages draw it in components/Shell.jsx, so without it here the bar would vanish on every click); on the way
// to or from the sign-in there is no bar to keep. The context is the one the layout already read for this request (myContext is cached per
// request), so this costs no extra lookup.
import { myContext } from "../../lib/my/server.js";
import { tFor } from "../../lib/my/copy.js";
import LogoLoader from "../../components/LogoLoader.jsx";
import Shell from "./_components/Shell.jsx";

export default async function MyLoading() {
  const ctx = await myContext();
  const t = tFor(ctx.lang);
  const loader = <LogoLoader label={t("loading")} />;
  if (ctx.user) return <Shell ctx={ctx} t={t} busy>{loader}</Shell>;
  return <main className="my-main my-loading" aria-busy="true">{loader}</main>;
}
