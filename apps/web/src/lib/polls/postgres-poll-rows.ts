import { randomUUID } from "node:crypto";
import {
  type CourtPollOptionRecord,
  type CourtPollRecord,
  type CourtPollStatus,
  type PollNotificationDeliveryRecord,
  type PollNotificationDeliveryStatus,
  type PollNotificationEventRecord,
  type PollNotificationEventType,
  type PushSubscriptionRecord,
} from "./types";

export function makeId(prefix: string): string {
  return `${prefix}_${randomUUID().replace(/-/g, "").slice(0, 14)}`;
}

export function toDate(value: unknown): Date {
  return value instanceof Date ? value : new Date(String(value));
}

export function toNullableDate(value: unknown): Date | null {
  return value ? toDate(value) : null;
}

export function mapPollRow(row: Record<string, unknown>): CourtPollRecord {
  return {
    id: String(row.id),
    groupId: String(row.group_id),
    createdByAccountId: String(row.created_by_account_id),
    pollType: row.poll_type === "open_signup" ? "open_signup" : "vote",
    title: row.title ? String(row.title) : null,
    playAt: toDate(row.play_at),
    votingDeadline: toDate(row.voting_deadline),
    status: String(row.status) as CourtPollStatus,
    publishedAt: toNullableDate(row.published_at),
    confirmedOptionId: row.confirmed_option_id ? String(row.confirmed_option_id) : null,
    confirmedAt: toNullableDate(row.confirmed_at),
    confirmedByAccountId: row.confirmed_by_account_id ? String(row.confirmed_by_account_id) : null,
    createdAt: toDate(row.created_at),
    updatedAt: toDate(row.updated_at),
  };
}

export function toNullableNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === "") return null;
  const num = Number(value);
  return Number.isFinite(num) ? num : null;
}

export function mapOptionRow(row: Record<string, unknown>): CourtPollOptionRecord {
  return {
    id: String(row.id),
    pollId: String(row.poll_id),
    courtName: String(row.court_name),
    address: row.address ? String(row.address) : null,
    latitude: toNullableNumber(row.latitude),
    longitude: toNullableNumber(row.longitude),
    mapUrl: row.map_url ? String(row.map_url) : null,
    playAt: toNullableDate(row.play_at),
    sortOrder: Number(row.sort_order),
    createdAt: toDate(row.created_at),
  };
}

export function mapSubscriptionRow(row: Record<string, unknown>): PushSubscriptionRecord {
  return {
    id: String(row.id),
    accountId: String(row.account_id),
    transport: row.transport === "expo" ? "expo" : "web",
    endpoint: String(row.endpoint),
    p256dh: String(row.p256dh ?? ""),
    auth: String(row.auth ?? ""),
    userAgent: row.user_agent ? String(row.user_agent) : null,
    deviceLabel: row.device_label ? String(row.device_label) : null,
    createdAt: toDate(row.created_at),
    updatedAt: toDate(row.updated_at),
    lastSeenAt: toDate(row.last_seen_at),
  };
}

export function mapEventRow(row: Record<string, unknown>): PollNotificationEventRecord {
  return {
    id: String(row.id),
    pollId: String(row.poll_id),
    eventType: String(row.event_type) as PollNotificationEventType,
    title: String(row.title),
    body: String(row.body),
    url: String(row.url),
    createdByAccountId: String(row.created_by_account_id),
    createdAt: toDate(row.created_at),
  };
}

export function mapDeliveryRow(row: Record<string, unknown>): PollNotificationDeliveryRecord {
  return {
    id: String(row.id),
    eventId: String(row.event_id),
    subscriptionId: row.subscription_id ? String(row.subscription_id) : null,
    accountId: String(row.account_id),
    endpoint: String(row.endpoint),
    status: String(row.status) as PollNotificationDeliveryStatus,
    httpStatus: row.http_status === null || row.http_status === undefined ? null : Number(row.http_status),
    errorMessage: row.error_message ? String(row.error_message) : null,
    attempts: Number(row.attempts),
    sentAt: toNullableDate(row.sent_at),
    updatedAt: toDate(row.updated_at),
  };
}
