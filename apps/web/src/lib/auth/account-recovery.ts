import "server-only";

import {
  AUTH_LIMITS,
  limitableAddress,
  lockedOutMessage,
  loginSubjectHash,
  type AttemptLimit,
  type LoginThrottle,
} from "@/lib/auth/login-throttle";
import {
  isNeonAuthConfigured,
  neonResetPasswordWithOtp,
  neonSendPasswordResetOtp,
  neonTriggerEmailVerification,
  neonVerifyEmailOtp,
} from "@/lib/auth/neon-auth";
import { conflict, invalid, rateLimited } from "@/lib/domain/errors";
import type { IssuedToken, PlayerAccountService } from "@/lib/domain/player-account-service";
import type { IdentityRepository } from "@/lib/domain/repositories";
import type { PlayerAccountRecord } from "@/lib/domain/types";
import { publicErrorMessage } from "@/lib/errors/public-error";
import { isUniqueViolation } from "@/lib/errors/unique-violation";

/** The same words whether or not the account exists, so the answer reveals nothing. */
export const RESET_REQUESTED_MESSAGE = "If that account has an email, we sent a code.";

const RESET_CODE_INVALID = "This reset code or link is invalid or has expired. Please request a new one.";
const VERIFICATION_INVALID = "This email verification link is invalid or has expired.";

/** One count against a limit: who it is for, and from which address when that matters. */
interface LimitedAttempt {
  readonly limit: AttemptLimit;
  readonly identifier?: string;
  readonly address?: string | null;
}

/**
 * Recovering an account by email (#352): the attempt limits (#310), Neon Auth's emailed codes
 * and the account rules in PlayerAccountService, in one place for the PWA's server actions and
 * the mobile app's `/api/v1/auth` routes. Callers parse input, say who is asking and from where,
 * and keep their own sessions. Refusals throw DomainError.
 */
export class AccountRecovery {
  constructor(
    private readonly accounts: PlayerAccountService,
    private readonly repository: Pick<IdentityRepository, "getPlayerAccount">,
    private readonly throttle: LoginThrottle,
  ) {}

  /** Counted for every submission: even a refused sign-up says whether an email is registered. */
  async limitSignup(clientAddress: string): Promise<void> {
    await this.limit([{ limit: AUTH_LIMITS.signup, address: limitableAddress(clientAddress) }]);
  }

  /** Emails a new account its first code. Best effort: over the limit, only the email is skipped. */
  async sendSignupCode(account: { readonly email: string; readonly password: string; readonly name: string }): Promise<void> {
    if (!isNeonAuthConfigured()) return;
    if (await this.overLimit([{ limit: AUTH_LIMITS.verificationRecipient, identifier: account.email }])) return;
    await neonTriggerEmailVerification(account).catch(() => {});
  }

  /** Emails a reset code. Answers the reset link made for a known account, which is never shown in production. */
  async requestReset(requested: string, clientAddress: string): Promise<IssuedToken | null> {
    const identifier = requested.toLowerCase();
    await this.limit([
      { limit: AUTH_LIMITS.resetRequestClient, address: limitableAddress(clientAddress) },
      { limit: AUTH_LIMITS.resetRequestTarget, identifier },
    ]);
    const issued = await this.accounts.requestPasswordReset(identifier);
    if (isNeonAuthConfigured()) {
      if (issued) {
        const sent = await neonSendPasswordResetOtp(issued.email).catch((error) => ({
          success: false,
          error: publicErrorMessage(error, "Network error"),
        }));
        if (!sent.success) console.error("[Neon Auth] Password reset OTP failed:", sent.error);
      } else if (identifier.includes("@")) {
        await neonSendPasswordResetOtp(identifier).catch(() => {});
      }
    }
    return issued?.reset ?? null;
  }

  /**
   * Sets a new password with a reset link's token or an emailed code. Answers whose password
   * changed; that signs out all their devices (#220), so the caller renews the one in use.
   */
  async resetPassword(
    input: { readonly token: string; readonly password: string; readonly email?: string },
    signedInAccountId: string | null,
    clientAddress: string,
  ): Promise<string> {
    const linked = await this.accounts.resetPasswordWithLink(input.token, input.password);
    if (linked) return linked;
    if (!isNeonAuthConfigured()) invalid(RESET_CODE_INVALID);

    const target = await this.accounts.codeTarget(input.email, signedInAccountId, true);
    const attempt = target.email ? await this.limitCodeEntry(target.email, clientAddress) : null;
    if (!target.email || !target.accountId) invalid(RESET_CODE_INVALID);
    const checked = await neonResetPasswordWithOtp({ email: target.email, otp: input.token, password: input.password });
    if (!checked.success) {
      console.error("[Neon Auth] Password reset verification failed:", checked.error);
      invalid(checked.error || "Invalid or expired reset code. Please request a new one.");
    }
    await attempt?.clear();
    await this.accounts.setPassword(target.accountId, input.password);
    return target.accountId;
  }

  /** Adds or changes the recovery email and emails it a code. */
  async changeEmail(
    accountId: string,
    requested: string,
  ): Promise<{ email: string; account: PlayerAccountRecord | null; verification: IssuedToken }> {
    await this.limit([
      { limit: AUTH_LIMITS.verificationAccount, identifier: accountId },
      { limit: AUTH_LIMITS.verificationRecipient, identifier: requested },
    ]);
    // The email changes first; the verification email is sent only once that commits.
    const changed = await this.accounts.changeEmail(accountId, requested).catch((error) => {
      // Someone registered the email between the check and the write.
      if (isUniqueViolation(error)) conflict("That email is already registered to another account.", "email");
      throw error;
    });
    await this.sendVerificationCode(changed.email, changed.account?.name);
    return changed;
  }

  /** Emails a fresh code to the recovery email already on the account. */
  async resendCode(accountId: string): Promise<{ email: string; verification: IssuedToken }> {
    const recipient = (await this.repository.getPlayerAccount(accountId))?.email;
    await this.limit([
      { limit: AUTH_LIMITS.verificationAccount, identifier: accountId },
      ...(recipient ? [{ limit: AUTH_LIMITS.verificationRecipient, identifier: recipient }] : []),
    ]);
    const { account, verification } = await this.accounts.resendVerification(accountId);
    await this.sendVerificationCode(account.email, account.name);
    return { email: account.email, verification };
  }

  /** Verifies an email with a link's token or an emailed code. Without an email, the signed-in account's is used. */
  async verifyEmail(
    input: { readonly token: string; readonly email?: string },
    signedInAccountId: string | null,
    clientAddress: string,
  ): Promise<string> {
    const linked = await this.accounts.verifyEmailWithLink(input.token);
    if (linked) return linked;
    if (!isNeonAuthConfigured()) invalid(VERIFICATION_INVALID);

    const target = await this.accounts.codeTarget(input.email, input.email ? null : signedInAccountId, false);
    if (!target.email) invalid(VERIFICATION_INVALID);
    const attempt = await this.limitCodeEntry(target.email, clientAddress);
    const checked = await neonVerifyEmailOtp({ email: target.email, otp: input.token });
    if (!checked.success) invalid(VERIFICATION_INVALID);
    await attempt.clear();
    if (target.accountId) await this.accounts.markEmailVerified(target.accountId, target.email);
    return target.email;
  }

  private async sendVerificationCode(email: string, name: string | undefined): Promise<void> {
    if (isNeonAuthConfigured()) await neonTriggerEmailVerification({ email, name }).catch(() => {});
  }

  private async limit(attempts: readonly LimitedAttempt[]): Promise<void> {
    const refusal = await this.overLimit(attempts);
    if (refusal) rateLimited(refusal);
  }

  /**
   * Counts one attempt against each limit, and answers the message to show when any is used up
   * (#310). A null address skips its limit. Like sign-in, an unavailable store never blocks anyone.
   */
  private async overLimit(attempts: readonly LimitedAttempt[]): Promise<string | null> {
    for (const { limit, identifier = "", address = "any" } of attempts) {
      if (address === null) continue;
      try {
        const result = await this.throttle.record(loginSubjectHash(identifier, address), "failure", undefined, limit);
        if (!result.allowed) return lockedOutMessage(result.retryAfterSeconds, "attempts");
      } catch (error) {
        console.error("[auth] Attempt limit unavailable:", error);
      }
    }
    return null;
  }

  /** Limits guesses at the 6-digit code emailed to `email`; `clear` forgets them once one is right. */
  private async limitCodeEntry(email: string, clientAddress: string): Promise<{ clear: () => Promise<void> }> {
    const forEmail = [
      { limit: AUTH_LIMITS.code, identifier: email, address: clientAddress },
      { limit: AUTH_LIMITS.codeTarget, identifier: email, address: "any" },
    ];
    await this.limit([{ limit: AUTH_LIMITS.codeClient, address: limitableAddress(clientAddress) }, ...forEmail]);
    return {
      clear: async () => {
        for (const { limit, identifier, address } of forEmail) {
          await this.throttle.record(loginSubjectHash(identifier, address), "success", undefined, limit)
            .catch((error) => console.error("[auth] Attempt limit unavailable:", error));
        }
      },
    };
  }
}
