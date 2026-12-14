import "server-only";
import { sendNotification, WebPushError } from "web-push";
import { db } from "@/lib/db/server";
import { listStaff } from "@/lib/data/staff";
import { pushKeys } from "@/lib/env";
import { staffName } from "@/lib/format";
import { pushesFor, type NoticeActivity, type NoticeEvent, type Push } from "@/lib/notifications";
import type { Role } from "@/lib/constants";
import type { ActivityEntry } from "@/lib/workflow";

type Subscription = { endpoint: string; p256dh: string; auth: string; staff: { id: string; roles: Role[] } };

/** How long a push service keeps an alert for a phone that's off: a day, then it's old news. */
const TTL_SECONDS = 24 * 60 * 60;

/** Activity rows as just saved (no id or timestamp yet), in the shape the notification rules read. */
export function savedRows(event: NoticeEvent, actorId: string | null, activity: readonly ActivityEntry[]): NoticeActivity[] {
  const at = new Date().toISOString();
  return activity.map((a, i) => ({ ...a, id: i, event_id: event.id, actor_id: actorId, created_at: at, event }));
}

/**
 * Send phone/desktop alerts for a save to everyone it concerns who turned them
 * on. Call it in after(): it never throws, and a failed alert never undoes a save.
 */
export async function pushActivity(rows: readonly NoticeActivity[]): Promise<void> {
  const keys = pushKeys();
  if (!keys || rows.length === 0) return;
  try {
    const { data, error } = await db()
      .from("push_subscriptions")
      .select("endpoint, p256dh, auth, staff:staff!inner(id, roles)")
      .eq("staff.active", true);
    if (error) throw new Error(error.message);
    const subs = data as unknown as Subscription[];
    if (subs.length === 0) return;

    const byStaff = Map.groupBy(subs, (s) => s.staff.id);
    const people = [...byStaff.values()].map(([s]) => s.staff);
    const staff = await listStaff();
    const pushes = pushesFor(rows, people, (id) => staffName(staff, id) ?? "Someone");
    await Promise.all(pushes.flatMap((p) => byStaff.get(p.staffId)!.map((s) => send(s, p, keys))));
  } catch (e) {
    console.error("push alerts failed", e);
  }
}

async function send(s: Subscription, p: Push, vapidDetails: NonNullable<ReturnType<typeof pushKeys>>) {
  const payload = JSON.stringify({ title: p.title, body: p.body, url: p.url, tag: p.tag });
  try {
    await sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, {
      vapidDetails,
      TTL: TTL_SECONDS,
      urgency: "high",
      timeout: 10_000,
    });
  } catch (e) {
    // 404/410: the browser dropped this subscription (alerts turned off, app removed). Forget it.
    if (e instanceof WebPushError && (e.statusCode === 404 || e.statusCode === 410)) {
      await db().from("push_subscriptions").delete().eq("endpoint", s.endpoint);
      return;
    }
    console.error("push alert failed", e instanceof WebPushError ? e.statusCode : e);
  }
}
