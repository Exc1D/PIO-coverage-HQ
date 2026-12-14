import { ArrowDownRightIcon, ArrowUpRightIcon, ChevronRightIcon, MinusIcon } from "lucide-react";
import Link from "next/link";
import { OverdueFlag, SourceChip } from "@/components/app/labels";
import { partyName } from "@/components/app/waiting-on";
import { Peek } from "@/components/app/peek";
import { EventPeek } from "@/components/events/event-peek";
import { formatEventDate } from "@/lib/format";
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
}: {
  label: string;
  value: number;
  hint?: string;
  /** Change vs previous period; up is good for these tiles. */
  delta?: { value: number; against: string };
}) {
  const d = delta?.value ?? 0;
  const Icon = d > 0 ? ArrowUpRightIcon : d < 0 ? ArrowDownRightIcon : MinusIcon;
  return (
    <div role="group" aria-label={label} className="rounded-xl border bg-card p-4">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-1 text-3xl font-semibold tracking-tight" data-value={value}>
        {value.toLocaleString("en-PH")}
      </p>
      {delta && (
        <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
          <Icon
            aria-hidden
            className={cn("size-3.5", d > 0 && "text-green-700", d < 0 && "text-red-700")}
          />
          <span>
            {d > 0 ? "+" : ""}
            {d} vs {delta.against}
          </span>
        </p>
      )}
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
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
    <section className={cn("flex flex-col", !bare && "rounded-xl border bg-card p-4", className)} aria-label={title}>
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
  return <p className="flex h-full min-h-24 items-center justify-center text-center text-sm text-muted-foreground">{children}</p>;
}

// ---------------------------------------------------------------------------
// Count tile: one number that links to where the detail lives
// ---------------------------------------------------------------------------

/**
 * Overview first, detail one tap away: the dashboard shows the count and the
 * page that lists them (board, Assign, calendar) does the listing.
 */
export function CountTile({ label, value, href, tone }: { label: string; value: number; href: string; tone?: "alert" | "warn" }) {
  const hot = value > 0 ? tone : undefined;
  return (
    <Link
      href={href}
      className={cn(
        "flex min-h-11 flex-col rounded-xl border bg-card px-4 py-3 transition-colors duration-150 hover:bg-accent/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:bg-accent active:duration-0",
        hot === "alert" && "border-red-200 bg-red-50/70 hover:bg-red-50",
        hot === "warn" && "border-amber-200 bg-amber-50/70 hover:bg-amber-50",
      )}
    >
      <span
        className={cn("text-2xl font-semibold tabular-nums tracking-tight", hot === "alert" && "text-red-700", hot === "warn" && "text-amber-800")}
      >
        {value}
      </span>
      <span className="flex items-center justify-between gap-1 text-sm text-muted-foreground">
        {label}
        <ChevronRightIcon aria-hidden className="size-4 shrink-0 opacity-60" />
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
    <section className={cn("flex flex-col rounded-xl border bg-card", className)} aria-label={title}>
      <header className="flex items-baseline justify-between gap-2 border-b px-4 py-3">
        <div>
          <Heading className="text-sm font-semibold">
            {title} <span className="ml-1 font-normal text-muted-foreground tabular-nums">{events.length}</span>
          </Heading>
          <p className="text-xs text-muted-foreground">{description}</p>
        </div>
        {href && (
          <Link href={href.to} className="-my-3 inline-flex min-h-11 shrink-0 items-center rounded-sm text-xs font-medium underline-offset-4 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            {href.label}
          </Link>
        )}
      </header>
      {events.length === 0 ? (
        <p className="px-4 py-6 text-center text-sm text-muted-foreground">{empty}</p>
      ) : (
        <ul className="divide-y">
          {events.slice(0, limit).map((e) => (
            <li key={e.id}>
              <Peek href={`/events/${e.id}`} label={e.title} preview={<EventPeek event={e} staffById={staffById} />}>
                <Link
                  href={`/events/${e.id}`}
                  // Many links; prefetching each would pull the drawer's code into the dashboard load.
                  prefetch={false}
                  className="grid gap-1 px-4 py-2.5 transition-colors duration-150 hover:bg-accent/60 focus-visible:bg-accent focus-visible:outline-none active:bg-accent active:duration-0"
                >
                  <span className="line-clamp-1 text-sm font-medium">{e.title}</span>
                  <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                    {formatEventDate(e)}
                    <SourceChip source={e.source} short />
                    {meta(e)}
                  </span>
                </Link>
              </Peek>
            </li>
          ))}
          {events.length > limit &&
            (moreHref ? (
              <li>
                <Link
                  href={moreHref}
                  className="flex min-h-11 items-center px-4 text-sm font-medium underline underline-offset-4 transition-colors duration-150 hover:bg-accent/60 focus-visible:bg-accent focus-visible:outline-none active:bg-accent active:duration-0"
                >
                  and {events.length - limit} more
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
          <li key={partyKey(g.who)} className={cn("flex flex-col rounded-xl border bg-card", g.overdue > 0 && "border-red-200")}>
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
