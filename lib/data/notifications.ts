import "server-only";
import { connection } from "next/server";
import { db } from "@/lib/db/server";
import { listStaff } from "@/lib/data/staff";
import { staffName } from "@/lib/format";
import { NOTICE_DAYS, noticesFor, type NoticeActivity, type NoticeFeed } from "@/lib/notifications";
import type { Staff } from "@/lib/types";

/** Activity rows read per check: far more than two weeks of a busy office produces. */
const ROW_LIMIT = 500;

const EVENT_COLUMNS = "id, title, event_date, writer_id, photographer_id, videographer_id, editor_id, proofreader_id, cameraman_id, obs_tech_id";

/** `me`'s notifications from the last two weeks of other people's activity. */
export async function loadNotices(me: Staff): Promise<NoticeFeed> {
  await connection();
  const since = new Date(Date.now() - NOTICE_DAYS * 86_400_000).toISOString();
  const [rows, seen, staff] = await Promise.all([
    db()
      .from("event_activity")
      .select(`id, event_id, actor_id, action, from_status, to_status, details, created_at, event:events!inner(${EVENT_COLUMNS})`)
      .gte("created_at", since)
      // Public requests have no actor; everything else is someone else's doing.
      .or(`actor_id.is.null,actor_id.neq.${me.id}`)
      .order("created_at", { ascending: false })
      .order("id", { ascending: false })
      .limit(ROW_LIMIT),
    db().from("staff").select("notifications_seen_at").eq("id", me.id).single<{ notifications_seen_at: string }>(),
    listStaff(),
  ]);
  if (rows.error) throw new Error(`Could not load notifications: ${rows.error.message}`);
  if (seen.error) throw new Error(`Could not load notifications: ${seen.error.message}`);

  const nameOf = (id: string | null) => staffName(staff, id) ?? "Someone";
  const items = noticesFor(rows.data as unknown as NoticeActivity[], me, seen.data.notifications_seen_at, nameOf);
  return { items, unread: items.filter((n) => n.unread).length };
}

/** Everything up to now is read. */
export async function markNoticesSeen(me: Staff): Promise<void> {
  const { error } = await db().from("staff").update({ notifications_seen_at: new Date().toISOString() }).eq("id", me.id);
  if (error) throw new Error(`Could not mark notifications read: ${error.message}`);
}
