"use server";

import { isUniqueViolation } from "@/lib/errors/unique-violation";
import { randomUUID } from "node:crypto";

import { getActionRepository, requirePlayer } from "@/app/actions/action-context";
import { hashPin } from "@/lib/auth/pin";
import { createAccountGroupSchema } from "@/lib/validation/group";

import { runAction, type ActionResult } from "@/app/actions/action-result";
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
