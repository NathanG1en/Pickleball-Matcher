import type postgres from "postgres";
import { PollError } from "./errors";
import { isPollVotingOpen, buildPollDetails } from "./details";
import { makeId, toDate, toNullableDate, mapPollRow, toNullableNumber, mapOptionRow, mapEventRow } from "./postgres-poll-rows";
import type { CreatePollParams, PublishPollResult, ConfirmPollResult, PollRepository } from "./repository";
import {
  type CourtPollAudienceMember,
  type CourtPollDetails,
  type CourtPollOptionRecord,
  type CourtPollRecord,
  type CourtPollResponseRecord,
  type CourtPollTimeSuggestionSummary,
  type CourtPollType,
  type SavedGroupCourt,
} from "./types";

/** Postgres storage for polls, options, time suggestions and responses (#290). */
export class PostgresPollRepository implements PollRepository {
  constructor(protected readonly sql: postgres.Sql) {}

  async createPoll(params: CreatePollParams, now = new Date()): Promise<CourtPollDetails> {
    const pollType: CourtPollType = params.pollType ?? "vote";
    const minOptions = pollType === "open_signup" ? 1 : 2;
    if (params.options.length < minOptions) {
      throw new PollError(
        pollType === "open_signup"
          ? "Add at least one court & time slot."
          : "Add at least two court options.",
        400,
      );
    }
    if (pollType === "vote" && params.votingDeadline.getTime() >= params.playAt.getTime()) {
      throw new PollError("Voting deadline must be before play starts.", 400);
    }
    const uniqueAudience = Array.from(new Set([...params.audienceAccountIds, params.createdByAccountId]));
    if (uniqueAudience.length === 0) {
      throw new PollError("Select at least one eligible player.", 400);
    }

    const pollId = makeId("poll");

    await this.sql.begin(async (tx) => {
      const q = tx as unknown as postgres.Sql;
      await q`
        insert into court_polls (
          id, group_id, created_by_account_id, poll_type, title, play_at, voting_deadline, status, created_at, updated_at
        )
        values (
          ${pollId}, ${params.groupId}, ${params.createdByAccountId}, ${pollType}, ${params.title},
          ${params.playAt.toISOString()}, ${params.votingDeadline.toISOString()}, 'draft',
          ${now.toISOString()}, ${now.toISOString()}
        )
      `;

      for (let index = 0; index < params.options.length; index++) {
        const opt = params.options[index]!;
        const optPlayAtIso = opt.playAt ? opt.playAt.toISOString() : null;
        await q`
          insert into court_poll_options (id, poll_id, court_name, address, latitude, longitude, map_url, play_at, sort_order, created_at)
          values (
            ${makeId("popt")},
            ${pollId},
            ${opt.courtName},
            ${opt.address ?? null},
            ${opt.latitude ?? null},
            ${opt.longitude ?? null},
            ${opt.mapUrl ?? null},
            ${optPlayAtIso},
            ${index},
            ${now.toISOString()}
          )
        `;
      }

      for (const accountId of uniqueAudience) {
        await q`
          insert into court_poll_audience (poll_id, account_id, added_at)
          values (${pollId}, ${accountId}, ${now.toISOString()})
          on conflict (poll_id, account_id) do nothing
        `;
      }
    });

    const details = await this.getPollDetails(pollId, now);
    if (!details) {
      throw new PollError("Failed to load created poll.", 500);
    }
    return details;
  }

  async deletePoll(pollId: string): Promise<boolean> {
    const rows = await this.sql`
      delete from court_polls
      where id = ${pollId}
      returning id
    `;
    return rows.length > 0;
  }

  async addPollOption(params: {
    pollId: string;
    courtName: string;
    address?: string | null;
    latitude?: number | null;
    longitude?: number | null;
    mapUrl?: string | null;
    playAt?: Date | null;
    now?: Date;
  }): Promise<CourtPollDetails> {
    const now = params.now ?? new Date();
    const normalizedName = params.courtName.trim().toLowerCase();

    await this.sql.begin(async (tx) => {
      const q = tx as unknown as postgres.Sql;
      const pollRows = await q`
        select id, group_id, created_by_account_id, poll_type, title, play_at, voting_deadline,
               status, published_at, confirmed_option_id, confirmed_at, confirmed_by_account_id,
               created_at, updated_at
        from court_polls
        where id = ${params.pollId}
        for update
      `;
      if (!pollRows[0]) {
        throw new PollError("Poll not found.", 404);
      }
      const poll = mapPollRow(pollRows[0] as Record<string, unknown>);
      if (poll.status === "confirmed") {
        throw new PollError("This poll has already been confirmed.", 409);
      }
      if (poll.status === "published" && now.getTime() >= poll.votingDeadline.getTime()) {
        throw new PollError(
          poll.pollType === "open_signup" ? "This open signup has ended." : "Voting deadline has passed.",
          409,
        );
      }

      const existingRows = await q`
        select id, court_name, play_at, sort_order
        from court_poll_options
        where poll_id = ${params.pollId}
        order by sort_order asc
      `;
      if (existingRows.length >= 12) {
        throw new PollError("Polls support up to 12 court options.", 400);
      }
      const optionPlayAt = poll.pollType === "open_signup" ? (params.playAt ?? poll.playAt) : null;
      const duplicate = existingRows.some((row) => {
        if (String(row.court_name).trim().toLowerCase() !== normalizedName) return false;
        if (poll.pollType !== "open_signup") return true;
        const rowPlayAt = toNullableDate(row.play_at) ?? poll.playAt;
        return Math.floor(rowPlayAt.getTime() / 60_000) === Math.floor((optionPlayAt ?? poll.playAt).getTime() / 60_000);
      });
      if (duplicate) {
        throw new PollError(
          poll.pollType === "open_signup"
            ? "That court and time slot is already listed."
            : "That court is already on this poll.",
          409,
        );
      }

      const nextSortOrder =
        existingRows.length > 0
          ? Math.max(...existingRows.map((row) => Number(row.sort_order))) + 1
          : 0;

      await q`
        insert into court_poll_options (id, poll_id, court_name, address, latitude, longitude, map_url, play_at, sort_order, created_at)
        values (
          ${makeId("popt")},
          ${params.pollId},
          ${params.courtName.trim()},
          ${params.address ?? null},
          ${params.latitude ?? null},
          ${params.longitude ?? null},
          ${params.mapUrl ?? null},
          ${optionPlayAt ? optionPlayAt.toISOString() : null},
          ${nextSortOrder},
          ${now.toISOString()}
        )
      `;

      const nextDeadline =
        poll.pollType === "open_signup" && optionPlayAt && optionPlayAt.getTime() > poll.votingDeadline.getTime()
          ? optionPlayAt
          : poll.votingDeadline;
      const nextPlayAt =
        poll.pollType === "open_signup" && optionPlayAt && optionPlayAt.getTime() < poll.playAt.getTime()
          ? optionPlayAt
          : poll.playAt;

      await q`
        update court_polls
        set play_at = ${nextPlayAt.toISOString()},
            voting_deadline = ${nextDeadline.toISOString()},
            updated_at = ${now.toISOString()}
        where id = ${params.pollId}
      `;
    });

    const details = await this.getPollDetails(params.pollId, now);
    if (!details) {
      throw new PollError("Poll not found.", 404);
    }
    return details;
  }

  async addTimeSuggestion(params: {
    pollId: string;
    proposedPlayAt: Date;
    suggestedByAccountId: string;
    now?: Date;
  }): Promise<CourtPollDetails> {
    const now = params.now ?? new Date();
    const roundedMs = Math.floor(params.proposedPlayAt.getTime() / 60_000) * 60_000;
    const normalizedTime = new Date(roundedMs);

    await this.sql.begin(async (tx) => {
      const q = tx as unknown as postgres.Sql;
      const pollRows = await q`
        select id, group_id, created_by_account_id, poll_type, title, play_at, voting_deadline,
               status, published_at, confirmed_option_id, confirmed_at, confirmed_by_account_id,
               created_at, updated_at
        from court_polls
        where id = ${params.pollId}
        for update
      `;
      if (!pollRows[0]) {
        throw new PollError("Poll not found.", 404);
      }
      const poll = mapPollRow(pollRows[0] as Record<string, unknown>);
      if (poll.status !== "published") {
        throw new PollError("Time suggestions are only open while a poll is live.", 409);
      }
      if (now.getTime() >= poll.votingDeadline.getTime()) {
        throw new PollError("Voting has closed for this poll.", 409);
      }
      if (Math.floor(poll.playAt.getTime() / 60_000) === Math.floor(normalizedTime.getTime() / 60_000)) {
        throw new PollError("That is already the current proposed play time.", 409);
      }

      const existingRows = await q`
        select id, proposed_play_at
        from court_poll_time_suggestions
        where poll_id = ${params.pollId}
      `;
      if (existingRows.length >= 10) {
        throw new PollError("Polls support up to 10 suggested times.", 400);
      }
      const duplicate = existingRows.find(
        (row) =>
          Math.floor(toDate(row.proposed_play_at).getTime() / 60_000) ===
          Math.floor(normalizedTime.getTime() / 60_000),
      );
      if (duplicate) {
        await q`
          insert into court_poll_time_votes (suggestion_id, poll_id, account_id, created_at)
          values (${String(duplicate.id)}, ${params.pollId}, ${params.suggestedByAccountId}, ${now.toISOString()})
          on conflict (suggestion_id, account_id) do nothing
        `;
        return;
      }

      const suggestionId = makeId("pts");
      await q`
        insert into court_poll_time_suggestions (id, poll_id, proposed_play_at, suggested_by_account_id, created_at)
        values (${suggestionId}, ${params.pollId}, ${normalizedTime.toISOString()}, ${params.suggestedByAccountId}, ${now.toISOString()})
      `;
      await q`
        insert into court_poll_time_votes (suggestion_id, poll_id, account_id, created_at)
        values (${suggestionId}, ${params.pollId}, ${params.suggestedByAccountId}, ${now.toISOString()})
        on conflict (suggestion_id, account_id) do nothing
      `;
    });

    const details = await this.getPollDetails(params.pollId, now);
    if (!details) {
      throw new PollError("Poll not found.", 404);
    }
    return details;
  }

  async toggleTimeSuggestionVote(params: {
    pollId: string;
    suggestionId: string;
    accountId: string;
    now?: Date;
  }): Promise<CourtPollDetails> {
    const now = params.now ?? new Date();

    await this.sql.begin(async (tx) => {
      const q = tx as unknown as postgres.Sql;
      const pollRows = await q`
        select id, group_id, created_by_account_id, poll_type, title, play_at, voting_deadline,
               status, published_at, confirmed_option_id, confirmed_at, confirmed_by_account_id,
               created_at, updated_at
        from court_polls
        where id = ${params.pollId}
        for update
      `;
      if (!pollRows[0]) {
        throw new PollError("Poll not found.", 404);
      }
      const poll = mapPollRow(pollRows[0] as Record<string, unknown>);
      if (!isPollVotingOpen(poll, now)) {
        throw new PollError("Voting has closed for this poll.", 409);
      }

      const suggestionRows = await q`
        select id from court_poll_time_suggestions
        where id = ${params.suggestionId} and poll_id = ${params.pollId}
        limit 1
      `;
      if (!suggestionRows[0]) {
        throw new PollError("Suggested time not found.", 404);
      }

      const deleted = await q`
        delete from court_poll_time_votes
        where suggestion_id = ${params.suggestionId} and account_id = ${params.accountId}
        returning suggestion_id
      `;
      if (deleted.length === 0) {
        await q`
          insert into court_poll_time_votes (suggestion_id, poll_id, account_id, created_at)
          values (${params.suggestionId}, ${params.pollId}, ${params.accountId}, ${now.toISOString()})
          on conflict (suggestion_id, account_id) do nothing
        `;
      }
    });

    const details = await this.getPollDetails(params.pollId, now);
    if (!details) {
      throw new PollError("Poll not found.", 404);
    }
    return details;
  }

  async deleteTimeSuggestion(params: {
    pollId: string;
    suggestionId: string;
    actorAccountId: string;
    now?: Date;
  }): Promise<CourtPollDetails> {
    const now = params.now ?? new Date();

    await this.sql.begin(async (tx) => {
      const q = tx as unknown as postgres.Sql;
      const pollRows = await q`
        select id, group_id, created_by_account_id, poll_type, title, play_at, voting_deadline,
               status, published_at, confirmed_option_id, confirmed_at, confirmed_by_account_id,
               created_at, updated_at
        from court_polls
        where id = ${params.pollId}
        for update
      `;
      if (!pollRows[0]) {
        throw new PollError("Poll not found.", 404);
      }
      const poll = mapPollRow(pollRows[0] as Record<string, unknown>);
      if (!isPollVotingOpen(poll, now)) {
        throw new PollError("Voting has closed for this poll.", 409);
      }

      const suggestionRows = await q`
        select id, suggested_by_account_id
        from court_poll_time_suggestions
        where id = ${params.suggestionId} and poll_id = ${params.pollId}
        limit 1
      `;
      if (!suggestionRows[0]) {
        throw new PollError("Suggested time not found.", 404);
      }
      if (String(suggestionRows[0].suggested_by_account_id) !== params.actorAccountId) {
        throw new PollError("Only the person who suggested this time can remove it.", 403);
      }

      await q`
        delete from court_poll_time_suggestions
        where id = ${params.suggestionId} and poll_id = ${params.pollId}
      `;
    });

    const details = await this.getPollDetails(params.pollId, now);
    if (!details) {
      throw new PollError("Poll not found.", 404);
    }
    return details;
  }

  async listSavedGroupCourts(groupId: string): Promise<readonly SavedGroupCourt[]> {
    const rows = await this.sql`
      select distinct on (lower(trim(o.court_name)))
        o.court_name,
        o.address,
        o.latitude,
        o.longitude,
        o.map_url,
        o.created_at
      from court_poll_options o
      inner join court_polls p on p.id = o.poll_id
      where p.group_id = ${groupId}
      order by
        lower(trim(o.court_name)),
        (o.latitude is not null and o.longitude is not null) desc,
        (o.address is not null) desc,
        (o.map_url is not null) desc,
        o.created_at desc
    `;
    const sorted = [...rows].sort((a, b) => {
      const aTime = toDate(a.created_at).getTime();
      const bTime = toDate(b.created_at).getTime();
      return bTime - aTime;
    });
    return sorted.slice(0, 12).map((row) => ({
      courtName: String(row.court_name),
      address: row.address ? String(row.address) : null,
      latitude: toNullableNumber(row.latitude),
      longitude: toNullableNumber(row.longitude),
      mapUrl: row.map_url ? String(row.map_url) : null,
    }));
  }

  async getPoll(pollId: string): Promise<CourtPollRecord | null> {
    const rows = await this.sql`
      select id, group_id, created_by_account_id, poll_type, title, play_at, voting_deadline,
             status, published_at, confirmed_option_id, confirmed_at, confirmed_by_account_id,
             created_at, updated_at
      from court_polls
      where id = ${pollId}
      limit 1
    `;
    return rows[0] ? mapPollRow(rows[0] as Record<string, unknown>) : null;
  }

  async getPollDetails(pollId: string, now = new Date()): Promise<CourtPollDetails | null> {
    const poll = await this.getPoll(pollId);
    if (!poll) return null;

    const [optionRows, audienceRows, responseRows, responseOptionRows, timeSuggestionRows, timeVoteRows] = await Promise.all([
      this.sql`
        select id, poll_id, court_name, address, latitude, longitude, map_url, play_at, sort_order, created_at
        from court_poll_options
        where poll_id = ${pollId}
        order by sort_order asc, id asc
      `,
      this.sql`
        select a.poll_id, a.account_id, a.added_at, pa.name, pa.username, pa.avatar_color, pa.avatar_icon
        from court_poll_audience a
        left join player_accounts pa on pa.id = a.account_id
        where a.poll_id = ${pollId}
        order by pa.name asc nulls last, a.account_id asc
      `,
      this.sql`
        select r.*, pa.name as player_name, pa.username as player_username,
               pa.avatar_color as player_avatar_color, pa.avatar_icon as player_avatar_icon
        from court_poll_responses r
        left join player_accounts pa on pa.id = r.account_id
        where r.poll_id = ${pollId}
        order by r.updated_at desc
      `,
      this.sql`
        select response_id, option_id
        from court_poll_response_options
        where poll_id = ${pollId}
      `,
      this.sql`
        select ts.id, ts.poll_id, ts.proposed_play_at, ts.suggested_by_account_id, ts.created_at,
               pa.name as suggester_name
        from court_poll_time_suggestions ts
        left join player_accounts pa on pa.id = ts.suggested_by_account_id
        where ts.poll_id = ${pollId}
        order by ts.proposed_play_at asc, ts.created_at asc
      `.catch(() => []),
      this.sql`
        select tv.suggestion_id, tv.account_id, pa.name as voter_name
        from court_poll_time_votes tv
        left join player_accounts pa on pa.id = tv.account_id
        where tv.poll_id = ${pollId}
        order by tv.created_at asc
      `.catch(() => []),
    ]);

    const optionsByResponse = new Map<string, string[]>();
    for (const row of responseOptionRows) {
      const responseId = String(row.response_id);
      const list = optionsByResponse.get(responseId) ?? [];
      list.push(String(row.option_id));
      optionsByResponse.set(responseId, list);
    }

    const options = optionRows.map((row) => mapOptionRow(row as Record<string, unknown>));
    const audience: CourtPollAudienceMember[] = audienceRows.map((row) => ({
      pollId: String(row.poll_id),
      accountId: String(row.account_id),
      addedAt: toDate(row.added_at),
      name: row.name ? String(row.name) : undefined,
      username: row.username ? String(row.username) : undefined,
      avatarColor: row.avatar_color ? String(row.avatar_color) : null,
      avatarIcon: row.avatar_icon ? String(row.avatar_icon) : null,
    }));
    const responses: CourtPollResponseRecord[] = responseRows.map((row) => {
      const id = String(row.id);
      return {
        id,
        pollId: String(row.poll_id),
        accountId: String(row.account_id),
        cantMakeIt: Boolean(row.cant_make_it),
        selectedOptionIds: optionsByResponse.get(id) ?? [],
        createdAt: toDate(row.created_at),
        updatedAt: toDate(row.updated_at),
        playerName: row.player_name ? String(row.player_name) : undefined,
        playerUsername: row.player_username ? String(row.player_username) : undefined,
        playerAvatarColor: row.player_avatar_color ? String(row.player_avatar_color) : null,
        playerAvatarIcon: row.player_avatar_icon ? String(row.player_avatar_icon) : null,
      };
    });

    const votesBySuggestion = new Map<string, { accountIds: string[]; names: string[] }>();
    for (const row of timeVoteRows) {
      const suggestionId = String(row.suggestion_id);
      const entry = votesBySuggestion.get(suggestionId) ?? { accountIds: [], names: [] };
      const voterId = String(row.account_id);
      entry.accountIds.push(voterId);
      entry.names.push(row.voter_name ? String(row.voter_name) : voterId);
      votesBySuggestion.set(suggestionId, entry);
    }

    const timeSuggestions: CourtPollTimeSuggestionSummary[] = timeSuggestionRows.map((row) => {
      const id = String(row.id);
      const votes = votesBySuggestion.get(id) ?? { accountIds: [], names: [] };
      const suggestedByAccountId = String(row.suggested_by_account_id);
      return {
        id,
        pollId: String(row.poll_id),
        proposedPlayAt: toDate(row.proposed_play_at),
        suggestedByAccountId,
        suggestedByName: row.suggester_name ? String(row.suggester_name) : suggestedByAccountId,
        voteCount: votes.accountIds.length,
        voterAccountIds: votes.accountIds,
        voterNames: votes.names,
        createdAt: toDate(row.created_at),
      };
    });

    return buildPollDetails(poll, options, audience, responses, now, timeSuggestions);
  }

  async listGroupPolls(groupId: string, now = new Date()): Promise<readonly CourtPollDetails[]> {
    const pollRows = await this.sql`
      select id, group_id, created_by_account_id, poll_type, title, play_at, voting_deadline,
             status, published_at, confirmed_option_id, confirmed_at, confirmed_by_account_id,
             created_at, updated_at
      from court_polls
      where group_id = ${groupId}
      order by created_at desc
      limit 20
    `;
    if (pollRows.length === 0) {
      return [];
    }

    const polls = pollRows.map((row) => mapPollRow(row as Record<string, unknown>));
    const pollIds = polls.map((poll) => poll.id);

    const [optionRows, audienceRows, responseRows, responseOptionRows] = await Promise.all([
      this.sql`
        select id, poll_id, court_name, address, latitude, longitude, map_url, play_at, sort_order, created_at
        from court_poll_options
        where poll_id = any(${pollIds})
        order by sort_order asc, id asc
      `,
      this.sql`
        select a.poll_id, a.account_id, a.added_at, pa.name, pa.username, pa.avatar_color, pa.avatar_icon
        from court_poll_audience a
        left join player_accounts pa on pa.id = a.account_id
        where a.poll_id = any(${pollIds})
        order by pa.name asc nulls last, a.account_id asc
      `,
      this.sql`
        select r.*, pa.name as player_name, pa.username as player_username,
               pa.avatar_color as player_avatar_color, pa.avatar_icon as player_avatar_icon
        from court_poll_responses r
        left join player_accounts pa on pa.id = r.account_id
        where r.poll_id = any(${pollIds})
        order by r.updated_at desc
      `,
      this.sql`
        select response_id, option_id
        from court_poll_response_options
        where poll_id = any(${pollIds})
      `,
    ]);

    const optionsByResponse = new Map<string, string[]>();
    for (const row of responseOptionRows) {
      const responseId = String(row.response_id);
      const list = optionsByResponse.get(responseId) ?? [];
      list.push(String(row.option_id));
      optionsByResponse.set(responseId, list);
    }

    const optionsByPoll = new Map<string, CourtPollOptionRecord[]>();
    for (const row of optionRows) {
      const option = mapOptionRow(row as Record<string, unknown>);
      const list = optionsByPoll.get(option.pollId) ?? [];
      list.push(option);
      optionsByPoll.set(option.pollId, list);
    }

    const audienceByPoll = new Map<string, CourtPollAudienceMember[]>();
    for (const row of audienceRows) {
      const member: CourtPollAudienceMember = {
        pollId: String(row.poll_id),
        accountId: String(row.account_id),
        addedAt: toDate(row.added_at),
        name: row.name ? String(row.name) : undefined,
        username: row.username ? String(row.username) : undefined,
        avatarColor: row.avatar_color ? String(row.avatar_color) : null,
        avatarIcon: row.avatar_icon ? String(row.avatar_icon) : null,
      };
      const list = audienceByPoll.get(member.pollId) ?? [];
      list.push(member);
      audienceByPoll.set(member.pollId, list);
    }

    const responsesByPoll = new Map<string, CourtPollResponseRecord[]>();
    for (const row of responseRows) {
      const id = String(row.id);
      const response: CourtPollResponseRecord = {
        id,
        pollId: String(row.poll_id),
        accountId: String(row.account_id),
        cantMakeIt: Boolean(row.cant_make_it),
        selectedOptionIds: optionsByResponse.get(id) ?? [],
        createdAt: toDate(row.created_at),
        updatedAt: toDate(row.updated_at),
        playerName: row.player_name ? String(row.player_name) : undefined,
        playerUsername: row.player_username ? String(row.player_username) : undefined,
        playerAvatarColor: row.player_avatar_color ? String(row.player_avatar_color) : null,
        playerAvatarIcon: row.player_avatar_icon ? String(row.player_avatar_icon) : null,
      };
      const list = responsesByPoll.get(response.pollId) ?? [];
      list.push(response);
      responsesByPoll.set(response.pollId, list);
    }

    return polls.map((poll) =>
      buildPollDetails(
        poll,
        optionsByPoll.get(poll.id) ?? [],
        audienceByPoll.get(poll.id) ?? [],
        responsesByPoll.get(poll.id) ?? [],
        now,
      ),
    );
  }

  async isAccountInAudience(pollId: string, accountId: string): Promise<boolean> {
    const rows = await this.sql`
      select 1 from court_poll_audience
      where poll_id = ${pollId} and account_id = ${accountId}
      limit 1
    `;
    return rows.length > 0;
  }

  async publishPollAndEnsureEvent(params: {
    pollId: string;
    actorAccountId: string;
    title: string;
    body: string;
    url: string;
    now?: Date;
  }): Promise<PublishPollResult> {
    const now = params.now ?? new Date();
    return this.sql.begin(async (tx) => {
      const q = tx as unknown as postgres.Sql;
      const pollRows = await q`
        select id, group_id, created_by_account_id, poll_type, title, play_at, voting_deadline,
               status, published_at, confirmed_option_id, confirmed_at, confirmed_by_account_id,
               created_at, updated_at
        from court_polls
        where id = ${params.pollId}
        for update
      `;
      if (!pollRows[0]) {
        throw new PollError("Poll not found.", 404);
      }
      let poll = mapPollRow(pollRows[0] as Record<string, unknown>);
      if (poll.status === "confirmed") {
        throw new PollError("Poll is already confirmed.", 409);
      }

      if (poll.status === "draft") {
        const updatedRows = await q`
          update court_polls
          set status = 'published',
              published_at = ${now.toISOString()},
              updated_at = ${now.toISOString()}
          where id = ${params.pollId}
          returning id, group_id, created_by_account_id, poll_type, title, play_at, voting_deadline,
                    status, published_at, confirmed_option_id, confirmed_at, confirmed_by_account_id,
                    created_at, updated_at
        `;
        poll = mapPollRow(updatedRows[0] as Record<string, unknown>);
      }

      const existingEvents = await q`
        select * from poll_notification_events
        where poll_id = ${params.pollId} and event_type = 'poll_published'
        limit 1
      `;
      if (existingEvents[0]) {
        return {
          poll,
          event: mapEventRow(existingEvents[0] as Record<string, unknown>),
          reusedExistingEvent: true,
        };
      }

      const eventId = makeId("pevt");
      const inserted = await q`
        insert into poll_notification_events (
          id, poll_id, event_type, title, body, url, created_by_account_id, created_at
        )
        values (
          ${eventId}, ${params.pollId}, 'poll_published', ${params.title}, ${params.body},
          ${params.url}, ${params.actorAccountId}, ${now.toISOString()}
        )
        on conflict (poll_id, event_type) do nothing
        returning *
      `;
      if (inserted[0]) {
        return {
          poll,
          event: mapEventRow(inserted[0] as Record<string, unknown>),
          reusedExistingEvent: false,
        };
      }

      const fallback = await q`
        select * from poll_notification_events
        where poll_id = ${params.pollId} and event_type = 'poll_published'
        limit 1
      `;
      return {
        poll,
        event: mapEventRow(fallback[0] as Record<string, unknown>),
        reusedExistingEvent: true,
      };
    });
  }

  async confirmPollAndEnsureEvent(params: {
    pollId: string;
    confirmedOptionId: string;
    actorAccountId: string;
    notify: boolean;
    playAt?: Date;
    buildNotification: (option: CourtPollOptionRecord, poll: CourtPollRecord) => {
      title: string;
      body: string;
      url: string;
    };
    now?: Date;
  }): Promise<ConfirmPollResult> {
    const now = params.now ?? new Date();
    return this.sql.begin(async (tx) => {
      const q = tx as unknown as postgres.Sql;
      const pollRows = await q`
        select id, group_id, created_by_account_id, poll_type, title, play_at, voting_deadline,
               status, published_at, confirmed_option_id, confirmed_at, confirmed_by_account_id,
               created_at, updated_at
        from court_polls
        where id = ${params.pollId}
        for update
      `;
      if (!pollRows[0]) {
        throw new PollError("Poll not found.", 404);
      }
      let poll = mapPollRow(pollRows[0] as Record<string, unknown>);
      if (poll.status === "draft") {
        throw new PollError("Publish the poll before confirming a court.", 409);
      }

      const optionRows = await q`
        select id, poll_id, court_name, address, latitude, longitude, map_url, play_at, sort_order, created_at
        from court_poll_options
        where id = ${params.confirmedOptionId} and poll_id = ${params.pollId}
        limit 1
      `;
      if (!optionRows[0]) {
        throw new PollError("Selected court does not belong to this poll.", 400);
      }
      const confirmedOption = mapOptionRow(optionRows[0] as Record<string, unknown>);

      if (poll.status === "confirmed" && poll.confirmedOptionId !== params.confirmedOptionId) {
        throw new PollError("This poll has already confirmed a different court.", 409);
      }

      if (poll.status !== "confirmed") {
        const nextPlayAt = params.playAt ?? poll.playAt;
        const nextDeadline =
          nextPlayAt.getTime() <= poll.votingDeadline.getTime()
            ? new Date(nextPlayAt.getTime() - 60_000)
            : poll.votingDeadline;
        const updatedRows = await q`
          update court_polls
          set status = 'confirmed',
              play_at = ${nextPlayAt.toISOString()},
              voting_deadline = ${nextDeadline.toISOString()},
              confirmed_option_id = ${params.confirmedOptionId},
              confirmed_at = ${now.toISOString()},
              confirmed_by_account_id = ${params.actorAccountId},
              updated_at = ${now.toISOString()}
          where id = ${params.pollId}
          returning id, group_id, created_by_account_id, poll_type, title, play_at, voting_deadline,
                    status, published_at, confirmed_option_id, confirmed_at, confirmed_by_account_id,
                    created_at, updated_at
        `;
        poll = mapPollRow(updatedRows[0] as Record<string, unknown>);
      }

      if (!params.notify) {
        return {
          poll,
          confirmedOption,
          event: null,
          reusedExistingEvent: false,
        };
      }

      const existingEvents = await q`
        select * from poll_notification_events
        where poll_id = ${params.pollId} and event_type = 'poll_confirmed'
        limit 1
      `;
      if (existingEvents[0]) {
        return {
          poll,
          confirmedOption,
          event: mapEventRow(existingEvents[0] as Record<string, unknown>),
          reusedExistingEvent: true,
        };
      }

      const copy = params.buildNotification(confirmedOption, poll);
      const eventId = makeId("pevt");
      const inserted = await q`
        insert into poll_notification_events (
          id, poll_id, event_type, title, body, url, created_by_account_id, created_at
        )
        values (
          ${eventId}, ${params.pollId}, 'poll_confirmed', ${copy.title}, ${copy.body},
          ${copy.url}, ${params.actorAccountId}, ${now.toISOString()}
        )
        on conflict (poll_id, event_type) do nothing
        returning *
      `;
      if (inserted[0]) {
        return {
          poll,
          confirmedOption,
          event: mapEventRow(inserted[0] as Record<string, unknown>),
          reusedExistingEvent: false,
        };
      }

      const fallback = await q`
        select * from poll_notification_events
        where poll_id = ${params.pollId} and event_type = 'poll_confirmed'
        limit 1
      `;
      return {
        poll,
        confirmedOption,
        event: mapEventRow(fallback[0] as Record<string, unknown>),
        reusedExistingEvent: true,
      };
    });
  }

  async upsertResponse(params: {
    pollId: string;
    accountId: string;
    cantMakeIt: boolean;
    selectedOptionIds: readonly string[];
    now?: Date;
  }): Promise<CourtPollDetails> {
    const now = params.now ?? new Date();
    if (params.cantMakeIt && params.selectedOptionIds.length > 0) {
      throw new PollError("Can't make it cannot be combined with court selections.", 400);
    }
    if (!params.cantMakeIt && params.selectedOptionIds.length === 0) {
      throw new PollError("Select at least one court or choose Can't make it.", 400);
    }

    await this.sql.begin(async (tx) => {
      const q = tx as unknown as postgres.Sql;
      const pollRows = await q`
        select id, group_id, created_by_account_id, poll_type, title, play_at, voting_deadline,
               status, published_at, confirmed_option_id, confirmed_at, confirmed_by_account_id,
               created_at, updated_at
        from court_polls
        where id = ${params.pollId}
        for share
      `;
      if (!pollRows[0]) {
        throw new PollError("Poll not found.", 404);
      }
      const poll = mapPollRow(pollRows[0] as Record<string, unknown>);
      if (poll.status === "draft") {
        throw new PollError("This poll is not open for voting yet.", 409);
      }
      if (poll.status === "confirmed") {
        throw new PollError("Voting closed when the host confirmed the court.", 409);
      }
      if (now.getTime() >= poll.votingDeadline.getTime()) {
        throw new PollError("Voting deadline has passed.", 409);
      }

      const audienceRows = await q`
        select 1 from court_poll_audience
        where poll_id = ${params.pollId} and account_id = ${params.accountId}
        limit 1
      `;
      if (audienceRows.length === 0) {
        throw new PollError("You are not in the eligible audience for this poll.", 403);
      }

      const uniqueOptionIds = Array.from(new Set(params.selectedOptionIds));
      if (uniqueOptionIds.length > 0) {
        const validOptions = await q`
          select id from court_poll_options
          where poll_id = ${params.pollId} and id = any(${uniqueOptionIds})
        `;
        if (validOptions.length !== uniqueOptionIds.length) {
          throw new PollError("One or more selected courts do not belong to this poll.", 400);
        }
      }

      const responseRows = await q`
        insert into court_poll_responses (id, poll_id, account_id, cant_make_it, created_at, updated_at)
        values (${makeId("presp")}, ${params.pollId}, ${params.accountId}, ${params.cantMakeIt}, ${now.toISOString()}, ${now.toISOString()})
        on conflict (poll_id, account_id) do update set
          cant_make_it = excluded.cant_make_it,
          updated_at = excluded.updated_at
        returning id
      `;
      const responseId = String(responseRows[0]!.id);

      await q`delete from court_poll_response_options where response_id = ${responseId}`;
      for (const optionId of uniqueOptionIds) {
        await q`
          insert into court_poll_response_options (response_id, poll_id, option_id)
          values (${responseId}, ${params.pollId}, ${optionId})
        `;
      }
    });

    const details = await this.getPollDetails(params.pollId, now);
    if (!details) {
      throw new PollError("Poll not found.", 404);
    }
    return details;
  }
}
