"use client";

import {
  BadgeCheckIcon,
  BanIcon,
  BellIcon,
  CalendarCheckIcon,
  CalendarClockIcon,
  InboxIcon,
  MessageSquareWarningIcon,
  PartyPopperIcon,
  SpellCheckIcon,
  UserMinusIcon,
  UserPlusIcon,
  type LucideIcon,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { toast } from "sonner";
import { DeviceAlerts } from "@/components/app/device-alerts";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { pushState } from "@/lib/push-client";
import { timeAgo, type Notice, type NoticeFeed, type NoticeKind } from "@/lib/notifications";
import { cn } from "@/lib/utils";

/** How often an open, visible tab checks for new notifications. */
const CHECK_MS = 60_000;
/** At most this many toasts for one check; the rest wait in the list. */
const TOASTS_PER_CHECK = 2;

const KIND: Record<NoticeKind, { icon: LucideIcon; tone: string }> = {
  request: { icon: InboxIcon, tone: "bg-sky-100 text-sky-800" },
  assigned: { icon: UserPlusIcon, tone: "bg-indigo-100 text-indigo-800" },
  unassigned: { icon: UserMinusIcon, tone: "bg-zinc-100 text-zinc-700" },
  confirmed: { icon: CalendarCheckIcon, tone: "bg-green-100 text-green-800" },
  changed: { icon: CalendarClockIcon, tone: "bg-amber-100 text-amber-800" },
  proofread: { icon: SpellCheckIcon, tone: "bg-violet-100 text-violet-800" },
  changes_requested: { icon: MessageSquareWarningIcon, tone: "bg-amber-100 text-amber-800" },
  approved: { icon: BadgeCheckIcon, tone: "bg-teal-100 text-teal-800" },
  posted: { icon: PartyPopperIcon, tone: "bg-green-100 text-green-800" },
  cancelled: { icon: BanIcon, tone: "bg-red-100 text-red-800" },
};

/**
 * The header bell: what other people did that concerns you (assigned you, sent
 * you a caption, changed an event you're on). Checks every minute while the tab
 * is visible, and shows a toast for anything new. Opening it marks all read.
 * `pushKey`: the server's web push key, or null when phone alerts aren't set up.
 */
export function NotificationBell({ pushKey }: { pushKey: string | null }) {
  const router = useRouter();
  const [feed, setFeed] = useState<NoticeFeed | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(false);
  const [now, setNow] = useState(() => new Date());
  // Ids from the last check; null until the first, so loading the page doesn't toast old news.
  const known = useRef<Set<number> | null>(null);
  const headingId = useId();

  const check = useCallback(async () => {
    let next: NoticeFeed;
    try {
      const res = await fetch("/api/notifications", { cache: "no-store" });
      if (!res.ok) throw new Error(String(res.status));
      next = await res.json();
    } catch {
      setFailed(true);
      return;
    }
    const before = known.current;
    known.current = new Set(next.items.map((n) => n.id));
    if (before) {
      for (const n of next.items.filter((n) => n.unread && !before.has(n.id)).slice(0, TOASTS_PER_CHECK)) {
        toast(n.text, {
          description: n.eventTitle,
          action: { label: "Open", onClick: () => router.push(`/events/${n.eventId}`) },
        });
      }
    }
    setFailed(false);
    setNow(new Date());
    setFeed(next);
  }, [router]);

  useEffect(() => {
    const tick = () => {
      if (document.visibilityState === "visible") void check();
    };
    tick();
    const timer = setInterval(tick, CHECK_MS);
    document.addEventListener("visibilitychange", tick);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [check]);

  useEffect(() => {
    if (!pushKey || !("serviceWorker" in navigator)) return;
    // A device with alerts on is re-tied to whoever is signed in now (shared phones).
    void pushState();
    // A tapped alert asks an already-open window to show its event.
    const onMessage = (e: MessageEvent<{ type?: string; url?: string }>) => {
      if (e.data?.type !== "open" || !e.data.url) return;
      const url = new URL(e.data.url);
      if (url.origin === location.origin) router.push(url.pathname + url.search);
    };
    navigator.serviceWorker.addEventListener("message", onMessage);
    return () => navigator.serviceWorker.removeEventListener("message", onMessage);
  }, [pushKey, router]);

  const onOpenChange = (next: boolean) => {
    setOpen(next);
    if (next) {
      setNow(new Date());
      // Keep the "new" marks while the list is open so you can see what's new; the badge clears now.
      if (feed?.unread) {
        setFeed({ ...feed, unread: 0 });
        void fetch("/api/notifications", { method: "POST" });
      }
    } else if (feed) {
      setFeed({ ...feed, items: feed.items.map((n) => (n.unread ? { ...n, unread: false } : n)) });
    }
  };

  const unread = feed?.unread ?? 0;

  return (
    <Popover open={open} onOpenChange={onOpenChange}>
      <PopoverTrigger
        aria-label={unread ? `Notifications, ${unread} new` : "Notifications"}
        className="relative flex size-11 items-center justify-center rounded-full text-muted-foreground transition-colors duration-200 hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:opacity-60 data-[state=open]:bg-accent data-[state=open]:text-foreground"
      >
        <BellIcon aria-hidden className="size-5" />
        {unread > 0 && (
          <span
            aria-hidden
            className="absolute top-1.5 right-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] leading-none font-semibold text-white ring-2 ring-background"
          >
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={8} collisionPadding={8} aria-labelledby={headingId} className="w-[min(24rem,calc(100vw-1rem))] overflow-hidden p-0 shadow-raised">
        <div className="flex items-center justify-between border-b px-4 py-2.5">
          <h2 id={headingId} className="text-sm font-semibold">
            Notifications
          </h2>
          <Link
            href="/me"
            onClick={() => setOpen(false)}
            className="-mr-2 inline-flex min-h-9 items-center rounded-md px-2 text-sm font-medium text-primary hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            My work
          </Link>
        </div>
        <NoticeList feed={feed} failed={failed} now={now} onPick={() => setOpen(false)} onRetry={() => void check()} />
        {pushKey && <DeviceAlerts publicKey={pushKey} />}
      </PopoverContent>
    </Popover>
  );
}

function NoticeList({
  feed,
  failed,
  now,
  onPick,
  onRetry,
}: {
  feed: NoticeFeed | null;
  failed: boolean;
  now: Date;
  onPick: () => void;
  onRetry: () => void;
}) {
  if (!feed && failed) {
    return (
      <div className="grid justify-items-center gap-2 px-4 py-8 text-center text-sm text-muted-foreground">
        Couldn’t load notifications.
        <button type="button" onClick={onRetry} className="min-h-9 rounded-md px-3 font-medium text-primary hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          Try again
        </button>
      </div>
    );
  }
  if (!feed) {
    return (
      <div aria-busy="true" aria-label="Loading notifications" className="grid gap-3 p-4">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex gap-3">
            <span className="size-8 shrink-0 animate-pulse rounded-full bg-muted" />
            <span className="grid flex-1 gap-1.5">
              <span className="h-3.5 w-3/4 animate-pulse rounded bg-muted" />
              <span className="h-3 w-1/2 animate-pulse rounded bg-muted" />
            </span>
          </div>
        ))}
      </div>
    );
  }
  if (feed.items.length === 0) {
    return (
      <div className="grid justify-items-center gap-2 px-6 py-8 text-center">
        <span aria-hidden className="flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
          <BellIcon className="size-5" />
        </span>
        <p className="text-sm font-medium">Nothing new</p>
        <p className="text-sm text-muted-foreground">You’ll hear here when someone assigns you, sends you a caption to check, or changes an event you’re on.</p>
      </div>
    );
  }
  return (
    <ul className="max-h-[min(28rem,70dvh)] divide-y overflow-y-auto overscroll-contain">
      {feed.items.map((n) => (
        <NoticeRow key={n.id} notice={n} now={now} onPick={onPick} />
      ))}
    </ul>
  );
}

function NoticeRow({ notice: n, now, onPick }: { notice: Notice; now: Date; onPick: () => void }) {
  const { icon: Icon, tone } = KIND[n.kind];
  return (
    <li>
      <Link
        href={`/events/${n.eventId}`}
        onClick={onPick}
        className="flex gap-3 px-4 py-3 transition-colors duration-150 hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
      >
        <span aria-hidden className={cn("flex size-8 shrink-0 items-center justify-center rounded-full", tone)}>
          <Icon className="size-4" />
        </span>
        <span className="grid min-w-0 flex-1 gap-0.5">
          <span className={cn("text-sm", n.unread ? "font-semibold" : "font-medium")}>
            {n.unread && <span className="sr-only">New: </span>}
            {n.text}
          </span>
          <span className="truncate text-sm text-muted-foreground">{n.eventTitle}</span>
          {n.detail && <span className="line-clamp-2 border-l-2 pl-2 text-sm text-muted-foreground italic">“{n.detail}”</span>}
          <time dateTime={n.at} className="text-xs text-muted-foreground">
            {timeAgo(n.at, now)}
          </time>
        </span>
        {n.unread && <span aria-hidden className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" />}
      </Link>
    </li>
  );
}
