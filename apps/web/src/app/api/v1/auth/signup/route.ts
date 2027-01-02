import { z } from "zod";

import {
  getAccountRecovery,
  getActionRepository,
  getPlayerAccountService,
} from "@/app/actions/action-context";
import { clientAddressFrom } from "@/lib/auth/login-throttle";
import { PlayerAccountService } from "@/lib/domain/player-account-service";
import { normalizeInitialRating } from "@/lib/domain/rating-display";
import {
  ApiHttpError,
  apiOk,
  issueMobileSessionToken,
  parseJsonBody,
  serializeSelfAccount,
  withApiV1,
} from "@/app/api/v1/_lib/http";

const signupSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3, "Username must be at least 3 characters.")
    .max(24, "Username must be 24 characters or fewer.")
    .regex(/^[a-zA-Z0-9_.-]+$/, "Username may only contain letters, numbers, underscores, dots, and hyphens."),
  name: z.string().trim().min(1, "Name is required.").max(48, "Name must be 48 characters or fewer."),
  gender: z.enum(["male", "female"]),
  password: z.string().min(8, "Password must be at least 8 characters."),
  skillLevel: z.enum(["beginner", "intermediate", "advanced"]).default("intermediate"),
  customRating: z.boolean().default(false),
  initialRating: z.number().optional(),
  email: z.string().trim().email("Please enter a valid email address.").optional().nullable(),
});

export async function POST(request: Request) {
  return withApiV1(async () => {
    const body = signupSchema.parse(await parseJsonBody(request));
    PlayerAccountService.checkPasswordLength(body.password, "password");

    const recovery = getAccountRecovery();
    await recovery.limitSignup(clientAddressFrom(request.headers));

    const service = getPlayerAccountService();
    if (await service.isUsernameTaken(body.username)) {
      throw new ApiHttpError(409, "conflict", "That username is already taken.", "username");
    }

    const normalizedEmail = body.email ? body.email.trim().toLowerCase() : null;
    if (normalizedEmail && (await service.isEmailTaken(normalizedEmail))) {
      throw new ApiHttpError(409, "conflict", "That email is already registered to another account.", "email");
    }

    const initialRating =
      body.customRating && body.initialRating !== undefined
        ? normalizeInitialRating(body.initialRating)
        : 1000;

    const { accountId } = await service.signUp({
      username: body.username,
      name: body.name,
      gender: body.gender,
      password: body.password,
      skillLevel: body.skillLevel,
      customRating: body.customRating,
      initialRating,
      email: normalizedEmail,
    });

    if (normalizedEmail) {
      await recovery.sendSignupCode({ email: normalizedEmail, password: body.password, name: body.name });
    }

    const account = await getActionRepository().getPlayerAccount(accountId);
    if (!account) {
      throw new ApiHttpError(500, "internal_error", "Account could not be loaded after signup.");
    }

    const session = await issueMobileSessionToken(account.id);
    return apiOk(
      {
        token: session.token,
        expiresAt: session.expiresAt,
        account: serializeSelfAccount(account),
      },
      201,
    );
  });
}
