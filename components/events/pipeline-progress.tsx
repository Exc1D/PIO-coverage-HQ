import { CheckIcon } from "lucide-react";
import { pipelineFor, STATUS_LABELS, type Coverage, type Status } from "@/lib/constants";
import { cn } from "@/lib/utils";

/**
 * Where the event is in its pipeline: every step, done ones ticked, the current one marked.
 * Narrow spaces (phones, the drawer) get a bar with "Step 3 of 8"; wider ones get the named steps.
 * A cancelled event shows where it stopped.
 */
export function PipelineProgress({ status, coverage, cancelledFrom }: { status: Status; coverage: Coverage; cancelledFrom: Status | null }) {
  const steps = pipelineFor(coverage);
  const cancelled = status === "cancelled";
  const at = steps.indexOf(cancelled ? (cancelledFrom ?? steps[0]) : status);
  const done = status === "posted";

  return (
    <div className="grid gap-2">
      <p className="flex items-baseline justify-between gap-2 text-xs text-muted-foreground @2xl:sr-only">
        <span>
          Step {at + 1} of {steps.length}: <span className="font-medium text-foreground">{STATUS_LABELS[steps[at]]}</span>
          {cancelled && " · cancelled here"}
        </span>
        {!done && !cancelled && at + 1 < steps.length && <span>Next: {STATUS_LABELS[steps[at + 1]]}</span>}
      </p>
      <ol aria-label="Pipeline" className="flex gap-1 @2xl:gap-0">
        {steps.map((s, i) => {
          const state = i < at || done ? "done" : i === at ? "current" : "todo";
          return (
            <li
              key={s}
              aria-current={state === "current" ? "step" : undefined}
              className="group relative flex flex-1 flex-col items-center gap-1.5"
            >
              {/* The connector to the previous step. */}
              {i > 0 && (
                <span
                  aria-hidden
                  className={cn(
                    "absolute top-[11px] right-1/2 hidden h-0.5 w-full @2xl:block",
                    i <= at || done ? "bg-primary" : "bg-border",
                    cancelled && i <= at && "bg-zinc-400",
                  )}
                />
              )}
              <span
                aria-hidden
                className={cn(
                  "relative z-[1] hidden size-6 items-center justify-center rounded-full border-2 text-[11px] font-semibold @2xl:flex",
                  state === "done" && "border-primary bg-primary text-primary-foreground",
                  state === "current" && "border-primary bg-background text-primary ring-4 ring-primary/15",
                  state === "todo" && "border-border bg-background text-muted-foreground",
                  cancelled && state !== "todo" && "border-zinc-400 bg-zinc-400 text-white ring-0",
                )}
              >
                {state === "done" ? <CheckIcon className="size-3.5" strokeWidth={3} /> : i + 1}
              </span>
              {/* Narrow (phones, the drawer): a segmented bar. */}
              <span
                aria-hidden
                className={cn(
                  "h-1.5 w-full rounded-full @2xl:hidden",
                  state === "todo" ? "bg-border" : cancelled ? "bg-zinc-400" : "bg-primary",
                  state === "current" && !cancelled && "bg-primary/50",
                )}
              />
              <span
                className={cn(
                  "text-center @max-2xl:sr-only text-[11px] leading-tight",
                  state === "current" ? "font-semibold text-foreground" : "text-muted-foreground",
                )}
              >
                {STATUS_LABELS[s]}
                <span className="sr-only">{state === "done" ? ", done" : state === "current" ? ", current step" : ""}</span>
              </span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
