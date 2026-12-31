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
    <main className="min-h-dvh p-4 sm:p-6 flex flex-col items-center justify-center">
      <div className="my-auto flex w-full max-w-md flex-col items-center">
        <section className="relative w-full rounded-3xl border-[3px] border-black bg-surface p-6 pb-8 sm:p-8 sm:pb-10">
          <CloseButton href="/" ariaLabel="Return home" className="absolute right-4 top-4" />
          <header className="mb-6 text-center">
            <h1 className="font-display text-4xl font-black uppercase">Join the game</h1>
          </header>
          <PlayerSignupForm initialNext={next} />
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
