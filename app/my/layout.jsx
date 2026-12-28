// app/my/layout.jsx: the frame of every My VoltMira page: its stylesheet, its language, and the rules that apply to all of them (never indexed,
// never cached, no referrer). Pages choose their own header: the signed-in ones use components/Shell.jsx, the sign-in pages their own.
//
// Every page here is rendered per request (it reads the person's session cookie), and the proxy sends "Cache-Control: private, no-store" for
// all of /my, so none of it can be kept by a CDN or shared with anyone else.
import { myContext } from "../../lib/my/server.js";
import HtmlLang from "../../lib/HtmlLang.jsx";

export const dynamic = "force-dynamic";
export const metadata = {
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function MyLayout({ children }) {
  const { lang } = await myContext();
  return (
    <div className="my" lang={lang}>
      {/* the document says the page's language too: the root layout can only say "en", and a browser offers to translate a page from it */}
      <HtmlLang lang={lang} />
      {/* a static file on purpose: the workspace's own stylesheet, apart from the installer app's build (and CSP-clean) */}
      {/* eslint-disable-next-line @next/next/no-css-tags */}
      <link rel="stylesheet" href="/vm/my.css?v=29" precedence="default" />
      {children}
    </div>
  );
}
