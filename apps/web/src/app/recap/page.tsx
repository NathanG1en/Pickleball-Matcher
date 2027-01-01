import { BackButton } from "@/components/ui/back-button";
import { notFound } from "next/navigation";
import { getActionRepository, getActivePlayerAccountId } from "@/app/actions/action-context";
import { RecapBook } from "@/components/recap/recap-book";
import { RecapSeenMarker } from "@/components/recap/recap-seen-marker";
import { hasOpenedRecapYear } from "@/lib/preferences/ui-preferences";
import { canViewRecap, RECAP_YEAR } from "@/lib/recap/access";
import { loadPlayerRecap } from "@/lib/recap/recap-data";

export const dynamic = "force-dynamic";

export default async function RecapPage({
  searchParams,
}: {
  searchParams?: Promise<{ from?: string }>;
} = {}) {
  // Signed-out visitors get a 404; every signed-in player can view their recap.
  const accountId = await getActivePlayerAccountId();
  if (!accountId) notFound();
  const repository = getActionRepository();
  const account = await repository.getPlayerAccount(accountId);
  if (!account || !canViewRecap(account.username)) notFound();

  const [recap, resolvedSearchParams] = await Promise.all([
    loadPlayerRecap(repository, account, RECAP_YEAR),
    searchParams ?? Promise.resolve<{ from?: string }>({}),
  ]);
  const fromHome = resolvedSearchParams.from === "home";
  const alreadyOpened = hasOpenedRecapYear(account.uiPreferences, recap.year);

  return (
    <main className="min-h-dvh overflow-x-hidden p-4 pb-24 sm:p-6">
      <RecapSeenMarker year={recap.year} alreadyOpened={alreadyOpened} />
      {!fromHome && (
        <div className="recap-reader-width mx-auto">
          <BackButton
            href="/players"
            label="Profile"
            ariaLabel="Back to profile"
          />
        </div>
      )}
      <div className={fromHome ? "" : "mt-6"}>
        <RecapBook year={recap.year} playerName={recap.playerName} recapPages={recap.pages} />
      </div>
    </main>
  );
}
