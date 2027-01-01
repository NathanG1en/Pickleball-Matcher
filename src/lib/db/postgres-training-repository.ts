import type { PostgresRepositories } from "@/lib/db/postgres-repositories";
import { PostgresArea } from "@/lib/db/postgres-area";
import type { DomainRepository, TrainingRepository } from "@/lib/domain/repositories";
import type { ChallengeTemplateRecord, ChallengeTrackingFormat, GroupTrainingPlanRecord, GroupTrainingPlanItemRecord, PersonalTrainingPlanRecord, PersonalTrainingPlanItemRecord, TrainingResultRecord, TrainingResultParticipantRecord, PartnerTrainingRequest, TrainingProgressSummary } from "@/lib/domain/types";
import { calculateTotalPracticePoints, calculateWeeklyStreak, getWeekRange } from "@/lib/domain/training-calculator";
import { type ChallengeTemplateRow, mapChallengeTemplate, type GroupTrainingPlanRow, mapGroupTrainingPlan, type GroupTrainingPlanItemRow, mapGroupTrainingPlanItem, type PersonalTrainingPlanRow, mapPersonalTrainingPlan, type PersonalTrainingPlanItemRow, mapPersonalTrainingPlanItem, type TrainingResultRow, mapTrainingResult } from "@/lib/db/postgres-rows";

/** Drills, training plans and results in Postgres (#224). */
export class PostgresTrainingRepository extends PostgresArea implements TrainingRepository {
  async listChallengeTemplates(groupId?: string): Promise<readonly ChallengeTemplateRecord[]> {
    const rows = groupId
      ? await this.query<ChallengeTemplateRow[]>`
          select
            id, scope, group_id, title, slug, description, instructions,
            skill_category, skill_levels, participant_format, tracking_format,
            score_unit, higher_is_better, default_target_goal,
            recommended_duration_minutes, video_url, is_active, created_at, updated_at
          from challenge_templates
          where is_active = true and (scope = 'system' or group_id = ${groupId})
          order by title asc
        `
      : await this.query<ChallengeTemplateRow[]>`
          select
            id, scope, group_id, title, slug, description, instructions,
            skill_category, skill_levels, participant_format, tracking_format,
            score_unit, higher_is_better, default_target_goal,
            recommended_duration_minutes, video_url, is_active, created_at, updated_at
          from challenge_templates
          where is_active = true and scope = 'system'
          order by title asc
        `;
    return rows.map(mapChallengeTemplate);
  }

  async getChallengeTemplate(id: string): Promise<ChallengeTemplateRecord | null> {
    const rows = await this.query<ChallengeTemplateRow[]>`
      select
        id, scope, group_id, title, slug, description, instructions,
        skill_category, skill_levels, participant_format, tracking_format,
        score_unit, higher_is_better, default_target_goal,
        recommended_duration_minutes, video_url, is_active, created_at, updated_at
      from challenge_templates
      where id = ${id}
    `;
    return rows[0] ? mapChallengeTemplate(rows[0]) : null;
  }

  async getWeeklyTrainingPlan(
    groupId: string,
    year: number,
    weekNumber: number,
  ): Promise<{ plan: GroupTrainingPlanRecord; items: readonly GroupTrainingPlanItemRecord[] } | null> {
    const planRows = await this.query<GroupTrainingPlanRow[]>`
      select * from group_training_plans
      where group_id = ${groupId} and year = ${year} and week_number = ${weekNumber}
    `;
    if (!planRows[0]) return null;
    const plan = mapGroupTrainingPlan(planRows[0]);

    const itemRows = await this.query<GroupTrainingPlanItemRow[]>`
      select
        i.id, i.plan_id, i.challenge_id, i.custom_goal_description, i.target_benchmark, i.sort_order,
        c.scope as challenge_scope, c.group_id as challenge_group_id, c.title as challenge_title,
        c.slug as challenge_slug, c.description as challenge_description, c.instructions as challenge_instructions,
        c.skill_category as challenge_skill_category, c.skill_levels as challenge_skill_levels, c.participant_format as challenge_participant_format,
        c.tracking_format as challenge_tracking_format, c.score_unit as challenge_score_unit,
        c.higher_is_better as challenge_higher_is_better, c.default_target_goal as challenge_default_target_goal,
        c.recommended_duration_minutes as challenge_recommended_duration_minutes,
        c.video_url as challenge_video_url,
        c.is_active as challenge_is_active, c.created_at as challenge_created_at, c.updated_at as challenge_updated_at
      from group_training_plan_items i
      left join challenge_templates c on c.id = i.challenge_id
      where i.plan_id = ${plan.id}
      order by i.sort_order asc
    `;

    return {
      plan,
      items: itemRows.map(mapGroupTrainingPlanItem),
    };
  }

  async listActiveGroupTrainingPlans(
    groupIds: readonly string[],
  ): Promise<readonly { plan: GroupTrainingPlanRecord; groupName: string; challengeCount: number; completedCount: number }[]> {
    if (groupIds.length === 0) return [];
    const rows = await this.query<{
      id: string;
      group_id: string;
      group_name: string;
      year: number;
      week_number: number;
      title: string;
      focus_notes: string | null;
      status: "draft" | "published" | "archived";
      published_at: Date | null;
      created_by_account_id: string | null;
      created_at: Date;
      updated_at: Date;
      challenge_count: string | number;
    }[]>`
      select
        p.*,
        g.name as group_name,
        count(i.id) as challenge_count
      from group_training_plans p
      join groups g on g.id = p.group_id
      left join group_training_plan_items i on i.plan_id = p.id
      where p.group_id = any(${groupIds as string[]}::text[])
        and p.status = 'published'
      group by p.id, g.name
      order by p.created_at desc
    `;

    return rows.map((r) => ({
      plan: mapGroupTrainingPlan(r),
      groupName: r.group_name,
      challengeCount: Number(r.challenge_count),
      completedCount: 0,
    }));
  }

  async createWeeklyTrainingPlan(
    plan: GroupTrainingPlanRecord,
    items: readonly GroupTrainingPlanItemRecord[],
  ): Promise<void> {
    await this.transaction(async (repo) => {
      const pRepo = repo as PostgresRepositories;
      await pRepo.query`
        insert into group_training_plans (
          id, group_id, year, week_number, title, focus_notes, status, published_at, created_by_account_id, created_at, updated_at
        ) values (
          ${plan.id}, ${plan.groupId}, ${plan.year}, ${plan.weekNumber}, ${plan.title},
          ${plan.focusNotes ?? null}, ${plan.status}, ${plan.publishedAt ?? null},
          ${plan.createdByAccountId ?? null}, ${plan.createdAt}, ${plan.updatedAt}
        )
        on conflict (group_id, year, week_number) do update set
          title = excluded.title,
          focus_notes = excluded.focus_notes,
          status = excluded.status,
          published_at = excluded.published_at,
          updated_at = excluded.updated_at
      `;

      await pRepo.query`
        delete from group_training_plan_items where plan_id = ${plan.id}
      `;

      for (const item of items) {
        await pRepo.query`
          insert into group_training_plan_items (
            id, plan_id, challenge_id, custom_goal_description, target_benchmark, sort_order
          ) values (
            ${item.id}, ${item.planId}, ${item.challengeId}, ${item.customGoalDescription ?? null},
            ${item.targetBenchmark ?? null}, ${item.sortOrder}
          )
        `;
      }
    });
  }

  async recordTrainingResult(
    result: TrainingResultRecord,
    participants: readonly TrainingResultParticipantRecord[],
  ): Promise<void> {
    await this.transaction(async (repo) => {
      const pRepo = repo as PostgresRepositories;
      await pRepo.query`
        insert into training_results (
          id, account_id, group_id, plan_item_id, challenge_id, logged_by_player_id,
          score_primary, score_secondary, metric_value, completed, notes, recorded_at, version
        ) values (
          ${result.id}, ${result.accountId ?? null}, ${result.groupId ?? null},
          ${result.planItemId ?? null}, ${result.challengeId}, ${result.loggedByPlayerId ?? null},
          ${result.scorePrimary}, ${result.scoreSecondary ?? null}, ${result.metricValue},
          ${result.completed}, ${result.notes ?? null}, ${result.recordedAt}, ${result.version}
        )
      `;

      for (const part of participants) {
        await pRepo.query`
          insert into training_result_participants (
            id, result_id, player_id, account_id, role, status, score_primary, score_secondary, metric_value
          ) values (
            ${part.id}, ${result.id}, ${part.playerId ?? null}, ${part.accountId ?? null}, ${part.role},
            ${part.status ?? "accepted"}, ${part.scorePrimary ?? null}, ${part.scoreSecondary ?? null}, ${part.metricValue ?? null}
          )
          on conflict do nothing
        `;
      }
    });
  }

  async getTrainingResult(resultId: string): Promise<TrainingResultRecord | null> {
    const rows = await this.query<TrainingResultRow[]>`
      select * from training_results where id = ${resultId}
    `;
    return rows[0] ? mapTrainingResult(rows[0]) : null;
  }

  async listTrainingResultsForChallenge(
    challengeId: string,
    options?: { accountId?: string; playerId?: string; groupId?: string; limit?: number },
  ): Promise<readonly TrainingResultRecord[]> {
    const limit = options?.limit ?? 50;
    let rows: TrainingResultRow[];

    if (options?.accountId && options?.groupId) {
      rows = await this.query<TrainingResultRow[]>`
        select distinct r.* from training_results r
        left join training_result_participants p on p.result_id = r.id
        where r.challenge_id = ${challengeId}
          and r.group_id = ${options.groupId}
          and (r.account_id = ${options.accountId} or (p.account_id = ${options.accountId} and p.status = 'accepted'))
        order by r.recorded_at desc
        limit ${limit}
      `;
    } else if (options?.accountId) {
      rows = await this.query<TrainingResultRow[]>`
        select distinct r.* from training_results r
        left join training_result_participants p on p.result_id = r.id
        where r.challenge_id = ${challengeId}
          and (r.account_id = ${options.accountId} or (p.account_id = ${options.accountId} and p.status = 'accepted'))
        order by r.recorded_at desc
        limit ${limit}
      `;
    } else if (options?.playerId) {
      rows = await this.query<TrainingResultRow[]>`
        select distinct r.* from training_results r
        left join training_result_participants p on p.result_id = r.id
        where r.challenge_id = ${challengeId}
          and (r.logged_by_player_id = ${options.playerId} or (p.player_id = ${options.playerId} and p.status = 'accepted'))
        order by r.recorded_at desc
        limit ${limit}
      `;
    } else if (options?.groupId) {
      rows = await this.query<TrainingResultRow[]>`
        select r.* from training_results r
        where r.challenge_id = ${challengeId} and r.group_id = ${options.groupId}
        order by r.recorded_at desc
        limit ${limit}
      `;
    } else {
      rows = await this.query<TrainingResultRow[]>`
        select r.* from training_results r
        where r.challenge_id = ${challengeId}
        order by r.recorded_at desc
        limit ${limit}
      `;
    }

    if (rows.length === 0) return [];

    const partsByResult = await this.loadTrainingResultParticipants(rows.map((r) => r.id));

    return rows.map((r) => {
      const base = mapTrainingResult(r);
      const parts = partsByResult.get(r.id) ?? [];
      if (options?.accountId && base.accountId !== options.accountId) {
        const myPart = parts.find((p) => p.accountId === options.accountId && p.status === "accepted");
        if (myPart && myPart.metricValue != null) {
          return {
            ...base,
            scorePrimary: myPart.scorePrimary ?? base.scorePrimary,
            scoreSecondary: myPart.scoreSecondary ?? base.scoreSecondary,
            metricValue: myPart.metricValue,
            participants: parts,
          };
        }
      }
      return {
        ...base,
        participants: parts,
      };
    });
  }

  private async loadTrainingResultParticipants(
    resultIds: readonly string[],
  ): Promise<Map<string, TrainingResultParticipantRecord[]>> {
    const partsByResult = new Map<string, TrainingResultParticipantRecord[]>();
    if (resultIds.length === 0) return partsByResult;

    const participantRows = await this.query<{
      id: string;
      result_id: string;
      player_id: string | null;
      account_id: string | null;
      role: "primary" | "partner" | "opponent" | "feeder" | "group_member";
      status: "pending" | "accepted" | "rejected" | null;
      score_primary: number | null;
      score_secondary: number | null;
      metric_value: number | null;
      player_name: string | null;
      account_name: string | null;
      username: string | null;
    }[]>`
      select
        p.*,
        pl.name as player_name,
        acc.name as account_name,
        acc.username as username
      from training_result_participants p
      left join players pl on pl.id = p.player_id
      left join player_accounts acc on acc.id = p.account_id
      where p.result_id = any(${[...resultIds]}::text[])
    `;

    for (const pr of participantRows) {
      const list = partsByResult.get(pr.result_id) ?? [];
      list.push({
        id: pr.id,
        resultId: pr.result_id,
        playerId: pr.player_id,
        accountId: pr.account_id,
        role: pr.role,
        status: pr.status ?? "accepted",
        scorePrimary: pr.score_primary != null ? Number(pr.score_primary) : null,
        scoreSecondary: pr.score_secondary != null ? Number(pr.score_secondary) : null,
        metricValue: pr.metric_value != null ? Number(pr.metric_value) : null,
        playerName: pr.player_name ?? pr.account_name ?? undefined,
        playerUsername: pr.username ?? undefined,
      });
      partsByResult.set(pr.result_id, list);
    }

    return partsByResult;
  }

  async listTrainingResultsForPlan(planId: string): Promise<readonly TrainingResultRecord[]> {
    const rows = await this.query<TrainingResultRow[]>`
      select r.* from training_results r
      join group_training_plan_items i on i.id = r.plan_item_id
      where i.plan_id = ${planId}
      order by r.recorded_at desc
    `;
    return rows.map(mapTrainingResult);
  }

  async getPlayerPersonalBests(
    accountId?: string,
    playerId?: string,
  ): Promise<ReadonlyMap<string, number>> {
    if (!accountId && !playerId) return new Map();

    const rows = accountId
      ? await this.query<{ challenge_id: string; higher_is_better: boolean; best_metric: number }[]>`
          select
            r.challenge_id,
            c.higher_is_better,
            case when c.higher_is_better
              then max(case when r.account_id = ${accountId} then r.metric_value else coalesce(p.metric_value, r.metric_value) end)
              else min(case when r.account_id = ${accountId} then r.metric_value else coalesce(p.metric_value, r.metric_value) end)
            end as best_metric
          from training_results r
          join challenge_templates c on c.id = r.challenge_id
          left join training_result_participants p on p.result_id = r.id and p.account_id = ${accountId} and p.status = 'accepted'
          where r.account_id = ${accountId} or p.id is not null
          group by r.challenge_id, c.higher_is_better
        `
      : await this.query<{ challenge_id: string; higher_is_better: boolean; best_metric: number }[]>`
          select
            r.challenge_id,
            c.higher_is_better,
            case when c.higher_is_better
              then max(case when r.logged_by_player_id = ${playerId!} then r.metric_value else coalesce(p.metric_value, r.metric_value) end)
              else min(case when r.logged_by_player_id = ${playerId!} then r.metric_value else coalesce(p.metric_value, r.metric_value) end)
            end as best_metric
          from training_results r
          join challenge_templates c on c.id = r.challenge_id
          left join training_result_participants p on p.result_id = r.id and p.player_id = ${playerId!} and p.status = 'accepted'
          where r.logged_by_player_id = ${playerId!} or p.id is not null
          group by r.challenge_id, c.higher_is_better
        `;

    const map = new Map<string, number>();
    for (const r of rows) {
      map.set(r.challenge_id, Number(r.best_metric));
    }
    return map;
  }

  async listAccountTrainingResultsSince(accountId: string, since: Date): Promise<readonly TrainingResultRecord[]> {
    const rows = await this.query<TrainingResultRow[]>`
      select distinct r.* from training_results r
      left join training_result_participants p on p.result_id = r.id and p.account_id = ${accountId} and p.status = 'accepted'
      where (r.account_id = ${accountId} or p.id is not null)
        and r.recorded_at >= ${since}
      order by r.recorded_at desc
    `;
    return rows.map(mapTrainingResult);
  }

  async getPlayerLatestTrainingResults(
    accountId?: string,
    playerId?: string,
  ): Promise<ReadonlyMap<string, TrainingResultRecord>> {
    if (!accountId && !playerId) return new Map();

    const rows = accountId
      ? await this.query<TrainingResultRow[]>`
          select distinct on (r.challenge_id) r.* from training_results r
          left join training_result_participants p on p.result_id = r.id and p.account_id = ${accountId} and p.status = 'accepted'
          where r.account_id = ${accountId} or p.id is not null
          order by r.challenge_id, r.recorded_at desc, r.id desc
        `
      : await this.query<TrainingResultRow[]>`
          select distinct on (r.challenge_id) r.* from training_results r
          left join training_result_participants p on p.result_id = r.id and p.player_id = ${playerId!} and p.status = 'accepted'
          where r.logged_by_player_id = ${playerId!} or p.id is not null
          order by r.challenge_id, r.recorded_at desc, r.id desc
        `;

    return new Map(rows.map((row) => {
      const result = mapTrainingResult(row);
      return [result.challengeId, result] as const;
    }));
  }

  async getPlayerTrainingProgress(
    accountId?: string,
    playerId?: string,
  ): Promise<TrainingProgressSummary> {
    if (!accountId && !playerId) {
      return {
        totalCompleted: 0,
        personalBestsCount: 0,
        totalImprovementPoints: 0,
        currentStreakDays: 0,
        currentStreakWeeks: 0,
        totalDaysPracticed: 0,
      };
    }

    const rows = accountId
      ? await this.query<{ count: string; distinct_dates: (string | Date)[]; recorded_dates: Date[] }[]>`
          select
            count(distinct r.id) as count,
            array_agg(distinct (r.recorded_at at time zone 'UTC')::date) as distinct_dates,
            array_agg(r.recorded_at) as recorded_dates
          from training_results r
          left join training_result_participants p on p.result_id = r.id and p.account_id = ${accountId} and p.status = 'accepted'
          where r.account_id = ${accountId} or p.id is not null
        `
      : await this.query<{ count: string; distinct_dates: (string | Date)[]; recorded_dates: Date[] }[]>`
          select
            count(distinct r.id) as count,
            array_agg(distinct (r.recorded_at at time zone 'UTC')::date) as distinct_dates,
            array_agg(r.recorded_at) as recorded_dates
          from training_results r
          left join training_result_participants p on p.result_id = r.id and p.player_id = ${playerId!} and p.status = 'accepted'
          where r.logged_by_player_id = ${playerId!} or p.id is not null
        `;

    const totalCompleted = Number(rows[0]?.count ?? 0);
    const pbs = await this.getPlayerPersonalBests(accountId, playerId);
    const personalBestsCount = pbs.size;

    const totalDaysPracticed = (rows[0]?.distinct_dates ?? []).filter(Boolean).length;
    const totalImprovementPoints = calculateTotalPracticePoints({
      totalCompleted,
      totalDaysPracticed,
      personalBestsCount,
    });
    const recordedDates = (rows[0]?.recorded_dates ?? [])
      .filter(Boolean)
      .map((d) => new Date(d));
    const currentStreakWeeks = calculateWeeklyStreak(recordedDates);

    return {
      totalCompleted,
      personalBestsCount,
      totalImprovementPoints,
      currentStreakDays: totalDaysPracticed,
      currentStreakWeeks,
      totalDaysPracticed,
    };
  }

  async deleteTrainingResult(resultId: string, actorId: string): Promise<boolean> {
    const rows = await this.query<{ id: string; account_id: string | null; logged_by_player_id: string | null; group_id: string | null }[]>`
      select id, account_id, logged_by_player_id, group_id from training_results where id = ${resultId}
    `;
    if (!rows[0]) return false;

    const res = rows[0];
    const isOwner = res.account_id === actorId || res.logged_by_player_id === actorId;
    let isOrg = false;
    if (res.group_id) {
      isOrg = await this.isGroupOrganizer(res.group_id, actorId);
    }

    if (isOwner || isOrg) {
      await this.query`delete from training_results where id = ${resultId}`;
      return true;
    }

    const deletedParticipant = await this.query<{ id: string }[]>`
      delete from training_result_participants
      where result_id = ${resultId}
        and (account_id = ${actorId} or player_id = ${actorId})
      returning id
    `;
    return deletedParticipant.length > 0;
  }

  async updateTrainingResult(
    resultId: string,
    actorId: string,
    updates: {
      readonly scorePrimary: number;
      readonly scoreSecondary?: number | null;
      readonly metricValue: number;
      readonly notes?: string | null;
      readonly recordedAt: Date;
    },
  ): Promise<TrainingResultRecord | null> {
    const rows = await this.query<TrainingResultRow[]>`
      select * from training_results where id = ${resultId}
    `;
    if (!rows[0]) return null;

    const res = rows[0];
    const isOwner = res.account_id === actorId || res.logged_by_player_id === actorId;

    if (!isOwner) {
      const updatedPart = await this.query<{ id: string }[]>`
        update training_result_participants
        set
          score_primary = ${updates.scorePrimary},
          score_secondary = ${updates.scoreSecondary ?? null},
          metric_value = ${updates.metricValue}
        where result_id = ${resultId}
          and (account_id = ${actorId} or player_id = ${actorId})
          and status = 'accepted'
        returning id
      `;

      if (updatedPart.length > 0) {
        const partsByResult = await this.loadTrainingResultParticipants([resultId]);
        return {
          ...mapTrainingResult(res),
          scorePrimary: updates.scorePrimary,
          scoreSecondary: updates.scoreSecondary ?? null,
          metricValue: updates.metricValue,
          participants: partsByResult.get(resultId) ?? [],
        };
      }

      const isOrg = res.group_id ? await this.isGroupOrganizer(res.group_id, actorId) : false;
      if (!isOrg) {
        return null;
      }
    }

    const updatedRows = await this.query<TrainingResultRow[]>`
      update training_results
      set
        score_primary = ${updates.scorePrimary},
        score_secondary = ${updates.scoreSecondary ?? null},
        metric_value = ${updates.metricValue},
        notes = ${updates.notes ?? null},
        recorded_at = ${updates.recordedAt},
        version = version + 1
      where id = ${resultId}
      returning *
    `;
    if (!updatedRows[0]) return null;
    const partsByResult = await this.loadTrainingResultParticipants([resultId]);
    return {
      ...mapTrainingResult(updatedRows[0]),
      participants: partsByResult.get(resultId) ?? [],
    };
  }

  async listPendingPartnerTrainingRequests(accountId: string): Promise<readonly PartnerTrainingRequest[]> {
    const rows = await this.query<{
      participant_id: string;
      result_id: string;
      challenge_id: string;
      challenge_title: string;
      tracking_format: ChallengeTrackingFormat;
      score_unit: string;
      recorded_by_name: string | null;
      recorded_by_username: string | null;
      recorder_score_primary: number;
      recorder_score_secondary: number | null;
      recorder_metric_value: number;
      partner_score_primary: number | null;
      partner_score_secondary: number | null;
      partner_metric_value: number | null;
      notes: string | null;
      recorded_at: Date;
    }[]>`
      select
        p.id as participant_id,
        r.id as result_id,
        r.challenge_id,
        c.title as challenge_title,
        c.tracking_format,
        c.score_unit,
        acc.name as recorded_by_name,
        acc.username as recorded_by_username,
        r.score_primary as recorder_score_primary,
        r.score_secondary as recorder_score_secondary,
        r.metric_value as recorder_metric_value,
        p.score_primary as partner_score_primary,
        p.score_secondary as partner_score_secondary,
        p.metric_value as partner_metric_value,
        r.notes,
        r.recorded_at
      from training_result_participants p
      join training_results r on r.id = p.result_id
      join challenge_templates c on c.id = r.challenge_id
      left join player_accounts acc on acc.id = r.account_id
      where p.account_id = ${accountId}
        and p.role = 'partner'
        and p.status = 'pending'
      order by r.recorded_at desc
    `;

    return rows.map((row) => ({
      participantId: row.participant_id,
      resultId: row.result_id,
      challengeId: row.challenge_id,
      challengeTitle: row.challenge_title,
      trackingFormat: row.tracking_format,
      scoreUnit: row.score_unit,
      recordedByName: row.recorded_by_name ?? "A training partner",
      recordedByUsername: row.recorded_by_username,
      recorderScorePrimary: Number(row.recorder_score_primary),
      recorderScoreSecondary: row.recorder_score_secondary != null ? Number(row.recorder_score_secondary) : null,
      recorderMetricValue: Number(row.recorder_metric_value),
      partnerScorePrimary: Number(row.partner_score_primary ?? row.recorder_score_primary),
      partnerScoreSecondary:
        row.partner_score_secondary != null
          ? Number(row.partner_score_secondary)
          : row.recorder_score_secondary != null
          ? Number(row.recorder_score_secondary)
          : null,
      partnerMetricValue: Number(row.partner_metric_value ?? row.recorder_metric_value),
      notes: row.notes,
      recordedAt: new Date(row.recorded_at),
    }));
  }

  async respondToPartnerTrainingRequest(
    participantId: string,
    accountId: string,
    decision: "accepted" | "rejected",
  ): Promise<boolean> {
    const rows = await this.query<{ id: string }[]>`
      update training_result_participants
      set status = ${decision}
      where id = ${participantId}
        and account_id = ${accountId}
        and role = 'partner'
        and status = 'pending'
      returning id
    `;
    return rows.length > 0;
  }

  async getPersonalWeeklyTrainingPlan(
    accountId: string,
    year: number,
    weekNumber: number,
  ): Promise<{ plan: PersonalTrainingPlanRecord; items: readonly PersonalTrainingPlanItemRecord[] } | null> {
    const planRows = await this.query<PersonalTrainingPlanRow[]>`
      select * from personal_training_plans
      where account_id = ${accountId} and year = ${year} and week_number = ${weekNumber}
    `;
    if (!planRows[0]) return null;
    const plan = mapPersonalTrainingPlan(planRows[0]);

    const itemRows = await this.query<PersonalTrainingPlanItemRow[]>`
      select
        i.id, i.plan_id, i.challenge_id, i.custom_goal_description, i.target_benchmark, i.sort_order,
        c.scope as challenge_scope, c.group_id as challenge_group_id, c.title as challenge_title,
        c.slug as challenge_slug, c.description as challenge_description, c.instructions as challenge_instructions,
        c.skill_category as challenge_skill_category, c.skill_levels as challenge_skill_levels, c.participant_format as challenge_participant_format,
        c.tracking_format as challenge_tracking_format, c.score_unit as challenge_score_unit,
        c.higher_is_better as challenge_higher_is_better, c.default_target_goal as challenge_default_target_goal,
        c.recommended_duration_minutes as challenge_recommended_duration_minutes,
        c.video_url as challenge_video_url,
        c.is_active as challenge_is_active, c.created_at as challenge_created_at, c.updated_at as challenge_updated_at
      from personal_training_plan_items i
      left join challenge_templates c on c.id = i.challenge_id
      where i.plan_id = ${plan.id}
      order by i.sort_order asc
    `;

    return {
      plan,
      items: itemRows.map(mapPersonalTrainingPlanItem),
    };
  }

  async savePersonalWeeklyTrainingPlan(
    plan: PersonalTrainingPlanRecord,
    items: readonly PersonalTrainingPlanItemRecord[],
  ): Promise<void> {
    await this.transaction(async (repo) => {
      const pRepo = repo as PostgresRepositories;
      await pRepo.query`
        insert into personal_training_plans (
          id, account_id, year, week_number, title, focus_notes, status, created_at, updated_at
        ) values (
          ${plan.id}, ${plan.accountId}, ${plan.year}, ${plan.weekNumber}, ${plan.title},
          ${plan.focusNotes ?? null}, ${plan.status}, ${plan.createdAt}, ${plan.updatedAt}
        )
        on conflict (account_id, year, week_number) do update set
          title = excluded.title,
          focus_notes = excluded.focus_notes,
          status = excluded.status,
          updated_at = excluded.updated_at
      `;

      await pRepo.query`
        delete from personal_training_plan_items where plan_id = ${plan.id}
      `;

      for (const item of items) {
        await pRepo.query`
          insert into personal_training_plan_items (
            id, plan_id, challenge_id, custom_goal_description, target_benchmark, sort_order
          ) values (
            ${item.id}, ${item.planId}, ${item.challengeId}, ${item.customGoalDescription ?? null},
            ${item.targetBenchmark ?? null}, ${item.sortOrder}
          )
        `;
      }
    });
  }

  async listTrainingResultsForPersonalPlan(planId: string): Promise<readonly TrainingResultRecord[]> {
    const planRows = await this.query<PersonalTrainingPlanRow[]>`
      select * from personal_training_plans where id = ${planId}
    `;
    if (!planRows[0]) return [];
    const plan = planRows[0];
    const { start, end } = getWeekRange(Number(plan.year), Number(plan.week_number));

    const rows = await this.query<TrainingResultRow[]>`
      select r.* from training_results r
      join personal_training_plan_items i on i.challenge_id = r.challenge_id
      where i.plan_id = ${planId}
        and r.account_id = ${plan.account_id}
        and r.recorded_at >= ${start}
        and r.recorded_at < ${end}
      order by r.recorded_at desc
    `;
    return rows.map(mapTrainingResult);
  }

  async listPersonalTrainingPlans(
    accountId: string,
  ): Promise<readonly { plan: PersonalTrainingPlanRecord; items: readonly PersonalTrainingPlanItemRecord[]; completedChallengeIds: readonly string[] }[]> {
    const planRows = await this.query<PersonalTrainingPlanRow[]>`
      select * from personal_training_plans
      where account_id = ${accountId}
      order by year desc, week_number desc
    `;
    if (planRows.length === 0) return [];

    const planIds = planRows.map((r) => r.id);
    const itemRows = await this.query<PersonalTrainingPlanItemRow[]>`
      select
        i.id, i.plan_id, i.challenge_id, i.custom_goal_description, i.target_benchmark, i.sort_order,
        c.scope as challenge_scope, c.group_id as challenge_group_id, c.title as challenge_title,
        c.slug as challenge_slug, c.description as challenge_description, c.instructions as challenge_instructions,
        c.skill_category as challenge_skill_category, c.skill_levels as challenge_skill_levels, c.participant_format as challenge_participant_format,
        c.tracking_format as challenge_tracking_format, c.score_unit as challenge_score_unit,
        c.higher_is_better as challenge_higher_is_better, c.default_target_goal as challenge_default_target_goal,
        c.recommended_duration_minutes as challenge_recommended_duration_minutes,
        c.video_url as challenge_video_url,
        c.is_active as challenge_is_active, c.created_at as challenge_created_at, c.updated_at as challenge_updated_at
      from personal_training_plan_items i
      left join challenge_templates c on c.id = i.challenge_id
      where i.plan_id = any(${planIds})
      order by i.sort_order asc
    `;

    const results = await this.listAccountTrainingResults(accountId);

    const itemsByPlanId = new Map<string, PersonalTrainingPlanItemRecord[]>();
    for (const row of itemRows) {
      const item = mapPersonalTrainingPlanItem(row);
      const list = itemsByPlanId.get(item.planId) ?? [];
      list.push(item);
      itemsByPlanId.set(item.planId, list);
    }

    return planRows.map((row) => {
      const plan = mapPersonalTrainingPlan(row);
      const items = itemsByPlanId.get(plan.id) ?? [];
      const { start, end } = getWeekRange(plan.year, plan.weekNumber);
      const completedChallengeIds = Array.from(
        new Set(
          results
            .filter(
              (r) =>
                r.recordedAt >= start &&
                r.recordedAt < end &&
                items.some((i) => i.challengeId === r.challengeId),
            )
            .map((r) => r.challengeId),
        ),
      );
      return { plan, items, completedChallengeIds };
    });
  }

  async listAccountTrainingResults(
    accountId: string,
    limit: number = 1000,
  ): Promise<readonly TrainingResultRecord[]> {
    const rows = await this.query<TrainingResultRow[]>`
      select distinct r.* from training_results r
      left join training_result_participants p on p.result_id = r.id
      where (r.account_id = ${accountId} or (p.account_id = ${accountId} and p.status = 'accepted'))
      order by r.recorded_at desc
      limit ${limit}
    `;
    if (rows.length === 0) return [];
    const partsByResult = await this.loadTrainingResultParticipants(rows.map((r) => r.id));
    return rows.map((r) => {
      const base = mapTrainingResult(r);
      const parts = partsByResult.get(r.id) ?? [];
      if (base.accountId !== accountId) {
        const myPart = parts.find((p) => p.accountId === accountId && p.status === "accepted");
        if (myPart && myPart.metricValue != null) {
          return {
            ...base,
            scorePrimary: myPart.scorePrimary ?? base.scorePrimary,
            scoreSecondary: myPart.scoreSecondary ?? base.scoreSecondary,
            metricValue: myPart.metricValue,
            participants: parts,
          };
        }
      }
      return {
        ...base,
        participants: parts,
      };
    });
  }

  // isGroupOrganizer belongs to another area; ask the whole repository.
  private isGroupOrganizer(...args: Parameters<DomainRepository["isGroupOrganizer"]>) {
    return this.repository.isGroupOrganizer(...args);
  }
}
