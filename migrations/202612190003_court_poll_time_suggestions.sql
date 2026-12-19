-- Allow players to propose and vote on alternate play times for a court poll.

create table if not exists court_poll_time_suggestions (
  id text primary key,
  poll_id text not null references court_polls(id) on delete cascade,
  proposed_play_at timestamptz not null,
  suggested_by_account_id text not null references player_accounts(id) on delete cascade,
  created_at timestamptz not null default now(),
  constraint court_poll_time_suggestions_unique_time unique (poll_id, proposed_play_at)
);

create index if not exists idx_court_poll_time_suggestions_poll
  on court_poll_time_suggestions (poll_id, proposed_play_at asc);

create table if not exists court_poll_time_votes (
  suggestion_id text not null references court_poll_time_suggestions(id) on delete cascade,
  poll_id text not null references court_polls(id) on delete cascade,
  account_id text not null references player_accounts(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (suggestion_id, account_id)
);

create index if not exists idx_court_poll_time_votes_poll
  on court_poll_time_votes (poll_id);
