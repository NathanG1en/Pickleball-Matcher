import { AuthSplitLayout } from "@/components/players/auth-split-layout";
import { PlayerLoginForm } from "@/components/players/player-login-form";

export default async function PlayerLoginPage({
  searchParams,
}: {
  searchParams?: Promise<{ next?: string; error?: string }>;
}) {
  const params = await searchParams;
  const next = params?.next;
  const error = params?.error;

  return (
    <AuthSplitLayout title="Player Sign In" centerForm>
      <PlayerLoginForm initialError={error} initialNext={next} />
    </AuthSplitLayout>
  );
}
