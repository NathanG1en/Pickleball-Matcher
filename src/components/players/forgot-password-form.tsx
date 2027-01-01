"use client";

import { useState } from "react";
import Link from "next/link";
import { requestPasswordResetAction } from "@/app/actions/player-account";
import { Alert, Button, FormField, Input, buttonVariants } from "@/components/ui";

export function ForgotPasswordForm() {
  const [identifier, setIdentifier] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const [message, setMessage] = useState("");
  const [localDevUrl, setLocalDevUrl] = useState<string | null>(null);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setPending(true);
    setError(null);

    const result = await requestPasswordResetAction({ identifier });
    setPending(false);

    if (result.ok) {
      setSubmitted(true);
      setMessage(result.data.message);
      setLocalDevUrl(result.data.localDevUrl ?? null);
      return;
    }

    setError(result.error);
  };

  if (submitted) {
    return (
      <div className="space-y-4">
        <div
          role="status"
          className="rounded-xl border-2 border-black bg-accent-soft p-4 space-y-1 text-center text-black"
        >
          <p className="text-sm font-bold">{message}</p>
          <p className="text-xs font-semibold text-neutral-800">
            Check your spam folder if it doesn&apos;t arrive soon.
          </p>
        </div>
        {localDevUrl && (
          <div className="rounded-xl border-2 border-black bg-accent p-3 text-left text-xs font-bold text-black">
            <p className="text-xs font-bold">Local Development Link:</p>
            <Link
              href={localDevUrl}
              className="mt-1 inline-block break-all font-black text-black underline"
            >
              Reset password →
            </Link>
          </div>
        )}
        <Link
          href={`/reset-password${identifier.includes("@") ? `?email=${encodeURIComponent(identifier)}` : ""}`}
          className={buttonVariants({ variant: "primary", size: "lg", className: "w-full text-lg" })}
        >
          Enter Reset Code
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <p className="-mt-4 text-center text-sm font-bold text-neutral-700">
        We&apos;ll email you a 6-digit reset code.
      </p>

      {error && (
        <Alert variant="danger" size="md" className="text-center">
          {error}
        </Alert>
      )}

      <form onSubmit={submit} className="space-y-4 text-left">
        <FormField
          id="forgot-password-identifier"
          label="Username or Email"
          hint="Requires a recovery email on your account."
        >
          <Input
            id="forgot-password-identifier"
            required
            autoComplete="username"
            value={identifier}
            onChange={(event) => setIdentifier(event.target.value)}
            placeholder="e.g. rally_champ or you@example.com"
          />
        </FormField>

        <Button
          type="submit"
          variant="primary"
          size="lg"
          disabled={pending || !identifier.trim()}
          className="w-full text-lg"
        >
          {pending ? "Sending Code…" : "Send Reset Code"}
        </Button>
      </form>
    </div>
  );
}

