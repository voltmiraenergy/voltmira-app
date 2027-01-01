// app/api/grid-queue/route.js: the projects that hold a connection approval or
// wait for one round a plant's site, for its grid section
// (components/portfolio/GridQueue.jsx), from Moldelectrica's two public lists.
// GET ?lat=&lon=&km=&point=   (point: the substation chosen, for its own count)
//
// Answers 404 while the switch is off (lib/gridQueueData.js). Signed-in users
// only. No applicant's name is in the data, so none can be answered. Nothing
// here is saved with the plant.
import { NextResponse } from "next/server";
import { currentUser } from "../../../lib/session.js";
import { queueSnapshot } from "../../../lib/gridQueueData.js";
import { queueNear, queueAt, QUEUE_KM, QUEUE_KM_DEFAULT } from "../../../lib/gridQueue.js";
import { inMoldova } from "../../../lib/gridData.js";
import { mdDayKey } from "../../../lib/tz.js";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req) {
  const snap = queueSnapshot();
  if (!snap) return NextResponse.json({ error: "not_found" }, { status: 404 });
  const user = await currentUser();
  if (!user) return NextResponse.json({ error: "unauthorized" }, { status: 401 });

  const q = new URL(req.url).searchParams;
  // an absent coordinate is not zero
  const num = (k) => (q.get(k) ? Number(q.get(k)) : NaN);
  const lat = num("lat"), lon = num("lon");
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) return NextResponse.json({ error: "bad_position" }, { status: 400 });
  // the lists are Moldova's: a site elsewhere has no answer here, which is not "nobody is waiting"
  if (!inMoldova({ lat, lon })) return NextResponse.json({ queue: null, at: null });
  const km = QUEUE_KM.includes(num("km")) ? num("km") : QUEUE_KM_DEFAULT;
  const today = mdDayKey(Date.now());
  return NextResponse.json(
    { queue: queueNear(snap, { lat, lon, km, today }), at: queueAt(snap, String(q.get("point") || "").slice(0, 120), today) },
    { headers: { "Cache-Control": "private, max-age=3600" } },
  );
}
