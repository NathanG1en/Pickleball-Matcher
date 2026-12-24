import { getActivePlayerAccount } from "@/app/actions/action-context";
import { ResponsiveNavigation } from "@/components/navigation/responsive-navigation";
import { OnboardingWalkthrough } from "@/components/onboarding/onboarding-walkthrough";
import { SessionGuard } from "@/components/auth/session-guard";
import { PickleballIcon } from "@/components/ui/icons";
import {
  DEFAULT_UI_PREFERENCES,
  type OnboardingPageKey,
  type OnboardingStatus,
} from "@/lib/preferences/ui-preferences";

/**
 * Static header bar shown immediately while the signed-in account resolves,
 * matching ResponsiveNavigation's exact height so nothing shifts on arrival.
 */
export function NavigationBarFallback() {
  return (
    <header
      aria-label="Site navigation"
      className="sticky top-0 left-0 right-0 z-40 bg-surface/95 backdrop-blur-md border-b-2 border-ink standalone:pt-[env(safe-area-inset-top,0px)] md:standalone:pt-0"
    >
      <div className="max-w-6xl mx-auto px-4 md:px-6 h-13 standalone:h-11 md:h-16 md:standalone:h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-2 md:gap-2.5 select-none">
          <span className="w-7 h-7 md:w-8 md:h-8 rounded-lg bg-accent border-2 border-ink flex items-center justify-center">
            <PickleballIcon className="w-4 h-4 md:w-5 md:h-5 text-ink" />
          </span>
          <span className="font-display text-lg md:text-xl font-black uppercase tracking-tight text-ink">
            Pickleball Matchmaker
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
