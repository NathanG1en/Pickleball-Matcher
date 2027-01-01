import { redirect } from "next/navigation";
import { getActionRepository, getActivePlayerAccountId } from "@/app/actions/action-context";
import { FindPlayerList } from "@/components/players/find-player-list";
import { MobileScrollHeader } from "@/components/ui/mobile-scroll-header";
import { toFindPlayerSummaries } from "@/lib/players/find-player-summary";

export const metadata = {
  title: "Find Players | Relly",
};

export default async function FindPlayersPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const accountId = await getActivePlayerAccountId();
  if (!accountId) {
    redirect("/player-login?next=%2Fplayers%2Ffind");
  }
  const { q = "" } = await searchParams;
  // Send only what the cards render: never whole account records (credentials, email, preferences).
  const repository = getActionRepository();
  const [accounts, viewerGroups] = await Promise.all([
    repository.listPlayerAccounts(q, 150),
    repository.listAccountGroups(accountId),
  ]);
  const rosters = await Promise.all(viewerGroups.map((group) => repository.listPlayers(group.id)));
  const groupMateIds = new Set(rosters.flat().flatMap((player) => (player.accountId ? [player.accountId] : [])));
  const players = toFindPlayerSummaries(accounts, accountId, groupMateIds);

  return (
    <main className="min-h-dvh p-4 pt-8 sm:p-6 sm:pt-8 md:pt-6 lg:p-8">
      <section className="mx-auto max-w-xl md:max-w-3xl lg:max-w-5xl xl:max-w-6xl space-y-3.5 sm:space-y-4">
        {/* Unboxed Header */}
        <MobileScrollHeader
          title="Find Players"
          focusTargetId="player-search"
          focusButtonLabel="Jump to player search"
        >
          <header>
            <h1 className="font-display text-4xl sm:text-5xl font-black uppercase tracking-tight leading-none text-black">
              Find Players
            </h1>
          </header>
        </MobileScrollHeader>

        <FindPlayerList players={players} currentAccountId={accountId} initialQuery={q} />
      </section>
    </main>
  );
}
