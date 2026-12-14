import type { Metadata } from "next";
import Link from "next/link";
import { connection } from "next/server";
import { Suspense } from "react";
import { AlarmClockIcon, CalendarRangeIcon, CameraIcon, ChevronRightIcon, CircleCheckIcon, LayersIcon, SendIcon, UserPlusIcon } from "lucide-react";
import { OverdueFlag, StatusBadge } from "@/components/app/labels";
import { LazyPersonBars, LazySourceDonut } from "@/components/dashboard/lazy-charts";
import { ChartCard, CountTile, EmptyChart, EventList, StatTile, WaitingBoard } from "@/components/dashboard/parts";
import { PeriodSwitcher } from "@/components/dashboard/period-switcher";
import { PersonTabs, type PersonTab } from "@/components/dashboard/person-tabs";
import { ViewOnlyNotice } from "@/components/app/view-only-notice";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { getCurrentStaff } from "@/lib/auth/session";
import { SOURCE_COLORS, SOURCE_LABELS, SOURCES, type Role } from "@/lib/constants";
import { listEventsByDate, listEventsForDashboard } from "@/lib/data/events";
import { listStaff } from "@/lib/data/staff";
import {
  isStuck,
  needsAssignment,
  previousPeriod,
  summarize,
  upcoming,
  type Credit,
  type Period,
} from "@/lib/metrics";
import { redactForViewer, staffForViewer, staffName } from "@/lib/format";
import { dashboardPeriod } from "@/lib/period-params";
import { addDays, formatManila, manilaDate } from "@/lib/time";
import type { Staff } from "@/lib/types";
import { cn } from "@/lib/utils";
import { isMe, waitingOn } from "@/lib/waiting";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getCurrentStaff()) ? "HQ Dashboard" : "Coverage this week" };
}

export default function DashboardPage({ searchParams }: PageProps<"/">) {
  return (
    <main className="mx-auto w-full max-w-6xl px-4 py-6">
      <Suspense fallback={<DashboardSkeleton />}>
        <div className="ios-reveal">
          <Dashboard searchParams={searchParams} />
        </div>
      </Suspense>
    </main>
  );
}

const againstLabel = (p: Period) => (p.kind === "week" ? "last week" : p.kind === "month" ? "last month" : "previous period");

function personSeries(credits: Map<string, Credit>, staff: Staff[], pick: (c: Credit) => number, detail?: (c: Credit) => string) {
  return [...credits.entries()]
    .map(([id, c]) => ({ name: staffName(staff, id) ?? "Unknown", value: pick(c), detail: detail?.(c) }))
    .filter((d) => d.value > 0)
    .sort((a, b) => b.value - a.value || a.name.localeCompare(b.name));
}

async function Dashboard({ searchParams }: { searchParams: PageProps<"/">["searchParams"] }) {
  await connection();
  const now = new Date();
  const today = manilaDate(now);
  const me = await getCurrentStaff();
  if (!me) return <SignedOutHome today={today} />;
  const period = dashboardPeriod(await searchParams, now);
  const prev = previousPeriod(period);
  const [events, staff] = await Promise.all([listEventsForDashboard([period, prev]), listStaff()]);

  const s = summarize(events, period, today);
  const p = summarize(events, prev, today);

  const total = s.postsPublished;
  const donut = SOURCES.map((src) => ({ key: src, label: SOURCE_LABELS[src], value: s.bySource[src], fill: SOURCE_COLORS[src] }));
  const pct = (v: number) => (total ? `${Math.round((v / total) * 100)}%` : "0%");

  const written = personSeries(s.credits, staff, (c) => c.written);
  const proofread = personSeries(s.credits, staff, (c) => c.proofread);
  const media = personSeries(
    s.credits,
    staff,
    (c) => c.photographed + c.videographed,
    (c) => `${c.photographed} photographed · ${c.videographed} videographed`,
  );
  const edited = personSeries(s.credits, staff, (c) => c.edited);
  const live = personSeries(
    s.credits,
    staff,
    (c) => c.liveCamera + c.liveObs,
    (c) => `${c.liveCamera} on camera · ${c.liveObs} on OBS`,
  );

  const needs = events.filter((e) => needsAssignment(e, today));
  const stuck = events.filter((e) => isStuck(e, today)).sort((a, b) => a.due_date.localeCompare(b.due_date));
  const next7 = upcoming(events, today);

  const personCard = (title: string, description: string, data: typeof written) => (
    <ChartCard
      bare
      headingLevel="h4"
      title={title}
      description={description}
      table={{ head: ["Person", "Count"], rows: data.map((d) => [d.name, d.detail ? `${d.value} (${d.detail})` : d.value]) }}
    >
      {data.length ? <LazyPersonBars data={data} /> : <EmptyChart>Nothing posted in this period yet.</EmptyChart>}
    </ChartCard>
  );
  const personTabs: (PersonTab & { roles: Role[] })[] = [
    { value: "written", roles: ["writer"], label: "Writing", content: personCard("Articles written", "Writer credits", written) },
    { value: "proofread", roles: ["proofreader"], label: "Proofreading", content: personCard("Captions proofread", "Proofreader credits", proofread) },
    {
      value: "media",
      roles: ["photographer", "videographer"],
      label: "Photo & video",
      content: personCard("Events photographed / videographed", "Photographer and videographer credits", media),
    },
    { value: "edited", roles: ["photo_editor", "video_editor"], label: "Editing", content: personCard("Photos and video edited", "Editor credits", edited) },
    { value: "live", roles: ["cameraman", "obs_tech"], label: "Live", content: personCard("Live streams", "Cameraman and OBS tech credits", live) },
  ];
  // Opens on the viewer's own kind of work.
  const myTab = personTabs.find((t) => me.roles.some((r) => t.roles.includes(r)));

  // Assigning is the head's job, so others don't need the count.
  const showNeeds = me.roles.includes("head");
  const onMe = events
    .map((e) => ({ event: e, tasks: waitingOn(e, today).filter((w) => isMe(w.who, me)).map((w) => w.task) }))
    .filter((x) => x.tasks.length > 0)
    .sort((a, b) => Number(isStuck(b.event, today)) - Number(isStuck(a.event, today)) || a.event.due_date.localeCompare(b.event.due_date));
  const tasksFor = new Map(onMe.map((x) => [x.event.id, x.tasks]));
  const lateOnMe = onMe.filter((x) => isStuck(x.event, today)).length;

  // Two questions, top to bottom: what needs doing now, and how the period went.
  // Each event is listed once (Waiting on you); everything else is a count that links to the page that lists it.
  return (
    // minmax(0,1fr): an auto grid track grows to fit its widest child, which pushed the page sideways on phones.
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8">
      <header className="grid gap-1">
        <p className="text-sm font-medium text-muted-foreground">{formatManila(now, "EEEE, MMMM d")}</p>
        <h1 className="text-[1.75rem] leading-tight font-bold tracking-tight sm:text-[2rem]">
          {greeting(now)}, {firstName(me.display_name)}
        </h1>
        <p className="text-sm text-muted-foreground">
          {onMe.length === 0
            ? "Nothing is waiting on you. "
            : `${onMe.length} ${onMe.length === 1 ? "event is" : "events are"} waiting on you${lateOnMe ? `, ${lateOnMe} late` : ""}. `}
          {stuck.length > 0 ? `${stuck.length} late across the team.` : "Nothing is late across the team."}
        </p>
      </header>

      <section aria-labelledby="now-h" className="grid grid-cols-[minmax(0,1fr)] gap-3">
        <h2 id="now-h" className="sr-only">
          Right now
        </h2>
        <div className={cn("grid gap-3", showNeeds ? "grid-cols-2 sm:grid-cols-4" : "grid-cols-3")}>
          <CountTile label="Late" value={stuck.length} href="/board?view=all&stuck=1" tone="alert" icon={stuck.length ? AlarmClockIcon : CircleCheckIcon} hint="all on time" />
          {showNeeds && <CountTile label="Need assignment" value={needs.length} href="/needs-assignment" tone="warn" icon={UserPlusIcon} />}
          <CountTile label="In progress" value={s.inPipeline} href="/board?view=all" tone="info" icon={LayersIcon} />
          {/* The board, filtered to exactly these dates: the calendar opens on the month, which can miss some near its end. */}
          <CountTile label="Next 7 days" value={next7.length} href={`/board?view=all&from=${today}&to=${addDays(today, 6)}`} icon={CalendarRangeIcon} />
        </div>

        <EventList
          title="Waiting on you"
          headingLevel="h3"
          description="Most days late first"
          events={onMe.map((x) => x.event)}
          staff={staff}
          limit={5}
          empty="Nothing is waiting on you right now."
          meta={(e) => (
            <>
              <span className="font-medium text-primary">{tasksFor.get(e.id)?.join(" · ")}</span>
              {isStuck(e, today) && <OverdueFlag dueDate={e.due_date} />}
            </>
          )}
          href={{ label: "My work", to: "/me" }}
          moreHref="/me"
        />

        {/* The whole team's queue, folded: one tap away when someone is holding things up. */}
        <details className="group">
          <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring [&::-webkit-details-marker]:hidden">
            <ChevronRightIcon aria-hidden className="size-4 shrink-0 text-muted-foreground transition-transform duration-200 group-open:rotate-90" />
            <h3 className="text-sm font-semibold">Team queue</h3>
            <span className="text-sm text-muted-foreground">Who acts next on each event</span>
          </summary>
          <div className="mt-2">
            <WaitingBoard events={events} staff={staff} today={today} headingLevel="h4" />
          </div>
        </details>
      </section>

      <section aria-labelledby="results-h" className="grid grid-cols-[minmax(0,1fr)] gap-3">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 id="results-h" className="text-xl font-semibold tracking-tight">
              Results
            </h2>
            <p className="text-sm text-muted-foreground">{period.label}</p>
          </div>
          <PeriodSwitcher period={period} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <StatTile icon={SendIcon} label="Posts published" value={s.postsPublished} delta={{ value: s.postsPublished - p.postsPublished, against: againstLabel(period) }} />
          <StatTile
            icon={CameraIcon}
            label="Events covered"
            value={s.eventsCovered}
            delta={{ value: s.eventsCovered - p.eventsCovered, against: againstLabel(period) }}
            hint={s.liveStreams ? `${s.liveStreams} livestreamed` : undefined}
          />
        </div>

        <div className="grid grid-cols-[minmax(0,1fr)] gap-3 lg:grid-cols-2">
          <ChartCard
            title="Posts by source"
            headingLevel="h3"
            description="Published this period"
            table={{ head: ["Source", "Posts", "Share"], rows: donut.map((d) => [d.label, d.value, pct(d.value)]) }}
          >
            {total === 0 ? (
              <EmptyChart>Nothing published in this period yet.</EmptyChart>
            ) : (
              <div className="grid items-center gap-4 sm:grid-cols-[200px_1fr]">
                <LazySourceDonut data={donut} total={total} />
                <ul className="grid gap-2 text-sm" aria-label="Legend">
                  {donut.map((d) => (
                    <li key={d.key} className="flex items-center gap-2">
                      <span aria-hidden className="size-3 shrink-0 rounded-[3px]" style={{ backgroundColor: d.fill }} />
                      <span className="flex-1">{d.label}</span>
                      <span className="font-semibold tabular-nums">{d.value}</span>
                      <span className="w-10 text-right text-xs text-muted-foreground tabular-nums">{pct(d.value)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </ChartCard>

          <section aria-labelledby="work-h" className="grid grid-cols-[minmax(0,1fr)] content-start gap-3 rounded-xl border bg-card shadow-card p-4">
            <div>
              <h3 id="work-h" className="text-sm font-semibold">
                Work by person
              </h3>
              <p className="text-xs text-muted-foreground">From events posted this period</p>
            </div>
            <PersonTabs tabs={personTabs} initial={myTab?.value ?? "written"} />
          </section>
        </div>
        <Link
          href="/reports"
          className="inline-flex min-h-11 items-center gap-1 justify-self-start rounded-sm text-sm font-medium text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          Full report <ChevronRightIcon aria-hidden className="size-4" />
        </Link>
      </section>
    </div>
  );
}

/** Staff who haven't signed in and organisers checking on an event: what's coming up, and the way to the board. */
async function SignedOutHome({ today }: { today: string }) {
  const [events, staff] = await Promise.all([listEventsByDate(today, addDays(today, 6)), listStaff()]);
  return (
    <div className="mx-auto grid w-full max-w-2xl grid-cols-[minmax(0,1fr)] gap-4">
      <header className="grid gap-1">
        <p className="text-sm font-medium text-muted-foreground">Provincial Information Office · Camarines Norte</p>
        <h1 className="text-[1.75rem] leading-tight font-bold tracking-tight sm:text-[2rem]">Coverage this week</h1>
      </header>
      <EventList
        title="Next 7 days"
        description="Events the office is covering, and the stage each is at"
        events={upcoming(events, today).map((e) => redactForViewer(e, false))}
        staff={staffForViewer(staff, false)}
        empty="No events in the next 7 days."
        moreHref="/calendar"
        meta={(e) => <StatusBadge status={e.status} />}
      />
      <div className="flex flex-wrap gap-3">
        <Button asChild size="lg">
          <Link href="/board">See the pipeline board</Link>
        </Button>
        <Button asChild size="lg" variant="outline">
          <Link href="/request">Request coverage</Link>
        </Button>
      </div>
      <ViewOnlyNotice returnTo="/" />
    </div>
  );
}

/** "Good morning" by the hour in Manila, where the office is. */
function greeting(now: Date): string {
  const h = Number(formatManila(now, "H"));
  return h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
}

/** "Grace S." → "Grace". */
const firstName = (displayName: string) => displayName.trim().split(/\s+/)[0] ?? displayName;

function DashboardSkeleton() {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-8" aria-busy="true" aria-label="Loading the dashboard">
      {/* Same shapes and heights as the dashboard, so nothing jumps when it arrives. */}
      <div className="grid gap-2">
        <Skeleton className="h-4 w-40" />
        <Skeleton className="h-9 w-72" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <div className="grid gap-3">
        {/* Three tiles, as most staff see it; only the head gets a fourth. */}
        <div className="grid grid-cols-3 gap-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-[134px] rounded-xl" />
          ))}
        </div>
        <Skeleton className="h-96 rounded-xl" />
      </div>
    </div>
  );
}
