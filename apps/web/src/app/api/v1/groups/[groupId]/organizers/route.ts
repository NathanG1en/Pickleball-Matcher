import { getGroupAdminService } from "@/app/actions/action-context";
import { apiOk, parseJsonBody, requireApiGroupPlayer, withApiV1 } from "@/app/api/v1/_lib/http";
import { updateGroupOrganizersSchema } from "@/lib/validation/group";

const bodySchema = updateGroupOrganizersSchema.omit({ groupId: true });

/** Adds and removes organizers in one change. */
export async function PATCH(request: Request, context: { params: Promise<{ groupId: string }> }) {
  return withApiV1(async () => {
    const { groupId } = await context.params;
    const { access } = await requireApiGroupPlayer(request, groupId);
    await getGroupAdminService().updateOrganizers(access, bodySchema.parse(await parseJsonBody(request)));
    return apiOk({ updated: true as const });
  });
}
