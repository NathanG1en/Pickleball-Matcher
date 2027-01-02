import { randomUUID } from "node:crypto";

import { importPlayerEntrySchema } from "@/lib/validation/group";
import {
  apiOk,
  getApiGroupAccess,
  getOpenPlayService,
  parseJsonBody,
  withApiV1,
} from "@/app/api/v1/_lib/http";

/** Adds a new guest to the roster and checks them in, together. */
export async function POST(
  request: Request,
  context: { params: Promise<{ groupId: string; sessionId: string }> },
) {
  return withApiV1(async () => {
    const { groupId, sessionId } = await context.params;
    const access = await getApiGroupAccess(request, groupId);
    const raw = (await parseJsonBody(request)) as Record<string, unknown>;
    const entry = importPlayerEntrySchema.options[2].parse({ ...raw, kind: "guest" });
    const { session, guest } = await getOpenPlayService().addGuest(access, {
      groupId,
      sessionId,
      guest: {
        id: `p_${randomUUID().slice(0, 10)}`,
        groupId,
        name: entry.name,
        gender: entry.gender ?? "male",
        active: true,
      },
      initialRating: entry.initialRating,
    });
    return apiOk({ session, guest }, 201);
  });
}
