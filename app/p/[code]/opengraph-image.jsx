// app/p/[code]/opengraph-image.jsx: the picture a chat app shows when an installer sends the offer link (2026-12-06, the user:
// "make sure when the link is sent an image appears of the offer"). Next adds it to the offer page as og:image.
//
// Flat, in the house colours: the installer's name, the offer tag, the system in big type, then up to three facts on hairlines
// and "Prepared with VoltMira Studio" with the logo's mark. What it may show is decided in linkPreview.js: never the client's
// name, address, consumption, the offer's title or its price. Reading the offer writes nothing (lib/proposalPublic.js): a chat
// app fetching this picture is not counted as the client opening the offer (that is the page's own script, tracker.jsx).
// The type is the PDF's Inter Tight, as TTF (assets/fonts/og: Latin, Romanian and Cyrillic in one file per weight).
import { ImageResponse } from "next/og";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { headers } from "next/headers";
import { isRateLimited } from "../../../lib/ratelimit.js";
import { publicProposalResponse } from "../../../lib/proposalPublic.js";
import { previewFacts } from "./linkPreview.js";
import { offerImage } from "./offerImage.jsx";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Ofertă solară";

let fontsP = null;
const fonts = () => (fontsP ||= Promise.all([
  readFile(join(process.cwd(), "assets/fonts/og/InterTight-500.ttf")),
  readFile(join(process.cwd(), "assets/fonts/og/InterTight-700.ttf")),
]).then(([m, b]) => [
  { name: "Inter Tight", data: m, weight: 500, style: "normal" },
  { name: "Inter Tight", data: b, weight: 700, style: "normal" },
]));

async function offerData(code) {
  if (!/^[a-z0-9]{4,32}$/i.test(String(code || ""))) return null;
  const h = await headers();
  const ip = h.get("x-forwarded-for")?.split(",")[0].trim() || h.get("x-real-ip") || "anon";
  if (await isRateLimited(`prop:og:${ip}`, 60, 60_000)) return null;
  const res = await publicProposalResponse(code).catch(() => null);
  return res && res.ok ? res.json() : null;
}

export default async function Image({ params }) {
  const { code } = await params;
  const data = await offerData(code).catch(() => null);
  const f = previewFacts(data);
  const lang = f?.lang || "ro";
  return new ImageResponse(offerImage(f, lang), { ...size, fonts: await fonts() });
}
