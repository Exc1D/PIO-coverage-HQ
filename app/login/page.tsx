import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { SignInForm } from "@/components/app/auth-forms";
import { BrandMark } from "@/components/app/brand";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { staffCount } from "@/lib/data/staff";
import { isStaffOnlyPath, safeNext } from "@/lib/safe-next";

export const metadata: Metadata = { title: "Sign in" };

export default function LoginPage({ searchParams }: PageProps<"/login">) {
  return (
    <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center px-4 py-10 sm:justify-start sm:pt-[12vh]">
      <div className="mb-6 flex flex-col items-center gap-3 text-center">
        <BrandMark className="size-12 rounded-2xl" />
        <p className="text-sm font-medium text-muted-foreground">Provincial Information Office · Camarines Norte</p>
      </div>
      <Card className="shadow-raised">
        <CardHeader>
          <CardTitle>
            <h1 className="text-2xl font-bold tracking-tight">Sign in</h1>
          </CardTitle>
          <Suspense fallback={<Skeleton className="h-5 w-full" />}>
            <LoginIntro searchParams={searchParams} />
          </Suspense>
        </CardHeader>
        <CardContent>
          <Suspense fallback={<FormSkeleton />}>
            <div className="ios-reveal">
              <LoginLoader searchParams={searchParams} />
            </div>
          </Suspense>
        </CardContent>
      </Card>
    </main>
  );
}

const nextParam = (params: Awaited<PageProps<"/login">["searchParams"]>) =>
  safeNext(Array.isArray(params.next) ? params.next[0] : params.next);

async function LoginIntro({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  return (
    <CardDescription>
      {isStaffOnlyPath(nextParam(await searchParams))
        ? "This page is for staff only. Enter your name and PIN to open it."
        : "Anyone with the link can view. Enter your name and PIN to make changes."}
    </CardDescription>
  );
}

async function LoginLoader({ searchParams }: { searchParams: PageProps<"/login">["searchParams"] }) {
  const [count, params] = await Promise.all([staffCount(), searchParams]);
  if (count === 0) redirect("/setup");
  return <SignInForm next={nextParam(params)} />;
}

function FormSkeleton() {
  return (
    <div className="grid gap-4" aria-busy="true" aria-label="Loading">
      <Skeleton className="h-11 w-full" />
      <Skeleton className="h-11 w-full" />
      <Skeleton className="h-11 w-full" />
    </div>
  );
}
