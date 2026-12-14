"use client";

import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  MouseSensor,
  pointerWithin,
  rectIntersection,
  TouchSensor,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragStartEvent,
  type UniqueIdentifier,
} from "@dnd-kit/core";
import { InboxIcon } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useOptimistic, useRef, useState } from "react";
import { toast } from "sonner";
import { CommandDialog, type InputCommand } from "@/components/events/command-dialog";
import { useCommandRunner } from "@/components/events/use-command-runner";
import { STATUS_ACCENT } from "@/components/app/labels";
import { type Landing, MOVE_EASING, MOVE_MS, prefersReducedMotion, scrollBehavior, useFlip } from "@/components/app/use-flip";
import type { CommandPayload } from "@/lib/commands";
import { STATUS_LABELS, type Status } from "@/lib/constants";
import { defaultView, isMyEvent, readView, viewColumns, viewsFor, type View } from "@/lib/focus";
import type { EventRow, Staff } from "@/lib/types";
import { cn } from "@/lib/utils";
import { worstFirst } from "@/lib/metrics";
import { dropCommand } from "@/lib/workflow";
import { matchesFilters, readFilters, setParam } from "./board-filters";
import { EventCard } from "./event-card";
import { FiltersBar } from "./filters-bar";
import { ViewSwitcher } from "./view-switcher";

type Props = {
  events: EventRow[];
  staff: Staff[];
  me: Staff | null;
  today: string;
};

type Patch = { id: string; next: Partial<EventRow> };

// The drop target is the column under the pointer. dnd-kit's default picks the
// column the dragged card overlaps most, and since the handle sits at the card's
// right edge, the card hangs over columns that are scrolled out of view (on a
// phone, a one-step move landed two columns away). Keyboard drags have no
// pointer, so they keep the default.
const collisionDetection: CollisionDetection = (args) =>
  args.pointerCoordinates ? pointerWithin(args) : rectIntersection(args);

// The default edge scroll (20% edge zone, up to ~2000px/s) races past the
// neighbouring column before the finger can stop. Slower and narrower, the next
// column has time to arrive under the pointer.
const AUTO_SCROLL = { acceleration: 2, threshold: { x: 0.15, y: 0.2 } };

// A dropped card lands the way a moved card slides, while the others make room.
// No sideEffects: the default fades the card out under the overlay, and on a cancelled drop it fades back in only after the overlay has gone.
const DROP_ANIMATION = { duration: MOVE_MS, easing: MOVE_EASING, sideEffects: null };

export function Board({ events, staff, me, today }: Props) {
  const params = new URLSearchParams(useSearchParams());
  if (!me) params.delete("person"); // Signed out, nobody can be picked out by their id.
  const filters = readFilters(params);
  const view = readView(params.get("view"), me);
  const staffById = new Map(staff.map((s) => [s.id, s]));
  const { run: runCommand, attempt, pending, actor } = useCommandRunner(staff, me);
  const [optimistic, applyOptimistic] = useOptimistic(events, (state: EventRow[], p: Patch) =>
    state.map((e) => (e.id === p.id ? { ...e, ...p.next } : e)),
  );
  const [activeId, setActiveId] = useState<string | null>(null);
  const [landing, setLanding] = useState(false);
  const [dialog, setDialog] = useState<{ event: EventRow; type: InputCommand } | null>(null);
  const [inView, setInView] = useState<Status | null>(null);
  const jumpStrip = useRef<HTMLElement>(null);
  const dropped = useRef<Landing | null>(null);
  const columnsRow = useFlip<HTMLDivElement>(dropped);

  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 8 } }),
    useSensor(KeyboardSensor),
  );

  function run(event: EventRow, payload: CommandPayload) {
    runCommand(event, payload, (next) => applyOptimistic({ id: event.id, next }));
  }

  // Defined once rather than inline in the cards loop: the React Compiler can
  // keep it stable, so starting a drag doesn't re-render every card.
  const onToggle = (ev: EventRow, field: "photos_done" | "caption_done", value: boolean) =>
    run(ev, { type: field === "photos_done" ? "set_photos_done" : "set_caption_done", value });

  // A drop and the card's Move button are the same step: one place decides what it means.
  const onMove = (event: EventRow, to: Status) => {
    const r = dropCommand(event, to, actor);
    if (!r.ok) {
      if (r.code !== "no_change") toast.error(r.message);
      return;
    }
    if (r.needsInput) setDialog({ event, type: r.type as InputCommand });
    else run(event, { type: r.type } as CommandPayload);
  };

  function onDragStart(e: DragStartEvent) {
    setActiveId(String(e.active.id));
  }

  function endDrag(id: UniqueIdentifier) {
    setActiveId(null);
    dropped.current = { id: String(id), until: performance.now() + MOVE_MS };
    setLanding(true);
    // The overlay starts its trip a frame or two after the drop.
    setTimeout(() => setLanding(false), MOVE_MS + 100);
  }

  function onDragEnd(e: DragEndEvent) {
    endDrag(e.active.id);
    const event = optimistic.find((x) => x.id === e.active.id);
    const to = e.over?.id as Status | undefined;
    if (event && to) onMove(event, to);
  }

  const narrowed = filters.stuck || filters.status !== null;
  const filtered = optimistic.filter((e) => matchesFilters(e, filters, today));
  const mine = me ? filtered.filter((e) => isMyEvent(e, me, today)) : [];
  const visible = view === "mine" ? mine : filtered;
  const columns = viewColumns(view, me, filters.cancelled);
  const inColumns = (list: EventRow[], v: View) => list.filter((e) => viewColumns(v, me, filters.cancelled).includes(e.status)).length;
  const counts: Record<View, number> = { all: inColumns(filtered, "all"), mine: inColumns(mine, "mine"), stage: inColumns(filtered, "stage") };
  const active = activeId ? optimistic.find((e) => e.id === activeId) ?? null : null;
  // The latest copy, not the one from when the dialog opened: after a conflict the page reloads
  // the event, and the dialog must describe and submit what is true now.
  const dialogEvent = dialog ? events.find((e) => e.id === dialog.event.id) ?? dialog.event : null;
  const cardsIn = (status: Status) => worstFirst(visible.filter((e) => e.status === status), today);
  // Switching view or filters can drop the marked column, so fall back to the first.
  // Empty columns fold to a strip, so the first column with cards is the one on screen.
  const currentColumn = inView && columns.includes(inView) ? inView : (columns.find((c) => cardsIn(c).length > 0) ?? columns[0]);

  // Phones show one column at a time; track which one so the strip above can mark it.
  function onColumnsScroll(e: React.UIEvent<HTMLDivElement>) {
    const el = e.currentTarget;
    const i = [...el.children].findIndex((c) => {
      const col = c as HTMLElement;
      return col.offsetLeft + col.offsetWidth / 2 > el.scrollLeft;
    });
    const next = columns[i];
    if (!next || next === inView) return;
    setInView(next);
    // Keep the marked button on screen. Set directly: a second smooth scrollIntoView can cancel the board's own.
    const strip = jumpStrip.current;
    const button = strip?.children[i] as HTMLElement | undefined;
    if (strip && button) strip.scrollLeft = button.offsetLeft - (strip.clientWidth - button.offsetWidth) / 2;
  }

  return (
    <DndContext
      id="pipeline-board"
      sensors={sensors}
      onDragStart={onDragStart}
      onDragEnd={onDragEnd}
      onDragCancel={(e) => endDrag(e.active.id)}
      collisionDetection={collisionDetection}
      autoScroll={AUTO_SCROLL}
      accessibility={{
        announcements: {
          onDragStart: ({ active }) => `Picked up ${titleOf(optimistic, active.id)}.`,
          onDragOver: ({ active, over }) =>
            over ? `${titleOf(optimistic, active.id)} is over ${STATUS_LABELS[over.id as Status]}.` : undefined,
          onDragEnd: ({ active, over }) =>
            over ? `Dropped ${titleOf(optimistic, active.id)} on ${STATUS_LABELS[over.id as Status]}.` : "Dropped.",
          onDragCancel: ({ active }) => `Cancelled moving ${titleOf(optimistic, active.id)}.`,
        },
      }}
    >
      <FiltersBar
        staff={me ? staff : []}
        viewOnly={!me}
        leading={me && <ViewSwitcher views={viewsFor(me)} view={view} roles={me.roles} counts={counts} defaultView={defaultView(me)} />}
      />
      {view === "mine" && counts.mine === 0 && (
        <p className="mt-2 text-sm text-muted-foreground">
          Nothing on your plate.{" "}
          <button type="button" className="min-h-11 font-medium text-foreground underline underline-offset-4" onClick={() => setParam("view", "all")}>
            Show everything
          </button>
        </p>
      )}
      <p role="status" className="mt-2 text-sm empty:hidden">
        {filters.q &&
          (counts[view] === 0
            ? `No events match “${filters.q}”. Check the spelling or the filters.`
            : `${counts[view]} ${counts[view] === 1 ? "event matches" : "events match"} “${filters.q}”`)}
      </p>
      {narrowed && (
        <p className="mt-2 flex flex-wrap items-center gap-x-2 text-sm">
          <span>
            {counts[view]} {filters.stuck && "late "}event{counts[view] === 1 ? "" : "s"}
            {filters.status && ` in ${STATUS_LABELS[filters.status]}`}
          </span>
          <button
            type="button"
            className="min-h-11 font-medium underline underline-offset-4"
            onClick={() => {
              setParam("stuck", null);
              setParam("status", null);
            }}
          >
            Show all
          </button>
        </p>
      )}
      <nav
        ref={jumpStrip}
        aria-label="Jump to column"
        className="sticky top-[calc(3rem+env(safe-area-inset-top))] z-30 -mx-4 mt-2 flex gap-1 overflow-x-auto bg-canvas/95 px-4 py-1 sm:hidden"
      >
        {columns.map((status) => (
          <button
            key={status}
            type="button"
            aria-current={currentColumn === status ? "true" : undefined}
            onClick={() =>
              document.getElementById(`column-${status}`)?.scrollIntoView({ behavior: scrollBehavior(), block: "nearest", inline: "start" })
            }
            className="flex min-h-11 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm text-muted-foreground transition-colors duration-150 aria-[current]:bg-foreground aria-[current]:font-medium aria-[current]:text-background"
          >
            {STATUS_LABELS[status]}
            <span className="tabular-nums">{cardsIn(status).length}</span>
          </button>
        ))}
      </nav>
      <div
        ref={columnsRow}
        onScroll={onColumnsScroll}
        // Snapping is off while dragging: with mandatory snap, each small auto-scroll step
        // jumps a whole column, so the board flew to the first or last column. It stays off while
        // a dropped card lands: the overlay aims at where the card was when it set off, so the board can't move under it.
        // Smooth scrolling is only on once it settles: it carries the board to the nearest column, but would slow the drag's auto-scroll.
        className={cn("relative -mx-4 mt-3 flex snap-x gap-3 overflow-x-auto px-4 pb-4 md:snap-none lg:-mx-6 lg:px-6", active || landing ? "snap-none" : "snap-mandatory motion-safe:scroll-smooth")}
        role="list"
        aria-label="Pipeline columns"
      >
        {columns.map((status) => {
          const cards = cardsIn(status);
          const legal = active ? dropCommand(active, status, actor).ok : null;
          return (
            <Column
              key={status}
              status={status}
              count={cards.length}
              legal={active?.status === status ? null : legal}
              // Empty columns fold to a strip so the cards are on screen first (a phone shows one column at a time).
              // While a card is dragged, an empty column it can go to opens up, so it's an easy target.
              collapsed={cards.length === 0 && legal !== true}
            >
              {cards.length === 0 ? (
                <p className="flex flex-col items-center gap-1 py-6 text-center text-xs text-muted-foreground">
                  <InboxIcon className="size-4" aria-hidden />
                  Nothing here
                </p>
              ) : (
                cards.map((e) => (
                  <EventCard
                    key={e.id}
                    event={e}
                    staffById={staffById}
                    me={actor}
                    today={today}
                    onToggle={onToggle}
                    onMove={onMove}
                    pending={pending}
                  />
                ))
              )}
            </Column>
          );
        })}
      </div>

      <DragOverlay dropAnimation={prefersReducedMotion() ? null : DROP_ANIMATION}>
        {active ? (
          <EventCard event={active} staffById={staffById} me={actor} today={today} onToggle={() => {}} onMove={() => {}} overlay />
        ) : null}
      </DragOverlay>

      {dialog && dialogEvent && (
        <CommandDialog
          event={dialogEvent}
          type={dialog.type}
          onClose={() => setDialog(null)}
          onSubmit={(payload) => attempt(dialogEvent, payload)}
        />
      )}
    </DndContext>
  );
}

function titleOf(events: EventRow[], id: string | number): string {
  return events.find((e) => e.id === id)?.title ?? "event";
}

function Column({
  status,
  count,
  legal,
  collapsed,
  children,
}: {
  status: Status;
  count: number;
  legal: boolean | null;
  collapsed: boolean;
  children: React.ReactNode;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status });
  if (collapsed) {
    return (
      <div
        ref={setNodeRef}
        id={`column-${status}`}
        role="listitem"
        aria-label={`${STATUS_LABELS[status]}, 0 events`}
        title={STATUS_LABELS[status]}
        className={cn(
          "flex w-11 shrink-0 snap-start flex-col items-center gap-3 rounded-2xl border border-black/[0.04] bg-foreground/[0.03] py-3 transition-[background-color,border-color,box-shadow,opacity] duration-150",
          legal === true && "border-green-500/60 bg-green-50/60",
          legal === false && "opacity-60",
          isOver && legal === true && "ring-2 ring-green-500",
          isOver && legal === false && "ring-2 ring-red-400",
        )}
      >
        <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ backgroundColor: STATUS_ACCENT[status] }} />
        <h2 className="text-xs font-medium text-muted-foreground [writing-mode:vertical-rl]">{STATUS_LABELS[status]}</h2>
      </div>
    );
  }
  return (
    <div
      ref={setNodeRef}
      id={`column-${status}`}
      role="listitem"
      aria-label={`${STATUS_LABELS[status]}, ${count} event${count === 1 ? "" : "s"}`}
      className={cn(
        "flex w-[82vw] max-w-[300px] shrink-0 snap-start flex-col rounded-xl border border-transparent bg-foreground/[0.035] sm:w-72 transition-[background-color,border-color,box-shadow,opacity] duration-150",
        legal === true && "border-green-500/60 bg-green-50/60",
        legal === false && "opacity-60",
        isOver && legal === true && "ring-2 ring-green-500",
        isOver && legal === false && "ring-2 ring-red-400",
      )}
    >
      <header className="flex items-center justify-between px-3 pt-3 pb-2.5">
        <h2 className="flex items-center gap-2 text-sm font-semibold">
          <span aria-hidden className="size-2.5 shrink-0 rounded-full ring-4" style={{ backgroundColor: STATUS_ACCENT[status], ["--tw-ring-color" as string]: `${STATUS_ACCENT[status]}26` }} />
          {STATUS_LABELS[status]}
        </h2>
        <span className="min-w-6 rounded-full bg-background px-2 py-0.5 text-center text-xs font-semibold tabular-nums text-muted-foreground shadow-xs ring-1 ring-black/5">{count}</span>
      </header>
      <div className="flex flex-1 flex-col gap-2 px-2 pb-2">{children}</div>
    </div>
  );
}
