import { AuthSplitLayout } from "@/components/players/auth-split-layout";
import { PlayerSignupForm } from "@/components/players/player-signup-form";

export default async function PlayerSignupPage({
  searchParams,
}: {
  searchParams?: Promise<{ next?: string }>;
}) {
  const next = (await searchParams)?.next;

  return (
    <AuthSplitLayout title="Join the game">
      <PlayerSignupForm initialNext={next} />
    </AuthSplitLayout>
  );
}
