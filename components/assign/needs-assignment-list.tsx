"use client";

import { CalendarIcon, CheckCircle2Icon, CircleAlertIcon, MapPinIcon, PencilIcon } from "lucide-react";
import Link from "next/link";
import { useOptimistic, useState } from "react";
import { LiveChip, SourceChip, StatusBadge } from "@/components/app/labels";
import { Peek } from "@/components/app/peek";
import { useFlip } from "@/components/app/use-flip";
import { DateBlock } from "@/components/app/date-block";
import { EventPeek } from "@/components/events/event-peek";
import { Button } from "@/components/ui/button";
import { useCommandRunner } from "@/components/events/use-command-runner";
import { hasLive, hasRegular, LIVE_SLOTS, MUNICIPALITY_LABELS, SLOT_LABELS, SOURCE_COLORS, canFillSlot, type Coverage, type Slot } from "@/lib/constants";
import { formatEventDate, staffName } from "@/lib/format";
import { TEAM_GAP_LABELS, teamGaps, type TeamGap } from "@/lib/metrics";
import type { EventRow, Staff } from "@/lib/types";
import { cn } from "@/lib/utils";
import { availability } from "@/lib/workflow";

type Props = {
  events: EventRow[];
  staff: Staff[];
  me: Staff | null;
  /** date → staff id → number of events that person is on that day */
  load: Record<string, Record<string, number>>;
};

const REGULAR_SLOTS: Slot[] = ["writer", "photographer", "videographer", "editor"];

/** The slots to pick on this page: the usual team, the live crew, or both. */
const slotsToAssign = (c: Coverage): Slot[] => [...(hasRegular(c) ? REGULAR_SLOTS : []), ...(hasLive(c) ? LIVE_SLOTS : [])];

/** The gap a slot helps fill (photographer and videographer share one). */
const SLOT_GAP: Partial<Record<Slot, TeamGap>> = {
  writer: "writer",
  photographer: "photo_video",
  videographer: "photo_video",
  cameraman: "cameraman",
  obs_tech: "obs_tech",
};

const select =
  "h-11 w-full rounded-md border border-input bg-background px-2 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:opacity-60";

export function NeedsAssignmentList({ events, staff, me, load }: Props) {
  const { run, actor } = useCommandRunner(staff, me);
  const staffById = new Map(staff.map((s) => [s.id, s]));
  const list = useFlip<HTMLUListElement>();
  const [items, patch] = useOptimistic(events, (state: EventRow[], p: { id: string; next: Partial<EventRow> }) =>
    state.map((e) => (e.id === p.id ? { ...e, ...p.next } : e)),
  );

  return (
    <ul ref={list} className="relative grid gap-3">
      {items.map((e) => (
        <AssignCard
          key={e.id}
          event={e}
          staff={staff}
          staffById={staffById}
          dayLoad={load[e.event_date] ?? {}}
          canAssign={availability(e, actor).assign.state === "available"}
          onAssign={(slot, staffId) => {
            const who = staffName(staff, staffId);
            run(
              e,
              { type: "assign", slot, staffId },
              (next) => patch({ id: e.id, next }),
              who ? `${who} assigned as ${SLOT_LABELS[slot].toLowerCase()}` : `${SLOT_LABELS[slot]} unassigned`,
            );
          }}
        />
      ))}
    </ul>
  );
}

/**
 * One event. The slots it's missing come first, as pickers; the rest of the team is one line
 * of names with Change beside it, so a phone shows the gaps instead of a wall of dropdowns.
 */
function AssignCard({
  event: e,
  staff,
  staffById,
  dayLoad,
  canAssign,
  onAssign,
}: {
  event: EventRow;
  staff: Staff[];
  staffById: Map<string, Staff>;
  /** staff id → events that person is on that day */
  dayLoad: Record<string, number>;
  canAssign: boolean;
  onAssign: (slot: Slot, staffId: string | null) => void;
}) {
  const gaps = teamGaps(e);
  const done = gaps.length === 0;
  const slots = slotsToAssign(e.coverage);
  const isMissing = (slot: Slot) => {
    const gap = SLOT_GAP[slot];
    return gap !== undefined && gaps.includes(gap) && !e[`${slot}_id`];
  };
  // Slots picked here stay open, so the picker doesn't vanish from under the person using it.
  const [opened, setOpened] = useState<Slot[]>(() => slots.filter(isMissing));
  const [showAll, setShowAll] = useState(false);
  const open = canAssign ? slots.filter((s) => showAll || opened.includes(s) || isMissing(s)) : [];
  const rest = slots.filter((s) => !open.includes(s));
  const summaryId = `${e.id}-team`;

  const picker = (slot: Slot) => {
    const id = `${e.id}-${slot}`;
    const current = e[`${slot}_id`];
    const eligible = staff.filter((s) => (s.active && canFillSlot(s.roles, slot)) || s.id === current);
    const missing = isMissing(slot);
    return (
      <div key={slot} className="grid gap-1.5">
        <label htmlFor={id} className={cn("flex items-center gap-1 text-xs font-medium", missing ? "text-amber-800" : "text-muted-foreground")}>
          {missing && <CircleAlertIcon aria-hidden className="size-3.5" />}
          {SLOT_LABELS[slot]}
          {missing && <span className="sr-only">, missing</span>}
        </label>
        <select
          id={id}
          className={cn(select, missing && "border-amber-500 bg-amber-50/50")}
          value={current ?? ""}
          onChange={(ev) => {
            setOpened((o) => (o.includes(slot) ? o : [...o, slot]));
            onAssign(slot, ev.target.value || null);
          }}
        >
          <option value="">Unassigned</option>
          {eligible.map((s) => {
            // Other events this person is already on that day (excluding this one).
            const busy = (dayLoad[s.id] ?? 0) - (s.id === current ? 1 : 0);
            return (
              <option key={s.id} value={s.id}>
                {s.display_name}
                {busy > 0 ? ` · ${busy} other event${busy === 1 ? "" : "s"} that day` : ""}
                {s.active ? "" : " (inactive)"}
              </option>
            );
          })}
        </select>
      </div>
    );
  };

  return (
    <li
      data-flip-id={e.id}
      className={cn(
        "relative overflow-hidden rounded-xl border bg-card p-4 pl-5 shadow-card transition-colors duration-200",
        done && "border-green-300 bg-green-50/40",
      )}
    >
      <span
        aria-hidden
        className="absolute inset-y-0 left-0 w-1"
        style={{ backgroundColor: e.source ? SOURCE_COLORS[e.source] : "var(--border)" }}
      />
      <div className="flex items-start gap-3">
        <DateBlock date={e.event_date} className="max-sm:hidden" />
        <div className="grid min-w-0 flex-1 gap-1">
          <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
            <Peek href={`/events/${e.id}`} label={e.title} preview={<EventPeek event={e} staffById={staffById} />}>
              <Link href={`/events/${e.id}`} prefetch={false} className="font-semibold hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                {e.title}
              </Link>
            </Peek>
            <span className="flex flex-wrap items-center gap-1.5">
              <LiveChip coverage={e.coverage} />
              <StatusBadge status={e.status} />
            </span>
          </div>
          <p className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-sm text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <CalendarIcon aria-hidden className="size-3.5" />
              {formatEventDate(e)}
            </span>
            {(e.venue || e.municipality) && (
              <span className="inline-flex items-center gap-1">
                <MapPinIcon aria-hidden className="size-3.5" />
                {[e.venue, e.municipality && MUNICIPALITY_LABELS[e.municipality]].filter(Boolean).join(" · ")}
              </span>
            )}
            <SourceChip source={e.source} short />
          </p>
          <p className="mt-1 text-sm font-medium" role="status">
            {done ? (
              <span className="inline-flex items-center gap-1 text-green-800">
                <CheckCircle2Icon className="size-4" aria-hidden /> Team assigned
              </span>
            ) : (
              <span className="text-amber-800">
                Missing: {gaps.map((g) => (g === "photo_video" ? "photographer or videographer" : TEAM_GAP_LABELS[g])).join(", ")}
              </span>
            )}
          </p>
        </div>
      </div>

      {open.length > 0 && <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{open.map(picker)}</div>}

      {rest.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-lg bg-muted/60 px-3 py-1.5">
          <dl id={summaryId} className="flex flex-wrap gap-x-4 gap-y-1 py-1 text-sm">
            {rest.map((slot) => {
              const name = staffName(staff, e[`${slot}_id`]);
              return (
                <div key={slot} className="flex gap-1">
                  <dt className="text-muted-foreground">{SLOT_LABELS[slot]}:</dt>
                  <dd className={cn(name ? "font-medium" : "text-muted-foreground")}>{name ?? "none"}</dd>
                </div>
              );
            })}
          </dl>
          {canAssign && (
            <Button variant="ghost" size="sm" className="-mr-2 text-primary" aria-describedby={summaryId} onClick={() => setShowAll(true)}>
              <PencilIcon aria-hidden /> Change
            </Button>
          )}
        </div>
      )}
    </li>
  );
}
