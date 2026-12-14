import {
  ArrowDownRightIcon,
  ArrowUpRightIcon,
  ChartNoAxesColumnIcon,
  ChevronRightIcon,
  MinusIcon,
  PartyPopperIcon,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { OverdueFlag, SourceChip } from "@/components/app/labels";
import { partyName } from "@/components/app/waiting-on";
import { Peek } from "@/components/app/peek";
import { EventPeek } from "@/components/events/event-peek";
import { formatEventDate, formatTime } from "@/lib/format";
import { formatManila, manilaStartOfDay } from "@/lib/time";
import { isStuck } from "@/lib/metrics";
import { partyKey, waitingByParty } from "@/lib/waiting";
import type { EventRow, Staff } from "@/lib/types";
import { cn } from "@/lib/utils";

/** So a card's heading fits the outline of the page it's on. */
type HeadingLevel = "h2" | "h3" | "h4";

// ---------------------------------------------------------------------------
// Stat tile: label, value, optional delta vs the previous period
// ---------------------------------------------------------------------------

export function StatTile({
  label,
  value,
  hint,
  delta,
  icon: Icon,
}: {
  label: string;
  value: number;
  hint?: string;
  /** Change vs previous period; up is good for these tiles. */
  delta?: { value: number; against: string };
  icon?: LucideIcon;
}) {
  const d = delta?.value ?? 0;
  const Trend = d > 0 ? ArrowUpRightIcon : d < 0 ? ArrowDownRightIcon : MinusIcon;
  return (
    <div role="group" aria-label={label} className="rounded-xl border bg-card p-4 shadow-card sm:p-5">
      <p className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
        {Icon && <Icon aria-hidden className="size-4" />}
        {label}
      </p>
      <p className="mt-2 text-4xl font-semibold tracking-tight tabular-nums" data-value={value}>
        {value.toLocaleString("en-PH")}
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1">
        {delta && (
          <span
            className={cn(
              "inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-xs font-semibold tabular-nums",
              d > 0 && "bg-green-50 text-green-800",
              d < 0 && "bg-red-50 text-red-800",
              d === 0 && "bg-muted text-muted-foreground",
            )}
          >
            <Trend aria-hidden className="size-3.5" />
            {d > 0 ? "+" : ""}
            {d}
            <span className="sr-only"> vs {delta.against}</span>
          </span>
        )}
        {delta && <span className="text-xs text-muted-foreground" aria-hidden>vs {delta.against}</span>}
        {hint && <span className="text-xs text-muted-foreground">· {hint}</span>}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Card shell with an always-available table view
// ---------------------------------------------------------------------------

export function ChartCard({
  title,
  description,
  children,
  table,
  className,
  bare = false,
  headingLevel: Heading = "h2",
}: {
  title: string;
  description?: string;
  children: React.ReactNode;
  table?: { head: string[]; rows: (string | number)[][] };
  className?: string;
  /** Inside another card (a tab panel): no shell of its own, and the tab already names it on screen. */
  bare?: boolean;
  headingLevel?: HeadingLevel;
}) {
  return (
    <section className={cn("flex flex-col", !bare && "rounded-xl border bg-card shadow-card p-4", className)} aria-label={title}>
      <Heading className={cn("text-sm font-semibold", bare && "sr-only")}>{title}</Heading>
      {description && !bare && <p className="text-xs text-muted-foreground">{description}</p>}
      <div className={cn("flex-1", !bare && "mt-3")}>{children}</div>
      {table && table.rows.length > 0 && (
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer rounded-sm py-3.5 text-xs text-muted-foreground hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            Show as table
          </summary>
          <table className="mt-2 w-full text-left text-xs">
            <thead>
              <tr className="border-b text-muted-foreground">
                {table.head.map((h, i) => (
                  <th key={h} scope="col" className={cn("py-1 font-medium", i > 0 && "text-right")}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {table.rows.map((r) => (
                <tr key={String(r[0])} className="border-b last:border-0">
                  {r.map((c, i) => (
                    <td key={i} className={cn("py-1", i > 0 && "text-right tabular-nums")}>
                      {c}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
    </section>
  );
}

export function EmptyChart({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-full min-h-40 flex-col items-center justify-center gap-2 text-center">
      <span className="flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
        <ChartNoAxesColumnIcon aria-hidden className="size-5" />
      </span>
      <p className="text-sm text-muted-foreground">{children}</p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Count tile: one number that links to where the detail lives
// ---------------------------------------------------------------------------

/**
 * Overview first, detail one tap away: the dashboard shows the count and the
 * page that lists them (board, Assign, calendar) does the listing.
 */
const TILE_TONE = {
  alert: { tile: "border-red-200 bg-red-50/80 hover:bg-red-50", icon: "bg-red-600 text-white", value: "text-red-700" },
  warn: { tile: "border-amber-200 bg-amber-50/80 hover:bg-amber-50", icon: "bg-amber-500 text-white", value: "text-amber-800" },
  info: { tile: "hover:border-black/15", icon: "bg-primary/10 text-primary", value: "" },
  calm: { tile: "hover:border-black/15", icon: "bg-foreground/[0.06] text-muted-foreground", value: "" },
} as const;

export function CountTile({
  label,
  value,
  href,
  tone,
  icon: Icon,
  hint,
}: {
  label: string;
  value: number;
  href: string;
  /** alert/warn colour the tile only while the count is above zero. */
  tone?: "alert" | "warn" | "info";
  icon: LucideIcon;
  /** Shown when the count is zero, in place of the alarm colour. */
  hint?: string;
}) {
  const t = TILE_TONE[value > 0 ? (tone ?? "calm") : tone === "info" ? "info" : "calm"];
  return (
    <Link
      href={href}
      className={cn(
        "group flex min-h-11 flex-col gap-3 rounded-xl border bg-card p-4 shadow-card transition-[background-color,border-color,box-shadow,transform] duration-150 hover:shadow-raised focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.98] active:duration-0",
        t.tile,
      )}
    >
      <span className="flex items-center justify-between">
        <span className={cn("flex size-8 items-center justify-center rounded-lg", t.icon)}>
          <Icon aria-hidden className="size-4" />
        </span>
        <ChevronRightIcon aria-hidden className="size-4 shrink-0 text-muted-foreground opacity-50 transition-[opacity,translate] duration-150 group-hover:translate-x-0.5 group-hover:opacity-100" />
      </span>
      <span className="grid gap-0.5">
        <span className={cn("text-3xl font-semibold tracking-tight tabular-nums", t.value)}>{value}</span>
        <span className="text-sm font-medium text-muted-foreground">
          {label}
          {value === 0 && hint && <span className="font-normal max-sm:hidden"> · {hint}</span>}
        </span>
      </span>
    </Link>
  );
}

// ---------------------------------------------------------------------------
// Event lists
// ---------------------------------------------------------------------------

export function EventList({
  title,
  description,
  events,
  empty,
  meta,
  href,
  moreHref,
  staff,
  className,
  limit = 8,
  headingLevel: Heading = "h2",
}: {
  title: string;
  description: string;
  headingLevel?: HeadingLevel;
  events: EventRow[];
  /** How many rows to show before "and N more". */
  limit?: number;
  className?: string;
  /** For the peek's team list. */
  staff: Staff[];
  empty: string;
  meta: (e: EventRow) => React.ReactNode;
  href?: { label: string; to: string };
  /** Where "and N more" leads, so the rest of the list is one tap away. */
  moreHref?: string;
}) {
  const staffById = new Map(staff.map((s) => [s.id, s]));
  return (
    <section className={cn("flex flex-col rounded-xl border bg-card shadow-card", className)} aria-label={title}>
      <header className="flex items-baseline justify-between gap-2 border-b px-4 py-3">
        <div>
          <Heading className="flex items-center gap-2 text-sm font-semibold">
            {title}
            <span className="rounded-full bg-foreground/[0.06] px-2 py-0.5 text-xs font-semibold text-muted-foreground tabular-nums">{events.length}</span>
          </Heading>
          <p className="text-xs text-muted-foreground">{description}</p>
        </div>
        {href && (
          <Link href={href.to} className="-my-3 inline-flex min-h-11 shrink-0 items-center gap-0.5 rounded-sm text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            {href.label}
            <ChevronRightIcon aria-hidden className="size-4" />
          </Link>
        )}
      </header>
      {events.length === 0 ? (
        <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
          <span className="flex size-10 items-center justify-center rounded-full bg-green-50 text-green-700">
            <PartyPopperIcon aria-hidden className="size-5" />
          </span>
          <p className="text-sm text-muted-foreground">{empty}</p>
        </div>
      ) : (
        <ul className="divide-y">
          {events.slice(0, limit).map((e) => (
            <li key={e.id}>
              <Peek href={`/events/${e.id}`} label={e.title} preview={<EventPeek event={e} staffById={staffById} />}>
                <Link
                  href={`/events/${e.id}`}
                  // Many links; prefetching each would pull the drawer's code into the dashboard load.
                  prefetch={false}
                  className="group flex items-center gap-3 px-4 py-3 transition-colors duration-150 hover:bg-accent/60 focus-visible:bg-accent focus-visible:outline-none active:bg-accent active:duration-0"
                >
                  <DateBlock date={e.event_date} />
                  <span className="grid min-w-0 flex-1 gap-1">
                    <span className="line-clamp-1 text-sm font-medium">{e.title}</span>
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                      <span className="sr-only">{formatEventDate(e)}</span>
                      {e.start_time && <span aria-hidden>{formatTime(e.start_time)}</span>}
                      <SourceChip source={e.source} short />
                      {meta(e)}
                    </span>
                  </span>
                  <ChevronRightIcon aria-hidden className="size-4 shrink-0 text-muted-foreground/60 transition-transform duration-150 group-hover:translate-x-0.5" />
                </Link>
              </Peek>
            </li>
          ))}
          {events.length > limit &&
            (moreHref ? (
              <li>
                <Link
                  href={moreHref}
                  className="flex min-h-11 items-center px-4 text-sm font-medium text-primary transition-colors duration-150 hover:bg-accent/60 focus-visible:bg-accent focus-visible:outline-none active:bg-accent active:duration-0"
                >
                  See {events.length - limit} more
                  <ChevronRightIcon aria-hidden className="ml-0.5 size-4" />
                </Link>
              </li>
            ) : (
              <li className="px-4 py-2 text-xs text-muted-foreground">and {events.length - limit} more</li>
            ))}
        </ul>
      )}
    </section>
  );
}


/** A calendar-leaf date: weekday over day number, so a list scans by date at a glance. */
export function DateBlock({ date, className }: { date: string; className?: string }) {
  const day = manilaStartOfDay(date);
  return (
    <span
      aria-hidden
      className={cn("flex w-11 shrink-0 flex-col items-center overflow-hidden rounded-lg border bg-background text-center shadow-xs", className)}
    >
      <span className="w-full bg-foreground/[0.05] py-px text-[10px] font-semibold tracking-wide text-muted-foreground uppercase">
        {formatManila(day, "MMM")}
      </span>
      <span className="text-lg leading-6 font-semibold tabular-nums">{formatManila(day, "d")}</span>
      <span className="pb-0.5 text-[10px] leading-3 text-muted-foreground">{formatManila(day, "EEE")}</span>
    </span>
  );
}

// ---------------------------------------------------------------------------
// Waiting on: who is holding up production right now
// ---------------------------------------------------------------------------

const WAITING_SHOWN = 4;

/** One card per person (or role) that in-progress events are waiting on; most overdue first. */
export function WaitingBoard({
  events,
  staff,
  today,
  headingLevel: Heading = "h3",
}: {
  events: EventRow[];
  staff: Staff[];
  today: string;
  /** For each person's card. */
  headingLevel?: HeadingLevel;
}) {
  const staffById = new Map(staff.map((s) => [s.id, s]));
  const groups = waitingByParty(events, today)
    .map((g) => ({
      ...g,
      overdue: g.items.filter((i) => isStuck(i.event, today)).length,
      // Overdue first, then by posting target.
      items: [...g.items].sort(
        (a, b) => Number(isStuck(b.event, today)) - Number(isStuck(a.event, today)) || a.event.due_date.localeCompare(b.event.due_date),
      ),
    }))
    .sort((a, b) => b.overdue - a.overdue);

  if (groups.length === 0) {
    return <p className="rounded-xl border border-dashed p-6 text-center text-sm text-muted-foreground">Nothing is waiting on anyone right now.</p>;
  }
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {groups.map((g) => {
        const name = partyName(g.who, staffById);
        return (
          <li key={partyKey(g.who)} className={cn("flex flex-col rounded-xl border bg-card shadow-card", g.overdue > 0 && "border-red-200")}>
            <div className="flex items-baseline justify-between gap-2 border-b px-4 py-2.5">
              <Heading className="truncate text-sm font-semibold">{name.charAt(0).toUpperCase() + name.slice(1)}</Heading>
              <p className="shrink-0 text-xs text-muted-foreground tabular-nums">
                {g.items.length} waiting
                {g.overdue > 0 && <span className="font-semibold text-red-700"> · {g.overdue} late</span>}
              </p>
            </div>
            <ul className="divide-y">
              {g.items.slice(0, WAITING_SHOWN).map((i, n) => (
                <li key={`${i.event.id}-${n}`}>
                  <Link
                    href={`/events/${i.event.id}`}
                    prefetch={false}
                    className="grid gap-0.5 px-4 py-2 transition-colors duration-150 hover:bg-accent/60 focus-visible:bg-accent focus-visible:outline-none active:bg-accent active:duration-0"
                  >
                    <span className="line-clamp-1 text-sm font-medium">{i.event.title}</span>
                    <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                      {i.task}
                      {isStuck(i.event, today) && <OverdueFlag dueDate={i.event.due_date} />}
                    </span>
                  </Link>
                </li>
              ))}
              {g.items.length > WAITING_SHOWN && (
                <li className="px-4 py-2 text-xs text-muted-foreground">and {g.items.length - WAITING_SHOWN} more</li>
              )}
            </ul>
          </li>
        );
      })}
    </ul>
  );
}
