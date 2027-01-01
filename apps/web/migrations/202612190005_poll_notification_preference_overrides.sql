-- Per-group and per-poll overrides for poll activity notification preferences.
-- Resolution order: poll override -> group override -> global account default -> built-in default.
-- Final court confirmations are always sent when push alerts are enabled.

create table if not exists group_poll_notification_preferences (
  account_id text not null references player_accounts(id) on delete cascade,
  group_id text not null references groups(id) on delete cascade,
  notify_new_court_proposals boolean not null,
  notify_poll_votes boolean not null,
  notify_new_time_proposals boolean not null,
  updated_at timestamptz not null default now(),
  primary key (account_id, group_id)
);

create index if not exists idx_group_poll_notif_prefs_group
  on group_poll_notification_preferences (group_id);

create table if not exists poll_instance_notification_preferences (
  account_id text not null references player_accounts(id) on delete cascade,
  poll_id text not null references court_polls(id) on delete cascade,
  notify_new_court_proposals boolean not null,
  notify_poll_votes boolean not null,
  notify_new_time_proposals boolean not null,
  updated_at timestamptz not null default now(),
  primary key (account_id, poll_id)
);

create index if not exists idx_poll_instance_notif_prefs_poll
  on poll_instance_notification_preferences (poll_id);
