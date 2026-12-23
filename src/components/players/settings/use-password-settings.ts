"use client";

import { useState } from "react";
import { updatePlayerPasswordAction } from "@/app/actions/player-account";

export interface PasswordSettingsOptions {
  readonly hasPassword: boolean;
  readonly refresh: () => void;
  readonly showToast: (message: string) => void;
}

/** The settings modal's password section: setting a first password or changing it (#291). */
export function usePasswordSettings({ hasPassword, refresh, showToast }: PasswordSettingsOptions) {
  // Whether the account has a password is kept here too, so setting a first password switches
  // the section to Change Password straight away.
  const [accountHasPassword, setAccountHasPassword] = useState(hasPassword);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [currentPasswordTouched, setCurrentPasswordTouched] = useState(false);
  const [newPasswordTouched, setNewPasswordTouched] = useState(false);
  const [confirmPasswordTouched, setConfirmPasswordTouched] = useState(false);
  const [currentPasswordError, setCurrentPasswordError] = useState<string | null>(null);
  const [showCurrentPassword, setShowCurrentPassword] = useState(false);
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [passwordSaving, setPasswordSaving] = useState(false);
  const [passwordGeneralError, setPasswordGeneralError] = useState<string | null>(null);

  const showCurrentPasswordError =
    currentPasswordError || (currentPasswordTouched && accountHasPassword && !currentPassword.trim());
  const showNewPasswordError =
    newPasswordTouched && Boolean(newPassword) && newPassword.length < 10;
  const showConfirmPasswordError =
    Boolean(confirmPassword) &&
    (confirmPasswordTouched || confirmPassword.length >= newPassword.length) &&
    confirmPassword !== newPassword;

  const hasPasswordChanges =
    (!accountHasPassword || Boolean(currentPassword.trim())) &&
    newPassword.length >= 10 &&
    Boolean(confirmPassword) &&
    confirmPassword === newPassword;

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (passwordSaving || !hasPasswordChanges) return;

    if (accountHasPassword && !currentPassword.trim()) {
      setCurrentPasswordError("Current password is required.");
      return;
    }

    if (newPassword.length < 10) {
      setNewPasswordTouched(true);
      return;
    }

    if (newPassword !== confirmPassword) {
      setConfirmPasswordTouched(true);
      return;
    }

    setPasswordSaving(true);
    setCurrentPasswordError(null);
    setPasswordGeneralError(null);

    try {
      const res = await updatePlayerPasswordAction({
        currentPassword,
        newPassword,
        confirmPassword,
      });

      if (!res.ok) {
        if (
          res.error?.toLowerCase().includes("current password") ||
          res.fieldErrors?.currentPassword
        ) {
          setCurrentPasswordError(
            res.fieldErrors?.currentPassword?.[0] ?? res.error ?? "Current password is incorrect.",
          );
        } else {
          setPasswordGeneralError(res.error ?? "Failed to update password.");
        }
        setPasswordSaving(false);
        return;
      }

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setCurrentPasswordTouched(false);
      setNewPasswordTouched(false);
      setConfirmPasswordTouched(false);
      setCurrentPasswordError(null);
      setPasswordGeneralError(null);
      showToast(accountHasPassword ? "Password updated" : "Password set");
      setAccountHasPassword(true);
      refresh();
    } catch (err) {
      setPasswordGeneralError(err instanceof Error ? err.message : "Failed to update password.");
    } finally {
      setPasswordSaving(false);
    }
  };

  return {
    accountHasPassword,
    passwordSaving,
    passwordGeneralError,
    hasPasswordChanges,
    current: {
      value: currentPassword,
      visible: showCurrentPassword,
      error: showCurrentPasswordError ? currentPasswordError || "Current password is required." : null,
      change: (value: string) => {
        setCurrentPassword(value);
        setCurrentPasswordError(null);
        setPasswordGeneralError(null);
      },
      touch: () => setCurrentPasswordTouched(true),
      toggleVisible: () => setShowCurrentPassword((prev) => !prev),
    },
    next: {
      value: newPassword,
      visible: showNewPassword,
      error: showNewPasswordError ? "New password must be at least 10 characters." : null,
      change: (value: string) => {
        setNewPassword(value);
        setPasswordGeneralError(null);
      },
      touch: () => setNewPasswordTouched(true),
      toggleVisible: () => setShowNewPassword((prev) => !prev),
    },
    confirm: {
      value: confirmPassword,
      visible: showConfirmPassword,
      error: showConfirmPasswordError ? "Confirm password must match the new password." : null,
      change: (value: string) => {
        setConfirmPassword(value);
        setPasswordGeneralError(null);
      },
      touch: () => setConfirmPasswordTouched(true),
      toggleVisible: () => setShowConfirmPassword((prev) => !prev),
    },
    handleUpdatePassword,
  };
}

export type PasswordSettings = ReturnType<typeof usePasswordSettings>;
export type PasswordFieldState = PasswordSettings["current"];
