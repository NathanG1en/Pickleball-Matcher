import { ResetPasswordForm } from "@/components/players/reset-password-form";
import { PasswordPageShell } from "@/components/players/password-page-shell";

export default async function ResetPasswordPage({
  searchParams,
}: {
  searchParams?: Promise<{ token?: string; email?: string }>;
}) {
  const resolved = await searchParams;
  const token = resolved?.token;
  const email = resolved?.email;

  return (
    <PasswordPageShell
      title="Set New Password"
      description="Choose a new password with at least 10 characters."
    >
      <ResetPasswordForm token={token} email={email} />
    </PasswordPageShell>
  );
}
