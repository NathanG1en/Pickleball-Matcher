-- Dedicated guest_accounts table for cross-group guest identity and unified ratings.
-- Keeping guests in guest_accounts (linked via players.guest_account_id) preserves the
-- strict invariant that players.account_id is non-null ONLY for claimed player accounts,
-- guaranteeing guests stay excluded from synergy, global player search, and auth.

create table if not exists guest_accounts (
  id text primary key,
  name text not null check (length(trim(name)) > 0),
  gender text check (gender is null or gender in ('male', 'female')),
  initial_rating double precision not null check (initial_rating between 100 and 3000),
  rating double precision not null default 1000,
  rated_games_played integer not null default 0 check (rated_games_played >= 0),
  share_token text not null unique,
  created_in_group_id text references groups(id) on delete set null,
  created_at timestamptz not null default now()
);

create unique index if not exists guest_accounts_share_token_unique_idx
  on guest_accounts(share_token);

alter table guest_accounts enable row level security;

alter table players
  add column if not exists guest_account_id text references guest_accounts(id) on delete set null;

create unique index if not exists players_group_guest_account_unique_idx
  on players(group_id, guest_account_id)
  where guest_account_id is not null;

create index if not exists players_guest_account_id_idx
  on players(guest_account_id)
  where guest_account_id is not null;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'players_single_identity_check'
  ) then
    alter table players
      add constraint players_single_identity_check check (
        not (account_id is not null and guest_account_id is not null)
      );
  end if;
end $$;

-- Backfill existing unlinked guest players into guest_accounts rows.
insert into guest_accounts (
  id,
  name,
  gender,
  initial_rating,
  rating,
  rated_games_played,
  share_token,
  created_in_group_id
)
select
  'guest_' || p.id,
  p.name,
  p.gender,
  p.initial_rating,
  p.rating,
  p.rated_games_played,
  replace(gen_random_uuid()::text, '-', ''),
  p.group_id
from players p
where p.account_id is null
  and p.guest_account_id is null
on conflict (id) do nothing;

update players
set guest_account_id = 'guest_' || id
where account_id is null
  and guest_account_id is null;

-- Grant pickleball_rating_maintenance access to guest_accounts so listPlayers()
-- and rating replay maintenance work seamlessly.
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'pickleball_rating_maintenance') then
    grant select on guest_accounts to pickleball_rating_maintenance;
    grant update (initial_rating, rating, rated_games_played) on guest_accounts to pickleball_rating_maintenance;
    if not exists (
      select 1 from pg_policies where tablename = 'guest_accounts' and policyname = 'rating_maintenance_read'
    ) then
      create policy rating_maintenance_read on public.guest_accounts
        for select to pickleball_rating_maintenance
        using (exists (select 1 from public.rating_maintenance_operators where database_role = session_user));
    end if;
    if not exists (
      select 1 from pg_policies where tablename = 'guest_accounts' and policyname = 'rating_maintenance_update'
    ) then
      create policy rating_maintenance_update on public.guest_accounts
        for update to pickleball_rating_maintenance
        using (exists (select 1 from public.rating_maintenance_operators where database_role = session_user))
        with check (exists (select 1 from public.rating_maintenance_operators where database_role = session_user));
    end if;
  end if;
end $$;
