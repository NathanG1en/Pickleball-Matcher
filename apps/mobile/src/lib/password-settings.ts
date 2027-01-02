export interface PasswordDraft {
  readonly current: string;
  readonly next: string;
  readonly confirm: string;
}

/** What Settings › Account says about a password being typed, as `usePasswordSettings` does in the PWA. */
export function passwordDraftState({ current, next, confirm }: PasswordDraft, hasPassword: boolean) {
  const mismatch = confirm !== next;
  return {
    /** Shown once the player has left the field. */
    nextError: next && next.length < 10 ? "New password must be at least 10 characters." : null,
    /** Shown once as much is typed as in the first field. */
    confirmError: confirm && confirm.length >= next.length && mismatch ? "Confirm password must match the new password." : null,
    canSave: (!hasPassword || Boolean(current.trim())) && next.length >= 10 && !mismatch,
  };
}
