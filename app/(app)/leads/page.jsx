// app/(app)/leads/page.jsx — Contacte: the people who asked for panels, from the site's form, the estimate page, Facebook and
// Instagram forms, a client's recommendation, an offer's page or added by hand. Those who wait for the installer come first,
// in the dashboard's own order; a press opens one at the side with the next step (Contacts.jsx, drawn as idea 2 and picked by
// the user on 2026-12-28). What each one says is written on the server (contacts.js).
//   ?q=…              a search already typed; when only one person matches, that one opens
//   ?status=archived  the archive (other old ?status= links show everyone)
//   ?new=1            opens "Add lead" (AddLead.jsx)
//   #<id>             that contact open; #<id>:address its form at the address
import "../dx.css";
import "./contacts.css";
import { contactsDay } from "./contacts.js";
import Contacts from "./Contacts.jsx";
import { appTitle } from "../../../lib/pageTitle.js";

export const dynamic = "force-dynamic";
export const generateMetadata = appTitle("nav_leads");

export default async function LeadsPage(props) {
  const [params, day] = await Promise.all([props.searchParams, contactsDay()]);
  const archive = params?.status === "archived", q = typeof params?.q === "string" ? params.q.trim().slice(0, 80) : "";
  return <Contacts key={(archive ? "archive" : "all") + q} day={day} archive={archive} q0={q} />;
}
