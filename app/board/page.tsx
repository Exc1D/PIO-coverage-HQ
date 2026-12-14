import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";
import { Board } from "@/components/board/board";
import { NewEventDialog } from "@/components/events/new-event-dialog";
import { ViewOnlyNotice } from "@/components/app/view-only-notice";
import { Skeleton } from "@/components/ui/skeleton";
import { getCurrentStaff } from "@/lib/auth/session";
import { PIPELINE } from "@/lib/constants";
import { listBoardEvents } from "@/lib/data/events";
import { listStaff } from "@/lib/data/staff";
import { redactForViewer, staffForViewer } from "@/lib/format";
import { manilaDate } from "@/lib/time";

export const metadata: Metadata = { title: "Pipeline board" };

export default function BoardPage() {
  return (
    <main data-wide className="w-full px-4 py-6 lg:px-6">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[1.75rem] leading-tight font-bold tracking-tight sm:text-[2rem]">Pipeline</h1>
          <Suspense fallback={null}>
            <SignInHint />
          </Suspense>
        </div>
        <Suspense fallback={null}>
          <NewEventButton />
        </Suspense>
      </div>
      <Suspense fallback={<BoardSkeleton />}>
        <div className="ios-reveal">
          <BoardLoader />
        </div>
      </Suspense>
    </main>
  );
}

// Signed-out viewers can't move cards: tell them how to. Staff need no instructions: each card has its Move button.
async function SignInHint() {
  const me = await getCurrentStaff();
  return me ? null : <ViewOnlyNotice returnTo="/board" />;
}

async function NewEventButton() {
  const me = await getCurrentStaff();
  if (!me?.roles.includes("head")) return null;
  return <NewEventDialog />;
}

async function BoardLoader() {
  await connection();
  const today = manilaDate(new Date());
  const [me, events, staff] = await Promise.all([getCurrentStaff(), listBoardEvents(today), listStaff()]);
  return <Board events={events.map((e) => redactForViewer(e, me !== null))} staff={staffForViewer(staff, me !== null)} me={me} today={today} />;
}

function BoardSkeleton() {
  return (
    <div className="grid gap-4" aria-busy="true" aria-label="Loading the board">
      <Skeleton className="h-11 w-full" />
      <div className="flex gap-3 overflow-hidden">
        {PIPELINE.slice(0, 5).map((s) => (
          <div key={s} className="grid w-72 shrink-0 gap-2 rounded-xl bg-foreground/[0.035] p-2">
            <Skeleton className="h-5 w-24" />
            <Skeleton className="h-28 w-full" />
            <Skeleton className="h-28 w-full" />
          </div>
        ))}
      </div>
    </div>
  );
}
