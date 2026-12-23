"use client";

import { useState } from "react";
import {
  resendVerificationEmailAction,
  updatePlayerEmailAction,
  verifyEmailAction,
} from "@/app/actions/player-account";
import { isCompleteOtp } from "@/components/ui/otp-input";
import { validateEmailFormat } from "./settings-config";

export interface EmailSettingsOptions {
  readonly initialEmail: string;
  readonly initialEmailVerified: boolean;
  readonly refresh: () => void;
  readonly showToast: (message: string) => void;
  readonly onEmailUpdated?: (newEmail: string) => void;
  readonly onEmailVerified?: (email: string) => void;
}

/** The settings modal's email section: the address, its verification code, and changing it (#291). */
export function useEmailSettings({
  initialEmail,
  initialEmailVerified,
  refresh,
  showToast,
  onEmailUpdated,
  onEmailVerified,
}: EmailSettingsOptions) {
  const [currentEmail, setCurrentEmail] = useState(initialEmail ?? "");
  const [newEmail, setNewEmail] = useState("");
  // The change/add field stays tucked away until asked for; most visits only verify or read.
  const [isEditingEmail, setIsEditingEmail] = useState(false);
  const [emailTouched, setEmailTouched] = useState(false);
  const [isEmailVerified, setIsEmailVerified] = useState(initialEmailVerified ?? false);
  const [emailSaving, setEmailSaving] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [resendState, setResendState] = useState<"idle" | "sending" | "sent">("idle");
  // Code boxes for an unverified email. `codeRequest` changes each time a code is sent, which
  // re-mounts the boxes empty and focused, ready for the new code.
  const [emailCode, setEmailCode] = useState("");
  const [codeRequest, setCodeRequest] = useState(0);
  const [codeChecking, setCodeChecking] = useState(false);
  const [codeError, setCodeError] = useState<string | null>(null);
  const [codeShake, setCodeShake] = useState(0);

  const trimmedNewEmail = newEmail.trim().toLowerCase();
  const trimmedCurrentEmail = currentEmail.trim().toLowerCase();
  const emailValidation = validateEmailFormat(newEmail);
  const isEmailValid = emailValidation.isValid;
  const showEmailError = emailTouched && Boolean(newEmail.trim()) && !isEmailValid;
  const hasEmailChanges =
    isEmailValid && Boolean(trimmedNewEmail) && trimmedNewEmail !== trimmedCurrentEmail;

  const handleResendVerification = async () => {
    setResendState("sending");
    setCodeError(null);
    try {
      const res = await resendVerificationEmailAction();
      if (!res.ok) {
        setCodeError(res.error ?? "Couldn't send a new code.");
        setResendState("idle");
        return;
      }
      setEmailCode("");
      setCodeRequest((count) => count + 1);
      setResendState("sent");
    } catch {
      setCodeError("Couldn't send a new code.");
      setResendState("idle");
    }
  };

  const handleVerifyCode = async (code: string) => {
    if (codeChecking || !isCompleteOtp(code) || !currentEmail) return;
    setCodeChecking(true);
    setCodeError(null);
    try {
      const res = await verifyEmailAction({ token: code, email: currentEmail });
      if (res.ok) {
        setIsEmailVerified(true);
        setEmailCode("");
        onEmailVerified?.(res.data.email);
        showToast("Email verified");
        refresh();
        return;
      }
      setCodeError("That code didn't work. Check it, or send a new one.");
      setCodeShake((count) => count + 1);
    } catch {
      setCodeError("Couldn't check the code. Try again.");
    } finally {
      setCodeChecking(false);
    }
  };

  const handleUpdateEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (emailSaving || !hasEmailChanges) return;

    setEmailSaving(true);
    setEmailError(null);

    try {
      const res = await updatePlayerEmailAction({ email: trimmedNewEmail });
      if (!res.ok) {
        setEmailError(res.error ?? "Failed to update email.");
        setEmailSaving(false);
        return;
      }

      setCurrentEmail(trimmedNewEmail);
      setNewEmail("");
      setEmailTouched(false);
      setIsEditingEmail(false);
      setIsEmailVerified(false);
      setEmailCode("");
      setCodeError(null);
      setResendState("idle");
      setCodeRequest((count) => count + 1);
      onEmailUpdated?.(trimmedNewEmail);
      refresh();
    } catch (err) {
      setEmailError(err instanceof Error ? err.message : "Failed to update email.");
    } finally {
      setEmailSaving(false);
    }
  };

  return {
    currentEmail,
    newEmail,
    isEditingEmail,
    isEmailVerified,
    emailSaving,
    emailError,
    resendState,
    emailCode,
    codeRequest,
    codeChecking,
    codeError,
    codeShake,
    emailValidation,
    showEmailError,
    hasEmailChanges,
    startEditing: () => setIsEditingEmail(true),
    cancelEditing: () => {
      setIsEditingEmail(false);
      setNewEmail("");
      setEmailTouched(false);
      setEmailError(null);
    },
    changeNewEmail: (value: string) => {
      setNewEmail(value);
      setEmailError(null);
    },
    touchEmail: () => setEmailTouched(true),
    changeCode: (next: string) => {
      setEmailCode(next);
      if (codeError) setCodeError(null);
    },
    handleResendVerification,
    handleVerifyCode,
    handleUpdateEmail,
  };
}

export type EmailSettings = ReturnType<typeof useEmailSettings>;
