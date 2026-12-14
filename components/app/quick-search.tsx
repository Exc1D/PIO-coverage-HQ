"use client";

import { ArrowRightIcon, CornerDownLeftIcon, FileTextIcon, LogInIcon, SearchIcon, type LucideIcon } from "lucide-react";
import { Dialog as DialogPrimitive } from "radix-ui";
import { useRouter } from "next/navigation";
import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { searchEvents, type JumpEvent } from "@/app/actions/search";
import { LiveChip, StatusBadge } from "@/components/app/labels";
import { LINKS, type NavAudience } from "@/components/app/main-nav";
import { SOURCE_COLORS, SOURCE_LABELS } from "@/lib/constants";
import { formatEventDate } from "@/lib/format";
import { cn } from "@/lib/utils";

type Item =
  | { kind: "page"; key: string; href: string; label: string; icon: LucideIcon; hint?: string }
  | { kind: "event"; key: string; href: string; event: JumpEvent };

const EXTRA_PAGES: Record<NavAudience, Item[]> = {
  viewer: [
    { kind: "page", key: "p-login", href: "/login", label: "Sign in", icon: LogInIcon, hint: "To make changes" },
    { kind: "page", key: "p-request", href: "/request", label: "Request coverage", icon: FileTextIcon, hint: "Public form" },
  ],
  staff: [{ kind: "page", key: "p-request", href: "/request", label: "Coverage request form", icon: FileTextIcon, hint: "Public form" }],
  head: [{ kind: "page", key: "p-request", href: "/request", label: "Coverage request form", icon: FileTextIcon, hint: "Public form" }],
};

const isMac = () => /Mac|iPhone|iPad/.test(navigator.platform);
const noSubscribe = () => () => {};

/**
 * Quick search: one box, from any page, to open any event by name or jump to a section.
 * Ctrl+K (⌘K on a Mac) or "/" opens it; arrows and Enter pick, Escape closes.
 */
export function QuickSearch({ audience }: { audience: NavAudience }) {
  const [open, setOpen] = useState(false);
  // The server can't know the keyboard, so it renders "Ctrl K" and a Mac swaps in "⌘K".
  const mac = useSyncExternalStore(noSubscribe, isMac, () => false);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      const t = e.target as HTMLElement | null;
      const typing = t?.closest("input, textarea, select, [contenteditable=true]");
      if ((e.key === "k" || e.key === "K") && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen((o) => !o);
      } else if (e.key === "/" && !typing && !e.metaKey && !e.ctrlKey && !e.altKey) {
        e.preventDefault();
        setOpen(true);
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <DialogPrimitive.Root open={open} onOpenChange={setOpen}>
      <DialogPrimitive.Trigger asChild>
        <button
          type="button"
          className="group flex h-9 items-center gap-2 rounded-full border border-black/10 bg-foreground/[0.03] pr-1.5 pl-3 text-sm text-muted-foreground shadow-[inset_0_1px_1px_rgb(0_0_0/0.03)] transition-colors duration-150 hover:border-black/20 hover:bg-foreground/[0.05] hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring max-md:size-11 max-md:justify-center max-md:border-0 max-md:bg-transparent max-md:p-0 max-md:shadow-none"
          aria-label="Search events and pages"
          aria-keyshortcuts="Control+K Meta+K /"
        >
          <SearchIcon aria-hidden className="size-4 max-md:size-5" />
          <span className="max-md:hidden">Search…</span>
          <kbd className="ml-4 rounded-md border border-black/10 bg-background px-1.5 py-0.5 font-sans text-[11px] font-medium text-muted-foreground shadow-xs max-md:hidden">
            {mac ? "⌘K" : "Ctrl K"}
          </kbd>
        </button>
      </DialogPrimitive.Trigger>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="ios-overlay fixed inset-0 z-50 bg-black/30 backdrop-blur-[2px]" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className="ios-peek fixed inset-x-3 top-[calc(env(safe-area-inset-top)+0.75rem)] z-50 flex max-h-[min(34rem,80dvh)] flex-col overflow-hidden rounded-2xl border border-black/10 bg-popover shadow-2xl outline-none sm:inset-x-auto sm:top-[12vh] sm:left-1/2 sm:w-full sm:max-w-xl sm:-translate-x-1/2"
        >
          <DialogPrimitive.Title className="sr-only">Search</DialogPrimitive.Title>
          {open && <Palette audience={audience} onDone={() => setOpen(false)} />}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

function Palette({ audience, onDone }: { audience: NavAudience; onDone: () => void }) {
  const router = useRouter();
  const listId = useId();
  const [q, setQ] = useState("");
  // Results with the query they answer: until the latest query's arrive, it's still searching.
  const [result, setResult] = useState<{ q: string; rows: JumpEvent[] } | null>(null);
  const loading = result?.q !== q;
  const events = result?.rows;
  const [active, setActive] = useState(0);
  const seq = useRef(0);
  const listRef = useRef<HTMLUListElement>(null);

  // Debounced, and only the latest answer counts: a slow reply for "fis" can't overwrite "fisherfolk".
  useEffect(() => {
    const n = ++seq.current;
    const t = setTimeout(
      async () => {
        const rows = await searchEvents(q);
        if (n !== seq.current) return;
        setResult({ q, rows });
        setActive(0);
      },
      q ? 140 : 0,
    );
    return () => clearTimeout(t);
  }, [q]);

  const needle = q.trim().toLowerCase();
  const pages: Item[] = [
    ...LINKS[audience].map((l): Item => ({ kind: "page", key: `p-${l.href}`, href: l.href, label: l.label, icon: l.icon })),
    ...EXTRA_PAGES[audience],
  ].filter((p) => p.kind === "page" && (!needle || p.label.toLowerCase().includes(needle)));
  const eventItems: Item[] = (events ?? []).map((e) => ({ kind: "event", key: e.id, href: `/events/${e.id}`, event: e }));
  // Typing usually means an event; with an empty box, sections come first.
  const items = needle ? [...eventItems, ...pages] : [...pages, ...eventItems];
  const current = Math.min(active, Math.max(items.length - 1, 0));

  useEffect(() => {
    listRef.current?.querySelector(`[data-index="${current}"]`)?.scrollIntoView({ block: "nearest" });
  }, [current]);

  function go(item: Item | undefined) {
    if (!item) return;
    onDone();
    router.push(item.href);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((current + 1) % Math.max(items.length, 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((current - 1 + items.length) % Math.max(items.length, 1));
    } else if (e.key === "Enter") {
      e.preventDefault();
      go(items[current]);
    }
  }

  const optionId = (i: number) => `${listId}-opt-${i}`;
  const group = (label: string, list: Item[], offset: number) =>
    list.length > 0 && (
      <li role="presentation">
        <p className="px-3 pt-3 pb-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase" aria-hidden>
          {label}
        </p>
        <ul role="group" aria-label={label} className="grid gap-0.5">
          {list.map((item, j) => {
            const i = offset + j;
            const selected = i === current;
            return (
              <li
                key={item.key}
                id={optionId(i)}
                role="option"
                aria-selected={selected}
                data-index={i}
                onMouseMove={() => active !== i && setActive(i)}
                onClick={() => go(item)}
                className={cn(
                  "flex min-h-11 cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-sm",
                  selected ? "bg-primary text-primary-foreground" : "text-foreground",
                )}
              >
                {item.kind === "page" ? <PageRow item={item} selected={selected} /> : <EventRow event={item.event} selected={selected} />}
              </li>
            );
          })}
        </ul>
      </li>
    );

  const eventLabel = needle ? "Events" : "Coming up";
  const [first, second] = needle ? [eventItems, pages] : [pages, eventItems];
  const [firstLabel, secondLabel] = needle ? [eventLabel, "Go to"] : ["Go to", eventLabel];

  return (
    <div className="flex min-h-0 flex-col" onKeyDown={onKeyDown}>
      <div className="flex items-center gap-3 border-b px-4">
        <SearchIcon aria-hidden className="size-5 shrink-0 text-muted-foreground" />
        <input
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search events by name, or jump to a page"
          role="combobox"
          aria-expanded
          aria-controls={listId}
          aria-activedescendant={items.length ? optionId(current) : undefined}
          aria-label="Search events and pages"
          autoComplete="off"
          spellCheck={false}
          className="h-14 min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-muted-foreground"
        />
        {loading && <span aria-hidden className="size-4 shrink-0 animate-spin rounded-full border-2 border-muted-foreground/30 border-t-muted-foreground" />}
      </div>
      <ul ref={listRef} id={listId} role="listbox" aria-label="Results" className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
        {group(firstLabel, first, 0)}
        {group(secondLabel, second, first.length)}
        {items.length === 0 && !loading && (
          <li role="presentation" className="px-3 py-10 text-center text-sm text-muted-foreground">
            No events or pages match “{q.trim()}”.
          </li>
        )}
      </ul>
      <p role="status" className="sr-only">
        {loading ? "" : `${items.length} result${items.length === 1 ? "" : "s"}`}
      </p>
      <div className="flex items-center gap-4 border-t bg-muted/50 px-4 py-2 text-xs text-muted-foreground max-sm:hidden">
        <span className="flex items-center gap-1.5">
          <Kbd>↑</Kbd>
          <Kbd>↓</Kbd> to move
        </span>
        <span className="flex items-center gap-1.5">
          <Kbd>
            <CornerDownLeftIcon className="size-3" aria-label="Enter" />
          </Kbd>{" "}
          to open
        </span>
        <span className="flex items-center gap-1.5">
          <Kbd>Esc</Kbd> to close
        </span>
      </div>
    </div>
  );
}

function Kbd({ children }: { children: React.ReactNode }) {
  return <kbd className="inline-flex min-w-5 items-center justify-center rounded border bg-background px-1 py-px font-sans text-[11px] font-medium shadow-xs">{children}</kbd>;
}

function PageRow({ item, selected }: { item: Extract<Item, { kind: "page" }>; selected: boolean }) {
  const Icon = item.icon;
  return (
    <>
      <span className={cn("flex size-7 shrink-0 items-center justify-center rounded-lg", selected ? "bg-white/20" : "bg-foreground/[0.06]")}>
        <Icon aria-hidden className="size-4" />
      </span>
      <span className="flex-1 font-medium">{item.label}</span>
      {item.hint && <span className={cn("text-xs", selected ? "text-primary-foreground/80" : "text-muted-foreground")}>{item.hint}</span>}
      <ArrowRightIcon aria-hidden className={cn("size-4 shrink-0", selected ? "opacity-100" : "opacity-0")} />
    </>
  );
}

function EventRow({ event, selected }: { event: JumpEvent; selected: boolean }) {
  return (
    <>
      <span
        aria-hidden
        className="h-8 w-1 shrink-0 rounded-full"
        style={{ backgroundColor: event.source ? SOURCE_COLORS[event.source] : "var(--muted-foreground)" }}
      />
      <span className="grid min-w-0 flex-1">
        <span className="truncate font-medium">{event.title}</span>
        <span className={cn("truncate text-xs", selected ? "text-primary-foreground/80" : "text-muted-foreground")}>
          {formatEventDate({ event_date: event.event_date, start_time: null })}
          {event.source && <> · {SOURCE_LABELS[event.source]}</>}
        </span>
      </span>
      <LiveChip coverage={event.coverage} className="max-sm:hidden" />
      <StatusBadge status={event.status} className="shrink-0" />
    </>
  );
}
