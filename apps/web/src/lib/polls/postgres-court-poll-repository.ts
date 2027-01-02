import { makeId, mapSubscriptionRow, mapEventRow, mapDeliveryRow } from "./postgres-poll-rows";
import type { CourtPollRepository, SaveExpoPushTokenParams, UpsertPushSubscriptionParams } from "./repository";
import {
  DEFAULT_POLL_NOTIFICATION_PREFERENCES,
  type PollActivityNotificationType,
  type PollNotificationDeliveryRecord,
  type PollNotificationDeliveryStatus,
  type PollNotificationEventRecord,
  type PollNotificationEventType,
  type PollNotificationPreferences,
  type PushSubscriptionRecord,
  type ScopedPollNotificationPreferences,
} from "./types";
import { PostgresPollRepository } from "./postgres-poll-repository";

/**
 * The poll module's Postgres repository: the poll storage it extends plus push
 * subscriptions, notification preferences and deliveries (#290).
 */
export class PostgresCourtPollRepository extends PostgresPollRepository implements CourtPollRepository {
  async upsertPushSubscription(
    params: UpsertPushSubscriptionParams,
    now = new Date(),
  ): Promise<PushSubscriptionRecord> {
    const rows = await this.sql`
      insert into push_subscriptions (
        id, account_id, endpoint, p256dh, auth, user_agent, device_label, created_at, updated_at, last_seen_at
      )
      values (
        ${makeId("psub")}, ${params.accountId}, ${params.endpoint}, ${params.p256dh}, ${params.auth},
        ${params.userAgent ?? null}, ${params.deviceLabel ?? null},
        ${now.toISOString()}, ${now.toISOString()}, ${now.toISOString()}
      )
      on conflict (endpoint) do update set
        account_id = excluded.account_id,
        p256dh = excluded.p256dh,
        auth = excluded.auth,
        user_agent = excluded.user_agent,
        device_label = coalesce(excluded.device_label, push_subscriptions.device_label),
        updated_at = excluded.updated_at,
        last_seen_at = excluded.last_seen_at
      returning *
    `;
    return mapSubscriptionRow(rows[0] as Record<string, unknown>);
  }

  async saveExpoPushToken(params: SaveExpoPushTokenParams, now = new Date()): Promise<PushSubscriptionRecord> {
    return this.sql.begin(async (tx) => {
      await tx`
        delete from push_subscriptions
        where device_id = ${params.deviceId} and endpoint <> ${params.token}
      `;
      const rows = await tx`
        insert into push_subscriptions (
          id, account_id, transport, endpoint, device_id, user_agent, device_label, created_at, updated_at, last_seen_at
        )
        values (
          ${makeId("psub")}, ${params.accountId}, 'expo', ${params.token}, ${params.deviceId},
          ${params.userAgent ?? null}, ${params.deviceLabel ?? null},
          ${now.toISOString()}, ${now.toISOString()}, ${now.toISOString()}
        )
        on conflict (endpoint) do update set
          account_id = excluded.account_id,
          device_id = excluded.device_id,
          user_agent = excluded.user_agent,
          device_label = coalesce(excluded.device_label, push_subscriptions.device_label),
          updated_at = excluded.updated_at,
          last_seen_at = excluded.last_seen_at
        returning *
      `;
      return mapSubscriptionRow(rows[0] as Record<string, unknown>);
    });
  }

  async deletePushSubscription(accountId: string, endpoint?: string): Promise<number> {
    const rows = endpoint
      ? await this.sql`
          delete from push_subscriptions
          where account_id = ${accountId} and endpoint = ${endpoint}
          returning id
        `
      : await this.sql`
          delete from push_subscriptions
          where account_id = ${accountId} and transport = 'web'
          returning id
        `;
    return rows.length;
  }

  async deletePushSubscriptionByEndpoint(endpoint: string): Promise<void> {
    await this.sql`delete from push_subscriptions where endpoint = ${endpoint}`;
  }

  async listPushSubscriptionsForAccount(accountId: string): Promise<readonly PushSubscriptionRecord[]> {
    const rows = await this.sql`
      select * from push_subscriptions
      where account_id = ${accountId}
      order by updated_at desc
    `;
    return rows.map((row) => mapSubscriptionRow(row as Record<string, unknown>));
  }

  async listPushSubscriptionsForPollAudience(pollId: string): Promise<readonly PushSubscriptionRecord[]> {
    const rows = await this.sql`
      select ps.*
      from push_subscriptions ps
      inner join court_poll_audience a on a.account_id = ps.account_id
      where a.poll_id = ${pollId}
      order by ps.created_at asc
    `;
    return rows.map((row) => mapSubscriptionRow(row as Record<string, unknown>));
  }

  async getNotificationPreferences(accountId: string): Promise<PollNotificationPreferences> {
    const rows = await this.sql`
      select notify_new_court_proposals, notify_poll_votes, notify_new_time_proposals
      from poll_notification_preferences
      where account_id = ${accountId}
      limit 1
    `.catch(() => []);
    const row = rows[0] as Record<string, unknown> | undefined;
    if (!row) {
      return { ...DEFAULT_POLL_NOTIFICATION_PREFERENCES };
    }
    return {
      notifyNewCourtProposals: Boolean(row.notify_new_court_proposals),
      notifyPollVotes: Boolean(row.notify_poll_votes),
      notifyNewTimeProposals: Boolean(row.notify_new_time_proposals),
    };
  }

  async upsertNotificationPreferences(
    accountId: string,
    preferences: PollNotificationPreferences,
    now = new Date(),
  ): Promise<PollNotificationPreferences> {
    const rows = await this.sql`
      insert into poll_notification_preferences (
        account_id, notify_new_court_proposals, notify_poll_votes, notify_new_time_proposals, updated_at
      )
      values (
        ${accountId},
        ${preferences.notifyNewCourtProposals},
        ${preferences.notifyPollVotes},
        ${preferences.notifyNewTimeProposals},
        ${now.toISOString()}
      )
      on conflict (account_id)
      do update set
        notify_new_court_proposals = excluded.notify_new_court_proposals,
        notify_poll_votes = excluded.notify_poll_votes,
        notify_new_time_proposals = excluded.notify_new_time_proposals,
        updated_at = excluded.updated_at
      returning notify_new_court_proposals, notify_poll_votes, notify_new_time_proposals
    `;
    const row = rows[0] as Record<string, unknown> | undefined;
    if (!row) return { ...preferences };
    return {
      notifyNewCourtProposals: Boolean(row.notify_new_court_proposals),
      notifyPollVotes: Boolean(row.notify_poll_votes),
      notifyNewTimeProposals: Boolean(row.notify_new_time_proposals),
    };
  }

  async getScopedNotificationPreferences(
    accountId: string,
    scope?: { groupId?: string; pollId?: string },
  ): Promise<ScopedPollNotificationPreferences> {
    const pollId = scope?.pollId;
    let groupId = scope?.groupId;

    if (pollId && !groupId) {
      const poll = await this.getPoll(pollId);
      groupId = poll?.groupId;
    }

    if (pollId) {
      const pollRows = await this.sql`
        select notify_new_court_proposals, notify_poll_votes, notify_new_time_proposals
        from poll_instance_notification_preferences
        where account_id = ${accountId} and poll_id = ${pollId}
        limit 1
      `.catch(() => []);
      const pollRow = pollRows[0] as Record<string, unknown> | undefined;
      if (pollRow) {
        return {
          preferences: {
            notifyNewCourtProposals: Boolean(pollRow.notify_new_court_proposals),
            notifyPollVotes: Boolean(pollRow.notify_poll_votes),
            notifyNewTimeProposals: Boolean(pollRow.notify_new_time_proposals),
          },
          source: "poll",
          hasOverride: true,
        };
      }
    }

    if (groupId) {
      const groupRows = await this.sql`
        select notify_new_court_proposals, notify_poll_votes, notify_new_time_proposals
        from group_poll_notification_preferences
        where account_id = ${accountId} and group_id = ${groupId}
        limit 1
      `.catch(() => []);
      const groupRow = groupRows[0] as Record<string, unknown> | undefined;
      if (groupRow) {
        return {
          preferences: {
            notifyNewCourtProposals: Boolean(groupRow.notify_new_court_proposals),
            notifyPollVotes: Boolean(groupRow.notify_poll_votes),
            notifyNewTimeProposals: Boolean(groupRow.notify_new_time_proposals),
          },
          source: "group",
          hasOverride: !pollId,
        };
      }
    }

    const globalRows = await this.sql`
      select notify_new_court_proposals, notify_poll_votes, notify_new_time_proposals
      from poll_notification_preferences
      where account_id = ${accountId}
      limit 1
    `.catch(() => []);
    const globalRow = globalRows[0] as Record<string, unknown> | undefined;
    if (globalRow) {
      return {
        preferences: {
          notifyNewCourtProposals: Boolean(globalRow.notify_new_court_proposals),
          notifyPollVotes: Boolean(globalRow.notify_poll_votes),
          notifyNewTimeProposals: Boolean(globalRow.notify_new_time_proposals),
        },
        source: "global",
        hasOverride: !pollId && !groupId,
      };
    }

    return {
      preferences: { ...DEFAULT_POLL_NOTIFICATION_PREFERENCES },
      source: "default",
      hasOverride: false,
    };
  }

  async upsertScopedNotificationPreferences(
    accountId: string,
    preferences: PollNotificationPreferences,
    scope?: { groupId?: string; pollId?: string },
    now = new Date(),
  ): Promise<ScopedPollNotificationPreferences> {
    if (scope?.pollId) {
      await this.sql`
        insert into poll_instance_notification_preferences (
          account_id, poll_id, notify_new_court_proposals, notify_poll_votes, notify_new_time_proposals, updated_at
        )
        values (
          ${accountId},
          ${scope.pollId},
          ${preferences.notifyNewCourtProposals},
          ${preferences.notifyPollVotes},
          ${preferences.notifyNewTimeProposals},
          ${now.toISOString()}
        )
        on conflict (account_id, poll_id)
        do update set
          notify_new_court_proposals = excluded.notify_new_court_proposals,
          notify_poll_votes = excluded.notify_poll_votes,
          notify_new_time_proposals = excluded.notify_new_time_proposals,
          updated_at = excluded.updated_at
      `;
      return { preferences: { ...preferences }, source: "poll", hasOverride: true };
    }

    if (scope?.groupId) {
      await this.sql`
        insert into group_poll_notification_preferences (
          account_id, group_id, notify_new_court_proposals, notify_poll_votes, notify_new_time_proposals, updated_at
        )
        values (
          ${accountId},
          ${scope.groupId},
          ${preferences.notifyNewCourtProposals},
          ${preferences.notifyPollVotes},
          ${preferences.notifyNewTimeProposals},
          ${now.toISOString()}
        )
        on conflict (account_id, group_id)
        do update set
          notify_new_court_proposals = excluded.notify_new_court_proposals,
          notify_poll_votes = excluded.notify_poll_votes,
          notify_new_time_proposals = excluded.notify_new_time_proposals,
          updated_at = excluded.updated_at
      `;
      return { preferences: { ...preferences }, source: "group", hasOverride: true };
    }

    const saved = await this.upsertNotificationPreferences(accountId, preferences, now);
    return { preferences: saved, source: "global", hasOverride: true };
  }

  async deleteScopedNotificationPreferences(
    accountId: string,
    scope: { groupId?: string; pollId?: string },
  ): Promise<ScopedPollNotificationPreferences> {
    if (scope.pollId) {
      await this.sql`
        delete from poll_instance_notification_preferences
        where account_id = ${accountId} and poll_id = ${scope.pollId}
      `.catch(() => []);
    } else if (scope.groupId) {
      await this.sql`
        delete from group_poll_notification_preferences
        where account_id = ${accountId} and group_id = ${scope.groupId}
      `.catch(() => []);
    }
    return this.getScopedNotificationPreferences(accountId, scope);
  }

  async listPushSubscriptionsForPollActivity(
    pollId: string,
    activityType: PollActivityNotificationType,
    excludeAccountId: string,
  ): Promise<readonly PushSubscriptionRecord[]> {
    const rows =
      activityType === "new_court_proposal"
        ? await this.sql`
            select ps.*
            from push_subscriptions ps
            inner join court_poll_audience a on a.account_id = ps.account_id
            inner join court_polls p on p.id = a.poll_id
            left join poll_instance_notification_preferences poll_pref
              on poll_pref.account_id = ps.account_id and poll_pref.poll_id = a.poll_id
            left join group_poll_notification_preferences group_pref
              on group_pref.account_id = ps.account_id and group_pref.group_id = p.group_id
            left join poll_notification_preferences global_pref
              on global_pref.account_id = ps.account_id
            where a.poll_id = ${pollId}
              and ps.account_id <> ${excludeAccountId}
              and coalesce(
                poll_pref.notify_new_court_proposals,
                group_pref.notify_new_court_proposals,
                global_pref.notify_new_court_proposals,
                ${DEFAULT_POLL_NOTIFICATION_PREFERENCES.notifyNewCourtProposals}
              ) = true
            order by ps.created_at asc
          `.catch(() => [])
        : activityType === "poll_vote"
          ? await this.sql`
              select ps.*
              from push_subscriptions ps
              inner join court_poll_audience a on a.account_id = ps.account_id
              inner join court_polls p on p.id = a.poll_id
              left join poll_instance_notification_preferences poll_pref
                on poll_pref.account_id = ps.account_id and poll_pref.poll_id = a.poll_id
              left join group_poll_notification_preferences group_pref
                on group_pref.account_id = ps.account_id and group_pref.group_id = p.group_id
              left join poll_notification_preferences global_pref
                on global_pref.account_id = ps.account_id
              where a.poll_id = ${pollId}
                and ps.account_id <> ${excludeAccountId}
                and coalesce(
                  poll_pref.notify_poll_votes,
                  group_pref.notify_poll_votes,
                  global_pref.notify_poll_votes,
                  ${DEFAULT_POLL_NOTIFICATION_PREFERENCES.notifyPollVotes}
                ) = true
              order by ps.created_at asc
            `.catch(() => [])
          : await this.sql`
              select ps.*
              from push_subscriptions ps
              inner join court_poll_audience a on a.account_id = ps.account_id
              inner join court_polls p on p.id = a.poll_id
              left join poll_instance_notification_preferences poll_pref
                on poll_pref.account_id = ps.account_id and poll_pref.poll_id = a.poll_id
              left join group_poll_notification_preferences group_pref
                on group_pref.account_id = ps.account_id and group_pref.group_id = p.group_id
              left join poll_notification_preferences global_pref
                on global_pref.account_id = ps.account_id
              where a.poll_id = ${pollId}
                and ps.account_id <> ${excludeAccountId}
                and coalesce(
                  poll_pref.notify_new_time_proposals,
                  group_pref.notify_new_time_proposals,
                  global_pref.notify_new_time_proposals,
                  ${DEFAULT_POLL_NOTIFICATION_PREFERENCES.notifyNewTimeProposals}
                ) = true
              order by ps.created_at asc
            `.catch(() => []);

    return rows.map((row) => mapSubscriptionRow(row as Record<string, unknown>));
  }

  async getNotificationEvent(
    pollId: string,
    eventType: PollNotificationEventType,
  ): Promise<PollNotificationEventRecord | null> {
    const rows = await this.sql`
      select * from poll_notification_events
      where poll_id = ${pollId} and event_type = ${eventType}
      limit 1
    `;
    return rows[0] ? mapEventRow(rows[0] as Record<string, unknown>) : null;
  }

  async ensureDeliveryRecord(params: {
    eventId: string;
    subscription: PushSubscriptionRecord;
    now?: Date;
  }): Promise<PollNotificationDeliveryRecord> {
    const now = params.now ?? new Date();
    const inserted = await this.sql`
      insert into poll_notification_deliveries (
        id, event_id, subscription_id, account_id, endpoint, status, attempts, updated_at
      )
      values (
        ${makeId("pdel")}, ${params.eventId}, ${params.subscription.id},
        ${params.subscription.accountId}, ${params.subscription.endpoint},
        'pending', 0, ${now.toISOString()}
      )
      on conflict (event_id, endpoint) do nothing
      returning *
    `;
    if (inserted[0]) {
      return mapDeliveryRow(inserted[0] as Record<string, unknown>);
    }
    const existing = await this.sql`
      select * from poll_notification_deliveries
      where event_id = ${params.eventId} and endpoint = ${params.subscription.endpoint}
      limit 1
    `;
    return mapDeliveryRow(existing[0] as Record<string, unknown>);
  }

  async updateDeliveryRecord(params: {
    deliveryId: string;
    status: PollNotificationDeliveryStatus;
    httpStatus?: number | null;
    errorMessage?: string | null;
    sentAt?: Date | null;
    now?: Date;
  }): Promise<PollNotificationDeliveryRecord> {
    const now = params.now ?? new Date();
    const rows = await this.sql`
      update poll_notification_deliveries
      set status = ${params.status},
          http_status = ${params.httpStatus ?? null},
          error_message = ${params.errorMessage ?? null},
          attempts = attempts + 1,
          sent_at = ${params.sentAt ? params.sentAt.toISOString() : null},
          updated_at = ${now.toISOString()}
      where id = ${params.deliveryId}
      returning *
    `;
    return mapDeliveryRow(rows[0] as Record<string, unknown>);
  }

  async listDeliveriesForEvent(eventId: string): Promise<readonly PollNotificationDeliveryRecord[]> {
    const rows = await this.sql`
      select * from poll_notification_deliveries
      where event_id = ${eventId}
      order by updated_at asc
    `;
    return rows.map((row) => mapDeliveryRow(row as Record<string, unknown>));
  }
}
