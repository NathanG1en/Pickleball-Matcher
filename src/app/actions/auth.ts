"use server";

import { isUniqueViolation } from "@/lib/errors/unique-violation";
import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";

import { getActionRepository, requirePlayer } from "@/app/actions/action-context";
import { hashPin } from "@/lib/auth/pin";
import {
  createOrganizerSession,
  getOrganizerSessionSecret,
  ORGANIZER_SESSION_COOKIE,
} from "@/lib/auth/session";
import { createAccountGroupSchema, createGroupSchema } from "@/lib/validation/group";

import { runAction, whenUniqueViolation, type ActionResult } from "@/app/actions/action-result";
export type { ActionResult };

export async function createAccountGroupAction(input: unknown): Promise<ActionResult<{ groupId: string; name: string }>> {
  return runAction(input, {
    schema: createAccountGroupSchema,
    invalid: { message: "Enter a valid group name.", fieldErrors: true },
    fallback: "We couldn't create your group right now. Your details are still here, so try again in a moment.",
    hideErrorDetails: true,
    onError: (error) =>
      isUniqueViolation(error)
        ? { ok: false, error: "A group with this exact name already exists.", fieldErrors: { name: ["This group name is already taken."] } }
        : error instanceof Error && error.message === "Not signed in"
          ? { ok: false, error: "Sign in to your player account to create a group." }
          : undefined,
  }, async (data) => {
    const accountId = await requirePlayer();
    const repository = getActionRepository();
    if ((await repository.getGroupsByName(data.name)).length > 0) {
      return { ok: false, error: "A group with this exact name already exists.", fieldErrors: { name: ["This group name is already taken."] } };
    }
    const groupId = `grp_${randomUUID().slice(0, 10)}`;
    await repository.insertGroup({
      id: groupId,
      name: data.name,
      organizerPinHash: await hashPin(randomUUID()),
      createdAt: new Date(),
      isPublic: data.isPublic,
      ownerAccountId: accountId,
    });
    return { ok: true, data: { groupId, name: data.name } };
  });
}

export async function createGroupAction(input: unknown): Promise<ActionResult<{ groupId: string; name: string }>> {
  return runAction(input, {
    schema: createGroupSchema,
    invalid: { message: "Please correct the errors in the form.", fieldErrors: true },
    fallback: "Failed to create group",
    onError: whenUniqueViolation({ ok: false, error: "A group with this exact name already exists.", fieldErrors: { name: ["This group name is already taken."] } }),
  }, async (data): Promise<ActionResult<{ groupId: string; name: string }>> => {
    const expectedSetupToken = process.env.SETUP_TOKEN;
    if (!expectedSetupToken || data.setupToken !== expectedSetupToken) {
      return { ok: false, error: "Invalid or missing setup token", fieldErrors: { setupToken: ["Check the setup token and try again."] } };
    }

    const repository = getActionRepository();
    if ((await repository.getGroupsByName(data.name)).length > 0) {
      return { ok: false, error: "A group with this exact name already exists.", fieldErrors: { name: ["This group name is already taken."] } };
    }
    const groupId = `grp_${randomUUID().slice(0, 10)}`;
    const pinHash = await hashPin(data.pin);

    await repository.insertGroup({
      id: groupId,
      name: data.name,
      organizerPinHash: pinHash,
      createdAt: new Date(),
      isPublic: data.isPublic,
    });

    const session = await createOrganizerSession({
      groupId,
      secret: getOrganizerSessionSecret(),
    });

    try {
      const cookieStore = await cookies();
      cookieStore.set(session.cookie.name, session.cookie.value, session.cookie.options);
    } catch {
      // In non-request test contexts cookies() may throw
    }

    return {
      ok: true,
      data: {
        groupId,
        name: data.name,
      },
    };
  });
}

export async function organizerLogoutAction(): Promise<ActionResult> {
  try {
    const cookieStore = await cookies();
    cookieStore.delete(ORGANIZER_SESSION_COOKIE);
  } catch {
    // Non-request test contexts
  }
  return { ok: true, data: undefined };
}
