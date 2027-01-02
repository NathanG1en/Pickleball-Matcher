import "server-only";

import { z } from "zod";

import { getActionRepository, nextRecordId } from "@/app/actions/action-context";
import type { VerifiedNativeOAuthIdentity } from "@/lib/auth/native-oauth";
import { suggestUsernameForEmail } from "@/lib/auth/social-sign-in";
import { GOOGLE_EMAIL_UNVERIFIED } from "@/lib/domain/player-account-service";
import { normalizeInitialRating } from "@/lib/domain/rating-display";
import {
  ApiHttpError,
  apiOk,
  issueMobileSessionToken,
  parseJsonBody,
  serializeSelfAccount,
  withApiV1,
} from "@/app/api/v1/_lib/http";

const DEFAULT_RATING = { beginner: 900, intermediate: 1_000, advanced: 1_100 } as const;

const oauthRequestSchema = z.object({
  idToken: z.string().min(1, "Identity token is required."),
  fullName: z.string().trim().max(80).optional().nullable(),
  signup: z
    .object({
      username: z
        .string()
        .trim()
        .min(3, "Username must be at least 3 characters.")
        .max(24, "Username must be 24 characters or fewer.")
        .regex(/^[a-zA-Z0-9_.-]+$/, "Username may only contain letters, numbers, underscores, dots, and hyphens."),
      name: z.string().trim().min(1, "Name is required.").max(48, "Name must be 48 characters or fewer."),
      gender: z.enum(["male", "female"]),
      skillLevel: z.enum(["beginner", "intermediate", "advanced"]).default("intermediate"),
      customRating: z.boolean().default(false),
      initialRating: z.number().optional(),
    })
    .optional(),
});

export async function handleNativeOAuthPost(
  request: Request,
  verifyToken: (idToken: string) => Promise<VerifiedNativeOAuthIdentity>,
) {
  return withApiV1(async () => {
    const body = oauthRequestSchema.parse(await parseJsonBody(request));

    let identity: VerifiedNativeOAuthIdentity;
    try {
      identity = await verifyToken(body.idToken);
    } catch (error) {
      const message = error instanceof Error ? error.message : "Invalid identity token.";
      throw new ApiHttpError(401, "invalid_oauth_token", message);
    }

    const repository = getActionRepository();

    // 1. Existing OAuth link → sign in immediately.
    const existingLink = await repository.getOAuthAccount(identity.provider, identity.providerUserId);
    if (existingLink) {
      const account = await repository.getPlayerAccount(existingLink.accountId);
      if (account) {
        const session = await issueMobileSessionToken(account.id);
        return apiOk({
          status: "signed_in" as const,
          token: session.token,
          expiresAt: session.expiresAt,
          account: serializeSelfAccount(account),
        });
      }
    }

    // 2. Match by verified email if present.
    if (identity.email && identity.emailVerified) {
      const existingByEmail = await repository.getPlayerAccountByEmail(identity.email);
      if (existingByEmail) {
        if (!existingByEmail.emailVerified) {
          throw new ApiHttpError(409, "conflict", GOOGLE_EMAIL_UNVERIFIED);
        }
        await repository.createOAuthAccount({
          id: nextRecordId("oauth"),
          accountId: existingByEmail.id,
          provider: identity.provider,
          providerUserId: identity.providerUserId,
          email: identity.email,
          createdAt: new Date(),
        });
        const session = await issueMobileSessionToken(existingByEmail.id);
        return apiOk({
          status: "signed_in" as const,
          token: session.token,
          expiresAt: session.expiresAt,
          account: serializeSelfAccount(existingByEmail),
        });
      }
    }

    // Google vouches for the email an account gets, as on the PWA's Google return page.
    if (identity.provider === "google" && !(identity.email && identity.emailVerified)) {
      throw new ApiHttpError(403, "not_allowed", "Google didn't confirm that email address. Please try another account.");
    }

    // 3. First-time user without profile completion details → prompt mobile onboarding.
    if (!body.signup) {
      return apiOk({
        status: "needs_profile" as const,
        provider: identity.provider,
        email: identity.email,
        suggestedName: body.fullName?.trim() || identity.name || null,
        suggestedUsername: identity.email ? await suggestUsernameForEmail(repository, identity.email) : null,
      });
    }

    // 4. Create new account and link OAuth identity in one transaction.
    const username = body.signup.username.toLowerCase();
    if (await repository.getPlayerAccountByUsername(username)) {
      throw new ApiHttpError(409, "conflict", "That username is already taken.", "username");
    }

    const now = new Date();
    const accountId = nextRecordId("usr");
    const initialRating =
      body.signup.customRating && body.signup.initialRating !== undefined
        ? normalizeInitialRating(body.signup.initialRating)
        : DEFAULT_RATING[body.signup.skillLevel];

    await repository.transaction(async (tx) => {
      await tx.createPlayerAccount({
        id: accountId,
        username,
        name: body.signup!.name,
        gender: body.signup!.gender,
        passwordHash: null,
        skillLevel: body.signup!.skillLevel,
        initialRating,
        email: identity.email,
        emailVerified: Boolean(identity.email && identity.emailVerified),
        createdAt: now,
      });
      await tx.createOAuthAccount({
        id: nextRecordId("oauth"),
        accountId,
        provider: identity.provider,
        providerUserId: identity.providerUserId,
        email: identity.email,
        createdAt: now,
      });
    });

    const created = await repository.getPlayerAccount(accountId);
    if (!created) {
      throw new ApiHttpError(500, "internal_error", "Account could not be loaded after signup.");
    }

    const session = await issueMobileSessionToken(created.id);
    return apiOk(
      {
        status: "signed_in" as const,
        token: session.token,
        expiresAt: session.expiresAt,
        account: serializeSelfAccount(created),
      },
      201,
    );
  });
}
