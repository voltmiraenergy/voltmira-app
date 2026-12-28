// app/(app)/projects/page.jsx — Oferte: every offer as a short card with its price and what the client did with it, those who
// wait for the installer first, in the dashboard's own order; a press opens one at the side with the next step (Offers.jsx, drawn
// as idea 2 and picked by the user on 2026-12-28). What each one says is written on the server (offers.js).
//   ?status=…    only one stage: draft, sent, won, lost
//   ?view=…      an older question about the list (lib/offers.js VIEWS): hot, unopened, stale, followup, stuck, unbilled …
//   ?q=…         a search already typed; when only one offer matches, that one opens
//   ?show=map    the map this page had until then: the clients' map took its place
//   #<id>        that offer open
import "../dx.css";
import "../leads/contacts.css";
import "./offers.css";
import { redirect } from "next/navigation";
import { offersDay } from "./offers.js";
import Offers from "./Offers.jsx";
import { STAGES, VIEWS } from "../../../lib/offers.js";
import { appTitle } from "../../../lib/pageTitle.js";

export const dynamic = "force-dynamic";
export const generateMetadata = appTitle("nav_projects");

export default async function OffersPage(props) {
  const params = (await props.searchParams) || {};
  if (params.show === "map") redirect("/dashboard/map");
  const only = STAGES.includes(params.status) ? params.status : "", view = VIEWS.includes(params.view) ? params.view : "";
  const q = typeof params.q === "string" ? params.q.trim().slice(0, 80) : "";
  const day = await offersDay({ view });
  return <Offers key={only + "|" + view + "|" + q} day={day} q0={q} only0={only} />;
}
