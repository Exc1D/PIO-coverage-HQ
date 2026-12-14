import { FlagIcon, RadioIcon } from "lucide-react";
import {
  COVERAGE_LABELS,
  COVERAGE_SHORT,
  hasLive,
  SOURCE_COLORS,
  SOURCE_LABELS,
  STATUS_LABELS,
  type Coverage,
  type Source,
  type Status,
} from "@/lib/constants";
import { cn } from "@/lib/utils";

export const SOURCE_SHORT: Record<Source, string> = {
  provincial_government: "Provincial Gov't",
  other_lgu: "Other local gov't",
  community: "Community",
  private: "Private",
};

/**
 * Source: a colour dot plus a text label, so colour is never the only signal. No outline or fill:
 * it sits on almost every row, and the dot alone carries the colour.
 */
export function SourceChip({ source, short = false, className }: { source: Source | null; short?: boolean; className?: string }) {
  if (!source) {
    return (
      <span className={cn("inline-flex items-center gap-1.5 text-xs text-muted-foreground", className)}>
        <span aria-hidden className="size-2 shrink-0 rounded-full border border-dashed border-muted-foreground" />
        No source
      </span>
    );
  }
  return (
    <span className={cn("inline-flex items-center gap-1.5 text-xs font-medium text-foreground/80", className)} title={SOURCE_LABELS[source]}>
      <span aria-hidden className="size-2 shrink-0 rounded-full" style={{ backgroundColor: SOURCE_COLORS[source] }} />
      {short ? SOURCE_SHORT[source] : SOURCE_LABELS[source]}
    </span>
  );
}

// A tint, no outline. The -100 fills stay visible on white cards without a border.
const STATUS_TONE: Record<Status, string> = {
  requested: "bg-slate-100 text-slate-800",
  scheduled: "bg-sky-100 text-sky-900",
  covered: "bg-indigo-100 text-indigo-900",
  in_production: "bg-amber-100 text-amber-900",
  for_proofreading: "bg-yellow-100 text-yellow-900",
  approved: "bg-teal-100 text-teal-900",
  scheduled_for_posting: "bg-cyan-100 text-cyan-900",
  posted: "bg-green-100 text-green-900",
  cancelled: "bg-zinc-100 text-zinc-700 line-through decoration-1",
};

/** Solid accent per status, for column headers and stripes. Always paired with the status label. */
export const STATUS_ACCENT: Record<Status, string> = {
  requested: "#64748b",
  scheduled: "#0284c7",
  covered: "#4f46e5",
  in_production: "#d97706",
  for_proofreading: "#ca8a04",
  approved: "#0d9488",
  scheduled_for_posting: "#0891b2",
  posted: "#16a34a",
  cancelled: "#71717a",
};

export function StatusBadge({ status, className }: { status: Status; className?: string }) {
  return (
    <span className={cn("inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium", STATUS_TONE[status], className)}>
      {STATUS_LABELS[status]}
    </span>
  );
}

/** Marks events with a live stream; regular coverage is the default and shows nothing. */
export function LiveChip({ coverage, className }: { coverage: Coverage; className?: string }) {
  if (!hasLive(coverage)) return null;
  return (
    <span
      className={cn("inline-flex items-center gap-1 rounded-md bg-rose-50 px-1.5 py-0.5 text-xs font-semibold text-rose-800", className)}
      title={COVERAGE_LABELS[coverage]}
    >
      <RadioIcon aria-hidden className="size-3.5" />
      {COVERAGE_SHORT[coverage]}
    </span>
  );
}

export function OverdueFlag({ dueDate, className }: { dueDate: string; className?: string }) {
  return (
    <span
      className={cn("inline-flex items-center gap-1 rounded-md bg-red-50 px-1.5 py-0.5 text-xs font-semibold text-red-700", className)}
      title={`Past its posting target (${dueDate})`}
    >
      <FlagIcon aria-hidden className="size-3.5" />
      Late
    </span>
  );
}

/** "Ana R." → "AR"; "Grace Santos" → "GS". */
export function initials(displayName: string): string {
  const parts = displayName.replace(/\./g, "").trim().split(/\s+/);
  return parts
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}
