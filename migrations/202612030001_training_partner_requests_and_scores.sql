-- Add partner request status and per-partner score tracking to training_result_participants

alter table training_result_participants
  add column if not exists status text not null default 'accepted' check (status in ('pending', 'accepted', 'rejected')),
  add column if not exists score_primary double precision,
  add column if not exists score_secondary double precision,
  add column if not exists metric_value double precision;

create index if not exists training_result_participants_account_status_idx
  on training_result_participants(account_id, status);

