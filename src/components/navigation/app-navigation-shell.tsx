import { getActivePlayerAccount } from "@/app/actions/action-context";
import { ResponsiveNavigation } from "@/components/navigation/responsive-navigation";
import { OnboardingWalkthrough } from "@/components/onboarding/onboarding-walkthrough";
import { SessionGuard } from "@/components/auth/session-guard";
import { RellyMascot } from "@/components/ui/relly-mascot";
import {
  DEFAULT_UI_PREFERENCES,
  type OnboardingPageKey,
  type OnboardingStatus,
} from "@/lib/preferences/ui-preferences";

/**
 * Static desktop header bar shown immediately while the signed-in account resolves,
 * matching ResponsiveNavigation's exact height so nothing shifts on arrival.
 * Hidden on mobile to match the mobile layout without a top header.
 */
export function NavigationBarFallback() {
  return (
    <header
      aria-label="Site navigation"
      className="hidden md:block sticky top-0 left-0 right-0 z-40 bg-surface/95 backdrop-blur-md border-b-2 border-ink"
    >
      <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2 select-none">
          <RellyMascot pose="peek" size="xs" hideExclamation playbackMode="hover" />
          <span className="relly-wordmark text-2xl text-ink">
            relly
          </span>
        </div>
      </div>
    </header>
  );
}

/**
 * Async server shell that loads the active player account inside a Suspense boundary
 * so RootLayout can flush HTML, CSS, and loading UI immediately without waiting on Postgres.
 */
export async function AppNavigationShell() {
  let playerAccount: {
    username: string;
    name?: string;
    avatarColor?: string | null;
    avatarIcon?: string | null;
    onboardingStatus: OnboardingStatus;
    seenOnboardingPages: readonly OnboardingPageKey[];
  } | null = null;

  try {
    const account = await getActivePlayerAccount();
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
  } catch {
    // Non-db fallback
  }

  return (
    <>
      <ResponsiveNavigation playerAccount={playerAccount} />
      {playerAccount && <SessionGuard />}
      {playerAccount && (
        <OnboardingWalkthrough
          initialOnboardingStatus={playerAccount.onboardingStatus}
          initialSeenPages={playerAccount.seenOnboardingPages}
        />
      )}
    </>
  );
}
