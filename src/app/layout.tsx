import { Suspense } from "react";
import type { Metadata, Viewport } from "next";
import "@fontsource/barlow-condensed/600.css";
import "@fontsource/barlow-condensed/700.css";
import "@fontsource/barlow-condensed/800.css";
import "@fontsource/barlow-condensed/900.css";
import "@fontsource/plus-jakarta-sans/600.css";
import "@fontsource/plus-jakarta-sans/700.css";
import "@fontsource/plus-jakarta-sans/800.css";
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/500.css";
import "@fontsource/jetbrains-mono/600.css";
import "@fontsource/jetbrains-mono/700.css";
import "@fontsource/jetbrains-mono/800.css";
import {
  AppNavigationShell,
  NavigationBarFallback,
} from "@/components/navigation/app-navigation-shell";
import { ServiceWorkerRegister } from "@/components/pwa/service-worker-register";
import "./globals.css";

export const metadata: Metadata = {
  title: "Pickleball Matchmaker",
  description: "Fair rounds. Fresh partners. Better games.",
  applicationName: "Pickleball Matchmaker",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Pickleball",
  },
  icons: {
    icon: "/icons/icon-192.png",
    apple: "/icons/icon-192.png",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  colorScheme: "light",
  // ui-audit-ignore-next-line: HTML meta theme-color requires literal hex
  themeColor: "#FFFDF7",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className="bg-canvas">
      <body className="min-h-screen min-h-[100svh] flex flex-col bg-canvas text-ink">
        <ServiceWorkerRegister />
        <Suspense fallback={<NavigationBarFallback />}>
          <AppNavigationShell />
        </Suspense>
        {/* Main layout container expands to fill available height; CSS reserves bottom-nav space when signed in. */}
        <div className="app-main-container flex-1 flex flex-col min-w-0 w-full max-w-full">
          {children}
        </div>
      </body>
    </html>
  );
}

