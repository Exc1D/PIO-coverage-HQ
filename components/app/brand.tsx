import { MegaphoneIcon } from "lucide-react";
import { cn } from "@/lib/utils";

/** The app's mark: a megaphone on the primary blue, for an information office. Decorative; the name beside it is the label. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-8 shrink-0 items-center justify-center rounded-[10px] bg-gradient-to-br from-[oklch(0.62_0.19_255)] to-[oklch(0.48_0.21_262)] text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.25),0_1px_2px_rgb(0_0_0/0.15)]",
        className,
      )}
    >
      <MegaphoneIcon className="size-[55%] -rotate-12" strokeWidth={2.25} />
    </span>
  );
}

/** Mark plus name. `sub` adds the province under the name where there's room. */
export function Brand({ sub = false, className }: { sub?: boolean; className?: string }) {
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <BrandMark />
      <span className="grid leading-none">
        <span className="text-[15px] font-semibold tracking-tight">PIO Production</span>
        {sub && <span className="mt-1 text-[11px] font-medium text-muted-foreground max-lg:hidden">Camarines Norte</span>}
      </span>
    </span>
  );
}
