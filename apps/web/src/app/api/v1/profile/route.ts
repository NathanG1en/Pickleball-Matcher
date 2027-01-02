import { z } from "zod";

import { getActionRepository, getPlayerAccountService } from "@/app/actions/action-context";
import {
  ApiHttpError,
  apiOk,
  parseJsonBody,
  requireApiPlayer,
  serializeSelfAccount,
  withApiV1,
} from "@/app/api/v1/_lib/http";
import { eloToDupr } from "@/lib/domain/rating-display";
import { loadProfileInsights } from "@/lib/players/load-profile-insights";

const updateProfileSchema = z.object({
  name: z.string().trim().min(1).max(48).optional(),
  gender: z.enum(["male", "female"]).optional(),
  avatarColor: z.string().trim().max(32).nullable().optional(),
  avatarIcon: z.string().trim().max(32).nullable().optional(),
  isPublic: z.boolean().optional(),
});

export async function GET(request: Request) {
  return withApiV1(async () => {
    const accountId = await requireApiPlayer(request);
    const repository = getActionRepository();
    const [account, history, bestPartner] = await Promise.all([
      repository.getPlayerAccount(accountId),
      repository.listPlayerSessionHistory(accountId),
      repository.getBestPartner(accountId),
    ]);
    if (!account) throw new ApiHttpError(401, "unauthorized", "Sign in required.");

    const { insights, dashboard } = await loadProfileInsights({
      repository,
      accountId,
      history,
      startingRating: account.initialRating,
      includeMatches: true,
      includeSynergies: true,
    });

    const wins = history.reduce((total, session) => total + session.wins, 0);
    const losses = history.reduce((total, session) => total + session.losses, 0);
    const sessionCount = new Set(history.map((item) => item.sessionId)).size;
    const totalGames = wins + losses;
    const winRatePercent = totalGames > 0 ? Number(((wins / totalGames) * 100).toFixed(1)) : 0;

    return apiOk({
      account: serializeSelfAccount(account),
      stats: {
        sessionCount,
        wins,
        losses,
        winRatePercent,
      },
      bestPartner: bestPartner
        ? {
            username: bestPartner.username,
            synergyScore: bestPartner.synergyScore,
            matchesPlayed: bestPartner.matchesPlayed,
          }
        : null,
      history: history.map((item, idx) => {
        const prevRating =
          idx < history.length - 1 ? history[idx + 1]!.rating : account.initialRating;
        return {
          sessionId: item.sessionId,
          groupId: item.groupId,
          groupName: item.groupName,
          sessionName: item.sessionName ?? null,
          sessionType: item.type ?? "regular",
          startedAt: item.startedAt.toISOString(),
          endedAt: null,
          wins: item.wins,
          losses: item.losses,
          ratingBefore: eloToDupr(prevRating),
          ratingAfter: eloToDupr(item.rating),
        };
      }),
      recentForm: insights.recentForm,
      ratingMilestones: {
        peakDupr: insights.ratingMilestones.peakDupr,
        bestSessionGainDupr: insights.ratingMilestones.bestSessionGainDupr,
      },
      dashboard,
      matchups: {
        topChemistryPartners: insights.topChemistryPartners,
        mostPlayedPartners: insights.mostPlayedPartners,
        rivals: insights.rivals,
      },
    });
  });
}

export async function PATCH(request: Request) {
  return withApiV1(async () => {
    const accountId = await requireApiPlayer(request);
    const body = updateProfileSchema.parse(await parseJsonBody(request));
    const service = getPlayerAccountService();

    if (body.name !== undefined || body.gender !== undefined) {
      await service.updateProfile(accountId, { name: body.name, gender: body.gender });
    }
    if (body.avatarColor !== undefined || body.avatarIcon !== undefined) {
      await service.updateAvatar(
        accountId,
        body.avatarColor ?? null,
        body.avatarIcon ?? null,
      );
    }
    if (body.isPublic !== undefined) {
      await service.updatePrivacy(accountId, body.isPublic, undefined);
    }

    const updated = await getActionRepository().getPlayerAccount(accountId);
    if (!updated) throw new ApiHttpError(404, "not_found", "Account not found.");
    return apiOk({ account: serializeSelfAccount(updated) });
  });
}
