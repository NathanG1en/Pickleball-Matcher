"use server";

import { publicErrorMessage } from "@/lib/errors/public-error";
import { createHash, randomBytes, randomUUID } from "node:crypto";
import { compare, hash } from "bcryptjs";
import { cookies, headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { getActionRepository, getActivePlayerAccountId, getLoginThrottle, requirePlayer } from "@/app/actions/action-context";
import { clientAddressFrom, lockedOutMessage, loginSubjectHash } from "@/lib/auth/login-throttle";
import type { DomainRepository } from "@/lib/domain/repositories";
import { createPlayerSession, PLAYER_SESSION_COOKIE, playerSessionCookieOptions } from "@/lib/auth/player-session";
import { clearGuestPlayer, recordGuestPlayer } from "@/lib/auth/guest-session";
import { clearPendingGoogleSignup, readPendingGoogleSignup } from "@/lib/auth/pending-google-signup";
import { isValidAvatarColor, isValidAvatarIcon } from "@/lib/domain/avatar";
import {
  completeGoogleSignupSchema,
  joinAsGuestSchema,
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

export type PlayerActionResult<T = void> =
  | { ok: true; data: T }
  | { ok: false; error: string; fieldErrors?: Record<string, string[]> };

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
  try {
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
    await repository.createPlayerAccount(account);
    const { DEFAULT_UI_PREFERENCES } = await import("@/lib/preferences/ui-preferences");
    await repository
      .updatePlayerAccountUiPreferences(accountId, {
        ...DEFAULT_UI_PREFERENCES,
        onboardingStatus: "pending",
      })
      .catch(() => {});

    if (emailToSave) {
      const rawToken = randomBytes(32).toString("hex");
      const tokenHash = createHash("sha256").update(rawToken).digest("hex");
      await repository.createEmailVerificationToken({
        id: `evt_${randomUUID().replace(/-/g, "").slice(0, 16)}`,
        accountId,
        email: emailToSave,
        tokenHash,
        expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000), // 24 hours
        createdAt: new Date(),
      });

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
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && (error.code === "23505" || error.code === "SQLITE_CONSTRAINT_UNIQUE")) {
      return { ok: false, error: "That username or email is already taken.", fieldErrors: { username: ["That username is already taken."] } };
    }
    return { ok: false, error: publicErrorMessage(error, "Unable to create player account.") };
  }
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
  const parsed = completeGoogleSignupSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Please check your player details and try again.", fieldErrors: parsed.error.flatten().fieldErrors };
  }

  const repository = getActionRepository();
  const username = parsed.data.username.toLowerCase();
  try {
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
      name: parsed.data.name,
      gender: parsed.data.gender,
      passwordHash: null,
      skillLevel: parsed.data.skillLevel,
      initialRating: parsed.data.initialRating,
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
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && (error.code === "23505" || error.code === "SQLITE_CONSTRAINT_UNIQUE")) {
      return { ok: false, error: "That username is already taken.", fieldErrors: { username: ["That username is already taken."] } };
    }
    return { ok: false, error: "Couldn't create your account. Please try again." };
  }
}

export async function playerLoginAction(input: unknown): Promise<PlayerActionResult<{ accountId: string }>> {
  const parsed = playerLoginSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Enter a valid username or email and password." };
  try {
    const rawIdentifier = (
      parsed.data.identifier ??
      parsed.data.email ??
      parsed.data.username ??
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
    const validPassword = await compare(parsed.data.password, account?.passwordHash ?? DUMMY_PASSWORD_HASH);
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
  } catch {
    return { ok: false, error: "Unable to sign in. Check your username or email and password." };
  }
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
  const parsed = updatePlayerProfileSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Enter a display name." };
  try {
    const accountId = await requirePlayer();
    const repository = getActionRepository();
    const existing = await repository.getPlayerAccount(accountId);
    if (parsed.data.name !== undefined && (!existing || existing.name !== parsed.data.name)) {
      await repository.updatePlayerAccountName(accountId, parsed.data.name);
    }
    if (parsed.data.gender !== undefined && (!existing || existing.gender !== parsed.data.gender)) {
      await repository.updatePlayerAccountGender(accountId, parsed.data.gender);
    }
    return { ok: true, data: undefined };
  } catch {
    return { ok: false, error: "Unable to update your profile." };
  }
}

export async function updatePlayerGenderAction(input: unknown): Promise<PlayerActionResult<{ gender: "male" | "female" }>> {
  const parsed = updatePlayerGenderSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Select a valid gender." };
  try {
    const accountId = await requirePlayer();
    const repository = getActionRepository();
    const existing = await repository.getPlayerAccount(accountId);
    if (existing && existing.gender === parsed.data.gender) {
      return { ok: true, data: { gender: parsed.data.gender } };
    }
    await repository.updatePlayerAccountGender(accountId, parsed.data.gender);
    return { ok: true, data: { gender: parsed.data.gender } };
  } catch {
    return { ok: false, error: "Unable to update your gender." };
  }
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

  try {
    const accountId = await requirePlayer();
    const repository = getActionRepository();
    await repository.updatePlayerAccountAvatar(accountId, avatarColor, avatarIcon);
    return { ok: true, data: { avatarColor, avatarIcon } };
  } catch {
    return { ok: false, error: "Unable to update your avatar." };
  }
}

export async function updatePlayerUsernameAction(input: unknown): Promise<PlayerActionResult<{ username: string }>> {
  const raw =
    input && typeof input === "object" && "username" in input && typeof input.username === "string"
      ? input.username.replace(/^@/, "").trim()
      : typeof input === "string"
      ? input.replace(/^@/, "").trim()
      : "";
  const parsed = updatePlayerUsernameSchema.safeParse({ username: raw });
  if (!parsed.success) {
    return { ok: false, error: "Username must be 3 to 24 letters, numbers, or underscores." };
  }
  const username = parsed.data.username.toLowerCase();
  try {
    const accountId = await requirePlayer();
    const repository = getActionRepository();
    const existing = await repository.getPlayerAccountByUsername(username);
    if (existing && existing.id !== accountId) {
      return { ok: false, error: "That username is already taken." };
    }
    await repository.updatePlayerAccountUsername(accountId, username);
    return { ok: true, data: { username } };
  } catch (error) {
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      (error.code === "23505" || error.code === "SQLITE_CONSTRAINT_UNIQUE")
    ) {
      return { ok: false, error: "That username is already taken." };
    }
    return { ok: false, error: publicErrorMessage(error, "Unable to update username.") };
  }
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
  const parsed = joinPublicGroupSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Choose a valid group." };
  try {
    const accountId = await requirePlayer();
    const player = await getActionRepository().joinPublicGroup(accountId, parsed.data.groupId);
    if (!player) return { ok: false, error: "This group is private or no longer available." };
    return { ok: true, data: { groupId: parsed.data.groupId } };
  } catch {
    return { ok: false, error: "Unable to join this group. Please sign in and try again." };
  }
}

export async function leavePublicGroupAction(input: unknown): Promise<PlayerActionResult<{ groupId: string }>> {
  const parsed = joinPublicGroupSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Choose a valid group." };
  try {
    const accountId = await requirePlayer();
    const repository = getActionRepository();
    const group = await repository.getGroup(parsed.data.groupId);
    if (group?.ownerAccountId === accountId) {
      return { ok: false, error: "Hosts cannot leave their own group." };
    }
    const left = await repository.leavePublicGroup(accountId, parsed.data.groupId);
    if (!left) return { ok: false, error: "You are no longer a member of this group." };
    return { ok: true, data: { groupId: parsed.data.groupId } };
  } catch {
    return { ok: false, error: "Unable to leave this group. Please sign in and try again." };
  }
}

export async function joinGroupViaInviteAction(input: unknown): Promise<PlayerActionResult<{ groupId: string }>> {
  const parsed = joinGroupInviteSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Choose a valid group." };
  try {
    const accountId = await requirePlayer();
    const repository = getActionRepository();
    const group = await repository.getGroup(parsed.data.groupId);
    if (!group) return { ok: false, error: "This group does not exist." };
    const player = await repository.addPlayerToGroup(accountId, parsed.data.groupId);
    if (!player) return { ok: false, error: "Unable to join this group." };
    revalidatePath(`/g/${parsed.data.groupId}`);
    revalidatePath(`/g/${parsed.data.groupId}/join`);
    revalidatePath(`/g/${parsed.data.groupId}/players`);
    revalidatePath("/players");
    revalidatePath("/players/groups");
    return { ok: true, data: { groupId: parsed.data.groupId } };
  } catch {
    return { ok: false, error: "Unable to join this group. Please sign in and try again." };
  }
}

function normalizeGuestName(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLocaleLowerCase();
}

export async function joinAsGuestAction(
  input: unknown,
): Promise<PlayerActionResult<{ playerId: string; groupId: string; rejoined: boolean }>> {
  const parsed = joinAsGuestSchema.safeParse(input);
  if (!parsed.success) {
    const fieldErrors = parsed.error.flatten().fieldErrors;
    return { ok: false, error: "Please enter your name.", fieldErrors };
  }
  try {
    const repository = getActionRepository();
    const group = await repository.getGroup(parsed.data.groupId);
    if (!group) return { ok: false, error: "This group does not exist." };

    // Organizers often pre-add regulars as guests before sharing the invite link.
    // A guest who joins under the same name is that person: reuse their roster
    // spot instead of creating a twin who would be scheduled on two courts.
    const wantedName = normalizeGuestName(parsed.data.name);
    const roster = await repository.listPlayers(parsed.data.groupId);
    const existingGuest = roster.find(
      (player) => player.active && !player.accountId && normalizeGuestName(player.name) === wantedName,
    );
    if (existingGuest) {
      await recordGuestPlayer(parsed.data.groupId, existingGuest.id);
      revalidatePath(`/g/${parsed.data.groupId}`);
      return { ok: true, data: { playerId: existingGuest.id, groupId: parsed.data.groupId, rejoined: true } };
    }

    const initialRating = parsed.data.initialRating ?? DEFAULT_RATING[parsed.data.skillLevel ?? "intermediate"];
    const playerId = `ply_${randomUUID().replace(/-/g, "").slice(0, 12)}`;
    const newPlayer = {
      id: playerId,
      groupId: parsed.data.groupId,
      name: parsed.data.name,
      initialRating,
      rating: initialRating,
      ratedGamesPlayed: 0,
      active: true,
      accountId: null,
    };
    await repository.createPlayer(newPlayer);
    await recordGuestPlayer(parsed.data.groupId, playerId);
    revalidatePath(`/g/${parsed.data.groupId}`);
    revalidatePath(`/g/${parsed.data.groupId}/join`);
    revalidatePath(`/g/${parsed.data.groupId}/players`);
    return { ok: true, data: { playerId, groupId: parsed.data.groupId, rejoined: false } };
  } catch (error) {
    console.error("joinAsGuestAction failed", error);
    return { ok: false, error: "We couldn't add you to this group right now. Please try again in a moment." };
  }
}

export async function clearGuestSessionAction(
  input: unknown,
): Promise<PlayerActionResult<{ groupId: string }>> {
  const parsed = joinPublicGroupSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Choose a valid group." };
  }
  await clearGuestPlayer(parsed.data.groupId);
  revalidatePath(`/g/${parsed.data.groupId}`);
  revalidatePath(`/g/${parsed.data.groupId}/join`);
  return { ok: true, data: { groupId: parsed.data.groupId } };
}

export async function requestPasswordResetAction(
  input: unknown,
): Promise<PlayerActionResult<{ message: string; localDevUrl?: string }>> {
  const parsed = requestPasswordResetSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Enter a valid username or email address." };
  }
  const identifier = parsed.data.identifier.toLowerCase();
  try {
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

      await repository.deletePasswordResetTokensForAccount(account.id);
      const rawToken = randomBytes(32).toString("hex");
      const tokenHash = createHash("sha256").update(rawToken).digest("hex");
      await repository.createPasswordResetToken({
        id: `rst_${randomUUID().replace(/-/g, "").slice(0, 16)}`,
        accountId: account.id,
        tokenHash,
        expiresAt: new Date(Date.now() + 60 * 60 * 1000), // 1 hour
        createdAt: new Date(),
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
  } catch {
    return { ok: false, error: "Unable to process password reset request right now." };
  }
}

export async function resetPasswordAction(input: unknown): Promise<PlayerActionResult<{ success: boolean }>> {
  const parsed = resetPasswordSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Password must be at least 10 characters." };
  }
  if (Buffer.byteLength(parsed.data.password, "utf8") > 72) {
    return { ok: false, error: "Password must be 72 bytes or fewer." };
  }
  try {
    const repository = getActionRepository();
    const tokenHash = createHash("sha256").update(parsed.data.token).digest("hex");
    const tokenRecord = await repository.getPasswordResetToken(tokenHash);

    if (tokenRecord) {
      if (new Date() > tokenRecord.expiresAt) {
        return { ok: false, error: "This reset code or link is invalid or has expired. Please request a new one." };
      }
      const newHash = await hash(parsed.data.password, PASSWORD_HASH_COST);
      const signedInAsTarget = (await getActivePlayerAccountId()) === tokenRecord.accountId;
      await repository.updatePlayerAccountPassword(tokenRecord.accountId, newHash);
      await repository.deletePasswordResetToken(tokenRecord.id);
      // A reset signs every other device out (#220); a device already signed in to this account stays in.
      if (signedInAsTarget) await reissueSessionCookie(repository, tokenRecord.accountId);
      return { ok: true, data: { success: true } };
    }

    if (isNeonAuthConfigured()) {
      let targetEmail = parsed.data.email?.trim().toLowerCase();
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
          otp: parsed.data.token,
          password: parsed.data.password,
        });
        if (neonRes.success) {
          const newHash = await hash(parsed.data.password, PASSWORD_HASH_COST);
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
  } catch {
    return { ok: false, error: "Unable to reset password. Please try again." };
  }
}

export async function updatePlayerEmailAction(
  input: unknown,
): Promise<PlayerActionResult<{ email: string; verificationRequired?: boolean; verificationToken?: string; localDevUrl?: string }>> {
  const parsed = updatePlayerEmailSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Enter a valid email address.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }
  const email = parsed.data.email.trim().toLowerCase();
  try {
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

    // Delete existing verification tokens for this account
    await repository.deleteEmailVerificationTokensForAccount(accountId);

    // Generate a fresh email verification token
    const rawToken = randomBytes(32).toString("hex");
    const tokenHash = createHash("sha256").update(rawToken).digest("hex");
    await repository.createEmailVerificationToken({
      id: `evt_${randomUUID().replace(/-/g, "").slice(0, 16)}`,
      accountId,
      email,
      tokenHash,
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000), // 24 hours
      createdAt: new Date(),
    });

    // Dispatch Neon recovery / verification email
    if (isNeonAuthConfigured()) {
      await neonTriggerEmailVerification({
        email,
        name: currentAccount?.name,
      }).catch(() => {});
    }

    // Update email and reset verification status to false (must be re-verified)
    await repository.updatePlayerAccountEmail(
      accountId,
      email,
      false,
    );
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
  } catch (error) {
    if (
      error &&
      typeof error === "object" &&
      "code" in error &&
      (error.code === "23505" || error.code === "SQLITE_CONSTRAINT_UNIQUE")
    ) {
      return {
        ok: false,
        error: "That email is already registered to another account.",
        fieldErrors: { email: ["That email is already registered to another account."] },
      };
    }
    return { ok: false, error: publicErrorMessage(error, "Unable to update email.") };
  }
}

export const updateRecoveryEmailAction = updatePlayerEmailAction;

export async function resendVerificationEmailAction(): Promise<
  PlayerActionResult<{ email: string; verificationToken?: string; localDevUrl?: string }>
> {
  try {
    const accountId = await requirePlayer();
    const repository = getActionRepository();
    const account = await repository.getPlayerAccount(accountId);
    if (!account?.email) {
      return { ok: false, error: "No recovery email attached to this account." };
    }

    await repository.deleteEmailVerificationTokensForAccount(accountId);
    const rawToken = randomBytes(32).toString("hex");
    const tokenHash = createHash("sha256").update(rawToken).digest("hex");
    await repository.createEmailVerificationToken({
      id: `evt_${randomUUID().replace(/-/g, "").slice(0, 16)}`,
      accountId,
      email: account.email,
      tokenHash,
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000), // 24 hours
      createdAt: new Date(),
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
  } catch (error) {
    return { ok: false, error: publicErrorMessage(error, "Unable to resend verification email.") };
  }
}

export async function verifyEmailAction(
  input: unknown,
): Promise<PlayerActionResult<{ email: string }>> {
  const parsed = verifyEmailSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Invalid verification link." };
  }
  try {
    const repository = getActionRepository();
    const tokenHash = createHash("sha256").update(parsed.data.token).digest("hex");
    const tokenRecord = await repository.getEmailVerificationToken(tokenHash);

    if (tokenRecord && new Date() <= tokenRecord.expiresAt) {
      await repository.updatePlayerAccountEmail(tokenRecord.accountId, tokenRecord.email, true);
      await repository.deleteEmailVerificationToken(tokenRecord.id);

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
      let targetEmail = parsed.data.email;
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
          otp: parsed.data.token,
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
  } catch {
    return { ok: false, error: "Unable to verify email." };
  }
}

export async function updatePlayerPasswordAction(
  input: unknown,
): Promise<PlayerActionResult<void>> {
  const parsed = updatePlayerPasswordSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Please check password requirements.",
      fieldErrors: parsed.error.flatten().fieldErrors,
    };
  }
  if (Buffer.byteLength(parsed.data.newPassword, "utf8") > 72) {
    return {
      ok: false,
      error: "Password must be 72 bytes or fewer.",
      fieldErrors: { newPassword: ["Password must be 72 bytes or fewer."] },
    };
  }
  try {
    const accountId = await requirePlayer();
    const repository = getActionRepository();
    const account = await repository.getPlayerAccount(accountId);
    if (!account) {
      return { ok: false, error: "Player account not found." };
    }

    if (account.passwordHash) {
      if (!parsed.data.currentPassword) {
        return {
          ok: false,
          error: "Current password is required.",
          fieldErrors: { currentPassword: ["Current password is required."] },
        };
      }
      const isMatch = await compare(parsed.data.currentPassword, account.passwordHash);
      if (!isMatch) {
        return {
          ok: false,
          error: "Current password is incorrect.",
          fieldErrors: { currentPassword: ["Current password is incorrect."] },
        };
      }
    }

    const newHash = await hash(parsed.data.newPassword, PASSWORD_HASH_COST);
    await repository.updatePlayerAccountPassword(accountId, newHash);
    // The change signs other devices out (#220); keep this device signed in.
    await reissueSessionCookie(repository, accountId);
    return { ok: true, data: undefined };
  } catch (error) {
    return { ok: false, error: publicErrorMessage(error, "Unable to update password.") };
  }
}

export async function updateUiPreferencesAction(
  input: unknown,
): Promise<PlayerActionResult<import("@/lib/preferences/ui-preferences").ResolvedUiPreferences>> {
  const { uiPreferencesPatchSchema, parseUiPreferences, mergeUiPreferences } = await import(
    "@/lib/preferences/ui-preferences"
  );
  const parsed = uiPreferencesPatchSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, error: "Invalid UI preferences update." };
  }
  try {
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
    const updated = mergeUiPreferences(current, parsed.data);
    await repository.updatePlayerAccountUiPreferences(accountId, updated);
    if (parsed.data.markRecapYearSeen !== undefined) {
      revalidatePath("/");
    }
    return { ok: true, data: updated };
  } catch (error) {
    return {
      ok: false,
      error: publicErrorMessage(error, "Unable to update preferences."),
    };
  }
}
