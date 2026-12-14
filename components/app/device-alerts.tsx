"use client";

import { BellRingIcon, ShareIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { pushState, turnOffPush, turnOnPush, type PushState } from "@/lib/push-client";

/**
 * The foot of the notifications list: alerts on this phone or computer, even
 * with the app closed. Shown only when the server has push keys.
 */
export function DeviceAlerts({ publicKey }: { publicKey: string }) {
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    void pushState().then((s) => live && setState(s));
    return () => {
      live = false;
    };
  }, []);

  if (state === null || state === "unsupported") return null;

  const turnOn = async () => {
    setBusy(true);
    try {
      const next = await turnOnPush(publicKey);
      setState(next);
      if (next === "on") toast.success("Alerts are on for this device");
    } catch {
      toast.error("Couldn’t turn on alerts here. Try again, or use Chrome, Edge, Firefox or Safari.");
    } finally {
      setBusy(false);
    }
  };

  const turnOff = async () => {
    setBusy(true);
    await turnOffPush();
    setState("off");
    setBusy(false);
  };

  return (
    <div className="flex items-start gap-3 border-t bg-muted/40 px-4 py-3">
      <span aria-hidden className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-background text-primary shadow-card">
        {state === "needs-install" ? <ShareIcon className="size-4" /> : <BellRingIcon className="size-4" />}
      </span>
      <div className="grid min-w-0 flex-1 gap-0.5 text-sm">
        {state === "on" && (
          <>
            <p className="font-medium">Alerts are on for this device</p>
            <p className="text-muted-foreground">You’ll get these even when the app is closed.</p>
          </>
        )}
        {state === "off" && (
          <>
            <p className="font-medium">Get these as alerts</p>
            <p className="text-muted-foreground">On this phone or computer, even when the app is closed.</p>
          </>
        )}
        {state === "blocked" && (
          <>
            <p className="font-medium">Alerts are blocked here</p>
            <p className="text-muted-foreground">Allow notifications for this site in your browser’s settings, then come back.</p>
          </>
        )}
        {state === "needs-install" && (
          <>
            <p className="font-medium">Alerts on iPhone</p>
            <p className="text-muted-foreground">Tap Share, then “Add to Home Screen”. Open PIO from there and turn alerts on.</p>
          </>
        )}
      </div>
      {state === "off" && (
        <Button size="sm" className="shrink-0" disabled={busy} onClick={turnOn}>
          {busy ? "Turning on…" : "Turn on"}
        </Button>
      )}
      {state === "on" && (
        <Button size="sm" variant="ghost" className="-mr-2 shrink-0 text-primary" disabled={busy} onClick={turnOff}>
          Turn off
        </Button>
      )}
    </div>
  );
}
