import { createHash, randomBytes } from "node:crypto";

import type { GroupAccess } from "@/lib/auth/group-access";
import { can } from "@/lib/auth/group-access";
import type { PasswordHasher } from "@/lib/auth/passwords";
import { conflict, invalid, notAllowed, notFound } from "@/lib/domain/errors";
import type { GroupRepository, IdentityRepository, Transactional } from "@/lib/domain/repositories";
import type { PlayerAccountRecord, PlayerGender, PlayerSkillLevel, ProfileVisibilitySettings } from "@/lib/domain/types";
import {
  DEFAULT_UI_PREFERENCES,
  mergeUiPreferences,
  parseUiPreferences,
  type ResolvedUiPreferences,
  type UiPreferencesPatch,
} from "@/lib/preferences/ui-preferences";

/**
 * Player account use cases (#288): creating accounts, checking credentials, profile changes,
 * recovery email and password reset links, and joining or leaving groups. Server actions in
 * app/actions/player-account.ts keep what belongs to the request: cookies, the sign-in
 * throttle, Neon Auth calls and page refreshes.
 *
 * Refusals throw DomainError (#289) with the messages the actions have always shown; a
 * refusal about one form field names it, and the action shows the message beside it.
 */

/** The account steps and the few group steps account changes use (#290). */
export type PlayerAccountRepository = Transactional<
  Pick<
    IdentityRepository,
    | "getPlayerAccount"
    | "getPlayerAccountByUsername"
    | "getPlayerAccountByEmail"
    | "createPlayerAccount"
    | "deletePlayerAccount"
    | "updatePlayerAccountName"
    | "updatePlayerAccountUsername"
    | "updatePlayerAccountGender"
    | "updatePlayerAccountAvatar"
    | "updatePlayerAccountUiPreferences"
    | "updatePlayerAccountEmail"
    | "updatePlayerAccountPassword"
    | "updatePlayerPrivacy"
    | "createPasswordResetToken"
    | "getPasswordResetToken"
    | "deletePasswordResetToken"
    | "deletePasswordResetTokensForAccount"
    | "createEmailVerificationToken"
    | "getEmailVerificationToken"
    | "deleteEmailVerificationToken"
    | "deleteEmailVerificationTokensForAccount"
  > &
    Pick<GroupRepository, "getGroup" | "joinPublicGroup" | "leavePublicGroup" | "addPlayerToGroup">
>;

export interface PlayerAccountServiceDependencies {
  now(): Date;
  /** A new record id that starts with `prefix`, such as `usr_…`. */
  nextId(prefix: string): string;
  readonly passwords: PasswordHasher;
}

export interface SignUpInput {
  readonly username: string;
  readonly name: string;
  readonly gender: PlayerGender;
  readonly password: string;
  readonly skillLevel: PlayerSkillLevel;
  readonly customRating: boolean;
  readonly initialRating: number;
  readonly email: string | null;
}

export interface GoogleSignupInput {
  readonly username: string;
  readonly name: string;
  readonly gender: PlayerGender;
  readonly skillLevel: PlayerSkillLevel;
  readonly initialRating: number;
}

/** A verification or reset link: the raw token goes in the link, only its hash is stored. */
export interface IssuedToken {
  readonly rawToken: string;
}

const DEFAULT_RATING = { beginner: 900, intermediate: 1_000, advanced: 1_100 } as const;
const DAY_MS = 24 * 60 * 60 * 1000;
const HOUR_MS = 60 * 60 * 1000;
const MAX_PASSWORD_BYTES = 72;

const USERNAME_TAKEN = "That username is already taken.";
const EMAIL_TAKEN_BY_OTHER = "That email is already registered to another account.";
/**
 * Anyone can type any email at sign-up, so an unverified one proves nothing about who made
 * the account. Google sign-in must not open such an account: whoever made it still knows its password.
 */
export const GOOGLE_EMAIL_UNVERIFIED =
  "An account already uses this email but hasn't verified it. Sign in with your username and password (or reset your password), verify the email, then use Google.";
const RESET_LINK_INVALID = "This reset code or link is invalid or has expired. Please request a new one.";

function hashToken(rawToken: string): string {
  return createHash("sha256").update(rawToken).digest("hex");
}

function newRawToken(): string {
  return randomBytes(32).toString("hex");
}

export class PlayerAccountService {
  constructor(
    private readonly repository: PlayerAccountRepository,
    private readonly dependencies: PlayerAccountServiceDependencies,
  ) {}

  /** Refuses a password bcrypt would silently cut short. */
  static checkPasswordLength(password: string, field?: string): void {
    if (Buffer.byteLength(password, "utf8") > MAX_PASSWORD_BYTES) invalid("Password must be 72 bytes or fewer.", field);
  }

  async isUsernameTaken(username: string): Promise<boolean> {
    return Boolean(await this.repository.getPlayerAccountByUsername(username));
  }

  async isEmailTaken(email: string): Promise<boolean> {
    return Boolean(await this.repository.getPlayerAccountByEmail(email));
  }

  /** Permanently deletes the player account inside a transaction (App Store 5.1.1(v) / Play compliance). */
  async deleteAccount(accountId: string): Promise<void> {
    await this.repository.transaction(async (transaction) => {
      const deleted = await transaction.deletePlayerAccount(accountId);
      if (!deleted) notFound("Account not found.");
    });
  }

  /** Whether `username` is free for this account (an account's own username counts as free). */
  async isUsernameAvailable(accountId: string | null, username: string): Promise<boolean> {
    const existing = await this.repository.getPlayerAccountByUsername(username);
    return !existing || existing.id === accountId;
  }

  /**
   * Creates a password account, and its first verification link when it has an email, in
   * one transaction (#225). The caller has already checked that the username and email are free.
   */
  async signUp(input: SignUpInput): Promise<{ accountId: string; verification: IssuedToken | null }> {
    const now = this.dependencies.now();
    const accountId = this.dependencies.nextId("usr");
    const account: PlayerAccountRecord = {
      id: accountId,
      username: input.username.toLowerCase(),
      name: input.name,
      gender: input.gender,
      passwordHash: await this.dependencies.passwords.hash(input.password),
      skillLevel: input.skillLevel,
      initialRating: input.customRating ? input.initialRating : DEFAULT_RATING[input.skillLevel],
      email: input.email,
      emailVerified: false,
      createdAt: now,
    };
    const rawToken = newRawToken();
    await this.repository.transaction(async (transaction) => {
      await transaction.createPlayerAccount(account);
      if (input.email) {
        await transaction.createEmailVerificationToken({
          id: this.dependencies.nextId("evt"),
          accountId,
          email: input.email,
          tokenHash: hashToken(rawToken),
          expiresAt: new Date(now.getTime() + DAY_MS),
          createdAt: now,
        });
      }
    });
    await this.startOnboarding(accountId);
    return { accountId, verification: input.email ? { rawToken } : null };
  }

  /**
   * Creates the account for a first-time Google sign-in with its verified email. If someone
   * created an account with that email meanwhile, answers it instead (`existing: true`), or
   * refuses when that account never verified the email.
   */
  async completeGoogleSignup(email: string, input: GoogleSignupInput): Promise<{ accountId: string; existing: boolean }> {
    const username = input.username.toLowerCase();
    const existingForEmail = await this.repository.getPlayerAccountByEmail(email);
    if (existingForEmail && !existingForEmail.emailVerified) conflict(GOOGLE_EMAIL_UNVERIFIED);
    if (existingForEmail) return { accountId: existingForEmail.id, existing: true };
    if (await this.repository.getPlayerAccountByUsername(username)) conflict(USERNAME_TAKEN, "username");

    const accountId = this.dependencies.nextId("usr");
    await this.repository.createPlayerAccount({
      id: accountId,
      username,
      name: input.name,
      gender: input.gender,
      passwordHash: null,
      skillLevel: input.skillLevel,
      initialRating: input.initialRating,
      email,
      emailVerified: true,
      createdAt: this.dependencies.now(),
    });
    await this.startOnboarding(accountId);
    return { accountId, existing: false };
  }

  /** The account a username or email and password sign in to, or null when they don't match. */
  async authenticate(identifier: string, password: string): Promise<PlayerAccountRecord | null> {
    const account =
      (await this.repository.getPlayerAccountByUsername(identifier)) ??
      (await this.repository.getPlayerAccountByEmail(identifier));
    const valid = await this.dependencies.passwords.matches(password, account?.passwordHash);
    return account && valid ? account : null;
  }

  /** Saves the whole profile or none of it (#225), skipping fields that didn't change. */
  async updateProfile(accountId: string, values: { readonly name?: string; readonly gender?: PlayerGender }): Promise<void> {
    const existing = await this.repository.getPlayerAccount(accountId);
    await this.repository.transaction(async (transaction) => {
      if (values.name !== undefined && (!existing || existing.name !== values.name)) {
        await transaction.updatePlayerAccountName(accountId, values.name);
      }
      if (values.gender !== undefined && (!existing || existing.gender !== values.gender)) {
        await transaction.updatePlayerAccountGender(accountId, values.gender);
      }
    });
  }

  async updateGender(accountId: string, gender: PlayerGender): Promise<void> {
    const existing = await this.repository.getPlayerAccount(accountId);
    if (existing && existing.gender === gender) return;
    await this.repository.updatePlayerAccountGender(accountId, gender);
  }

  /** Sets the avatar colour and icon (already checked by the caller); null clears either. */
  async updateAvatar(accountId: string, avatarColor: string | null, avatarIcon: string | null): Promise<void> {
    await this.repository.updatePlayerAccountAvatar(accountId, avatarColor, avatarIcon);
  }

  /** Changes the username (lower-cased), refusing one another account has. */
  async changeUsername(accountId: string, requested: string): Promise<string> {
    const username = requested.toLowerCase();
    if (!(await this.isUsernameAvailable(accountId, username))) conflict(USERNAME_TAKEN);
    await this.repository.updatePlayerAccountUsername(accountId, username);
    return username;
  }

  async joinPublicGroup(accountId: string, groupId: string): Promise<void> {
    if (!(await this.repository.joinPublicGroup(accountId, groupId))) {
      notAllowed("This group is private or no longer available.");
    }
  }

  /** Leaves a group; its host can't. */
  async leaveGroup(access: GroupAccess, accountId: string, groupId: string): Promise<void> {
    if ((await can(access, "host")).allowed) notAllowed("Hosts cannot leave their own group.");
    if (!(await this.repository.leavePublicGroup(accountId, groupId))) {
      notFound("You are no longer a member of this group.");
    }
  }

  async joinGroupViaInvite(accountId: string, groupId: string): Promise<void> {
    if (!(await this.repository.getGroup(groupId))) notFound("This group does not exist.");
    if (!(await this.repository.addPlayerToGroup(accountId, groupId))) invalid("Unable to join this group.");
  }

  /**
   * Finds the account a reset request names. With a recovery email it gets a new reset link
   * (replacing older ones in one step, #225); the caller sends the email.
   */
  async requestPasswordReset(identifier: string): Promise<{ email: string; reset: IssuedToken } | null> {
    let account = await this.repository.getPlayerAccountByUsername(identifier);
    if (!account && identifier.includes("@")) account = await this.repository.getPlayerAccountByEmail(identifier);
    if (!account?.email) return null;

    const now = this.dependencies.now();
    const rawToken = newRawToken();
    const accountId = account.id;
    await this.repository.transaction(async (transaction) => {
      await transaction.deletePasswordResetTokensForAccount(accountId);
      await transaction.createPasswordResetToken({
        id: this.dependencies.nextId("rst"),
        accountId,
        tokenHash: hashToken(rawToken),
        expiresAt: new Date(now.getTime() + HOUR_MS),
        createdAt: now,
      });
    });
    return { email: account.email, reset: { rawToken } };
  }

  /**
   * Spends a reset link and sets the new password together (#225): only the request that
   * deletes the link changes the password. Answers the account, or null when the token isn't
   * one of this app's links (it may be a Neon Auth code, which the caller tries next).
   */
  async resetPasswordWithLink(rawToken: string, password: string): Promise<string | null> {
    PlayerAccountService.checkPasswordLength(password);
    const link = await this.repository.getPasswordResetToken(hashToken(rawToken));
    if (!link) return null;
    if (this.dependencies.now() > link.expiresAt) invalid(RESET_LINK_INVALID);

    const newHash = await this.dependencies.passwords.hash(password);
    const used = await this.repository.transaction(async (transaction) => {
      if (!(await transaction.deletePasswordResetToken(link.id))) return false;
      await transaction.updatePlayerAccountPassword(link.accountId, newHash);
      return true;
    });
    if (!used) invalid(RESET_LINK_INVALID);
    return link.accountId;
  }

  /** Sets a password after an outside check (a Neon Auth reset code) proved the reset. */
  async setPassword(accountId: string, password: string): Promise<void> {
    await this.repository.updatePlayerAccountPassword(accountId, await this.dependencies.passwords.hash(password));
  }

  /** Changes the password, checking the current one when the account has one. */
  async changePassword(accountId: string, currentPassword: string | undefined, newPassword: string): Promise<void> {
    PlayerAccountService.checkPasswordLength(newPassword, "newPassword");
    const account = await this.repository.getPlayerAccount(accountId);
    if (!account) notFound("Player account not found.");
    if (account.passwordHash) {
      if (!currentPassword) invalid("Current password is required.", "currentPassword");
      if (!(await this.dependencies.passwords.matches(currentPassword, account.passwordHash))) {
        invalid("Current password is incorrect.", "currentPassword");
      }
    }
    await this.setPassword(accountId, newPassword);
  }

  /**
   * Changes the recovery email, which must be verified again: older verification links are
   * replaced and the email changed in one step (#225). The caller sends the email afterwards.
   */
  async changeEmail(accountId: string, requested: string): Promise<{ email: string; account: PlayerAccountRecord | null; verification: IssuedToken }> {
    const email = requested.trim().toLowerCase();
    const existing = await this.repository.getPlayerAccountByEmail(email);
    if (existing && existing.id !== accountId) conflict(EMAIL_TAKEN_BY_OTHER, "email");
    const account = await this.repository.getPlayerAccount(accountId);
    if (account?.email?.trim().toLowerCase() === email) {
      invalid("New email address must be different from current email address.", "email");
    }

    const rawToken = newRawToken();
    await this.repository.transaction(async (transaction) => {
      await transaction.deleteEmailVerificationTokensForAccount(accountId);
      await this.createVerificationToken(transaction, accountId, email, rawToken);
      await transaction.updatePlayerAccountEmail(accountId, email, false);
    });
    return { email, account, verification: { rawToken } };
  }

  /** A fresh verification link for the account's recovery email, replacing older ones (#225). */
  async resendVerification(accountId: string): Promise<{ account: PlayerAccountRecord & { email: string }; verification: IssuedToken }> {
    const account = await this.repository.getPlayerAccount(accountId);
    if (!account?.email) invalid("No recovery email attached to this account.");
    const email = account.email;

    const rawToken = newRawToken();
    await this.repository.transaction(async (transaction) => {
      await transaction.deleteEmailVerificationTokensForAccount(accountId);
      await this.createVerificationToken(transaction, accountId, email, rawToken);
    });
    return { account: { ...account, email }, verification: { rawToken } };
  }

  /**
   * Spends a verification link and verifies its email together (#225), so a link works once.
   * Answers the verified email, or null when the token is no live link of this app's (it may
   * be a Neon Auth code, which the caller tries next).
   */
  async verifyEmailWithLink(rawToken: string): Promise<string | null> {
    const link = await this.repository.getEmailVerificationToken(hashToken(rawToken));
    if (!link || this.dependencies.now() > link.expiresAt) return null;
    const verified = await this.repository.transaction(async (transaction) => {
      if (!(await transaction.deleteEmailVerificationToken(link.id))) return false;
      await transaction.updatePlayerAccountEmail(link.accountId, link.email, true);
      return true;
    });
    return verified ? link.email : null;
  }

  /** Marks an email verified after an outside check (a Neon Auth code) proved it. */
  async markEmailVerified(accountId: string, email: string): Promise<void> {
    await this.repository.updatePlayerAccountEmail(accountId, email, true);
  }

  /**
   * Whose email a Neon Auth code is for: the email given, or else the signed-in account's.
   * `normalize` lower-cases and trims both, as password resets do.
   */
  async codeTarget(
    email: string | undefined,
    signedInAccountId: string | null,
    normalize: boolean,
  ): Promise<{ email?: string; accountId?: string }> {
    const clean = (value: string | null | undefined) => (normalize ? value?.trim().toLowerCase() : value) || undefined;
    const given = clean(email);
    if (given) return { email: given, accountId: (await this.repository.getPlayerAccountByEmail(given))?.id };
    if (!signedInAccountId) return {};
    const account = await this.repository.getPlayerAccount(signedInAccountId);
    return { email: clean(account?.email), accountId: signedInAccountId };
  }

  /** Sets who may see each part of the player's profile; answers the account for page refreshes. */
  async updatePrivacy(
    accountId: string | null,
    isPublic: boolean,
    visibilitySettings: ProfileVisibilitySettings | undefined,
  ): Promise<PlayerAccountRecord | null> {
    if (!accountId) notAllowed("You must be signed in to change privacy settings.");
    const account = await this.repository.getPlayerAccount(accountId);
    await this.repository.updatePlayerPrivacy(accountId, isPublic, visibilitySettings);
    return account;
  }

  /** Applies a change to the player's UI preferences inside a single transaction (#328). */
  async updateUiPreferences(accountId: string | null, patch: UiPreferencesPatch): Promise<ResolvedUiPreferences> {
    if (!accountId) notAllowed("Not signed in.");
    return this.repository.transaction(async (transaction) => {
      const account = await transaction.getPlayerAccount(accountId);
      if (!account) notFound("Player account not found.");
      const updated = mergeUiPreferences(parseUiPreferences(account.uiPreferences), patch);
      await transaction.updatePlayerAccountUiPreferences(accountId, updated);
      return updated;
    });
  }

  /** New accounts start onboarding. Best effort: a failure here must not undo the signup. */
  private async startOnboarding(accountId: string): Promise<void> {
    await this.repository
      .updatePlayerAccountUiPreferences(accountId, { ...DEFAULT_UI_PREFERENCES, onboardingStatus: "pending" })
      .catch(() => {});
  }

  private async createVerificationToken(
    repository: Pick<IdentityRepository, "createEmailVerificationToken">,
    accountId: string,
    email: string,
    rawToken: string,
  ): Promise<void> {
    const now = this.dependencies.now();
    await repository.createEmailVerificationToken({
      id: this.dependencies.nextId("evt"),
      accountId,
      email,
      tokenHash: hashToken(rawToken),
      expiresAt: new Date(now.getTime() + DAY_MS),
      createdAt: now,
    });
  }
}
