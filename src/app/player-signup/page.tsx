import { PlayerSignupForm } from "@/components/players/player-signup-form";
import { CloseButton } from "@/components/ui/close-button";
import { RellyMascot } from "@/components/ui/relly-mascot";

export default async function PlayerSignupPage({
  searchParams,
}: {
  searchParams?: Promise<{ next?: string }>;
}) {
  const next = (await searchParams)?.next;

  return (
    <main className="min-h-dvh p-4 sm:p-6 flex items-center justify-center">
      <section className="relative w-full max-w-md rounded-3xl border-[3px] border-black bg-surface p-6 sm:p-8">
        <CloseButton href="/" ariaLabel="Return home" className="absolute right-4 top-4" />
        <header className="mb-6 space-y-2 text-center">
          <RellyMascot pose="wave" size="sm" className="mx-auto" />
          <h1 className="font-display text-4xl font-black uppercase">Join the game</h1>
        </header>
        <PlayerSignupForm initialNext={next} />
      </section>
    </main>
  );
}
