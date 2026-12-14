import { formatManila, manilaStartOfDay } from "@/lib/time";
import { cn } from "@/lib/utils";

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
