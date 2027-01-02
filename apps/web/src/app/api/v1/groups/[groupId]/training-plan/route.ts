import { getActionRepository, getTrainingService } from "@/app/actions/action-context";
import { apiOk, parseJsonBody, requireApiGroupAction, withApiV1 } from "@/app/api/v1/_lib/http";
import { getWeekNumberFromDate } from "@/lib/domain/training-calculator";
import { publishWeeklyPlanSchema } from "@/lib/validation/training";

type Context = { params: Promise<{ groupId: string }> };

const bodySchema = publishWeeklyPlanSchema.omit({ groupId: true });

/** What the plan editor starts from: the drills to pick and this week's plan, if there is one. */
export async function GET(request: Request, context: Context) {
  return withApiV1(async () => {
    const { groupId } = await context.params;
    const { access } = await requireApiGroupAction(request, groupId, "organize");
    const { year, weekNumber } = getWeekNumberFromDate();
    const repository = getActionRepository();
    const [group, drills, existingPlan] = await Promise.all([
      access.group(),
      repository.listChallengeTemplates(groupId),
      repository.getWeeklyTrainingPlan(groupId, year, weekNumber),
    ]);
    return apiOk({ groupName: group?.name ?? "", year, weekNumber, drills, existingPlan });
  });
}

export async function POST(request: Request, context: Context) {
  return withApiV1(async () => {
    const { groupId } = await context.params;
    const { accountId } = await requireApiGroupAction(request, groupId, "organize");
    const body = bodySchema.parse(await parseJsonBody(request));
    const planId = await getTrainingService().publishGroupPlan(accountId, { ...body, groupId });
    return apiOk({ planId }, 201);
  });
}
