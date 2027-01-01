-- Per-account poll notification preferences for optional activity alerts
-- (new court proposals, poll votes, new time proposals).
-- Final court confirmations are always sent when push alerts are enabled.

create table if not exists poll_notification_preferences (
  account_id text primary key references player_accounts(id) on delete cascade,
  notify_new_court_proposals boolean not null default true,
  notify_poll_votes boolean not null default false,
  notify_new_time_proposals boolean not null default true,
  updated_at timestamptz not null default now()
);
