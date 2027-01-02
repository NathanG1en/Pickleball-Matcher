import { getRosterService } from "@/app/actions/action-context";
import { apiOk, parseJsonBody, requireApiGroupAction, withApiV1 } from "@/app/api/v1/_lib/http";
import { resolveImportUsernamesSchema } from "@/lib/validation/group";

const bodySchema = resolveImportUsernamesSchema.omit({ groupId: true });

/** Looks up pasted @usernames; an unknown one maps to null. */
export async function POST(request: Request, context: { params: Promise<{ groupId: string }> }) {
  return withApiV1(async () => {
    const { groupId } = await context.params;
    const { accountId } = await requireApiGroupAction(request, groupId, "organize");
    const { usernames } = bodySchema.parse(await parseJsonBody(request));
    return apiOk({ accounts: await getRosterService().resolveImportUsernames(groupId, accountId, usernames) });
  });
}
