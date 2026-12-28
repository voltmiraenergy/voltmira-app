// app/(app)/dashboard/map/page.jsx — every client on one map: the dashboard's second view, opened from its header. Server
// component: the same reads and the same to-do rows as the dashboard (../read.js), so the two pages always agree.
//
// The user's pick of 2026-12-27 ("add the option to show the whole map"): the country from the satellite, the list of clients
// over it, and a client opens beside their own roof. Where a client is comes from what is on record, as good as it is
// (lib/clientMap.js): the marked house, the area of the address, or the town; the card says which. Addresses that were looked
// up before are read here in one go; the others are asked for by the page itself, after it has opened (app/api/client-map).
import "../../dx.css";
import "./map.css";
import ClientMap from "./ClientMap.jsx";
import { mapDay } from "./clients.js";

export const dynamic = "force-dynamic";
export const metadata = { title: "Client map | VoltMira Studio" };

export default async function ClientMapPage() {
  return <ClientMap first={await mapDay()} />;
}
