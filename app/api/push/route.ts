import { z } from "zod";
import { getCurrentStaff } from "@/lib/auth/session";
import { db } from "@/lib/db/server";
import { pushKeys } from "@/lib/env";

// POST   /api/push { endpoint, keys: { p256dh, auth } } → alerts on for this device, for whoever is signed in
// DELETE /api/push { endpoint }                         → alerts off for this device

const endpoint = z.url().startsWith("https://").max(1000);
const subscribeSchema = z.object({
  endpoint,
  keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
});
const unsubscribeSchema = z.object({ endpoint });

const noStore = { "cache-control": "no-store" };
const fail = (error: string, status: number) => Response.json({ error }, { status, headers: noStore });

async function body(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

export async function POST(request: Request) {
  if (!pushKeys()) return fail("not_configured", 404);
  const me = await getCurrentStaff();
  if (!me) return fail("signed_out", 401);
  const parsed = subscribeSchema.safeParse(await body(request));
  if (!parsed.success) return fail("invalid", 400);

  const { endpoint, keys } = parsed.data;
  // Upsert: a shared phone moves to whoever signed in on it last.
  const { error } = await db()
    .from("push_subscriptions")
    .upsert({ endpoint, staff_id: me.id, p256dh: keys.p256dh, auth: keys.auth }, { onConflict: "endpoint" });
  if (error) {
    console.error("push subscribe failed", error.code, error.message);
    return fail("error", 500);
  }
  return new Response(null, { status: 204, headers: noStore });
}

export async function DELETE(request: Request) {
  const me = await getCurrentStaff();
  if (!me) return fail("signed_out", 401);
  const parsed = unsubscribeSchema.safeParse(await body(request));
  if (!parsed.success) return fail("invalid", 400);
  const { error } = await db().from("push_subscriptions").delete().eq("endpoint", parsed.data.endpoint).eq("staff_id", me.id);
  if (error) {
    console.error("push unsubscribe failed", error.code, error.message);
    return fail("error", 500);
  }
  return new Response(null, { status: 204, headers: noStore });
}
