import Link from "next/link";
import { redirect } from "next/navigation";
import { getActionRepository, getActivePlayerAccountId } from "@/app/actions/action-context";
import { PublicGroupList } from "@/components/players/public-group-list";

export default async function PublicGroupsPage({ searchParams }: { searchParams: Promise<{ q?: string; filter?: string }> }) {
  const accountId = await getActivePlayerAccountId();
  if (!accountId) {
    redirect("/player-login?next=%2Fplayers%2Fgroups");
  }
  const { q = "", filter } = await searchParams;
  const groups = await getActionRepository().listPublicGroups("", accountId);
  return (
    <main className="min-h-screen p-4 sm:p-6 lg:p-8">
      <section className="mx-auto max-w-xl md:max-w-3xl lg:max-w-5xl xl:max-w-6xl space-y-3.5 sm:space-y-4">
        {/* Unboxed Header */}
        <header className="flex items-center justify-between gap-3 sm:gap-4">
          <div className="min-w-0">
            <h1 className="font-display text-2xl sm:text-3xl font-black uppercase leading-tight text-black">
              Find a group
            </h1>
          </div>
          <Link
            href="/setup"
            data-tour="create-group-btn"
            className="inline-flex shrink-0 items-center justify-center rounded-xl border-2 border-black bg-[#ccff00] hover:bg-[#b8eb00] px-3.5 py-2 sm:px-4 sm:py-2.5 text-sm font-bold shadow-[2.5px_2.5px_0px_0px_#000] sm:shadow-[3px_3px_0px_0px_#000] hover:-translate-y-0.5 active:translate-x-0.5 active:translate-y-0.5 active:shadow-none transition-all cursor-pointer whitespace-nowrap"
          >
            + Create Group
          </Link>
        </header>

        <PublicGroupList
          groups={groups}
          isSignedIn={true}
          initialQuery={q}
          initialFilter={filter === "my-groups" ? "my-groups" : "all"}
        />
      </section>
    </main>
  );
}
