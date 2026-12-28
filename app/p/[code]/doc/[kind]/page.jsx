// app/p/[code]/doc/[kind]/page.jsx — a document the installer put on the client's own page (the service contract or
// the handover act, lib/clientPapers.js), reached from "Your documents" on the signed offer (ClientAfter.jsx). The
// installer's text exactly as they put it, set as a paper as in the PDF they export, with a Word download
// (./word/route.js) and the way back to the offer. Never indexed (the X-Robots-Tag on /p/ and the robots tag here).
import { cache } from "react";
import { notFound } from "next/navigation";
import { headers } from "next/headers";
import { isRateLimited } from "../../../../../lib/ratelimit.js";
import { clientDocFor } from "../../../../../lib/clientDocServer.js";
import { ppt } from "../../text.js";
import DocView from "./DocView.jsx";
import "../../proposal.css";

export const dynamic = "force-dynamic";

// one read for the page and its title, and the visitor's own address limited, as on the offer page
const load = cache(async (code, kind) => {
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0].trim() || h.get("x-real-ip") || "anon";
  if (await isRateLimited(`prop:doc:${ip}`, 60, 60_000)) return { busy: true };
  return (await clientDocFor(code, kind)) || { missing: true };
});

export async function generateMetadata(props) {
  const { code, kind } = await props.params;
  const d = await load(code, kind).catch(() => null);
  const title = d?.lang ? ppt("af_doc_" + kind, d.lang) : "VoltMira";
  return { title: { absolute: title }, robots: { index: false, follow: false, nocache: true }, referrer: "no-referrer" };
}

export default async function ClientDocPage(props) {
  const { code, kind } = await props.params;
  const d = await load(code, kind);
  if (d.missing) notFound();
  if (d.busy) {
    return (
      <main className="pp">
        <div className="pp-wrap" style={{ paddingTop: 64 }}>
          <h1 className="pp-h2">Documentul nu se poate încărca acum</h1>
          <p className="pp-lead">Încercați din nou peste un minut. / Документ временно недоступен, попробуйте снова через минуту. / The document cannot load right now, please try again in a minute.</p>
        </div>
      </main>
    );
  }
  return <DocView doc={d} code={code} kind={kind} />;
}
