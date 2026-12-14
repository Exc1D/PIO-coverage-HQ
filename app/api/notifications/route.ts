import { getCurrentStaff } from "@/lib/auth/session";
import { loadNotices, markNoticesSeen } from "@/lib/data/notifications";

// A route handler rather than a Server Action: the bell checks every minute,
// and Server Actions run one at a time, so a check would hold up a real save.

const noStore = { "cache-control": "no-store" };

// GET /api/notifications → { items, unread }
export async function GET() {
  const me = await getCurrentStaff();
  if (!me) return Response.json({ error: "signed_out" }, { status: 401, headers: noStore });
  return Response.json(await loadNotices(me), { headers: noStore });
}

// POST /api/notifications → mark everything up to now as read (the session cookie is SameSite=Lax).
export async function POST() {
  const me = await getCurrentStaff();
  if (!me) return Response.json({ error: "signed_out" }, { status: 401, headers: noStore });
  await markNoticesSeen(me);
  return new Response(null, { status: 204, headers: noStore });
}
