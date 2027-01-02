"use server";

import { getGroupAccess } from "@/app/actions/group-access";
import { runAction } from "@/app/actions/action-result";
import { getQuickSessionService, requirePlayer } from "@/app/actions/action-context";
import { saveTemporaryGroupSchema } from "@/lib/validation/temporary";

export async function saveTemporaryGroupAction(input: unknown): Promise<{ ok: boolean; groupId?: string; error?: string }> {
  return runAction(input, {
    schema: saveTemporaryGroupSchema,
    invalid: "The quick session data is invalid. Review the group and scores, then try again.",
    fallback: "Unable to save the session.",
  }, async (data) => {
    const accountId = await requirePlayer();
    const access = data.targetGroupId ? await getGroupAccess(data.targetGroupId, { accountId }) : null;
    return { ok: true, groupId: await getQuickSessionService().save(accountId, access, data) };
  });
}
