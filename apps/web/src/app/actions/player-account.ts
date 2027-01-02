"use server";
import { getGroupAccess } from "@/app/actions/group-access";

import { domainRefusal, guardAction, runAction, whenUniqueViolation } from "@/app/actions/action-result";
import type { ActionResult } from "@/app/actions/action-result";
import { cookies, headers } from "next/headers";
import { revalidatePath } from "next/cache";
import {
  getAccountRecovery,
  getActionRepository,
  getActivePlayerAccountId,
  getLoginThrottle,
  getPlayerAccountService,
  requirePlayer,
} from "@/app/actions/action-context";
import { PlayerAccountService } from "@/lib/domain/player-account-service";
import { RESET_REQUESTED_MESSAGE } from "@/lib/auth/account-recovery";
import { clientAddressFrom, lockedOutMessage, loginSubjectHash } from "@/lib/auth/login-throttle";
import type { DomainRepository } from "@/lib/domain/repositories";
import { createPlayerSession, PLAYER_SESSION_COOKIE, playerSessionCookieOptions } from "@/lib/auth/player-session";
import { clearGuestPlayer } from "@/lib/auth/guest-session";
import { clearPendingGoogleSignup, readPendingGoogleSignup } from "@/lib/auth/pending-google-signup";
import { isValidAvatarColor, isValidAvatarIcon } from "@/lib/domain/avatar";
import {
  completeGoogleSignupSchema,
  joinGroupInviteSchema,
  joinPublicGroupSchema,
  playerLoginSchema,
  playerSignupSchema,
  requestPasswordResetSchema,
  resetPasswordSchema,
  updatePlayerEmailSchema,
  updatePlayerGenderSchema,
  updatePlayerPasswordSchema,
  updatePlayerProfileSchema,
  updatePlayerUsernameSchema,
  verifyEmailSchema,
} from "@/lib/validation/group";

// The account rules live in lib/domain/player-account-service.ts (#288). These actions parse
// input and keep what belongs to the request: cookies, the sign-in throttle and page refreshes.
// Emailed codes and their limits are in lib/auth/account-recovery.ts, shared with /api/v1 (#352).
// A service refusal throws DomainError; actions that hide error details still show refusals
// through `onError: domainRefusal` (#289).

function getAppBaseUrl(): string {
  if (process.env.NEXT_PUBLIC_APP_URL) return process.env.NEXT_PUBLIC_APP_URL.replace(/\/$/, "");
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, "");
  if (process.env.URL) return process.env.URL.replace(/\/$/, "");
  return "http://localhost:3000";
}

export type PlayerActionResult<T = void> = ActionResult<T>;

/** A session cookie for an existing account, issued at its current session version (#220). */
async function sessionTokenForAccount(repository: DomainRepository, accountId: string): Promise<string> {
  return createPlayerSession(accountId, (await repository.getPlayerSessionVersion(accountId)) ?? 0);
}

/** Replaces this device's session cookie after the account's session version moved on. */
async function reissueSessionCookie(repository: DomainRepository, accountId: string): Promise<void> {
  const token = await sessionTokenForAccount(repository, accountId);
  try {
    (await cookies()).set(PLAYER_SESSION_COOKIE, token, playerSessionCookieOptions);
  } catch {
    // Non-request test contexts.
  }
}

/** The sign-in throttle subject for this request (outside a request, the address is "unknown"). */
async function loginThrottleSubject(identifier: string): Promise<string> {
  return loginSubjectHash(identifier, await clientAddress());
}

async function clientAddress(): Promise<string> {
  try {
    return clientAddressFrom(await headers());
  } catch {
    return "unknown";
  }
}

export async function playerSignupAction(input: unknown): Promise<PlayerActionResult<{ accountId: string }>> {
  // Counted before anything else: even a refused sign-up says whether an email is registered.
  const counted = await guardAction({ fallback: "Unable to create player account.", onError: domainRefusal }, async () => {
    await getAccountRecovery().limitSignup(await clientAddress());
    return { ok: true as const };
  });
  if (!counted.ok) return counted;

  const parsed = playerSignupSchema.safeParse(input);
  const submittedUsername =
    input && typeof input === "object" && "username" in input && typeof input.username === "string"
      ? input.username.trim().toLowerCase()
      : "";
  const submittedEmail =
    input && typeof input === "object" && "email" in input && typeof input.email === "string" && input.email.trim()
      ? input.email.trim().toLowerCase()
      : undefined;

  const usernameValidation = playerSignupSchema.shape.username.safeParse(submittedUsername);
  const service = getPlayerAccountService();
  let usernameTaken = false;
  let emailTaken = false;

  if (usernameValidation.success) {
    try {
      usernameTaken = await service.isUsernameTaken(submittedUsername);
    } catch {
      return { ok: false, error: "Unable to check username availability. Please try again." };
    }
  }

  if (submittedEmail) {
    try {
      emailTaken = await service.isEmailTaken(submittedEmail);
    } catch {
      return { ok: false, error: "Unable to check email availability. Please try again." };
    }
  }

  if (!parsed.success) {
    const fieldErrors = parsed.error.flatten().fieldErrors;
    if (usernameTaken) fieldErrors.username = ["That username is already taken."];
    if (emailTaken) fieldErrors.email = ["That email is already registered."];
    return { ok: false, error: "Please check your player details and try again.", fieldErrors };
  }
  if (Buffer.byteLength(parsed.data.password, "utf8") > 72) {
    const fieldErrors: Record<string, string[]> = { password: ["Password must be 72 bytes or fewer."] };
    if (usernameTaken) fieldErrors.username = ["That username is already taken."];
    if (emailTaken) fieldErrors.email = ["That email is already registered."];
    return { ok: false, error: "Please check your player details and try again.", fieldErrors };
  }

  return guardAction({
    fallback: "Unable to create player account.",
    onError: whenUniqueViolation({ ok: false, error: "That username or email is already taken.", fieldErrors: { username: ["That username is already taken."] } }),
  }, async () => {
    if (usernameTaken || emailTaken) {
      const fieldErrors: Record<string, string[]> = {};
      if (usernameTaken) fieldErrors.username = ["That username is already taken."];
      if (emailTaken) fieldErrors.email = ["That email is already registered."];
      return {
        ok: false,
        error: usernameTaken ? "That username is already taken." : "That email is already registered.",
        fieldErrors,
      };
    }
    const email = submittedEmail || null;
    const { accountId } = await getPlayerAccountService().signUp({ ...parsed.data, email });

    if (email) await getAccountRecovery().sendSignupCode({ email, password: parsed.data.password, name: parsed.data.name });

    const token = await createPlayerSession(accountId);
    try {
      (await cookies()).set(PLAYER_SESSION_COOKIE, token, playerSessionCookieOptions);
    } catch {
      // Non-request test contexts.
    }
    return { ok: true, data: { accountId } };
  });
}

/**
 * Creates the account for a first-time Google sign-in once the player has picked a username,
 * gender and skill level. The email is read from the signed pending sign-up cookie that the Google
 * return page set, so the browser can't choose which email the account gets.
 */
export async function completeGoogleSignupAction(input: unknown): Promise<PlayerActionResult<{ accountId: string }>> {
  const pending = await readPendingGoogleSignup();
  if (!pending) {
    return { ok: false, error: "Your Google sign-in timed out. Go back and choose Continue with Google again." };
  }
  const takenUsername = whenUniqueViolation({ ok: false, error: "That username is already taken.", fieldErrors: { username: ["That username is already taken."] } });
  return runAction(input, {
    schema: completeGoogleSignupSchema,
    invalid: { message: "Please check your player details and try again.", fieldErrors: true },
    fallback: "Couldn't create your account. Please try again.",
    hideErrorDetails: true,
    onError: (error) => domainRefusal(error) ?? takenUsername(error),
  }, async (data) => {
    // Someone may have taken the email (or username) since Google sign-in started.
    const { accountId, existing } = await getPlayerAccountService().completeGoogleSignup(pending.email, data);
    await clearPendingGoogleSignup();
    const token = existing
      ? await sessionTokenForAccount(getActionRepository(), accountId)
      : await createPlayerSession(accountId);
    (await cookies()).set(PLAYER_SESSION_COOKIE, token, playerSessionCookieOptions);
    return { ok: true, data: { accountId } };
  });
}

export async function playerLoginAction(input: unknown): Promise<PlayerActionResult<{ accountId: string }>> {
  return runAction(input, {
    schema: playerLoginSchema,
    invalid: "Enter a valid username or email and password.",
    fallback: "Unable to sign in. Check your username or email and password.",
    hideErrorDetails: true,
  }, async (values) => {
    const rawIdentifier = (
      values.identifier ??
      values.email ??
      values.username ??
      ""
    ).trim().toLowerCase();
    const repository = getActionRepository();
    // Repeated failures for this identifier from this client are throttled (#220). The
    // throttle never blocks sign-in on its own failure: it only ever adds a lockout.
    const throttle = getLoginThrottle();
    const subject = await loginThrottleSubject(rawIdentifier);
    const throttleRecord = async (outcome: "check" | "failure" | "success") => {
      try {
        return await throttle.record(subject, outcome);
      } catch (error) {
        console.error("[auth] Sign-in throttle unavailable:", error);
        return { allowed: true, retryAfterSeconds: 0 };
      }
    };
    const gate = await throttleRecord("check");
    if (!gate.allowed) return { ok: false, error: lockedOutMessage(gate.retryAfterSeconds) };

    const account = await getPlayerAccountService().authenticate(rawIdentifier, values.password);
    if (!account) {
      const after = await throttleRecord("failure");
      if (!after.allowed) return { ok: false, error: lockedOutMessage(after.retryAfterSeconds) };
      return { ok: false, error: "Unable to sign in. Check your username or email and password." };
    }
    await throttleRecord("success");
    const token = await sessionTokenForAccount(repository, account.id);
    try {
      (await cookies()).set(PLAYER_SESSION_COOKIE, token, playerSessionCookieOptions);
    } catch {
      // Non-request test contexts.
    }
    return { ok: true, data: { accountId: account.id } };
  });
}

export async function playerLogoutAction(): Promise<PlayerActionResult> {
  try {
    (await cookies()).delete(PLAYER_SESSION_COOKIE);
  } catch {
    // Non-request test contexts.
  }
  return { ok: true, data: undefined };
}

export async function updatePlayerProfileAction(input: unknown): Promise<PlayerActionResult> {
  return runAction(input, {
    schema: updatePlayerProfileSchema,
    invalid: "Enter a display name.",
    fallback: "Unable to update your profile.",
    hideErrorDetails: true,
  }, async (values) => {
    await getPlayerAccountService().updateProfile(await requirePlayer(), values);
    return { ok: true, data: undefined };
  });
}

export async function updatePlayerGenderAction(input: unknown): Promise<PlayerActionResult<{ gender: "male" | "female" }>> {
  return runAction(input, {
    schema: updatePlayerGenderSchema,
    invalid: "Select a valid gender.",
    fallback: "Unable to update your gender.",
    hideErrorDetails: true,
  }, async (values) => {
    await getPlayerAccountService().updateGender(await requirePlayer(), values.gender);
    return { ok: true, data: { gender: values.gender } };
  });
}

export async function updatePlayerAvatarAction(input: unknown): Promise<
  PlayerActionResult<{ avatarColor: string | null; avatarIcon: string | null }>
> {
  if (!input || typeof input !== "object") {
    return { ok: false, error: "Invalid avatar selection." };
  }
  const rawColor = "avatarColor" in input ? input.avatarColor : null;
  const rawIcon = "avatarIcon" in input ? input.avatarIcon : null;
  const avatarColor = rawColor === null || rawColor === undefined || rawColor === "" ? null : String(rawColor);
  const avatarIcon = rawIcon === null || rawIcon === undefined || rawIcon === "" ? null : String(rawIcon);

  if (avatarColor !== null && !isValidAvatarColor(avatarColor)) {
    return { ok: false, error: "Select a valid background color." };
  }
  if (avatarIcon !== null && !isValidAvatarIcon(avatarIcon)) {
    return { ok: false, error: "Select a valid avatar icon." };
  }

  return guardAction({
    fallback: "Unable to update your avatar.",
    hideErrorDetails: true,
  }, async () => {
    await getPlayerAccountService().updateAvatar(await requirePlayer(), avatarColor, avatarIcon);
    return { ok: true, data: { avatarColor, avatarIcon } };
  });
}

export async function updatePlayerUsernameAction(input: unknown): Promise<PlayerActionResult<{ username: string }>> {
  const raw =
    input && typeof input === "object" && "username" in input && typeof input.username === "string"
      ? input.username.replace(/^@/, "").trim()
      : typeof input === "string"
      ? input.replace(/^@/, "").trim()
      : "";
  return runAction({ username: raw }, {
    schema: updatePlayerUsernameSchema,
    invalid: "Username must be 3 to 24 letters, numbers, or underscores.",
    fallback: "Unable to update username.",
    onError: whenUniqueViolation({ ok: false, error: "That username is already taken." }),
  }, async (data) => {
    const username = await getPlayerAccountService().changeUsername(await requirePlayer(), data.username);
    return { ok: true, data: { username } };
  });
}

export async function checkUsernameAvailabilityAction(input: unknown): Promise<{ available: boolean }> {
  const raw =
    input && typeof input === "object" && "username" in input && typeof input.username === "string"
      ? input.username.replace(/^@/, "").trim()
      : typeof input === "string"
      ? input.replace(/^@/, "").trim()
      : "";
  const normalized = raw.toLowerCase();
  if (!normalized) {
    return { available: true };
  }
  try {
    const accountId = await getActivePlayerAccountId();
    return { available: await getPlayerAccountService().isUsernameAvailable(accountId, normalized) };
  } catch {
    return { available: true };
  }
}

export async function joinPublicGroupAction(input: unknown): Promise<PlayerActionResult<{ groupId: string }>> {
  return runAction(input, {
    schema: joinPublicGroupSchema,
    invalid: "Choose a valid group.",
    fallback: "Unable to join this group. Please sign in and try again.",
    hideErrorDetails: true,
    onError: domainRefusal,
  }, async (values) => {
    await getPlayerAccountService().joinPublicGroup(await requirePlayer(), values.groupId);
    return { ok: true, data: { groupId: values.groupId } };
  });
}

export async function leavePublicGroupAction(input: unknown): Promise<PlayerActionResult<{ groupId: string }>> {
  return runAction(input, {
    schema: joinPublicGroupSchema,
    invalid: "Choose a valid group.",
    fallback: "Unable to leave this group. Please sign in and try again.",
    hideErrorDetails: true,
    onError: domainRefusal,
  }, async (values) => {
    const accountId = await requirePlayer();
    const group = await getActionRepository().getGroup(values.groupId);
    const access = await getGroupAccess(values.groupId, { group, accountId });
    await getPlayerAccountService().leaveGroup(access, accountId, values.groupId);
    return { ok: true, data: { groupId: values.groupId } };
  });
}

export async function joinGroupViaInviteAction(input: unknown): Promise<PlayerActionResult<{ groupId: string }>> {
  return runAction(input, {
    schema: joinGroupInviteSchema,
    invalid: "Choose a valid group.",
    fallback: "Unable to join this group. Please sign in and try again.",
    hideErrorDetails: true,
    onError: domainRefusal,
  }, async (values) => {
    await getPlayerAccountService().joinGroupViaInvite(await requirePlayer(), values.groupId);
    revalidatePath(`/g/${values.groupId}`);
    revalidatePath(`/g/${values.groupId}/join`);
    revalidatePath("/players");
    revalidatePath("/players/groups");
    return { ok: true, data: { groupId: values.groupId } };
  });
}

export async function clearGuestSessionAction(
  input: unknown,
): Promise<PlayerActionResult<{ groupId: string }>> {
  return runAction(input, {
    schema: joinPublicGroupSchema,
    invalid: "Choose a valid group.",
    fallback: "Couldn't switch guest. Please try again.",
  }, async (data) => {
    await clearGuestPlayer(data.groupId);
    revalidatePath(`/g/${data.groupId}`);
    revalidatePath(`/g/${data.groupId}/join`);
    return { ok: true, data: { groupId: data.groupId } };
  });
}

export async function requestPasswordResetAction(
  input: unknown,
): Promise<PlayerActionResult<{ message: string; localDevUrl?: string }>> {
  return runAction(input, {
    schema: requestPasswordResetSchema,
    invalid: "Enter a valid username or email address.",
    fallback: "Unable to process password reset request right now.",
    hideErrorDetails: true,
    onError: domainRefusal,
  }, async (data) => {
    const reset = await getAccountRecovery().requestReset(data.identifier, await clientAddress());
    return {
      ok: true,
      data: {
        message: RESET_REQUESTED_MESSAGE,
        localDevUrl: reset && process.env.NODE_ENV !== "production"
          ? `${getAppBaseUrl()}/reset-password?token=${reset.rawToken}`
          : undefined,
      },
    };
  });
}

export async function resetPasswordAction(input: unknown): Promise<PlayerActionResult<{ success: boolean }>> {
  return runAction(input, {
    schema: resetPasswordSchema,
    invalid: "Password must be at least 10 characters.",
    fallback: "Unable to reset password. Please try again.",
    hideErrorDetails: true,
    onError: domainRefusal,
  }, async (data) => {
    // Read before the reset moves the session version on.
    const signedInAs = await getActivePlayerAccountId();
    const accountId = await getAccountRecovery().resetPassword(data, signedInAs, await clientAddress());
    // A reset signs every other device out (#220); a device already signed in to this account stays in.
    if (signedInAs === accountId) await reissueSessionCookie(getActionRepository(), accountId);
    return { ok: true, data: { success: true } };
  });
}

export async function updatePlayerEmailAction(
  input: unknown,
): Promise<PlayerActionResult<{ email: string; verificationRequired?: boolean; verificationToken?: string; localDevUrl?: string }>> {
  return runAction(input, {
    schema: updatePlayerEmailSchema,
    invalid: { firstIssue: "Enter a valid email address.", fieldErrors: true },
    fallback: "Unable to update email.",
  }, async (data) => {
    const accountId = await requirePlayer();
    const { email, account, verification } = await getAccountRecovery().changeEmail(accountId, data.email);
    try {
      revalidatePath("/players");
      if (account?.username) {
        revalidatePath(`/players/${encodeURIComponent(account.username)}`);
      }
    } catch {
      // Non-request test contexts.
    }

    const localDevUrl =
      process.env.NODE_ENV !== "production"
        ? `${getAppBaseUrl()}/verify-email?token=${verification.rawToken}`
        : undefined;

    return {
      ok: true,
      data: {
        email,
        verificationRequired: true,
        verificationToken: process.env.NODE_ENV === "test" ? verification.rawToken : undefined,
        localDevUrl,
      },
    };
  });
}

export const updateRecoveryEmailAction = updatePlayerEmailAction;

export async function resendVerificationEmailAction(): Promise<
  PlayerActionResult<{ email: string; verificationToken?: string; localDevUrl?: string }>
> {
  return guardAction({ fallback: "Unable to resend verification email." }, async () => {
    const accountId = await requirePlayer();
    const { email, verification } = await getAccountRecovery().resendCode(accountId);

    const localDevUrl =
      process.env.NODE_ENV !== "production"
        ? `${getAppBaseUrl()}/verify-email?token=${verification.rawToken}`
        : undefined;

    return {
      ok: true,
      data: {
        email,
        verificationToken: process.env.NODE_ENV === "test" ? verification.rawToken : undefined,
        localDevUrl,
      },
    };
  });
}

export async function verifyEmailAction(
  input: unknown,
): Promise<PlayerActionResult<{ email: string }>> {
  return runAction(input, {
    schema: verifyEmailSchema,
    invalid: "Invalid verification link.",
    fallback: "Unable to verify email.",
    hideErrorDetails: true,
    onError: domainRefusal,
  }, async (data) => {
    const signedInAs = data.email ? null : await getActivePlayerAccountId();
    const email = await getAccountRecovery().verifyEmail(data, signedInAs, await clientAddress());
    revalidateAfterVerification();
    return { ok: true, data: { email } };
  });
}

function revalidateAfterVerification(): void {
  try {
    revalidatePath("/players");
    revalidatePath("/");
  } catch {
    // Non-request test contexts.
  }
}

export async function updatePlayerPasswordAction(
  input: unknown,
): Promise<PlayerActionResult<void>> {
  return runAction(input, {
    schema: updatePlayerPasswordSchema,
    invalid: { firstIssue: "Please check password requirements.", fieldErrors: true },
    fallback: "Unable to update password.",
  }, async (data): Promise<PlayerActionResult<void>> => {
    PlayerAccountService.checkPasswordLength(data.newPassword, "newPassword");
    const accountId = await requirePlayer();
    await getPlayerAccountService().changePassword(accountId, data.currentPassword, data.newPassword);
    // The change signs other devices out (#220); keep this device signed in.
    await reissueSessionCookie(getActionRepository(), accountId);
    return { ok: true, data: undefined };
  });
}

export async function updateUiPreferencesAction(
  input: unknown,
): Promise<PlayerActionResult<import("@/lib/preferences/ui-preferences").ResolvedUiPreferences>> {
  const { uiPreferencesPatchSchema } = await import("@/lib/preferences/ui-preferences");
  return runAction(input, {
    schema: uiPreferencesPatchSchema,
    invalid: "Invalid UI preferences update.",
    fallback: "Unable to update preferences.",
  }, async (data) => {
    const updated = await getPlayerAccountService().updateUiPreferences(await getActivePlayerAccountId(), data);
    if (data.markRecapYearSeen !== undefined || data.markRecapYearOpened !== undefined) {
      revalidatePath("/");
    }
    if (data.markRecapYearOpened !== undefined) {
      revalidatePath("/players");
      revalidatePath("/players/[username]", "page");
    }
    return { ok: true, data: updated };
  });
}

