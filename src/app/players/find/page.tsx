import { redirect } from "next/navigation";
import { getActionRepository, getActivePlayerAccountId } from "@/app/actions/action-context";
import { FindPlayerList } from "@/components/players/find-player-list";

export const metadata = {
  title: "Find Players | Pickleball Matcher",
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
  const players = await getActionRepository().listPlayerAccounts("", 150);

  return (
    <main className="min-h-screen p-4 sm:p-6 lg:p-8">
      <section className="mx-auto max-w-xl md:max-w-3xl lg:max-w-5xl xl:max-w-6xl space-y-3.5 sm:space-y-4">
        {/* Unboxed Header */}
        <header className="space-y-0.5">
          <p className="text-xs font-black uppercase tracking-wider text-neutral-600">
            Pickleball Community
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-black uppercase tracking-tight text-black">
            Find Players
          </h1>
        </header>

        <FindPlayerList players={players} currentAccountId={accountId} initialQuery={q} />
      </section>
    </main>
  );
}
