// app/p/[code]/page.jsx — the public offer link. Loads the offer by its code (lib/proposalPublic.js) and draws it
// with OfferView.jsx, which holds the page itself and the print sheet the PDF is made from.
import { notFound } from "next/navigation";
import { cache } from "react";
import { headers } from "next/headers";
import { isRateLimited } from "../../../lib/ratelimit.js";
import { publicProposalResponse } from "../../../lib/proposalPublic.js";
import { normLang } from "../../../lib/i18n.js";
import { ppt } from "./text.js";
import OfferView from "./OfferView.jsx";
import "./proposal.css";

// Read straight from the server (lib/proposalPublic.js), not through an HTTP call to our own API: that call
// reached the limiter with the server's address, so a few visits to made-up links could lock every client
// out of their real one. The visitor's own address is what is limited here. cache(): the page and its
// metadata share one read and one count.
const getProposal = cache(async (code) => {
  if (!/^[a-z0-9]{4,32}$/i.test(String(code || ""))) return { missing: true };
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0].trim() || h.get("x-real-ip") || "anon";
  if (await isRateLimited(`prop:page:${ip}`, 60, 60_000)) return null;
  const res = await publicProposalResponse(code);
  if (res.status === 404) return { missing: true };
  if (!res.ok) return null;
  return res.json();
});

export const dynamic = "force-dynamic";

// Second layer behind the X-Robots-Tag header in next.config.mjs. These pages
// hold a named homeowner's address, consumption and price; they are reachable
// by anyone with the capability link, which is exactly why they must never be
// indexed. The title is deliberately generic so a leaked SERP entry (or a
// browser-history sync) cannot expose the client's name. Generic, but in the
// client's own language: the same request-memoized fetch the page makes.
export async function generateMetadata(props) {
  const params = await props.params;
  const data = await getProposal(params.code).catch(() => null);
  return {
    title: ppt("doc_title", normLang(data?.company?.lang)),
    robots: { index: false, follow: false, nocache: true },
  };
}

export default async function ProposalPage(props) {
  const searchParams = await props.searchParams;
  const params = await props.params;
  const data = await getProposal(params.code);
  // A code that doesn't exist answers a real 404 (not-found.jsx), not a 200
  // page that says "not found", which search engines log as a soft 404.
  if (data?.missing) notFound();
  if (!data) {
    return (
      <main className="pp">
        <div className="pp-wrap" style={{ paddingTop: 64 }}>
          {/* a short failure or a rate limit, not a revoked offer: say so, in the languages clients here read */}
          <h1 className="pp-h2">Oferta nu se poate încărca acum</h1>
          <p className="pp-lead">Încercați din nou peste un minut. / Предложение временно недоступно, попробуйте снова через минуту. / The offer cannot load right now, please try again in a minute.</p>
        </div>
      </main>
    );
  }
  return <OfferView data={data} code={params.code} searchParams={searchParams || {}} />;
}
