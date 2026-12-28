// app/p/[code]/doc/[kind]/word/route.js — the Word download of a document the installer put on the client's page
// (../page.jsx, lib/clientDocServer.js). Built here from the text (lib/docx.js), with no browser and no print dialog,
// so nothing is stamped on it. Same rules as its page: the signed offer's code, the visitor's address rate limited.
import { isRateLimited, clientIp } from "../../../../../../lib/ratelimit.js";
import { clientDocFor, clientDocWord } from "../../../../../../lib/clientDocServer.js";
import { ppt } from "../../../text.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const FILE = { contract: "contract", commissioning: "act-predare" };

export async function GET(req, ctx) {
  const { code, kind } = await ctx.params;
  if (await isRateLimited(`prop:docw:${clientIp(req)}`, 20, 60_000)) return new Response("Too many requests", { status: 429 });
  const d = await clientDocFor(code, kind);
  if (!d) return new Response("Not found", { status: 404 });
  const bytes = clientDocWord(d, ppt("af_doc_" + kind, d.lang));
  // never the offer's code in the file name: it is the key to the offer, and a file gets passed around
  const name = `${FILE[kind] || "document"}.docx`;
  return new Response(bytes, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex, nofollow",
      "Referrer-Policy": "no-referrer",
    },
  });
}
