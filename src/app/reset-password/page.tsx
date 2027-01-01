import { AuthSplitLayout } from "@/components/players/auth-split-layout";
import { ResetPasswordForm } from "@/components/players/reset-password-form";

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams?: Promise<{ token?: string; email?: string }>;
}) {
  const resolved = await searchParams;
  const token = resolved?.token;
  const email = resolved?.email;

  return (
    <AuthSplitLayout
      title="Set New Password"
      description="Use at least 10 characters."
      backHref="/player-login"
      backAriaLabel="Back to sign in"
      centerForm
    >
      <ResetPasswordForm token={token} email={email} />
    </AuthSplitLayout>
  );
}
