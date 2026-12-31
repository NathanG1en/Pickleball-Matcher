import { PlayerLoginForm } from "@/components/players/player-login-form";
import { CloseButton } from "@/components/ui/close-button";
import { RellyMascot } from "@/components/ui/relly-mascot";

export default async function PlayerLoginPage({
  searchParams,
}: {
  searchParams?: Promise<{ next?: string; error?: string }>;
}) {
  const params = await searchParams;
  const next = params?.next;
  const error = params?.error;

  return (
    <main
      data-fill-screen
      className="flex flex-1 flex-col min-h-[100svh] w-full max-w-md mx-auto px-5 py-6 sm:py-10"
    >
      <div className="flex justify-end">
        <CloseButton href="/" ariaLabel="Return home" />
      </div>

      <section className="my-auto w-full space-y-6 py-4 text-center">
        <header className="space-y-1.5">
          <RellyMascot pose="wave" size="md" alt="Relly" className="mx-auto" />
          <h1 className="font-display text-4xl font-black uppercase tracking-tight leading-none text-black">
            Player Sign In
          </h1>
          <p className="text-sm font-bold text-neutral-700">
            Fair rounds. Fresh partners.
          </p>
        </header>

        <PlayerLoginForm initialError={error} initialNext={next} />
      </section>
    </main>
  );
}
