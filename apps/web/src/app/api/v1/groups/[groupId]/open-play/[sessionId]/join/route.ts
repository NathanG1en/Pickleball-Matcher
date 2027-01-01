import {
  apiOk,
  getApiGroupAccess,
  getOpenPlayService,
  withApiV1,
} from "@/app/api/v1/_lib/http";

export async function POST(
  request: Request,
  context: { params: Promise<{ groupId: string; sessionId: string }> },
) {
  return withApiV1(async () => {
    const { groupId, sessionId } = await context.params;
    const access = await getApiGroupAccess(request, groupId);
    const session = await getOpenPlayService().join(access, { groupId, sessionId });
    return apiOk({ session });
  });
}
