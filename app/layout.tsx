import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { Toaster } from "@/components/ui/sonner";
import { Suspense, ViewTransition } from "react";
import { HideOnPublic } from "@/components/app/hide-on-public";
import { TabBar } from "@/components/app/main-nav";
import { RoleTabBar, SiteHeader } from "@/components/app/site-header";
import "./globals.css";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });

export const metadata: Metadata = {
  title: { default: "PIO Production", template: "%s · PIO Production" },
  description: "Coverage tracking for the Provincial Information Office of Camarines Norte.",
  robots: { index: false, follow: false },
  icons: { apple: "/apple-touch-icon.png" },
  // Opened from the Home Screen: full screen, with the short name under the icon.
  appleWebApp: { capable: true, title: "PIO", statusBarStyle: "default" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Lets the translucent header and tab bar run under the notch and home indicator.
  viewportFit: "cover",
  themeColor: "#fdfdff",
};

export default function RootLayout({ children, drawer }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${inter.variable} h-full antialiased`}>
      <body className="flex min-h-full flex-col">
        {/* usePathname() needs Suspense on dynamic routes; the fallback is the normal header. */}
        {/* The skip link and header go together: the public form has neither, so there's nothing to skip. */}
        <Suspense fallback={<SiteHeader />}>
          <HideOnPublic>
            <a
              href="#main"
              className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded-md focus:bg-background focus:px-3 focus:py-2 focus:ring-2 focus:ring-ring"
            >
              Skip to content
            </a>
            <SiteHeader />
          </HideOnPublic>
        </Suspense>
        {/* Navigations tagged with a transition type animate the page (styles in globals.css);
            untagged updates such as router.refresh() after a change don't. */}
        <ViewTransition
          update={{ "tab-switch": "tab-fade", "nav-forward": "push", "nav-back": "pop", default: "none" }}
          default="none"
        >
          <div id="main" className="flex flex-1 flex-col">
            {children}
          </div>
        </ViewTransition>
        <Suspense fallback={<TabBar static />}>
          <HideOnPublic>
            <RoleTabBar />
          </HideOnPublic>
        </Suspense>
        {drawer}
        <Toaster position="top-center" richColors closeButton />
      </body>
    </html>
  );
}
