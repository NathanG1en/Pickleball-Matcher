import { PostgresArea } from "@/lib/db/postgres-area";
import type { GroupRepository, RosterEntryChanges, RosterOwner } from "@/lib/domain/repositories";
import { randomBytes } from "node:crypto";
import { guestCompetitorId } from "@/lib/domain/competitor";
import { freshCompetitorId } from "@/lib/db/postgres-competitors";
import { type GroupRecord, type GroupOrganizerPermissions, type GroupOrganizerRecord, type GuestAccountRecord, type SharedGroupGuestSummary, DEFAULT_GROUP_ORGANIZER_PERMISSIONS, type PlayerRecord, type PublicGroupRecord } from "@/lib/domain/types";
import { type GroupRow, type PlayerRow, type GuestAccountRow, type AttendanceRow, type MatchPlayerRow, type SitRow, mapGroup, mapPlayer, mapGuestAccount } from "@/lib/db/postgres-rows";

/** Groups, organizers, the roster and guest profiles in Postgres (#224). */
export class PostgresGroupRepository extends PostgresArea implements GroupRepository {
  async getGroup(groupId: string): Promise<GroupRecord | null> {
    const rows = await this.query<GroupRow[]>`
      select id, name, created_at, is_public, owner_account_id, organizer_permissions
      from groups where id = ${groupId}
    `;
    return rows[0] ? mapGroup(rows[0]) : null;
  }

  async getGroupsByName(name: string): Promise<readonly GroupRecord[]> {
    const rows = await this.query<GroupRow[]>`
      select id, name, created_at, is_public, owner_account_id, organizer_permissions
      from groups where name = ${name.trim()}
    `;
    return rows.map(mapGroup);
  }

  async listPublicGroups(search: string, accountId?: string): Promise<readonly PublicGroupRecord[]> {
    const term = search.trim();
    const rows = await this.query<{
      id: string;
      name: string;
      player_count: number;
      is_member: boolean;
      is_host: boolean;
      is_organizer: boolean;
    }[]>`
      select g.id, g.name, count(distinct p.id)::int as player_count,
        coalesce(bool_or(mine.id is not null), false) as is_member,
        coalesce(g.owner_account_id = ${accountId ?? ""}, false) as is_host,
        (coalesce(g.owner_account_id = ${accountId ?? ""}, false) or coalesce(bool_or(org.account_id is not null), false)) as is_organizer
      from groups g
      left join players p on p.group_id = g.id and p.active = true
      left join players mine on mine.group_id = g.id and mine.account_id = ${accountId ?? ""} and mine.active = true
      left join group_organizers org on org.group_id = g.id and org.account_id = ${accountId ?? ""}
      where g.is_public = true
        and (${term} = '' or strpos(lower(g.name), lower(${term})) > 0)
      group by g.id, g.name, g.owner_account_id
      order by g.name
      limit 50
    `;
    return rows.map((row) => ({
      id: row.id,
      name: row.name,
      playerCount: row.player_count,
      isMember: row.is_member,
      isHost: row.is_host,
      isOrganizer: row.is_organizer,
    }));
  }

  async listAccountGroups(accountId: string): Promise<readonly PublicGroupRecord[]> {
    const rows = await this.query<{
      id: string; name: string; player_count: number; is_member: boolean; is_host: boolean; is_organizer: boolean;
    }[]>`
      select g.id, g.name, count(distinct roster.id)::int as player_count,
        coalesce(bool_or(mine.id is not null), false) as is_member,
        coalesce(g.owner_account_id = ${accountId}, false) as is_host,
        (coalesce(g.owner_account_id = ${accountId}, false) or coalesce(bool_or(org.account_id is not null), false)) as is_organizer
      from groups g
      left join players roster on roster.group_id = g.id and roster.active = true
      left join players mine on mine.group_id = g.id and mine.account_id = ${accountId} and mine.active = true
      left join group_organizers org on org.group_id = g.id and org.account_id = ${accountId}
      where g.owner_account_id = ${accountId} or org.account_id = ${accountId} or mine.id is not null
      group by g.id, g.name, g.owner_account_id
      order by g.name
    `;
    return rows.map((row) => ({
      id: row.id, name: row.name, playerCount: row.player_count,
      isMember: row.is_member, isHost: row.is_host, isOrganizer: row.is_organizer,
    }));
  }

  async isGroupOrganizer(groupId: string, accountId: string): Promise<boolean> {
    const rows = await this.query<{ allowed: boolean }[]>`
      select exists (
        select 1 from groups where id = ${groupId} and owner_account_id = ${accountId}
        union all
        select 1 from group_organizers where group_id = ${groupId} and account_id = ${accountId}
      ) as allowed
    `;
    return rows[0]?.allowed === true;
  }

  async addGroupOrganizer(groupId: string, accountId: string): Promise<void> {
    await this.query`
      insert into group_organizers (group_id, account_id)
      select ${groupId}, ${accountId}
      where exists (select 1 from groups where id = ${groupId})
        and exists (select 1 from player_accounts where id = ${accountId})
      on conflict (group_id, account_id) do nothing
    `;
  }

  async removeGroupOrganizer(groupId: string, accountId: string): Promise<void> {
    await this.query`
      delete from group_organizers
      where group_id = ${groupId} and account_id = ${accountId}
    `;
  }

  async listGroupOrganizers(groupId: string): Promise<readonly GroupOrganizerRecord[]> {
    const rows = await this.query<{ account_id: string; username: string; name: string; is_host: boolean }[]>`
      select p.id as account_id, p.username, p.name, true as is_host
      from groups g join player_accounts p on p.id = g.owner_account_id
      where g.id = ${groupId}
      union all
      select p.id as account_id, p.username, p.name, false as is_host
      from group_organizers o join player_accounts p on p.id = o.account_id
      where o.group_id = ${groupId}
      order by is_host desc, name
    `;
    return rows.map((row) => ({ accountId: row.account_id, username: row.username, name: row.name, isHost: row.is_host }));
  }

  async transferGroupHost(groupId: string, newHostAccountId: string): Promise<void> {
    const current = await this.getGroup(groupId);
    if (!current) return;
    const oldHostAccountId = current.ownerAccountId;

    await this.query`update groups set owner_account_id = ${newHostAccountId} where id = ${groupId}`;
    await this.query`delete from group_organizers where group_id = ${groupId} and account_id = ${newHostAccountId}`;
    if (oldHostAccountId) {
      await this.query`
        insert into group_organizers (group_id, account_id)
        select ${groupId}, ${oldHostAccountId}
        where exists (select 1 from groups where id = ${groupId})
          and exists (select 1 from player_accounts where id = ${oldHostAccountId})
        on conflict (group_id, account_id) do nothing
      `;
    }
  }

  async addPlayerToGroup(accountId: string, groupId: string): Promise<PlayerRecord | null> {
    await this.query`
      insert into players (id, group_id, name, gender, initial_rating, rating, rated_games_played, active, account_id, competitor_id)
      select 'ply_' || substr(md5(random()::text || clock_timestamp()::text), 1, 12),
             g.id, a.name, a.gender, c.initial_rating, c.rating, c.rated_games_played, true, a.id, a.competitor_id
      from groups g cross join player_accounts a
      join competitors c on c.id = a.competitor_id
      where g.id = ${groupId} and a.id = ${accountId}
      on conflict (group_id, account_id) where account_id is not null do update set active = true, rating = excluded.rating, rated_games_played = excluded.rated_games_played
    `;

    const existing = await this.query<PlayerRow[]>`
      select p.id, p.group_id, p.competitor_id, coalesce(a.name, p.name) as name, coalesce(p.gender, a.gender) as gender,
             c.initial_rating, c.rating, c.rated_games_played,
             p.active, p.account_id, a.username,
             a.is_public as is_public,
             a.visibility_settings as visibility_settings,
             a.avatar_color as avatar_color,
             a.avatar_icon as avatar_icon
      from players p
      join competitors c on c.id = p.competitor_id
      left join player_accounts a on a.id = p.account_id
      where p.account_id = ${accountId} and p.group_id = ${groupId}
    `;
    return existing[0] ? mapPlayer(existing[0]) : null;
  }

  async getGuestAccount(guestAccountId: string): Promise<GuestAccountRecord | null> {
    const rows = await this.query<GuestAccountRow[]>`
      select ga.id, ga.competitor_id, ga.name, ga.gender, c.initial_rating, c.rating, c.rated_games_played, ga.share_token, ga.created_in_group_id, ga.created_at
      from guest_accounts ga join competitors c on c.id = ga.competitor_id
      where ga.id = ${guestAccountId}
    `;
    return rows[0] ? mapGuestAccount(rows[0]) : null;
  }

  async getGuestAccountByShareToken(shareToken: string): Promise<GuestAccountRecord | null> {
    const trimmed = shareToken.trim();
    if (!trimmed) return null;
    const rows = await this.query<GuestAccountRow[]>`
      select ga.id, ga.competitor_id, ga.name, ga.gender, c.initial_rating, c.rating, c.rated_games_played, ga.share_token, ga.created_in_group_id, ga.created_at
      from guest_accounts ga join competitors c on c.id = ga.competitor_id
      where ga.share_token = ${trimmed}
    `;
    return rows[0] ? mapGuestAccount(rows[0]) : null;
  }

  async getGuestAccountStats(
    guestAccountId: string,
  ): Promise<{ sessions: number; wins: number; losses: number }> {
    const rows = await this.query<
      { sessions: string | number; wins: string | number; losses: string | number }[]
    >`
      select
        count(distinct m.session_id) as sessions,
        count(*) filter (
          where (mp.team = 1 and m.team1_score > m.team2_score)
             or (mp.team = 2 and m.team2_score > m.team1_score)
        ) as wins,
        count(*) filter (
          where (mp.team = 1 and m.team1_score < m.team2_score)
             or (mp.team = 2 and m.team2_score < m.team1_score)
        ) as losses
      from players p
      join match_players mp on mp.player_id = p.id
      join matches m on m.id = mp.match_id
      where p.guest_account_id = ${guestAccountId}
        and m.status = 'completed'
        and m.team1_score is not null
        and m.team2_score is not null
    `;
    return {
      sessions: Number(rows[0]?.sessions ?? 0),
      wins: Number(rows[0]?.wins ?? 0),
      losses: Number(rows[0]?.losses ?? 0),
    };
  }

  async listGuestAccountGroups(
    guestAccountId: string,
  ): Promise<readonly { groupId: string; groupName: string; playerId: string; active: boolean }[]> {
    const rows = await this.query<
      { group_id: string; group_name: string; player_id: string; active: boolean }[]
    >`
      select p.group_id, g.name as group_name, p.id as player_id, p.active
      from players p
      join groups g on g.id = p.group_id
      where p.guest_account_id = ${guestAccountId}
      order by g.name asc, p.id asc
    `;
    return rows.map((row) => ({
      groupId: row.group_id,
      groupName: row.group_name,
      playerId: row.player_id,
      active: row.active,
    }));
  }

  async listSharedGroupGuests(
    organizerAccountId: string,
    excludeGroupId: string,
  ): Promise<readonly SharedGroupGuestSummary[]> {
    const rows = await this.query<
      {
        guest_account_id: string;
        name: string;
        gender: "male" | "female" | null;
        initial_rating: number;
        rating: number;
        rated_games_played: number;
        share_token: string;
        source_group_id: string;
        source_group_name: string;
      }[]
    >`
      select distinct on (ga.id)
        ga.id as guest_account_id,
        ga.name,
        ga.gender,
        c.initial_rating,
        c.rating,
        c.rated_games_played,
        ga.share_token,
        g.id as source_group_id,
        g.name as source_group_name
      from guest_accounts ga
      join competitors c on c.id = ga.competitor_id
      join players p on p.guest_account_id = ga.id and p.active = true
      join groups g on g.id = p.group_id
      where p.group_id <> ${excludeGroupId}
        and (
          g.owner_account_id = ${organizerAccountId}
          or exists (
            select 1 from group_organizers go
            where go.group_id = g.id and go.account_id = ${organizerAccountId}
          )
        )
        and not exists (
          select 1 from players existing
          where existing.group_id = ${excludeGroupId}
            and existing.guest_account_id = ga.id
            and existing.active = true
        )
      order by ga.id, g.created_at desc
    `;
    return rows
      .map((row) => ({
        guestAccountId: row.guest_account_id,
        name: row.name,
        gender: row.gender ?? null,
        initialRating: row.initial_rating,
        rating: row.rating,
        ratedGamesPlayed: row.rated_games_played,
        shareToken: row.share_token,
        sourceGroupId: row.source_group_id,
        sourceGroupName: row.source_group_name,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }

  async addGuestAccountToGroup(guestAccountId: string, groupId: string): Promise<PlayerRecord | null> {
    const guestRows = await this.query<GuestAccountRow[]>`
      select ga.id, ga.competitor_id, ga.name, ga.gender, c.initial_rating, c.rating, c.rated_games_played, ga.share_token, ga.created_in_group_id, ga.created_at
      from guest_accounts ga join competitors c on c.id = ga.competitor_id
      where ga.id = ${guestAccountId}
    `;
    if (!guestRows[0]) return null;
    const guest = mapGuestAccount(guestRows[0]);

    const existing = await this.query<PlayerRow[]>`
      select p.id, p.group_id, p.competitor_id, coalesce(ga.name, p.name) as name, coalesce(p.gender, ga.gender) as gender,
             c.initial_rating, c.rating, c.rated_games_played,
             p.active, p.account_id, p.guest_account_id, ga.share_token as guest_share_token,
             p.pinned, p.initial_rating_edited
      from players p
      join competitors c on c.id = p.competitor_id
      left join guest_accounts ga on ga.id = p.guest_account_id
      where p.group_id = ${groupId} and p.guest_account_id = ${guestAccountId}
    `;

    if (existing[0]) {
      if (!existing[0].active) {
        await this.query`
          update players
          set active = true, name = ${guest.name}, gender = coalesce(players.gender, ${guest.gender ?? null}),
              initial_rating = ${guest.initialRating}, rating = ${guest.rating}, rated_games_played = ${guest.ratedGamesPlayed}
          where id = ${existing[0].id} and group_id = ${groupId}
        `;
      }
      return {
        ...mapPlayer(existing[0]),
        active: true,
        rating: guest.rating,
        ratedGamesPlayed: guest.ratedGamesPlayed,
      };
    }

    const playerId = `ply_${randomBytes(6).toString("hex")}`;
    await this.query`
      insert into players (
        id, group_id, name, gender, initial_rating, rating, rated_games_played, active, account_id, guest_account_id, pinned, competitor_id
      )
      values (
        ${playerId}, ${groupId}, ${guest.name}, ${guest.gender ?? null},
        ${guest.initialRating}, ${guest.rating}, ${guest.ratedGamesPlayed}, true, null, ${guest.id}, false, ${guest.competitorId ?? null}
      )
    `;

    return {
      id: playerId,
      competitorId: guest.competitorId ?? null,
      groupId,
      name: guest.name,
      gender: guest.gender ?? null,
      initialRating: guest.initialRating,
      rating: guest.rating,
      ratedGamesPlayed: guest.ratedGamesPlayed,
      active: true,
      accountId: null,
      guestAccountId: guest.id,
      guestShareToken: guest.shareToken,
      username: null,
      pinned: false,
      initialRatingEdited: false,
    };
  }

  async countGuestAccountRatedGroups(guestAccountId: string): Promise<number> {
    const rows = await this.query<{ group_count: string | number }[]>`
      select count(distinct p.group_id) as group_count
      from players p
      where p.guest_account_id = ${guestAccountId}
        and exists (
          select 1
          from match_players mp
          join matches m on m.id = mp.match_id
          where mp.player_id = p.id and m.status = 'completed'
        )
    `;
    return Number(rows[0]?.group_count ?? 0);
  }

  async joinPublicGroup(accountId: string, groupId: string): Promise<PlayerRecord | null> {
    await this.query`
      insert into players (id, group_id, name, gender, initial_rating, rating, rated_games_played, active, account_id, competitor_id)
      select 'ply_' || substr(md5(random()::text || clock_timestamp()::text), 1, 12),
             g.id, a.name, a.gender, c.initial_rating, c.rating, c.rated_games_played, true, a.id, a.competitor_id
      from groups g cross join player_accounts a
      join competitors c on c.id = a.competitor_id
      where g.id = ${groupId} and (g.is_public = true or g.owner_account_id = ${accountId}) and a.id = ${accountId}
      on conflict (group_id, account_id) where account_id is not null do update set active = true, rating = excluded.rating, rated_games_played = excluded.rated_games_played
    `;

    const existing = await this.query<PlayerRow[]>`
      select p.id, p.group_id, p.competitor_id, coalesce(a.name, p.name) as name, coalesce(p.gender, a.gender) as gender,
             c.initial_rating, c.rating, c.rated_games_played,
             p.active, p.account_id, a.username,
             a.is_public as is_public,
             a.visibility_settings as visibility_settings
      from players p
      join competitors c on c.id = p.competitor_id
      left join player_accounts a on a.id = p.account_id
      where p.account_id = ${accountId} and p.group_id = ${groupId}
    `;
    return existing[0] ? mapPlayer(existing[0]) : null;
  }

  async leavePublicGroup(accountId: string, groupId: string): Promise<boolean> {
    await this.query`
      delete from group_organizers
      where group_id = ${groupId} and account_id = ${accountId}
    `;
    const rows = await this.query<{ id: string }[]>`
      update players set active = false
      where group_id = ${groupId}
        and account_id = ${accountId}
        and active = true
        and not exists (
          select 1 from groups where id = ${groupId} and owner_account_id = ${accountId}
        )
      returning id
    `;
    return rows.length > 0;
  }

  async updateGroupVisibility(groupId: string, isPublic: boolean): Promise<void> {
    await this.query`update groups set is_public = ${isPublic} where id = ${groupId}`;
  }

  async updateGroupName(groupId: string, name: string): Promise<void> {
    await this.query`update groups set name = ${name} where id = ${groupId}`;
  }

  async updateGroupOrganizerPermissions(groupId: string, permissions: GroupOrganizerPermissions): Promise<void> {
    await this.query`update groups set organizer_permissions = ${JSON.stringify(permissions)}::jsonb where id = ${groupId}`;
  }

  async deleteGroup(groupId: string): Promise<void> {
    await this.query`delete from groups where id = ${groupId}`;
  }

  async insertGroup(group: GroupRecord): Promise<void> {
    const permissions = JSON.stringify(group.organizerPermissions ?? DEFAULT_GROUP_ORGANIZER_PERMISSIONS);
    await this.query`
      insert into groups (id, name, created_at, is_public, owner_account_id, organizer_permissions)
      values (${group.id}, ${group.name}, ${group.createdAt}, ${group.isPublic ?? false}, ${group.ownerAccountId ?? null}, ${permissions}::jsonb)
    `;
  }

  async createPlayer(player: PlayerRecord): Promise<void> {
    let guestAccountId = player.guestAccountId ?? null;
    if (!player.accountId && !guestAccountId) {
      guestAccountId = `guest_${player.id}`;
      const shareToken = player.guestShareToken ?? randomBytes(16).toString("hex");
      // Only a guest profile this statement creates gets a new competitor.
      await this.query`
        with competitor as (
          insert into competitors (id, initial_rating, rating, rated_games_played)
          select ${freshCompetitorId(this.query, guestCompetitorId(guestAccountId))}, ${player.initialRating}, ${player.rating}, ${player.ratedGamesPlayed}
          where not exists (select 1 from guest_accounts where id = ${guestAccountId})
          returning id
        )
        insert into guest_accounts (
          id, name, gender, initial_rating, rating, rated_games_played, share_token, created_in_group_id, competitor_id
        )
        select ${guestAccountId}, ${player.name}, ${player.gender ?? null},
          ${player.initialRating}, ${player.rating}, ${player.ratedGamesPlayed},
          ${shareToken}, ${player.groupId}, competitor.id
        from competitor
        on conflict (id) do nothing
      `;
    }
    await this.query`
      insert into players (id, group_id, name, gender, initial_rating, rating, rated_games_played, active, account_id, guest_account_id, pinned, competitor_id)
      values (${player.id}, ${player.groupId}, ${player.name}, ${player.gender ?? null}, ${player.initialRating}, ${player.rating}, ${player.ratedGamesPlayed}, ${player.active}, ${player.accountId ?? null}, ${guestAccountId}, ${player.pinned ?? false},
        coalesce(
          (select competitor_id from player_accounts where id = ${player.accountId ?? null}),
          (select competitor_id from guest_accounts where id = ${guestAccountId})
        ))
    `;
  }

  async updatePlayer(player: Partial<PlayerRecord> & { id: string; groupId: string }): Promise<void> {
    const identityRows = await this.query<{ account_id: string | null; guest_account_id: string | null }[]>`
      select account_id, guest_account_id from players where id = ${player.id} and group_id = ${player.groupId}
    `;
    const accountId = identityRows[0]?.account_id ?? null;
    const guestAccountId = identityRows[0]?.guest_account_id ?? null;

    if (player.name !== undefined) {
      await this.query`
        update players set name = ${player.name}
        where id = ${player.id} and group_id = ${player.groupId}
      `;
      if (guestAccountId) {
        await this.query`
          update guest_accounts set name = ${player.name}
          where id = ${guestAccountId}
        `;
        await this.query`
          update players set name = ${player.name}
          where guest_account_id = ${guestAccountId}
        `;
      }
    }
    if (player.gender !== undefined) {
      await this.query`
        update players set gender = ${player.gender ?? null}
        where id = ${player.id} and group_id = ${player.groupId}
      `;
      if (guestAccountId) {
        await this.query`
          update guest_accounts set gender = ${player.gender ?? null}
          where id = ${guestAccountId}
        `;
        await this.query`
          update players set gender = ${player.gender ?? null}
          where guest_account_id = ${guestAccountId}
        `;
      }
    }
    if (player.active !== undefined) {
      await this.query`
        update players set active = ${player.active}
        where id = ${player.id} and group_id = ${player.groupId}
      `;
    }
    if (player.pinned !== undefined) {
      await this.query`
        update players set pinned = ${player.pinned}
        where id = ${player.id} and group_id = ${player.groupId}
      `;
    }
    if (player.initialRatingEdited !== undefined) {
      await this.query`
        update players set initial_rating_edited = ${player.initialRatingEdited}
        where id = ${player.id} and group_id = ${player.groupId}
      `;
      if (guestAccountId) {
        await this.query`
          update players set initial_rating_edited = ${player.initialRatingEdited}
          where guest_account_id = ${guestAccountId}
        `;
      }
    }
    if (player.initialRating !== undefined) {
      await this.query`
        update competitors set initial_rating = ${player.initialRating}
        where id = (select competitor_id from players where id = ${player.id} and group_id = ${player.groupId})
      `;
      await this.query`
        update players set initial_rating = ${player.initialRating}
        where id = ${player.id} and group_id = ${player.groupId}
      `;
      if (accountId) {
        await this.query`
          update player_accounts set initial_rating = ${player.initialRating}
          where id = ${accountId}
        `;
        await this.query`
          update players set initial_rating = ${player.initialRating}
          where account_id = ${accountId}
        `;
      } else if (guestAccountId) {
        await this.query`
          update guest_accounts set initial_rating = ${player.initialRating}
          where id = ${guestAccountId}
        `;
        await this.query`
          update players set initial_rating = ${player.initialRating}
          where guest_account_id = ${guestAccountId}
        `;
      }
    }
  }

  async removePlayerFromGroup(playerId: string, groupId: string): Promise<boolean> {
    const playerRows = await this.query<{ account_id: string | null; guest_account_id: string | null; rated_games_played: number }[]>`
      select p.account_id, p.guest_account_id, c.rated_games_played
      from players p join competitors c on c.id = p.competitor_id
      where p.id = ${playerId} and p.group_id = ${groupId}
    `;
    if (!playerRows[0]) return false;
    const accountId = playerRows[0].account_id;
    const guestAccountId = playerRows[0].guest_account_id;

    if (accountId) {
      const isOwner = await this.query<{ is_owner: boolean }[]>`
        select exists (select 1 from groups where id = ${groupId} and owner_account_id = ${accountId}) as is_owner
      `;
      if (isOwner[0]?.is_owner) return false;

      await this.query`
        delete from group_organizers
        where group_id = ${groupId} and account_id = ${accountId}
      `;
    }

    if (!accountId) {
      const matchRows = await this.query<{ has_matches: boolean }[]>`
        select exists (select 1 from match_players where player_id = ${playerId}) as has_matches
      `;
      const hasMatches = Boolean(matchRows[0]?.has_matches);
      const gamesPlayed = playerRows[0].rated_games_played ?? 0;

      if (!hasMatches && gamesPlayed === 0) {
        await this.query`
          delete from round_sits where player_id = ${playerId}
        `;
        await this.query`
          delete from session_attendance where player_id = ${playerId}
        `;
        const deleted = await this.query<{ id: string }[]>`
          delete from players
          where id = ${playerId} and group_id = ${groupId}
          returning id
        `;
        if (deleted.length > 0 && guestAccountId) {
          await this.query`
            delete from guest_accounts
            where id = ${guestAccountId}
              and not exists (select 1 from players where guest_account_id = ${guestAccountId})
          `;
        }
        return deleted.length > 0;
      }
    }

    const updated = await this.query<{ id: string }[]>`
      update players set active = false
      where id = ${playerId} and group_id = ${groupId}
      returning id
    `;
    if (updated.length > 0) {
      await this.query`
        update session_attendance sa
        set left_round = coalesce(s.current_round_number + 1, 1)
        from sessions s
        where sa.session_id = s.id
          and s.group_id = ${groupId}
          and s.status = 'active'
          and sa.player_id = ${playerId}
          and sa.left_round is null
      `;
    }
    return updated.length > 0;
  }

  async deletePlayer(playerId: string, groupId: string): Promise<void> {
    await this.removePlayerFromGroup(playerId, groupId);
  }

  async listPlayers(groupId?: string, options?: { includeInactive?: boolean }): Promise<readonly PlayerRecord[]> {
    const rows = options?.includeInactive
      ? await this.query<PlayerRow[]>`
          select p.id, p.group_id, p.competitor_id, coalesce(a.name, ga.name, p.name) as name,
                 coalesce(p.gender, a.gender, ga.gender) as gender,
                 c.initial_rating, c.rating, c.rated_games_played,
                 p.active, p.account_id, p.guest_account_id, ga.share_token as guest_share_token,
                 p.pinned, p.initial_rating_edited,
                 a.username as username,
                 a.is_public as is_public,
                 a.visibility_settings as visibility_settings,
                 a.avatar_color as avatar_color,
                 a.avatar_icon as avatar_icon
          from players p
          join competitors c on c.id = p.competitor_id
          left join player_accounts a on a.id = p.account_id
          left join guest_accounts ga on ga.id = p.guest_account_id
          where ${groupId ? this.query`p.group_id = ${groupId}` : this.query`1=1`}
          order by p.created_at, p.id
        `
      : await this.query<PlayerRow[]>`
          select p.id, p.group_id, p.competitor_id, coalesce(a.name, ga.name, p.name) as name,
                 coalesce(p.gender, a.gender, ga.gender) as gender,
                 c.initial_rating, c.rating, c.rated_games_played,
                 p.active, p.account_id, p.guest_account_id, ga.share_token as guest_share_token,
                 p.pinned, p.initial_rating_edited,
                 a.username as username,
                 a.is_public as is_public,
                 a.visibility_settings as visibility_settings,
                 a.avatar_color as avatar_color,
                 a.avatar_icon as avatar_icon
          from players p
          join competitors c on c.id = p.competitor_id
          left join player_accounts a on a.id = p.account_id
          left join guest_accounts ga on ga.id = p.guest_account_id
          where ${groupId ? this.query`p.group_id = ${groupId}` : this.query`1=1`}
            and p.active = true
          order by p.created_at, p.id
        `;
    return rows.map(mapPlayer);
  }

  // Guest rule steps (#224): plain loads and saves. GuestIdentityService decides what to do.

  async getRosterEntry(groupId: string, playerId: string): Promise<PlayerRecord | null> {
    const rows = await this.query<PlayerRow[]>`
      select p.id, p.group_id, p.competitor_id, p.name, p.gender, c.initial_rating, c.rating, c.rated_games_played, p.active, p.account_id, p.guest_account_id, p.pinned, p.initial_rating_edited
      from players p join competitors c on c.id = p.competitor_id
      where p.id = ${playerId} and p.group_id = ${groupId}
    `;
    return rows[0] ? mapPlayer(rows[0]) : null;
  }

  async findRosterEntry(groupId: string, owner: RosterOwner): Promise<PlayerRecord | null> {
    const rows = await this.query<PlayerRow[]>`
      select p.id, p.group_id, p.competitor_id, p.name, p.gender, c.initial_rating, c.rating, c.rated_games_played, p.active, p.account_id, p.guest_account_id, p.pinned, p.initial_rating_edited
      from players p join competitors c on c.id = p.competitor_id
      where p.group_id = ${groupId}
        and ${"accountId" in owner ? this.query`p.account_id = ${owner.accountId}` : this.query`p.guest_account_id = ${owner.guestAccountId}`}
      order by p.id
      limit 1
    `;
    return rows[0] ? mapPlayer(rows[0]) : null;
  }

  async listGuestProfileEntries(guestAccountId: string): Promise<readonly PlayerRecord[]> {
    const rows = await this.query<PlayerRow[]>`
      select p.id, p.group_id, p.competitor_id, p.name, p.gender, c.initial_rating, c.rating, c.rated_games_played, p.active, p.account_id, p.guest_account_id, p.pinned, p.initial_rating_edited
      from players p join competitors c on c.id = p.competitor_id
      where p.guest_account_id = ${guestAccountId}
      order by p.group_id, p.id
    `;
    return rows.map(mapPlayer);
  }

  async lockGuestAccount(guestAccountId: string): Promise<GuestAccountRecord | null> {
    const rows = await this.query<GuestAccountRow[]>`
      select ga.id, ga.competitor_id, ga.name, ga.gender, c.initial_rating, c.rating, c.rated_games_played, ga.share_token, ga.created_in_group_id, ga.created_at
      from guest_accounts ga join competitors c on c.id = ga.competitor_id
      where ga.id = ${guestAccountId}
      for update
    `;
    return rows[0] ? mapGuestAccount(rows[0]) : null;
  }

  async sharedAGame(playerIds: readonly string[], owner: RosterOwner): Promise<boolean> {
    if (playerIds.length === 0) return false;
    const rows = await this.query<{ has_collision: boolean }[]>`
      select exists (
        select 1
        from match_players mp1
        join match_players mp2 on mp2.match_id = mp1.match_id
        join players p2 on p2.id = mp2.player_id
        where mp1.player_id = any(${[...playerIds]}::text[])
          and ${"accountId" in owner ? this.query`p2.account_id = ${owner.accountId}` : this.query`p2.guest_account_id = ${owner.guestAccountId}`}
          and mp2.player_id <> mp1.player_id
      ) as has_collision
    `;
    return Boolean(rows[0]?.has_collision);
  }

  async foldPlayerInto(sourcePlayerId: string, targetPlayerId: string): Promise<void> {
    const sAttendances = await this.query<AttendanceRow[]>`
      select session_id, player_id, joined_round, left_round
      from session_attendance
      where player_id = ${sourcePlayerId}
    `;
    for (const sa of sAttendances) {
      const targetAtt = await this.query<AttendanceRow[]>`
        select session_id, player_id, joined_round, left_round
        from session_attendance
        where session_id = ${sa.session_id} and player_id = ${targetPlayerId}
      `;
      if (targetAtt[0]) {
        const minJoined = Math.min(targetAtt[0].joined_round, sa.joined_round);
        const mergedLeft =
          targetAtt[0].left_round === null || sa.left_round === null
            ? null
            : Math.max(targetAtt[0].left_round, sa.left_round);
        await this.query`
          update session_attendance
          set joined_round = ${minJoined}, left_round = ${mergedLeft}
          where session_id = ${sa.session_id} and player_id = ${targetPlayerId}
        `;
        await this.query`
          delete from session_attendance
          where session_id = ${sa.session_id} and player_id = ${sourcePlayerId}
        `;
      } else {
        await this.query`
          update session_attendance
          set player_id = ${targetPlayerId}
          where session_id = ${sa.session_id} and player_id = ${sourcePlayerId}
        `;
      }
    }

    const sMatches = await this.query<MatchPlayerRow[]>`
      select match_id, player_id, team, rating_before, rating_after
      from match_players
      where player_id = ${sourcePlayerId}
    `;
    for (const sm of sMatches) {
      const targetMp = await this.query<MatchPlayerRow[]>`
        select match_id, player_id
        from match_players
        where match_id = ${sm.match_id} and player_id = ${targetPlayerId}
      `;
      if (targetMp[0]) {
        await this.query`
          delete from match_players
          where match_id = ${sm.match_id} and player_id = ${sourcePlayerId}
        `;
      } else {
        await this.query`
          update match_players
          set player_id = ${targetPlayerId}
          where match_id = ${sm.match_id} and player_id = ${sourcePlayerId}
        `;
      }
    }

    const sSits = await this.query<SitRow[]>`
      select round_id, player_id
      from round_sits
      where player_id = ${sourcePlayerId}
    `;
    for (const ss of sSits) {
      const targetSit = await this.query<SitRow[]>`
        select round_id, player_id
        from round_sits
        where round_id = ${ss.round_id} and player_id = ${targetPlayerId}
      `;
      if (targetSit[0]) {
        await this.query`
          delete from round_sits
          where round_id = ${ss.round_id} and player_id = ${sourcePlayerId}
        `;
      } else {
        await this.query`
          update round_sits
          set player_id = ${targetPlayerId}
          where round_id = ${ss.round_id} and player_id = ${sourcePlayerId}
        `;
      }
    }

    // A sit-out in a round the target now plays in is wrong once the histories are combined.
    await this.query`
      delete from round_sits rs
      using match_players mp
      join matches m on m.id = mp.match_id
      where rs.player_id = ${targetPlayerId}
        and mp.player_id = ${targetPlayerId}
        and m.round_id = rs.round_id
    `;

    await this.query`
      delete from players
      where id = ${sourcePlayerId} and account_id is null
    `;
  }

  async updateRosterEntry(
    playerId: string,
    changes: RosterEntryChanges,
    options?: { onlyIfGuest?: boolean },
  ): Promise<PlayerRecord | null> {
    // One statement, so `onlyIfGuest` is checked against the row as it stands once locked.
    const has = (field: keyof RosterEntryChanges) => field in changes;
    const rows = await this.query<PlayerRow[]>`
      with updated as (
      update players set
        name = case when ${has("name")} then ${changes.name ?? null}::text else name end,
        gender = case when ${has("gender")} then ${changes.gender ?? null}::text else gender end,
        active = case when ${has("active")} then ${changes.active ?? null}::boolean else active end,
        account_id = case when ${has("accountId")} then ${changes.accountId ?? null}::text else account_id end,
        guest_account_id = case when ${has("guestAccountId")} then ${changes.guestAccountId ?? null}::text else guest_account_id end,
        initial_rating = case when ${has("initialRating")} then ${changes.initialRating ?? null}::double precision else initial_rating end,
        rating = case when ${has("rating")} then ${changes.rating ?? null}::double precision else rating end,
        rated_games_played = case when ${has("ratedGamesPlayed")} then ${changes.ratedGamesPlayed ?? null}::integer else rated_games_played end,
        initial_rating_edited = case when ${has("initialRatingEdited")} then ${changes.initialRatingEdited ?? null}::boolean else initial_rating_edited end,
        competitor_id = case when ${has("accountId") || has("guestAccountId")} then coalesce(
          (select a.competitor_id from player_accounts a where a.id = ${changes.accountId ?? null}),
          (select ga.competitor_id from guest_accounts ga where ga.id = ${changes.guestAccountId ?? null}),
          competitor_id
        ) else competitor_id end
      where id = ${playerId}
        ${options?.onlyIfGuest ? this.query`and account_id is null` : this.query``}
      returning id, competitor_id, group_id, name, gender, active, account_id, guest_account_id, pinned, initial_rating_edited
      )
      select u.*, c.initial_rating, c.rating, c.rated_games_played
      from updated u join competitors c on c.id = u.competitor_id
    `;
    return rows[0] ? mapPlayer(rows[0]) : null;
  }

  async deleteGuestAccount(guestAccountId: string, options?: { onlyIfUnused?: boolean }): Promise<void> {
    if (options?.onlyIfUnused) {
      await this.query`
        delete from guest_accounts
        where id = ${guestAccountId}
          and not exists (select 1 from players where guest_account_id = ${guestAccountId})
      `;
      return;
    }
    await this.query`
      delete from guest_accounts
      where id = ${guestAccountId}
    `;
  }

  async setGuestProfileStartingRating(guestAccountId: string, initialRating: number, initialRatingEdited: boolean): Promise<void> {
    await this.query`
      update competitors
      set initial_rating = ${initialRating}
      where id = (select competitor_id from guest_accounts where id = ${guestAccountId})
    `;
    await this.query`
      update guest_accounts
      set initial_rating = ${initialRating}
      where id = ${guestAccountId}
    `;
    await this.query`
      update players
      set initial_rating = ${initialRating},
          initial_rating_edited = ${initialRatingEdited}
      where guest_account_id = ${guestAccountId}
    `;
  }
}
