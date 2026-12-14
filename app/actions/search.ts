"use server";

import { cookies } from "next/headers";
import { z } from "zod";
import { db } from "@/lib/db/server";
import type { Coverage, Source, Status } from "@/lib/constants";
import { manilaDate } from "@/lib/time";

/** What the quick search shows for an event: no people, requester or caption, so it's safe for any viewer. */
export type JumpEvent = { id: string; title: string; status: Status; event_date: string; source: Source | null; coverage: Coverage };

const COLUMNS = "id, title, status, event_date, source, coverage";
const LIMIT = 8;
const querySchema = z.string().trim().max(100);

async function sha256(value: string): Promise<string> {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`view:${value}`));
  return Array.from(new Uint8Array(bytes), (b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * The proxy lets anyone reach /request, and a server action can be posted to any path, so this
 * checks the view key itself: with VIEW_KEY set, only devices that opened the shared link can search.
 */
async function canView(): Promise<boolean> {
  const key = process.env.VIEW_KEY;
  if (!key) return true;
  return (await cookies()).get("pio_view")?.value === (await sha256(key));
}

/**
 * Events whose title contains the query (any case), nearest date first. An empty query gives
 * the next few events from today, so the search opens on something useful.
 */
export async function searchEvents(raw: string): Promise<JumpEvent[]> {
  const parsed = querySchema.safeParse(raw);
  if (!parsed.success || !(await canView())) return [];
  const q = parsed.data;
  const today = manilaDate(new Date());
  try {
    if (!q) {
      const { data, error } = await db()
        .from("events")
        .select(COLUMNS)
        .gte("event_date", today)
        .neq("status", "cancelled")
        .order("event_date", { ascending: true })
        .limit(5);
      if (error) throw error;
      return (data ?? []) as JumpEvent[];
    }
    // Escape LIKE's wildcards so "100%" finds "100%", not everything.
    const pattern = `%${q.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
    const { data, error } = await db().from("events").select(COLUMNS).ilike("title", pattern).order("event_date", { ascending: false }).limit(40);
    if (error) throw error;
    const rows = (data ?? []) as JumpEvent[];
    // Nearest to today first, so this week's event beats last year's of the same name.
    const t = Date.parse(today);
    return rows.sort((a, b) => Math.abs(Date.parse(a.event_date) - t) - Math.abs(Date.parse(b.event_date) - t)).slice(0, LIMIT);
  } catch (e) {
    console.error("event search failed", e);
    return [];
  }
}
