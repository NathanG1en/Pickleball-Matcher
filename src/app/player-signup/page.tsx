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
    <main
      data-fill-screen
      className="flex flex-1 flex-col min-h-[100svh] w-full max-w-md mx-auto px-5 py-6 sm:py-10"
    >
      <div className="flex justify-end">
        <CloseButton href="/" ariaLabel="Return home" />
      </div>

      <section className="my-auto w-full space-y-6 py-4">
        <header className="space-y-1.5 text-center">
          <RellyMascot pose="wave" size="md" alt="Relly" className="mx-auto" />
          <h1 className="font-display text-4xl font-black uppercase tracking-tight leading-none text-black">
            Join the game
          </h1>
          <p className="text-sm font-bold text-neutral-700">
            Fair rounds. Fresh partners.
          </p>
        </header>

        <PlayerSignupForm initialNext={next} />
      </section>
    </main>
  );
}
