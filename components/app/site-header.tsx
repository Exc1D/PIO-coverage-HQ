import Link from "next/link";
import { Suspense } from "react";
import { AccountMenu } from "@/components/app/account-menu";
import { Brand } from "@/components/app/brand";
import { QuickSearch } from "@/components/app/quick-search";
import { NotificationBell } from "@/components/app/notification-bell";
import { MainNav, TabBar, type NavAudience } from "@/components/app/main-nav";
import { Button } from "@/components/ui/button";
import { getCurrentStaff } from "@/lib/auth/session";
import { pushKeys } from "@/lib/env";
import type { Staff } from "@/lib/types";

export function SiteHeader() {
  return (
    // Named so page transitions slide under it instead of moving it (see globals.css).
    <header
      style={{ viewTransitionName: "site-header" }}
      className="sticky top-0 z-40 border-b border-black/[0.08] bg-background/80 pt-[env(safe-area-inset-top)] backdrop-blur-xl backdrop-saturate-150 print:hidden"
    >
      {/* Phones: brand, search and account; sections are in the tab bar at the bottom. Larger screens: one row with the nav. */}
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-x-2 px-4 sm:gap-x-4 [body:has(main[data-wide])_&]:max-w-none lg:[body:has(main[data-wide])_&]:px-6">
        <Link href="/" aria-label="PIO Production, home" className="flex min-h-11 shrink-0 items-center rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
          <Brand sub />
        </Link>
        <div className="hidden sm:block sm:flex-1">
          {/* usePathname() needs a Suspense boundary on dynamic routes; the fallback is the same nav without the active state. */}
          <Suspense fallback={<MainNav static />}>
            <RoleNav />
          </Suspense>
        </div>
        <div className="ml-auto flex items-center gap-1 sm:gap-2">
          <Suspense fallback={null}>
            <RoleSearch />
          </Suspense>
          <Suspense fallback={null}>
            <Notifications />
          </Suspense>
          <Suspense fallback={<span className="block size-8 animate-pulse rounded-full bg-muted" aria-hidden />}>
            <SessionBadge />
          </Suspense>
        </div>
      </div>
    </header>
  );
}

const audience = (staff: Staff | null): NavAudience => (!staff ? "viewer" : staff.roles.includes("head") ? "head" : "staff");

/** The header nav for whoever is signed in. */
async function RoleNav() {
  return <MainNav audience={audience(await getCurrentStaff())} />;
}

/** Quick search, with the sections this person can open. */
async function RoleSearch() {
  return <QuickSearch audience={audience(await getCurrentStaff())} />;
}

/** The bell, for signed-in staff only: viewers have nothing assigned to them. */
async function Notifications() {
  return (await getCurrentStaff()) ? <NotificationBell pushKey={pushKeys()?.publicKey ?? null} /> : null;
}

/** The phone tab bar for whoever is signed in. */
export async function RoleTabBar() {
  return <TabBar audience={audience(await getCurrentStaff())} />;
}

/**
 * Signed out: the request form link (organisers land on any page from a shared link) and "Sign in".
 * Signed in: the account menu (My work, Staff for the head, the request form, Sign out).
 */
async function SessionBadge() {
  const staff = await getCurrentStaff();
  if (!staff) {
    return (
      <div className="flex items-center gap-1">
        <Button asChild size="sm" variant="ghost" className="min-h-11 rounded-full px-3">
          {/* Shortened on phones to keep the header on one line; the full name stays for screen readers. */}
          <Link href="/request">
            <span>
              Request<span className="max-sm:sr-only"> coverage</span>
            </span>
          </Link>
        </Button>
        <Button asChild size="sm" variant="outline" className="min-h-11 rounded-full px-4">
          <Link href="/login">Sign in</Link>
        </Button>
      </div>
    );
  }
  return <AccountMenu name={staff.display_name} roles={staff.roles} />;
}
