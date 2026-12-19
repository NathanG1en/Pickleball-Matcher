-- Court polls and Web Push alerts

create table if not exists court_polls (
  id text primary key,
  group_id text not null references groups(id) on delete cascade,
  created_by_account_id text not null references player_accounts(id) on delete cascade,
  title text,
  play_at timestamptz not null,
  voting_deadline timestamptz not null,
  status text not null default 'draft' check (status in ('draft', 'published', 'confirmed')),
  published_at timestamptz,
  confirmed_option_id text,
  confirmed_at timestamptz,
  confirmed_by_account_id text references player_accounts(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint court_polls_deadline_before_play check (voting_deadline < play_at)
);

create index if not exists idx_court_polls_group_created
  on court_polls (group_id, created_at desc);

create table if not exists court_poll_options (
  id text primary key,
  poll_id text not null references court_polls(id) on delete cascade,
  court_name text not null,
  map_url text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  constraint court_poll_options_poll_option_unique unique (poll_id, id)
);

create index if not exists idx_court_poll_options_poll_sort
  on court_poll_options (poll_id, sort_order asc, id asc);

alter table court_polls
  drop constraint if exists court_polls_confirmed_option_fk;

alter table court_polls
  add constraint court_polls_confirmed_option_fk
  foreign key (id, confirmed_option_id)
  references court_poll_options (poll_id, id)
  on delete restrict;

create table if not exists court_poll_audience (
  poll_id text not null references court_polls(id) on delete cascade,
  account_id text not null references player_accounts(id) on delete cascade,
  added_at timestamptz not null default now(),
  primary key (poll_id, account_id)
);

create index if not exists idx_court_poll_audience_account
  on court_poll_audience (account_id);

create table if not exists court_poll_responses (
  id text primary key,
  poll_id text not null references court_polls(id) on delete cascade,
  account_id text not null references player_accounts(id) on delete cascade,
  cant_make_it boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint court_poll_responses_one_per_player unique (poll_id, account_id),
  constraint court_poll_responses_audience_fk
    foreign key (poll_id, account_id)
    references court_poll_audience (poll_id, account_id)
    on delete cascade
);

create index if not exists idx_court_poll_responses_poll
  on court_poll_responses (poll_id);

create table if not exists court_poll_response_options (
  response_id text not null references court_poll_responses(id) on delete cascade,
  poll_id text not null,
  option_id text not null,
  primary key (response_id, option_id),
  constraint court_poll_response_options_poll_option_fk
    foreign key (poll_id, option_id)
    references court_poll_options (poll_id, id)
    on delete cascade
);

create index if not exists idx_court_poll_response_options_poll_option
  on court_poll_response_options (poll_id, option_id);

create table if not exists push_subscriptions (
  id text primary key,
  account_id text not null references player_accounts(id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  device_label text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);

create index if not exists idx_push_subscriptions_account
  on push_subscriptions (account_id);

create table if not exists poll_notification_events (
  id text primary key,
  poll_id text not null references court_polls(id) on delete cascade,
  event_type text not null check (event_type in ('poll_published', 'poll_confirmed')),
  title text not null,
  body text not null,
  url text not null,
  created_by_account_id text not null references player_accounts(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint poll_notification_events_unique_action unique (poll_id, event_type)
);

create table if not exists poll_notification_deliveries (
  id text primary key,
  event_id text not null references poll_notification_events(id) on delete cascade,
  subscription_id text references push_subscriptions(id) on delete set null,
  account_id text not null references player_accounts(id) on delete cascade,
  endpoint text not null,
  status text not null check (status in ('pending', 'sent', 'failed', 'expired')),
  http_status integer,
  error_message text,
  attempts integer not null default 0,
  sent_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint poll_notification_deliveries_unique_sub unique (event_id, endpoint)
);

create index if not exists idx_poll_notification_deliveries_event
  on poll_notification_deliveries (event_id);
