-- #354: one row per write a phone sent with an idempotency key, saved in the same transaction as
-- the write. A phone that lost the answer can send the same score again without saving it twice.
-- Keys belong to an account, so one player's key can never match another's.
create table if not exists request_receipts (
  account_id text not null references player_accounts(id) on delete cascade,
  request_key text not null,
  action text not null,
  -- The game, round or group the write made or changed.
  subject_id text not null,
  created_at timestamptz not null default now(),
  primary key (account_id, request_key)
);
