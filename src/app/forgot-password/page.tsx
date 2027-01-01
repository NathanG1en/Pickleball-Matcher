import { AuthSplitLayout } from "@/components/players/auth-split-layout";
import { ForgotPasswordForm } from "@/components/players/forgot-password-form";

export default function ForgotPasswordPage() {
  return (
    <AuthSplitLayout
      title="Forgot Password"
      description="We'll email you a 6-digit reset code."
      backHref="/player-login"
      backAriaLabel="Back to sign in"
      centerForm
    >
      <ForgotPasswordForm />
    </AuthSplitLayout>
  );
}
