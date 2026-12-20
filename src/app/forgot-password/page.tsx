import { ForgotPasswordForm } from "@/components/players/forgot-password-form";
import { PasswordPageShell } from "@/components/players/password-page-shell";

export default function ForgotPasswordPage() {
  return (
    <PasswordPageShell
      title="Forgot Password"
      description="We'll send a 6-digit reset code to your account's recovery email."
    >
      <ForgotPasswordForm />
    </PasswordPageShell>
  );
}
