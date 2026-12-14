import Link from "next/link";
import { notFound } from "next/navigation";
import { getActionRepository, getActivePlayerAccountId } from "@/app/actions/action-context";
import { RecapBook } from "@/components/recap/recap-book";
import { RecapSeenMarker } from "@/components/recap/recap-seen-marker";
import { hasSeenRecapYear } from "@/lib/preferences/ui-preferences";
import { canViewRecap, RECAP_YEAR } from "@/lib/recap/access";
import { loadPlayerRecap } from "@/lib/recap/recap-data";

export const dynamic = "force-dynamic";

export default async function RecapPage({
  searchParams,
}: {
  searchParams?: Promise<{ from?: string }>;
} = {}) {
  // Pre-launch: anyone outside the preview allowlist, signed in or not, gets a 404.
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
  const alreadySeen = hasSeenRecapYear(account.uiPreferences, recap.year);

  return (
    <main className="min-h-screen overflow-x-hidden p-4 pb-24 sm:p-6">
      <RecapSeenMarker year={recap.year} alreadySeen={alreadySeen} />
      {!fromHome && (
        <div className="recap-reader-width mx-auto">
          <Link
            href="/players"
            className="text-sm font-bold text-black underline underline-offset-4"
          >
            Back to profile
          </Link>
        </div>
      )}
      <div className={fromHome ? "" : "mt-6"}>
        <RecapBook year={recap.year} playerName={recap.playerName} recapPages={recap.pages} />
      </div>
    </main>
  );
}
