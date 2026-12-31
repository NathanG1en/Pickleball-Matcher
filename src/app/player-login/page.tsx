import { PlayerLoginForm } from "@/components/players/player-login-form";
import { CloseButton } from "@/components/ui/close-button";
import { RellyMascot } from "@/components/ui/relly-mascot";
import { getActionRepository } from "@/app/actions/action-context";

/** When the return path points into a group, name it so a shared link keeps its context. */
async function groupForReturnPath(next: string | undefined): Promise<{ id: string; name: string } | null> {
  const match = next?.match(/^\/g\/([A-Za-z0-9_-]+)(?:\/|$)/);
  if (!match || next!.includes("//")) return null;
  try {
    const group = await getActionRepository().getGroup(match[1]!);
    return group ? { id: group.id, name: group.name } : null;
  } catch {
    return null;
  }
}

export default async function PlayerLoginPage({
  searchParams,
}: {
  searchParams?: Promise<{ next?: string; error?: string }>;
}) {
  const params = await searchParams;
  const next = params?.next;
  const error = params?.error;
  const group = await groupForReturnPath(next);

  return (
    // Centers the card vertically and horizontally across the viewport without navigation clutter or scroll overflow.
    <main data-fill-screen className="flex flex-1 flex-col items-center justify-center min-h-[100svh] p-4 sm:p-6">
      <div className="my-auto flex w-full max-w-sm flex-col items-center">
        <section className="relative w-full rounded-3xl border-[3px] border-black bg-surface p-6 pb-8 text-center sm:p-8 sm:pb-10">
          <CloseButton href="/" ariaLabel="Return home" className="absolute right-4 top-4" />
          <h1 className="mb-2 font-display text-3xl font-black uppercase">Player Sign In</h1>
          <PlayerLoginForm initialError={error} initialNext={next} />
        </section>
        <RellyMascot
          pose="wave"
          size="lg"
          alt="Relly"
          className="relative z-10 -mt-4"
        />
      </div>
    </main>
  );
}
