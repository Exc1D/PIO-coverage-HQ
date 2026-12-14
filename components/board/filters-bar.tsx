"use client";

import { FilterIcon, SearchIcon, XIcon } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MUNICIPALITIES, MUNICIPALITY_LABELS, PIPELINE, SOURCES, SOURCE_LABELS, STATUS_LABELS } from "@/lib/constants";
import type { Staff } from "@/lib/types";
import { cn } from "@/lib/utils";
import { clearFilters, hasFilters, readFilters, RECENT_POSTED_DAYS, setParam } from "./board-filters";

const field =
  "h-11 w-full rounded-md border border-input bg-background px-2 text-sm shadow-xs outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50";

/** How many filters are on, for the badge on the Filters button. The search has its own box, so it isn't one. */
function filterCount(f: ReturnType<typeof readFilters>): number {
  return [f.source, f.municipality, f.person, f.from || f.to, f.cancelled, f.stuck, f.status].filter(Boolean).length;
}

/**
 * One toolbar row: the view switch (`leading`), the search, and a Filters button that opens the
 * rarely needed filters underneath. The cards start right below it.
 */
export function FiltersBar({ staff, viewOnly, leading }: { staff: Staff[]; viewOnly: boolean; leading?: React.ReactNode }) {
  const params = new URLSearchParams(useSearchParams());
  if (viewOnly) params.delete("person"); // The board ignores it too, so it can't count as a filter here.
  const f = readFilters(params);
  const active = hasFilters(f);
  const count = filterCount(f);
  // Opens by itself when the page loads filtered; after that only the person opens or
  // closes it, so clearing the last filter doesn't fold the panel away mid-edit. Arriving from a
  // dashboard tile (Late, or Next 7 days) or a link to one stage stays folded: on a phone the panel would push the cards off screen.
  const [open, setOpen] = useState(hasFilters({ ...f, stuck: false, status: null, from: null, to: null }));
  const urlSearch = params.get("q");
  // Signed-out viewers only get filters once a shared link or a search needs them, so the cards come first on a phone.
  // Stays once shown, so emptying the box mid-edit doesn't make the page jump.
  const wantFilters = active || !!urlSearch;
  const [show, setShow] = useState(!viewOnly || wantFilters);
  if (wantFilters && !show) setShow(true); // A later navigation or search set some.
  // Not tied to the URL while typing: the URL updates a moment later, which would drop typed letters.
  // Instead it catches up when something else changes the search, like the nav link to this page.
  // The location, not urlSearch, because it is already current while someone types.
  const search = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("q") ?? "";
    if (search.current && search.current.value !== q) search.current.value = q;
  }, [urlSearch]);

  return (
    <div className="grid gap-2">
      <div className="flex flex-wrap items-center gap-2">
        {/* Phones: the view switch gets its own row, and the search and Filters share the next. */}
        {leading && <div className="basis-full sm:basis-auto">{leading}</div>}
        {/* Search and Filters stay together, with a real minimum width: short of room they wrap to their own row rather than squeeze the box. */}
        <div className="flex min-w-[min(20rem,100%)] flex-1 items-center gap-2">
          <div className="relative min-w-0 flex-1">
            <SearchIcon className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
            <Input
              ref={search}
              type="search"
              aria-label="Search events by name"
              placeholder="Search events"
              className="h-11 bg-background pl-9"
              defaultValue={urlSearch ?? ""}
              onChange={(e) => setParam("q", e.target.value || null)}
            />
          </div>
          {show && (
            <Button
              type="button"
              variant="outline"
              aria-expanded={open}
              aria-controls="board-filters"
              onClick={() => setOpen(!open)}
              className={cn("h-11 shrink-0", open && "bg-accent")}
            >
              <FilterIcon aria-hidden />
              <span>Filters</span>
              {count > 0 && (
                <span className="rounded-full bg-primary px-1.5 text-xs leading-5 text-primary-foreground tabular-nums">
                  <span className="sr-only">, </span>
                  {count}
                  <span className="sr-only"> on</span>
                </span>
              )}
            </Button>
          )}
        </div>
      </div>
      {show && open && (
        <div id="board-filters" className="grid gap-3 rounded-xl border bg-card shadow-card p-3 sm:grid-cols-2 lg:grid-cols-7">
          <div className="grid gap-1.5">
            <Label htmlFor="f-status">Stage</Label>
            <select id="f-status" className={field} value={f.status ?? ""} onChange={(e) => setParam("status", e.target.value || null)}>
              <option value="">All stages</option>
              {PIPELINE.map((s) => (
                <option key={s} value={s}>
                  {STATUS_LABELS[s]}
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="f-source">Source</Label>
            <select id="f-source" className={field} value={f.source ?? ""} onChange={(e) => setParam("source", e.target.value || null)}>
              <option value="">All sources</option>
              {SOURCES.map((s) => (
                <option key={s} value={s}>
                  {SOURCE_LABELS[s]}
                </option>
              ))}
            </select>
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="f-muni">Municipality</Label>
            <select id="f-muni" className={field} value={f.municipality ?? ""} onChange={(e) => setParam("municipality", e.target.value || null)}>
              <option value="">All municipalities</option>
              {MUNICIPALITIES.map((m) => (
                <option key={m} value={m}>
                  {MUNICIPALITY_LABELS[m]}
                </option>
              ))}
            </select>
          </div>
          {!viewOnly && (
            <div className="grid gap-1.5">
              <Label htmlFor="f-person">Person</Label>
              <select id="f-person" className={field} value={f.person ?? ""} onChange={(e) => setParam("person", e.target.value || null)}>
                <option value="">Everyone</option>
                {staff.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.display_name}
                    {s.active ? "" : " (inactive)"}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div className="grid gap-1.5">
            <Label htmlFor="f-from">Event date from</Label>
            <input id="f-from" type="date" className={field} value={f.from ?? ""} max={f.to ?? undefined} onChange={(e) => setParam("from", e.target.value || null)} />
          </div>
          <div className="grid gap-1.5">
            <Label htmlFor="f-to">to</Label>
            <input id="f-to" type="date" className={field} value={f.to ?? ""} min={f.from ?? undefined} onChange={(e) => setParam("to", e.target.value || null)} />
          </div>
          <div className="flex flex-wrap items-end justify-between gap-x-3 lg:flex-col lg:items-stretch">
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input type="checkbox" className="size-4 accent-primary" checked={f.stuck} onChange={(e) => setParam("stuck", e.target.checked ? "1" : null)} />
              Late only
            </label>
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input type="checkbox" className="size-4 accent-primary" checked={f.cancelled} onChange={(e) => setParam("cancelled", e.target.checked ? "1" : null)} />
              Show cancelled
            </label>
            {active && (
              <Button variant="ghost" size="sm" onClick={clearFilters}>
                <XIcon aria-hidden /> Clear
              </Button>
            )}
          </div>
          <p className="text-xs text-muted-foreground sm:col-span-2 lg:col-span-7">
            Posted shows the last {RECENT_POSTED_DAYS} days unless you pick dates.
          </p>
        </div>
      )}
    </div>
  );
}
