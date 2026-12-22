"use server";
import { can, getGroupAccess } from "@/app/actions/group-access";

import { guardAction, runAction, whenUniqueViolation } from "@/app/actions/action-result";
import type { ActionResult } from "@/app/actions/action-result";
import { publicErrorMessage } from "@/lib/errors/public-error";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { compare, hash } from "bcryptjs";
import { cookies, headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { getActionRepository, getActivePlayerAccountId, getLoginThrottle, requirePlayer } from "@/app/actions/action-context";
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
import {
  isNeonAuthConfigured,
  neonResetPasswordWithOtp,
  neonSendPasswordResetOtp,
  neonTriggerEmailVerification,
  neonVerifyEmailOtp,
} from "@/lib/auth/neon-auth";

const PASSWORD_HASH_COST = 12;
const DUMMY_PASSWORD_HASH = "$2b$12$yoKkl6R41eRMnWhvkZXPwee8aIS8qKjN5GbU0DiCsria7Dpjo5rDC";
const DEFAULT_RATING = { beginner: 900, intermediate: 1_000, advanced: 1_100 } as const;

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
  try {
    return loginSubjectHash(identifier, clientAddressFrom(await headers()));
  } catch {
    return loginSubjectHash(identifier, "unknown");
  }
}

export async function playerSignupAction(input: unknown): Promise<PlayerActionResult<{ accountId: string }>> {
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
  const repository = getActionRepository();
  let usernameTaken = false;
  let emailTaken = false;

  if (usernameValidation.success) {
    try {
      usernameTaken = Boolean(await repository.getPlayerAccountByUsername(submittedUsername));
    } catch {
      return { ok: false, error: "Unable to check username availability. Please try again." };
    }
  }

  if (submittedEmail) {
    try {
      emailTaken = Boolean(await repository.getPlayerAccountByEmail(submittedEmail));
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

  const username = parsed.data.username.toLowerCase();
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
    const accountId = `usr_${randomUUID().replace(/-/g, "").slice(0, 16)}`;
    const emailToSave = submittedEmail || null;
    const account = {
      id: accountId,
      username,
      name: parsed.data.name,
      gender: parsed.data.gender,
      passwordHash: await hash(parsed.data.password, PASSWORD_HASH_COST),
      skillLevel: parsed.data.skillLevel,
      initialRating: parsed.data.customRating ? parsed.data.initialRating : DEFAULT_RATING[parsed.data.skillLevel],
      email: emailToSave,
      emailVerified: false,
      createdAt: new Date(),
    };
    const rawToken = randomBytes(32).toString("hex");
    const tokenHash = createHash("sha256").update(rawToken).digest("hex");
    // The account and its first verification link are created together (#225).
    await repository.transaction(async (transaction) => {
      await transaction.createPlayerAccount(account);
      if (emailToSave) {
        await transaction.createEmailVerificationToken({
            id: `evt_${randomUUID().replace(/-/g, "").slice(0, 16)}`,
            accountId,
            email: emailToSave,
            tokenHash,
            expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000), // 24 hours
            createdAt: new Date(),
          });
      }
    });
    // Best effort, outside the transaction: a failed write here must not undo the signup.
    const { DEFAULT_UI_PREFERENCES } = await import("@/lib/preferences/ui-preferences");
    await repository
      .updatePlayerAccountUiPreferences(accountId, {
        ...DEFAULT_UI_PREFERENCES,
        onboardingStatus: "pending",
      })
      .catch(() => {});

    if (emailToSave) {

      if (isNeonAuthConfigured()) {
        await neonTriggerEmailVerification({
          email: emailToSave,
          password: parsed.data.password,
          name: parsed.data.name,
        }).catch(() => {});
      }
    }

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
  return runAction(input, {
    schema: completeGoogleSignupSchema,
    invalid: { message: "Please check your player details and try again.", fieldErrors: true },
    fallback: "Couldn't create your account. Please try again.",
    hideErrorDetails: true,
    onError: whenUniqueViolation({ ok: false, error: "That username is already taken.", fieldErrors: { username: ["That username is already taken."] } }),
  }, async (data) => {
    const repository = getActionRepository();
    const username = data.username.toLowerCase();

    // Someone may have taken the email (or username) since Google sign-in started.
    const existingForEmail = await repository.getPlayerAccountByEmail(pending.email);
    if (existingForEmail) {
      await clearPendingGoogleSignup();
      const token = await sessionTokenForAccount(repository, existingForEmail.id);
      (await cookies()).set(PLAYER_SESSION_COOKIE, token, playerSessionCookieOptions);
      return { ok: true, data: { accountId: existingForEmail.id } };
    }
    if (await repository.getPlayerAccountByUsername(username)) {
      return { ok: false, error: "That username is already taken.", fieldErrors: { username: ["That username is already taken."] } };
    }

    const accountId = `usr_${randomUUID().replace(/-/g, "").slice(0, 16)}`;
    await repository.createPlayerAccount({
      id: accountId,
      username,
      name: data.name,
      gender: data.gender,
      passwordHash: null,
      skillLevel: data.skillLevel,
      initialRating: data.initialRating,
      email: pending.email,
      emailVerified: true,
      createdAt: new Date(),
    });
    const { DEFAULT_UI_PREFERENCES } = await import("@/lib/preferences/ui-preferences");
    await repository
      .updatePlayerAccountUiPreferences(accountId, {
        ...DEFAULT_UI_PREFERENCES,
        onboardingStatus: "pending",
      })
      .catch(() => {});
    await clearPendingGoogleSignup();
    const token = await createPlayerSession(accountId);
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

    let account = await repository.getPlayerAccountByUsername(rawIdentifier);
    if (!account) {
      account = await repository.getPlayerAccountByEmail(rawIdentifier);
    }
    const validPassword = await compare(values.password, account?.passwordHash ?? DUMMY_PASSWORD_HASH);
    if (!account || !validPassword) {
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
    const accountId = await requirePlayer();
    const repository = getActionRepository();
    const existing = await repository.getPlayerAccount(accountId);
    // Save the whole profile or none of it (#225).
    await repository.transaction(async (transaction) => {
      if (values.name !== undefined && (!existing || existing.name !== values.name)) {
        await transaction.updatePlayerAccountName(accountId, values.name);
      }
      if (values.gender !== undefined && (!existing || existing.gender !== values.gender)) {
        await transaction.updatePlayerAccountGender(accountId, values.gender);
      }
    });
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
    const accountId = await requirePlayer();
    const repository = getActionRepository();
    const existing = await repository.getPlayerAccount(accountId);
    if (existing && existing.gender === values.gender) {
      return { ok: true, data: { gender: values.gender } };
    }
    await repository.updatePlayerAccountGender(accountId, values.gender);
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
    const accountId = await requirePlayer();
    const repository = getActionRepository();
    await repository.updatePlayerAccountAvatar(accountId, avatarColor, avatarIcon);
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
    const username = data.username.toLowerCase();

    const accountId = await requirePlayer();
    const repository = getActionRepository();
    const existing = await repository.getPlayerAccountByUsername(username);
    if (existing && existing.id !== accountId) {
      return { ok: false, error: "That username is already taken." };
    }
    await repository.updatePlayerAccountUsername(accountId, username);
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
    const repository = getActionRepository();
    const existing = await repository.getPlayerAccountByUsername(normalized);
    if (existing && existing.id !== accountId) {
      return { available: false };
    }
    return { available: true };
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
  }, async (values) => {
    const accountId = await requirePlayer();
    const player = await getActionRepository().joinPublicGroup(accountId, values.groupId);
    if (!player) return { ok: false, error: "This group is private or no longer available." };
    return { ok: true, data: { groupId: values.groupId } };
  });
}

export async function leavePublicGroupAction(input: unknown): Promise<PlayerActionResult<{ groupId: string }>> {
  return runAction(input, {
    schema: joinPublicGroupSchema,
    invalid: "Choose a valid group.",
    fallback: "Unable to leave this group. Please sign in and try again.",
    hideErrorDetails: true,
  }, async (values) => {
    const accountId = await requirePlayer();
    const repository = getActionRepository();
    const group = await repository.getGroup(values.groupId);
    if ((await can(await getGroupAccess(values.groupId, { group, accountId }), "host")).allowed) {
      return { ok: false, error: "Hosts cannot leave their own group." };
    }
    const left = await repository.leavePublicGroup(accountId, values.groupId);
    if (!left) return { ok: false, error: "You are no longer a member of this group." };
    return { ok: true, data: { groupId: values.groupId } };
  });
}

export async function joinGroupViaInviteAction(input: unknown): Promise<PlayerActionResult<{ groupId: string }>> {
  return runAction(input, {
    schema: joinGroupInviteSchema,
    invalid: "Choose a valid group.",
    fallback: "Unable to join this group. Please sign in and try again.",
    hideErrorDetails: true,
  }, async (values) => {
    const accountId = await requirePlayer();
    const repository = getActionRepository();
    const group = await repository.getGroup(values.groupId);
    if (!group) return { ok: false, error: "This group does not exist." };
    const player = await repository.addPlayerToGroup(accountId, values.groupId);
    if (!player) return { ok: false, error: "Unable to join this group." };
    revalidatePath(`/g/${values.groupId}`);
    revalidatePath(`/g/${values.groupId}/join`);
    revalidatePath(`/g/${values.groupId}/players`);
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
  }, async (data) => {
    const identifier = data.identifier.toLowerCase();

    const repository = getActionRepository();
    let account = await repository.getPlayerAccountByUsername(identifier);
    if (!account && identifier.includes("@")) {
      account = await repository.getPlayerAccountByEmail(identifier);
    }

    let localDevUrl: string | undefined;

    if (account && account.email) {
      if (isNeonAuthConfigured()) {
        const otpRes = await neonSendPasswordResetOtp(account.email).catch((err) => ({
          success: false,
          error: publicErrorMessage(err, "Network error"),
        }));
        if (!otpRes.success) {
          console.error("[Neon Auth] Password reset OTP failed:", otpRes.error);
        }
      }

      const rawToken = randomBytes(32).toString("hex");
      const tokenHash = createHash("sha256").update(rawToken).digest("hex");
      const accountIdForReset = account.id;
      // Replace older links with the new one in one step (#225).
      await repository.transaction(async (transaction) => {
        await transaction.deletePasswordResetTokensForAccount(accountIdForReset);
        await transaction.createPasswordResetToken({
          id: `rst_${randomUUID().replace(/-/g, "").slice(0, 16)}`,
          accountId: accountIdForReset,
          tokenHash,
          expiresAt: new Date(Date.now() + 60 * 60 * 1000), // 1 hour
          createdAt: new Date(),
        });
      });

      if (process.env.NODE_ENV !== "production") {
        localDevUrl = `${getAppBaseUrl()}/reset-password?token=${rawToken}`;
      }
    } else if (identifier.includes("@")) {
      if (isNeonAuthConfigured()) {
        await neonSendPasswordResetOtp(identifier).catch(() => {});
      }
    }

    return {
      ok: true,
      data: {
        message: "If an account with a recovery email matches that username or email address, we've sent a 6-digit reset code.",
        localDevUrl,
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
  }, async (data) => {
    if (Buffer.byteLength(data.password, "utf8") > 72) {
      return { ok: false, error: "Password must be 72 bytes or fewer." };
    }

    const repository = getActionRepository();
    const tokenHash = createHash("sha256").update(data.token).digest("hex");
    const tokenRecord = await repository.getPasswordResetToken(tokenHash);

    if (tokenRecord) {
      if (new Date() > tokenRecord.expiresAt) {
        return { ok: false, error: "This reset code or link is invalid or has expired. Please request a new one." };
      }
      const newHash = await hash(data.password, PASSWORD_HASH_COST);
      const signedInAsTarget = (await getActivePlayerAccountId()) === tokenRecord.accountId;
      // Spend the link and change the password together (#225): only the request that
      // actually deletes the token changes the password, and a failure undoes both.
      const used = await repository.transaction(async (transaction) => {
        if (!(await transaction.deletePasswordResetToken(tokenRecord.id))) return false;
        await transaction.updatePlayerAccountPassword(tokenRecord.accountId, newHash);
        return true;
      });
      if (!used) {
        return { ok: false, error: "This reset code or link is invalid or has expired. Please request a new one." };
      }
      // A reset signs every other device out (#220); a device already signed in to this account stays in.
      if (signedInAsTarget) await reissueSessionCookie(repository, tokenRecord.accountId);
      return { ok: true, data: { success: true } };
    }

    if (isNeonAuthConfigured()) {
      let targetEmail = data.email?.trim().toLowerCase();
      let targetAccountId: string | undefined;
      if (targetEmail) {
        const acc = await repository.getPlayerAccountByEmail(targetEmail);
        targetAccountId = acc?.id;
      } else {
        const activeId = await getActivePlayerAccountId();
        if (activeId) {
          const acc = await repository.getPlayerAccount(activeId);
          targetEmail = acc?.email?.trim().toLowerCase() || undefined;
          targetAccountId = activeId;
        }
      }

      if (targetEmail && targetAccountId) {
        const neonRes = await neonResetPasswordWithOtp({
          email: targetEmail,
          otp: data.token,
          password: data.password,
        });
        if (neonRes.success) {
          const newHash = await hash(data.password, PASSWORD_HASH_COST);
          const signedInAsTarget = (await getActivePlayerAccountId()) === targetAccountId;
          await repository.updatePlayerAccountPassword(targetAccountId, newHash);
          if (signedInAsTarget) await reissueSessionCookie(repository, targetAccountId);
          return { ok: true, data: { success: true } };
        }
        console.error("[Neon Auth] Password reset verification failed:", neonRes.error);
        return {
          ok: false,
          error: neonRes.error || "Invalid or expired reset code. Please request a new one.",
        };
      }
    }

    return { ok: false, error: "This reset code or link is invalid or has expired. Please request a new one." };
  });
}

export async function updatePlayerEmailAction(
  input: unknown,
): Promise<PlayerActionResult<{ email: string; verificationRequired?: boolean; verificationToken?: string; localDevUrl?: string }>> {
  return runAction(input, {
    schema: updatePlayerEmailSchema,
    invalid: { firstIssue: "Enter a valid email address.", fieldErrors: true },
    fallback: "Unable to update email.",
    onError: whenUniqueViolation({ ok: false, error: "That email is already registered to another account.", fieldErrors: { email: ["That email is already registered to another account."] } }),
  }, async (data) => {
    const email = data.email.trim().toLowerCase();

    const accountId = await requirePlayer();
    const repository = getActionRepository();
    const existing = await repository.getPlayerAccountByEmail(email);
    if (existing && existing.id !== accountId) {
      return {
        ok: false,
        error: "That email is already registered to another account.",
        fieldErrors: { email: ["That email is already registered to another account."] },
      };
    }
    const currentAccount = await repository.getPlayerAccount(accountId);
    const isSameEmail = currentAccount?.email?.trim().toLowerCase() === email;
    if (isSameEmail) {
      return {
        ok: false,
        error: "New email address must be different from current email address.",
        fieldErrors: { email: ["New email address must be different from current email address."] },
      };
    }

    const rawToken = randomBytes(32).toString("hex");
    const tokenHash = createHash("sha256").update(rawToken).digest("hex");
    // Replace the verification links and change the email in one step (#225), and
    // send the email only after it commits: a taken address leaves nothing behind.
    await repository.transaction(async (transaction) => {
      await transaction.deleteEmailVerificationTokensForAccount(accountId);
      await transaction.createEmailVerificationToken({
        id: `evt_${randomUUID().replace(/-/g, "").slice(0, 16)}`,
        accountId,
        email,
        tokenHash,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000), // 24 hours
        createdAt: new Date(),
      });
      // Update email and reset verification status to false (must be re-verified)
      await transaction.updatePlayerAccountEmail(accountId, email, false);
    });

    // Dispatch Neon recovery / verification email
    if (isNeonAuthConfigured()) {
      await neonTriggerEmailVerification({
        email,
        name: currentAccount?.name,
      }).catch(() => {});
    }
    try {
      revalidatePath("/players");
      if (currentAccount?.username) {
        revalidatePath(`/players/${encodeURIComponent(currentAccount.username)}`);
      }
    } catch {
      // Non-request test contexts.
    }

    const localDevUrl =
      process.env.NODE_ENV !== "production"
        ? `${getAppBaseUrl()}/verify-email?token=${rawToken}`
        : undefined;

    return {
      ok: true,
      data: {
        email,
        verificationRequired: true,
        verificationToken: process.env.NODE_ENV === "test" ? rawToken : undefined,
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
    const repository = getActionRepository();
    const account = await repository.getPlayerAccount(accountId);
    if (!account?.email) {
      return { ok: false, error: "No recovery email attached to this account." };
    }

    const rawToken = randomBytes(32).toString("hex");
    const tokenHash = createHash("sha256").update(rawToken).digest("hex");
    const verificationEmail = account.email;
    // Replace older links with the new one in one step (#225).
    await repository.transaction(async (transaction) => {
      await transaction.deleteEmailVerificationTokensForAccount(accountId);
      await transaction.createEmailVerificationToken({
        id: `evt_${randomUUID().replace(/-/g, "").slice(0, 16)}`,
        accountId,
        email: verificationEmail,
        tokenHash,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000), // 24 hours
        createdAt: new Date(),
      });
    });

    // Dispatch Neon verification / recovery email
    if (isNeonAuthConfigured()) {
      await neonTriggerEmailVerification({
        email: account.email,
        name: account.name,
      }).catch(() => {});
    }

    const localDevUrl =
      process.env.NODE_ENV !== "production"
        ? `${getAppBaseUrl()}/verify-email?token=${rawToken}`
        : undefined;

    return {
      ok: true,
      data: {
        email: account.email,
        verificationToken: process.env.NODE_ENV === "test" ? rawToken : undefined,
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
  }, async (data) => {
    const repository = getActionRepository();
    const tokenHash = createHash("sha256").update(data.token).digest("hex");
    const tokenRecord = await repository.getEmailVerificationToken(tokenHash);

    // Spend the link and verify the email together (#225), so a link works once.
    const verified = tokenRecord && new Date() <= tokenRecord.expiresAt &&
      await repository.transaction(async (transaction) => {
        if (!(await transaction.deleteEmailVerificationToken(tokenRecord.id))) return false;
        await transaction.updatePlayerAccountEmail(tokenRecord.accountId, tokenRecord.email, true);
        return true;
      });
    if (tokenRecord && verified) {

      try {
        revalidatePath("/players");
        revalidatePath("/");
      } catch {
        // Non-request test contexts.
      }
      return { ok: true, data: { email: tokenRecord.email } };
    }

    // Fallback: Verify Neon Auth 6-digit OTP code
    if (isNeonAuthConfigured()) {
      let targetEmail = data.email;
      let targetAccountId: string | undefined;
      if (targetEmail) {
        const acc = await repository.getPlayerAccountByEmail(targetEmail);
        targetAccountId = acc?.id;
      } else {
        const activeId = await getActivePlayerAccountId();
        if (activeId) {
          const acc = await repository.getPlayerAccount(activeId);
          targetEmail = acc?.email || undefined;
          targetAccountId = activeId;
        }
      }

      if (targetEmail) {
        const neonRes = await neonVerifyEmailOtp({
          email: targetEmail,
          otp: data.token,
        });
        if (neonRes.success) {
          if (targetAccountId) {
            await repository.updatePlayerAccountEmail(targetAccountId, targetEmail, true);
          }
          try {
            revalidatePath("/players");
            revalidatePath("/");
          } catch {
            // Non-request test contexts.
          }
          return { ok: true, data: { email: targetEmail } };
        }
      }
    }



    return { ok: false, error: "This email verification link is invalid or has expired." };
  });
}

export async function updatePlayerPasswordAction(
  input: unknown,
): Promise<PlayerActionResult<void>> {
  return runAction(input, {
    schema: updatePlayerPasswordSchema,
    invalid: { firstIssue: "Please check password requirements.", fieldErrors: true },
    fallback: "Unable to update password.",
  }, async (data): Promise<PlayerActionResult<void>> => {
    if (Buffer.byteLength(data.newPassword, "utf8") > 72) {
      return {
        ok: false,
        error: "Password must be 72 bytes or fewer.",
        fieldErrors: { newPassword: ["Password must be 72 bytes or fewer."] },
      };
    }

    const accountId = await requirePlayer();
    const repository = getActionRepository();
    const account = await repository.getPlayerAccount(accountId);
    if (!account) {
      return { ok: false, error: "Player account not found." };
    }

    if (account.passwordHash) {
      if (!data.currentPassword) {
        return {
          ok: false,
          error: "Current password is required.",
          fieldErrors: { currentPassword: ["Current password is required."] },
        };
      }
      const isMatch = await compare(data.currentPassword, account.passwordHash);
      if (!isMatch) {
        return {
          ok: false,
          error: "Current password is incorrect.",
          fieldErrors: { currentPassword: ["Current password is incorrect."] },
        };
      }
    }

    const newHash = await hash(data.newPassword, PASSWORD_HASH_COST);
    await repository.updatePlayerAccountPassword(accountId, newHash);
    // The change signs other devices out (#220); keep this device signed in.
    await reissueSessionCookie(repository, accountId);
    return { ok: true, data: undefined };
  });
}

export async function updateUiPreferencesAction(
  input: unknown,
): Promise<PlayerActionResult<import("@/lib/preferences/ui-preferences").ResolvedUiPreferences>> {
  const { uiPreferencesPatchSchema, parseUiPreferences, mergeUiPreferences } = await import(
    "@/lib/preferences/ui-preferences"
  );
  return runAction(input, {
    schema: uiPreferencesPatchSchema,
    invalid: "Invalid UI preferences update.",
    fallback: "Unable to update preferences.",
  }, async (data) => {
    const accountId = await getActivePlayerAccountId();
    if (!accountId) {
      return { ok: false, error: "Not signed in." };
    }
    const repository = getActionRepository();
    const account = await repository.getPlayerAccount(accountId);
    if (!account) {
      return { ok: false, error: "Player account not found." };
    }
    const current = parseUiPreferences(account.uiPreferences);
    const updated = mergeUiPreferences(current, data);
    await repository.updatePlayerAccountUiPreferences(accountId, updated);
    if (data.markRecapYearSeen !== undefined) {
      revalidatePath("/");
    }
    return { ok: true, data: updated };
  });
}
