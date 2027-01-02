/** Whether every box of an emailed code is filled. */
export function isCompleteOtp(value: string, length = 6): boolean {
  return value.length === length && /^\d+$/.test(value);
}

/** Digits only, so a pasted "123 456" fills the boxes. */
export function otpDigits(text: string, length = 6): string {
  return text.replace(/\D/g, "").slice(0, length);
}

/** Why a new password can't be sent yet, in the order the PWA checks, or null. */
export function resetPasswordProblem(input: {
  readonly token?: string;
  readonly code: string;
  readonly email: string;
  readonly password: string;
  readonly confirmPassword: string;
}): string | null {
  if (!input.token && !isCompleteOtp(input.code)) return "Fill in all 6 digits of the reset code.";
  if (!input.token && !input.email.trim()) return "Enter your email address.";
  if (input.password !== input.confirmPassword) return "Passwords do not match.";
  if (input.password.length < 10) return "Password must be at least 10 characters.";
  return null;
}

export type RecoveryEmailStatus = "missing" | "unverified" | "verified";

export function recoveryEmailStatus(account: { readonly email: string | null; readonly emailVerified: boolean }): RecoveryEmailStatus {
  if (!account.email) return "missing";
  return account.emailVerified ? "verified" : "unverified";
}
