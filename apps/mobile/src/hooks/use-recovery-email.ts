import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";

import { apiErrorMessage } from "@/lib/api-error-message";
import { useAuth } from "@/lib/auth-context";

/** Changing, resending and verifying the signed-in player's recovery email. Each answers whether it worked. */
export function useRecoveryEmail() {
  const { api, account, refreshAccount } = useAuth();
  const queryClient = useQueryClient();
  const [pending, setPending] = useState<"save" | "resend" | "verify" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [resent, setResent] = useState(false);

  async function run(kind: "save" | "resend" | "verify", request: () => Promise<unknown>): Promise<boolean> {
    setPending(kind);
    setError(null);
    try {
      await request();
    } catch (err) {
      setError(apiErrorMessage(err));
      return false;
    } finally {
      setPending(null);
    }
    setResent(kind === "resend");
    if (kind !== "resend" && account) {
      await refreshAccount().catch(() => {});
      await queryClient.invalidateQueries({ queryKey: ["profile"] });
    }
    return true;
  }

  return {
    pending,
    error,
    resent,
    clearError: () => setError(null),
    changeEmail: (email: string) => run("save", () => api.auth.changeEmail({ email: email.trim() })),
    resendCode: () => run("resend", () => api.auth.resendEmailCode()),
    verifyCode: (token: string, email?: string) =>
      run("verify", () => api.auth.verifyEmail({ token, ...(email ? { email } : {}) })),
  };
}
