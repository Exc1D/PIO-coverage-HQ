import { describe, expect, it } from "vitest";
import { NOTICE_LIMIT, noticeFor, noticesFor, pushesFor, timeAgo, type NoticeActivity, type NoticeEvent } from "@/lib/notifications";
import type { Role } from "@/lib/constants";

const event: NoticeEvent = {
  id: "ev1",
  title: "Flag-raising",
  event_date: "2026-12-21",
  writer_id: "wri",
  photographer_id: "pho",
  videographer_id: null,
  editor_id: "edi",
  proofreader_id: null,
  cameraman_id: null,
  obs_tech_id: null,
};

let nextId = 1;
const row = (p: Partial<NoticeActivity> = {}): NoticeActivity => ({
  id: nextId++,
  event_id: "ev1",
  actor_id: "head",
  action: "transition",
  from_status: "scheduled",
  to_status: "covered",
  details: {},
  created_at: "2026-12-14T08:00:00Z",
  event,
  ...p,
});

const me = (id: string, roles: Role[] = []) => ({ id, roles });
const nameOf = (id: string | null) => (id === "head" ? "Grace S." : id === null ? "Someone" : id);
const kindOf = (a: NoticeActivity, who: ReturnType<typeof me>) => noticeFor(a, who, nameOf)?.kind ?? null;

describe("noticeFor", () => {
  it("never tells you about your own changes", () => {
    expect(kindOf(row({ action: "assign", actor_id: "wri", details: { slot: "writer", to: "wri" } }), me("wri"))).toBeNull();
  });

  it("public requests go to the head only", () => {
    const req = row({ action: "created", actor_id: null, details: { public_request: true } });
    expect(noticeFor(req, me("h2", ["head"]), nameOf)).toEqual({ kind: "request", text: "New coverage request", detail: null });
    expect(kindOf(req, me("wri", ["writer"]))).toBeNull();
    expect(kindOf(row({ action: "created", details: {} }), me("h2", ["head"]))).toBeNull();
  });

  it("assignments tell the person put on and the person taken off", () => {
    const put = row({ action: "assign", details: { slot: "writer", from: "old", to: "wri" } });
    expect(noticeFor(put, me("wri"), nameOf)?.text).toBe("Grace S. assigned you as writer");
    expect(noticeFor(put, me("old"), nameOf)).toEqual({ kind: "unassigned", text: "Grace S. took you off as writer", detail: null });
    expect(kindOf(put, me("pho"))).toBeNull();
    // An unknown slot name still reads.
    expect(noticeFor(row({ action: "assign", details: { slot: "drone", to: "wri" } }), me("wri"), nameOf)?.text).toBe("Grace S. assigned you as drone");
  });

  it("confirmed coverage tells the crew, not the editor", () => {
    const yes = row({ action: "coverage_confirmed", details: { value: true } });
    expect(kindOf(yes, me("pho"))).toBe("confirmed");
    expect(kindOf(yes, me("edi"))).toBeNull();
    expect(kindOf(row({ action: "coverage_confirmed", details: { value: false } }), me("pho"))).toBeNull();
  });

  it("date, time and place changes tell the crew", () => {
    const one = row({ action: "edit", details: { changes: { event_date: { from: "a", to: "b" }, notes: {} } } });
    expect(noticeFor(one, me("wri"), nameOf)?.text).toBe("Grace S. changed the date");
    const three = row({ action: "edit", details: { changes: { event_date: {}, start_time: {}, venue: {} } } });
    expect(noticeFor(three, me("pho"), nameOf)?.text).toBe("Grace S. changed the date, start time and venue");
    expect(kindOf(one, me("edi"))).toBeNull();
    expect(kindOf(row({ action: "edit", details: { changes: { notes: {} } } }), me("wri"))).toBeNull();
    expect(kindOf(row({ action: "edit", details: {} }), me("wri"))).toBeNull();
  });

  it("caption changes tell the writer, with the reason", () => {
    const back = row({ action: "request_changes", actor_id: "pro", to_status: "in_production", details: { reason: "Fix the name" } });
    expect(noticeFor(back, me("wri"), nameOf)).toEqual({ kind: "changes_requested", text: "pro asked for caption changes", detail: "Fix the name" });
    expect(kindOf(back, me("pho"))).toBeNull();
    expect(noticeFor(row({ action: "request_changes", details: { reason: "" } }), me("wri"), nameOf)?.detail).toBeNull();
  });

  it("cancelling tells everyone on the team", () => {
    const c = row({ action: "cancel", to_status: "cancelled", details: { reason: "Rained out" } });
    expect(noticeFor(c, me("edi"), nameOf)?.detail).toBe("Rained out");
    expect(kindOf(c, me("stranger"))).toBeNull();
  });

  it("a caption to proofread goes to the assigned proofreader, or to every proofreader", () => {
    const ready = row({ action: "auto_advance", to_status: "for_proofreading" });
    expect(kindOf(ready, me("p1", ["proofreader"]))).toBe("proofread");
    expect(kindOf(ready, me("wri", ["writer"]))).toBeNull();
    const assigned = row({ action: "transition", to_status: "for_proofreading", event: { ...event, proofreader_id: "p2" } });
    expect(kindOf(assigned, me("p2"))).toBe("proofread");
    expect(kindOf(assigned, me("p1", ["proofreader"]))).toBeNull();
  });

  it("approval tells page admins; posting tells the team", () => {
    expect(kindOf(row({ to_status: "approved" }), me("pa", ["page_admin"]))).toBe("approved");
    expect(kindOf(row({ to_status: "approved" }), me("wri", ["writer"]))).toBeNull();
    expect(kindOf(row({ to_status: "posted" }), me("wri"))).toBe("posted");
    expect(kindOf(row({ to_status: "posted" }), me("stranger"))).toBeNull();
  });

  it("other moves and actions say nothing", () => {
    expect(kindOf(row({ to_status: "covered" }), me("wri"))).toBeNull();
    expect(kindOf(row({ action: "step_back", to_status: "for_proofreading" }), me("p1", ["proofreader"]))).toBeNull();
    expect(kindOf(row({ action: "tick", details: { field: "caption_done", value: true } }), me("wri"))).toBeNull();
  });
});

describe("noticesFor", () => {
  it("keeps the rows for me, marks those after seenAt unread, and stops at the limit", () => {
    const rows = [
      row({ action: "assign", details: { slot: "writer", to: "wri" }, created_at: "2026-12-14T10:00:00Z" }),
      row({ to_status: "covered", created_at: "2026-12-14T09:00:00Z" }),
      row({ to_status: "posted", created_at: "2026-12-14T07:00:00Z" }),
    ];
    const out = noticesFor(rows, me("wri"), "2026-12-14T08:00:00Z", nameOf);
    expect(out.map((n) => [n.kind, n.unread, n.eventTitle])).toEqual([
      ["assigned", true, "Flag-raising"],
      ["posted", false, "Flag-raising"],
    ]);
    const many = Array.from({ length: NOTICE_LIMIT + 5 }, () => row({ to_status: "posted" }));
    expect(noticesFor(many, me("wri"), "2026-12-01T00:00:00Z", nameOf)).toHaveLength(NOTICE_LIMIT);
  });
});

describe("timeAgo", () => {
  const now = new Date("2026-12-14T12:00:00Z");
  it.each([
    ["2026-12-14T11:59:30Z", "just now"],
    ["2026-12-14T11:55:00Z", "5 min ago"],
    ["2026-12-14T09:00:00Z", "3 h ago"],
    ["2026-12-13T11:00:00Z", "yesterday"],
    ["2026-12-10T12:00:00Z", "4 days ago"],
  ])("%s → %s", (at, text) => expect(timeAgo(at, now)).toBe(text));
});

describe("pushesFor", () => {
  it("sends each person at most one alert per save, with the reason in the body", () => {
    const rows = [
      row({ action: "tick", details: { field: "caption_done", value: true } }),
      row({ action: "request_changes", actor_id: "pro", details: { reason: "Spell the mayor's name" } }),
      row({ action: "assign", details: { slot: "editor", to: "wri" } }),
    ];
    expect(pushesFor(rows, [me("wri"), me("pho"), me("pro", ["proofreader"])], nameOf)).toEqual([
      {
        staffId: "wri",
        title: "pro asked for caption changes",
        body: "Flag-raising\n“Spell the mayor's name”",
        url: "/events/ev1",
        tag: "event-ev1",
      },
    ]);
    expect(pushesFor([row({ to_status: "posted" })], [me("pho")], nameOf)[0].body).toBe("Flag-raising");
  });
});
