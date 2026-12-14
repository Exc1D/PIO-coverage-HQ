// Notifications: the activity that someone else did and that changes what the
// signed-in person has to do or know. Derived from event_activity (never stored),
// so there is nothing to keep in sync. Only "last opened" is stored per person.

import { SLOT_LABELS, type Role, type Slot } from "./constants";
import type { ActivityRow, EventRow } from "./types";

/** The event fields the rules read: who is on it now. */
export type NoticeEvent = Pick<
  EventRow,
  | "id"
  | "title"
  | "event_date"
  | "writer_id"
  | "photographer_id"
  | "videographer_id"
  | "editor_id"
  | "proofreader_id"
  | "cameraman_id"
  | "obs_tech_id"
>;

export type NoticeActivity = ActivityRow & { event: NoticeEvent };

export type NoticeKind =
  | "request"
  | "assigned"
  | "unassigned"
  | "confirmed"
  | "changed"
  | "proofread"
  | "changes_requested"
  | "approved"
  | "posted"
  | "cancelled";

export type Notice = {
  id: number;
  kind: NoticeKind;
  /** One line, e.g. "Grace S. assigned you as writer". */
  text: string;
  /** A reason or the new values, when there is one. */
  detail: string | null;
  eventId: string;
  eventTitle: string;
  at: string;
  unread: boolean;
};

/** What the bell loads: the list and how many are unread. */
export type NoticeFeed = { items: Notice[]; unread: number };

type Me = { id: string; roles: readonly Role[] };

/** How far back notifications go. */
export const NOTICE_DAYS = 14;
/** The most the list shows. */
export const NOTICE_LIMIT = 30;

/** Everyone on the event's team, any slot. */
const TEAM: Slot[] = ["writer", "photographer", "videographer", "editor", "proofreader", "cameraman", "obs_tech"];
/** The people who go to the event itself. */
const CREW: Slot[] = ["writer", "photographer", "videographer", "cameraman", "obs_tech"];

const onEvent = (e: NoticeEvent, me: Me, slots: Slot[]) => slots.some((s) => e[`${s}_id`] === me.id);

/** Changes to these fields matter to the people going to the event. */
const LOGISTICS: Record<string, string> = { event_date: "date", start_time: "start time", venue: "venue", municipality: "municipality" };

const reasonOf = (a: ActivityRow) => (typeof a.details.reason === "string" && a.details.reason ? a.details.reason : null);

/**
 * What this one activity row tells `me`, or null when it isn't for them.
 * `nameOf` turns a staff id into a display name.
 */
export function noticeFor(
  a: NoticeActivity,
  me: Me,
  nameOf: (id: string | null) => string,
): Pick<Notice, "kind" | "text" | "detail"> | null {
  if (a.actor_id === me.id) return null;
  const d = a.details;
  const e = a.event;
  const who = nameOf(a.actor_id);

  switch (a.action) {
    case "created":
      return d.public_request && me.roles.includes("head") ? { kind: "request", text: "New coverage request", detail: null } : null;

    case "assign": {
      const role = (SLOT_LABELS[d.slot as Slot] ?? String(d.slot)).toLowerCase();
      if (d.to === me.id) return { kind: "assigned", text: `${who} assigned you as ${role}`, detail: null };
      if (d.from === me.id) return { kind: "unassigned", text: `${who} took you off as ${role}`, detail: null };
      return null;
    }

    case "coverage_confirmed":
      return d.value === true && onEvent(e, me, CREW) ? { kind: "confirmed", text: "Coverage confirmed: you’re on", detail: null } : null;

    case "edit": {
      const changes = (d.changes ?? {}) as Record<string, unknown>;
      const fields = Object.keys(changes).filter((k) => k in LOGISTICS);
      if (fields.length === 0 || !onEvent(e, me, CREW)) return null;
      const list = fields.map((k) => LOGISTICS[k]);
      const text = `${who} changed the ${list.length > 1 ? `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}` : list[0]}`;
      return { kind: "changed", text, detail: null };
    }

    case "request_changes":
      return e.writer_id === me.id ? { kind: "changes_requested", text: `${who} asked for caption changes`, detail: reasonOf(a) } : null;

    case "cancel":
      return onEvent(e, me, TEAM) ? { kind: "cancelled", text: `${who} cancelled this event`, detail: reasonOf(a) } : null;
  }

  // Forward moves (by hand or automatic) that hand the event to someone.
  if (a.action !== "transition" && a.action !== "auto_advance") return null;
  switch (a.to_status) {
    case "for_proofreading": {
      const mine = e.proofreader_id ? e.proofreader_id === me.id : me.roles.includes("proofreader");
      return mine ? { kind: "proofread", text: "Caption ready to proofread", detail: null } : null;
    }
    case "approved":
      return me.roles.includes("page_admin") ? { kind: "approved", text: "Approved: ready to schedule the post", detail: null } : null;
    case "posted":
      return onEvent(e, me, TEAM) ? { kind: "posted", text: "Posted on the page", detail: null } : null;
    default:
      return null;
  }
}

/**
 * `me`'s notifications, newest first, at most NOTICE_LIMIT. `rows` must be
 * newest first. Anything after `seenAt` (when they last opened the list) is unread.
 */
export function noticesFor(rows: readonly NoticeActivity[], me: Me, seenAt: string, nameOf: (id: string | null) => string): Notice[] {
  const seen = Date.parse(seenAt);
  const out: Notice[] = [];
  for (const a of rows) {
    const n = noticeFor(a, me, nameOf);
    if (!n) continue;
    out.push({ id: a.id, ...n, eventId: a.event.id, eventTitle: a.event.title, at: a.created_at, unread: Date.parse(a.created_at) > seen });
    if (out.length === NOTICE_LIMIT) break;
  }
  return out;
}

/** "just now", "5 min ago", "3 h ago", "yesterday", "4 days ago". */
export function timeAgo(at: string, now: Date): string {
  const minutes = Math.floor((now.getTime() - Date.parse(at)) / 60_000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.floor(hours / 24);
  return days === 1 ? "yesterday" : `${days} days ago`;
}

/** One alert for a person's devices. */
export type Push = { staffId: string; title: string; body: string; url: string; tag: string };

/**
 * The alerts one save sends: at most one per person (a save can write several
 * activity rows; the first that concerns them wins). Same rules as the bell.
 */
export function pushesFor(rows: readonly NoticeActivity[], people: readonly Me[], nameOf: (id: string | null) => string): Push[] {
  const out: Push[] = [];
  for (const person of people) {
    for (const a of rows) {
      const n = noticeFor(a, person, nameOf);
      if (!n) continue;
      out.push({
        staffId: person.id,
        title: n.text,
        body: n.detail ? `${a.event.title}\n“${n.detail}”` : a.event.title,
        url: `/events/${a.event.id}`,
        // One alert per event on a device: a newer one replaces it.
        tag: `event-${a.event.id}`,
      });
      break;
    }
  }
  return out;
}
