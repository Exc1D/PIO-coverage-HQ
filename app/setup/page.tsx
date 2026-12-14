import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { SetupForm } from "@/components/app/auth-forms";
import { BrandMark } from "@/components/app/brand";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { staffCount } from "@/lib/data/staff";

export const metadata: Metadata = { title: "First-time setup" };

export default function SetupPage() {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-4 py-10 sm:justify-start sm:pt-[12vh]">
      <div className="mb-6 flex flex-col items-center gap-3 text-center">
        <BrandMark className="size-12 rounded-2xl" />
        <p className="text-sm font-medium text-muted-foreground">Provincial Information Office · Camarines Norte</p>
      </div>
      <Card className="shadow-raised">
        <CardHeader>
          <CardTitle>
            <h1 className="text-2xl font-bold tracking-tight">Set up PIO Production</h1>
          </CardTitle>
          <CardDescription>
            Create the office head’s account. The head can then add the rest of the team.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Suspense fallback={<Skeleton className="h-64 w-full" />}>
            <div className="ios-reveal">
              <SetupGate />
            </div>
          </Suspense>
        </CardContent>
      </Card>
    </main>
  );
}

async function SetupGate() {
  if ((await staffCount()) > 0) redirect("/login");
  return <SetupForm />;
}
