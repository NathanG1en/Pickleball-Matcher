-- Add group-level pinned flag to players so pinned players persist across all group and session views
alter table players
  add column if not exists pinned boolean not null default false;
