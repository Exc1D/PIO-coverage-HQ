"use client";

import { useDraggable } from "@dnd-kit/core";
import { AlarmClockIcon, ArrowRightIcon, CalendarIcon, CheckCircle2Icon, GripVerticalIcon, MapPinIcon } from "lucide-react";
import Link from "next/link";
import { memo } from "react";
import { LiveChip, SourceChip } from "@/components/app/labels";
import { Peek } from "@/components/app/peek";
import { WaitingOn } from "@/components/app/waiting-on";
import { Button } from "@/components/ui/button";
import { EventPeek } from "@/components/events/event-peek";
import { hasRegular, MUNICIPALITY_LABELS, SOURCE_COLORS, STATUS_LABELS, type Status } from "@/lib/constants";
import { daysOverdue, isStuck } from "@/lib/metrics";
import { formatEventDate } from "@/lib/format";
import type { EventRow, Staff } from "@/lib/types";
import { cn } from "@/lib/utils";
import { isMe, waitingOn } from "@/lib/waiting";
import { dropCommand, nextStatus, tickLockReason, type Actor } from "@/lib/workflow";

type Props = {
  event: EventRow;
  staffById: Map<string, Staff>;
  me: Actor | null;
  today: string;
  onToggle: (event: EventRow, field: "photos_done" | "caption_done", value: boolean) => void;
  onMove: (event: EventRow, to: Status) => void;
  /** A save is running. Tapping Move slides the next card under the finger, so a second tap mustn't land on it. */
  pending?: boolean;
  overlay?: boolean;
};

const TICKS = [
  { field: "photos_done", label: "Photos/Video", cmd: "set_photos_done" },
  { field: "caption_done", label: "Caption", cmd: "set_caption_done" },
] as const;

// Caption opens at Scheduled, so a writer who finishes early can tick it; Photos/Video waits for Covered (tickLockReason hides it before).
const TICK_STAGES: readonly Status[] = ["scheduled", "covered", "in_production"];

// ponytail: a fixed line for "badly late" so a board full of stuck cards isn't all red. Tune it here if it marks too many or too few.
const VERY_LATE_DAYS = 7;

/**
 * Memoised: starting or ending a drag re-renders the board, and its props stay
 * stable (React Compiler, plus onToggle defined outside the cards loop), so
 * cards that didn't change skip that render. On a board of ~160 cards this cut
 * the freeze when a card is picked up from ~670ms to ~150ms (4x CPU throttle).
 */
export const EventCard = memo(function EventCard({ event, staffById, me, today, onToggle, onMove, pending = false, overlay = false }: Props) {
  const canDrag = me !== null && event.status !== "cancelled";
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({
    id: event.id,
    disabled: !canDrag || overlay,
    data: { event },
  });
  const next = overlay ? null : nextStatus(event.status, event.coverage);
  const canMove = next !== null && dropCommand(event, next, me).ok;
  const stuck = isStuck(event, today);
  const late = stuck ? daysOverdue(event, today) : 0;
  // One line: what's on you if anything, otherwise who's next. Everything else is in the drawer.
  const waiting = waitingOn(event, today);
  const nextUp = waiting.find((w) => isMe(w.who, me)) ?? waiting[0];
  // Only where the work happens (covered and in production: ticking both moves it on), and only ticks
  // this person can use. The drawer has the rest, and explains the locked ones.
  // At Scheduled the caption tick is for the writer who finished early; everyone else (the head included)
  // would see it on every upcoming card for no reason, so it's only on the writer's own cards there.
  const earlyWriter = event.status !== "scheduled" || (me !== null && event.writer_id === me.id);
  const ticks =
    hasRegular(event.coverage) && TICK_STAGES.includes(event.status) && earlyWriter
      ? TICKS.filter((t) => tickLockReason(event, t.cmd, me) === null)
      : [];

  return (
    <article
      ref={setNodeRef}
      data-flip-id={overlay ? undefined : event.id}
      className={cn(
        "group relative rounded-xl border bg-card shadow-card p-3 shadow-xs transition-[box-shadow,translate,scale,opacity] duration-200 ease-[var(--ease-ios)] hover:-translate-y-px hover:shadow-md",
        late >= VERY_LATE_DAYS && "border-red-300",
        isDragging && "scale-[0.98] opacity-40",
        // Picked up: lifts off the column (globals.css).
        overlay && "ios-lift rotate-[1.5deg] scale-[1.03] cursor-grabbing shadow-2xl ring-1 ring-black/5",
      )}
      aria-label={event.title}
    >
      {/* The source's colour down the left edge, so a column scans by source. The chip below names it. */}
      <span
        aria-hidden
        className="absolute inset-y-0 left-0 w-1"
        style={{ backgroundColor: event.source ? SOURCE_COLORS[event.source] : "var(--border)" }}
      />
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          {overlay ? (
            <span className="line-clamp-2 text-sm font-semibold leading-snug">{event.title}</span>
          ) : (
            <Peek href={`/events/${event.id}`} label={event.title} preview={<EventPeek event={event} staffById={staffById} />}>
              <Link
                href={`/events/${event.id}`}
                className="relative -my-3.5 block rounded-sm py-3.5 text-sm font-semibold leading-snug hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <span className="line-clamp-2">{event.title}</span>
              </Link>
            </Peek>
          )}
          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[13px] text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <CalendarIcon aria-hidden className="size-3.5 shrink-0" />
              {formatEventDate(event)}
            </span>
            {event.municipality && (
              <span className="inline-flex items-center gap-1">
                <MapPinIcon aria-hidden className="size-3.5 shrink-0" />
                <span className="sr-only">in </span>
                {MUNICIPALITY_LABELS[event.municipality]}
              </span>
            )}
          </p>
        </div>
        {canDrag && !overlay && (
          <button
            type="button"
            className="-mr-2 -mt-2 flex size-11 shrink-0 cursor-grab touch-none items-center justify-center rounded-md text-muted-foreground/60 hover:bg-accent hover:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:cursor-grabbing"
            aria-label={`Move ${event.title}`}
            title="Drag to another column"
            {...listeners}
            {...attributes}
          >
            <GripVerticalIcon className="size-4" aria-hidden />
          </button>
        )}
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1">
        <SourceChip source={event.source} short />
        <LiveChip coverage={event.coverage} />
        {stuck && (
          <span className="inline-flex items-center gap-1 rounded-md bg-red-50 px-1.5 py-0.5 text-xs font-semibold text-red-700">
            <AlarmClockIcon aria-hidden className="size-3.5" />
            {late} day{late === 1 ? "" : "s"} late
          </span>
        )}
        {event.status === "scheduled" && event.coverage_confirmed && (
          <span className="inline-flex items-center gap-1 text-xs font-medium text-green-700" title="Coverage confirmed">
            <CheckCircle2Icon className="size-3.5" aria-hidden /> Confirmed
          </span>
        )}
      </div>

      {nextUp && (
        <WaitingOn
          items={[nextUp]}
          more={waiting.length - 1}
          staffById={staffById}
          me={me}
          compact
          className={cn("mt-2.5 rounded-lg px-2 py-1.5", isMe(nextUp.who, me) ? "bg-primary/[0.07]" : "bg-foreground/[0.035]")}
        />
      )}

      {ticks.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-2">
          {ticks.map(({ field, label }) => {
            const id = `${event.id}-${field}${overlay ? "-overlay" : ""}`;
            return (
              <label
                key={field}
                htmlFor={id}
                className="flex h-9 cursor-pointer items-center gap-2 rounded-full border px-3 text-[13px] font-medium transition-colors duration-150 select-none hover:bg-accent has-[:checked]:border-green-300 has-[:checked]:bg-green-50 has-[:checked]:text-green-900 max-sm:h-11 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring"
              >
                <input
                  type="checkbox"
                  id={id}
                  checked={event[field]}
                  onChange={(e) => onToggle(event, field, e.target.checked)}
                  aria-label={`${label} for ${event.title}`}
                  className="size-4 shrink-0 accent-green-600"
                />
                {label}
              </label>
            );
          })}
        </div>
      )}

      {canMove && (
        <Button
          variant="outline"
          className="mt-2.5 h-9 w-full justify-between max-sm:h-11 hover:border-primary/40 hover:bg-primary/[0.04] hover:text-primary"
          disabled={pending}
          aria-label={`Move ${event.title} to ${STATUS_LABELS[next]}`}
          onClick={() => onMove(event, next)}
        >
          Move to {STATUS_LABELS[next]} <ArrowRightIcon aria-hidden />
        </Button>
      )}
    </article>
  );
});
