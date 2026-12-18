import type { Metadata, Viewport } from "next";
import "@fontsource/barlow-condensed/600.css";
import "@fontsource/barlow-condensed/700.css";
import "@fontsource/barlow-condensed/800.css";
import "@fontsource/barlow-condensed/900.css";
import "@fontsource/plus-jakarta-sans/600.css";
import "@fontsource/plus-jakarta-sans/700.css";
import "@fontsource/plus-jakarta-sans/800.css";
import "@fontsource/space-grotesk/400.css";
import "@fontsource/space-grotesk/500.css";
import "@fontsource/space-grotesk/600.css";
import "@fontsource/space-grotesk/700.css";
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/500.css";
import "@fontsource/jetbrains-mono/600.css";
import "@fontsource/jetbrains-mono/700.css";
import "@fontsource/jetbrains-mono/800.css";
import { getActivePlayerAccountId, getCachedPlayerAccount } from "@/app/actions/action-context";
import { ResponsiveNavigation } from "@/components/navigation/responsive-navigation";
import { OnboardingWalkthrough } from "@/components/onboarding/onboarding-walkthrough";
import { SessionGuard } from "@/components/auth/session-guard";
import {
  DEFAULT_UI_PREFERENCES,
  type OnboardingPageKey,
  type OnboardingStatus,
} from "@/lib/preferences/ui-preferences";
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
  themeColor: "#FFFDF7",
};

export default async function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  let playerAccount: {
    username: string;
    name?: string;
    avatarColor?: string | null;
    avatarIcon?: string | null;
    onboardingStatus: OnboardingStatus;
    seenOnboardingPages: readonly OnboardingPageKey[];
  } | null = null;
  try {
    const accountId = await getActivePlayerAccountId();
    if (accountId) {
      const account = await getCachedPlayerAccount(accountId);
      if (account) {
        playerAccount = {
          username: account.username,
          name: account.name,
          avatarColor: account.avatarColor ?? null,
          avatarIcon: account.avatarIcon ?? null,
          onboardingStatus:
            account.uiPreferences?.onboardingStatus ?? DEFAULT_UI_PREFERENCES.onboardingStatus,
          seenOnboardingPages:
            account.uiPreferences?.seenOnboardingPages ??
            DEFAULT_UI_PREFERENCES.seenOnboardingPages,
        };
      }
    }
  } catch {
    // Non-db fallback
  }

  return (
    <html lang="en">
      <body className="min-h-screen min-h-[100svh] flex flex-col">
        <ResponsiveNavigation playerAccount={playerAccount} />
        {playerAccount && <SessionGuard />}
        {playerAccount && (
          <OnboardingWalkthrough
            initialOnboardingStatus={playerAccount.onboardingStatus}
            initialSeenPages={playerAccount.seenOnboardingPages}
          />
        )}
        {/* Main layout container expands to fill available height */}
        <div
          className={`flex-1 flex flex-col min-w-0 w-full max-w-full ${
            playerAccount
              ? "pb-20 standalone:pb-[calc(5.25rem+env(safe-area-inset-bottom,0px))] md:pb-0 md:standalone:pb-0"
              : ""
          }`}
        >
          {children}
        </div>
      </body>
    </html>
  );
}

