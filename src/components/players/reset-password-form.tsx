"use client";

import { useState } from "react";
import Link from "next/link";
import { resetPasswordAction } from "@/app/actions/player-account";
import {
  Alert,
  Button,
  FormField,
  Input,
  OtpInput,
  VisibilityToggle,
  buttonVariants,
  isCompleteOtp,
} from "@/components/ui";

export function ResetPasswordForm({ token, email }: { token?: string; email?: string }) {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [passwordVisible, setPasswordVisible] = useState(false);
  const [confirmPasswordVisible, setConfirmPasswordVisible] = useState(false);
  const [code, setCode] = useState(token || "");
  const [emailInput, setEmailInput] = useState(email || "");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const effectiveToken = (token || code).trim();
    if (!effectiveToken) {
      setError("Reset code is required.");
      return;
    }
    if (!token && !isCompleteOtp(code)) {
      setError("Fill in all 6 digits of the reset code.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }
    if (password.length < 10) {
      setError("Password must be at least 10 characters.");
      return;
    }

    setPending(true);
    setError(null);

    const result = await resetPasswordAction({
      token: effectiveToken,
      password,
      ...(emailInput.trim() ? { email: emailInput.trim() } : {}),
    });
    setPending(false);

    if (result.ok) {
      setSuccess(true);
      return;
    }

    setError(result.error);
  };

  if (success) {
    return (
      <div className="space-y-4">
        <Alert variant="success" size="md" className="text-center">
          Your password has been reset.
        </Alert>
        <Link
          href="/player-login"
          className={buttonVariants({ variant: "primary", size: "lg", className: "w-full text-lg" })}
        >
          Sign In
        </Link>
      </div>
    );
  }

  const passwordId = token ? "reset-password-input" : "reset-new-password-otp";
  const confirmPasswordId = token ? "reset-password-confirm" : "reset-confirm-password-otp";

  const renderPasswordInput = (
    id: string,
    value: string,
    onChange: (value: string) => void,
    visible: boolean,
    onToggle: () => void,
    label: string,
  ) => (
    <div className="relative">
      <Input
        id={id}
        required
        type={visible ? "text" : "password"}
        autoComplete="new-password"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="pr-14"
      />
      <VisibilityToggle visible={visible} onToggle={onToggle} label={label} />
    </div>
  );

  return (
    <div className="space-y-4">
      {error && (
        <Alert variant="danger" size="md" className="text-center">
          {error}
        </Alert>
      )}

      <form onSubmit={submit} className="space-y-4 text-left">
        {!token && (
          <>
            <div className="space-y-2 text-center">
              <p className="text-xs font-bold text-neutral-700">
                {email
                  ? `Enter the 6-digit code sent to ${email}.`
                  : "Enter the 6-digit code from your email."}
              </p>
              <div className="flex justify-center">
                <OtpInput
                  id="reset-code-input"
                  value={code}
                  onChange={setCode}
                  disabled={pending}
                />
              </div>
            </div>
            {!email && (
              <FormField id="reset-email-input" label="Email Address">
                <Input
                  id="reset-email-input"
                  type="email"
                  required
                  value={emailInput}
                  onChange={(e) => setEmailInput(e.target.value)}
                  placeholder="you@example.com"
                />
              </FormField>
            )}
          </>
        )}

        <FormField id={passwordId} label="New Password" hint="At least 10 characters.">
          {renderPasswordInput(
            passwordId,
            password,
            setPassword,
            passwordVisible,
            () => setPasswordVisible((v) => !v),
            "new password",
          )}
        </FormField>

        <FormField id={confirmPasswordId} label="Confirm New Password">
          {renderPasswordInput(
            confirmPasswordId,
            confirmPassword,
            setConfirmPassword,
            confirmPasswordVisible,
            () => setConfirmPasswordVisible((v) => !v),
            "confirm new password",
          )}
        </FormField>

        <Button
          type="submit"
          variant="primary"
          size="lg"
          disabled={pending || (!token && !code) || !password || !confirmPassword}
          className="w-full text-lg"
        >
          {pending ? "Resetting Password…" : "Reset Password"}
        </Button>
      </form>

      {!token && (
        <p className="text-center text-sm font-bold text-neutral-700">
          Need a new code?{" "}
          <Link href="/forgot-password" className="underline">
            Request one
          </Link>
        </p>
      )}
    </div>
  );
}
