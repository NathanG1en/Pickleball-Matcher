-- #229 step 1 (expand): one competitor row per person owns the rating.
-- Plan: docs/competitor-identity-migration.md. Nothing reads competitors yet. The rating
-- copies on players, player_accounts and guest_accounts stay as they are, and the triggers
-- below keep competitors in step with every write the app makes to those copies.

create table if not exists competitors (
  id text primary key,
  initial_rating double precision not null,
  rating double precision not null,
  rated_games_played integer not null default 0 check (rated_games_played >= 0),
  created_at timestamptz not null default now()
);

alter table competitors enable row level security;

-- An account or guest profile owns exactly one competitor; a person's roster rows share it.
alter table player_accounts add column if not exists competitor_id text references competitors(id);
alter table guest_accounts add column if not exists competitor_id text references competitors(id);
alter table players add column if not exists competitor_id text references competitors(id);

create unique index if not exists player_accounts_competitor_id_unique_idx on player_accounts(competitor_id);
create unique index if not exists guest_accounts_competitor_id_unique_idx on guest_accounts(competitor_id);
create index if not exists players_competitor_id_idx on players(competitor_id);

-- Backfill. Step 0 found every copy in agreement, so each owner's own values are the truth.
-- Prefixes keep ids from colliding across the three sources.
insert into competitors (id, initial_rating, rating, rated_games_played, created_at)
select 'cmp_a_' || a.id, a.initial_rating, a.rating, a.rated_games_played, a.created_at
from player_accounts a
where a.competitor_id is null
on conflict (id) do nothing;
update player_accounts set competitor_id = 'cmp_a_' || id where competitor_id is null;

insert into competitors (id, initial_rating, rating, rated_games_played, created_at)
select 'cmp_g_' || g.id, g.initial_rating, g.rating, g.rated_games_played, g.created_at
from guest_accounts g
where g.competitor_id is null
on conflict (id) do nothing;
update guest_accounts set competitor_id = 'cmp_g_' || id where competitor_id is null;

-- Roster rows with no owner (a deleted guest profile or account) keep their own.
insert into competitors (id, initial_rating, rating, rated_games_played, created_at)
select 'cmp_p_' || p.id, p.initial_rating, p.rating, p.rated_games_played, p.created_at
from players p
where p.account_id is null and p.guest_account_id is null and p.competitor_id is null
on conflict (id) do nothing;

update players p
set competitor_id = coalesce(
  (select a.competitor_id from player_accounts a where a.id = p.account_id),
  (select g.competitor_id from guest_accounts g where g.id = p.guest_account_id),
  'cmp_p_' || p.id
)
where p.competitor_id is null;

-- A new account or guest profile gets a competitor from its own values.
create or replace function create_owner_competitor()
returns trigger
language plpgsql
as $$
declare
  v_id text := case tg_table_name when 'player_accounts' then 'cmp_a_' else 'cmp_g_' end || new.id;
begin
  if new.competitor_id is null then
    -- A deleted owner's competitor survives while its roster rows use it; an owner
    -- re-created with the same id gets a fresh competitor instead of sharing that one.
    if exists (select 1 from competitors where id = v_id) then
      v_id := v_id || '_' || replace(gen_random_uuid()::text, '-', '');
    end if;
    insert into competitors (id, initial_rating, rating, rated_games_played)
    values (v_id, new.initial_rating, new.rating, new.rated_games_played);
    new.competitor_id := v_id;
  end if;
  return new;
end;
$$;

drop trigger if exists player_accounts_create_competitor on player_accounts;
create trigger player_accounts_create_competitor
  before insert on player_accounts
  for each row execute function create_owner_competitor();

drop trigger if exists guest_accounts_create_competitor on guest_accounts;
create trigger guest_accounts_create_competitor
  before insert on guest_accounts
  for each row execute function create_owner_competitor();

-- A competitor has one owner: an account or a guest profile, never both.
create or replace function enforce_competitor_single_owner()
returns trigger
language plpgsql
as $$
declare
  v_taken boolean;
begin
  if new.competitor_id is null then
    return new;
  end if;
  if tg_table_name = 'player_accounts' then
    select exists (select 1 from guest_accounts where competitor_id = new.competitor_id) into v_taken;
  else
    select exists (select 1 from player_accounts where competitor_id = new.competitor_id) into v_taken;
  end if;
  if v_taken then
    raise exception 'Competitor % already belongs to another owner.', new.competitor_id
      using errcode = '23505';
  end if;
  return new;
end;
$$;

drop trigger if exists player_accounts_single_owner on player_accounts;
create trigger player_accounts_single_owner
  before insert or update of competitor_id on player_accounts
  for each row execute function enforce_competitor_single_owner();

drop trigger if exists guest_accounts_single_owner on guest_accounts;
create trigger guest_accounts_single_owner
  before insert or update of competitor_id on guest_accounts
  for each row execute function enforce_competitor_single_owner();

-- A roster row uses its owner's competitor. A row with no owner is its own person, as the
-- replay treats it today (keyed by the row id), so it gets its own competitor: on insert,
-- or when its owner goes away (a deleted guest profile or account, both "on delete set null").
create or replace function assign_roster_competitor()
returns trigger
language plpgsql
as $$
declare
  v_id text := 'cmp_p_' || new.id;
begin
  if new.account_id is not null then
    select a.competitor_id into new.competitor_id from player_accounts a where a.id = new.account_id;
  elsif new.guest_account_id is not null then
    select g.competitor_id into new.competitor_id from guest_accounts g where g.id = new.guest_account_id;
  elsif tg_op = 'INSERT' or new.competitor_id is null
     or old.account_id is not null or old.guest_account_id is not null then
    if new.competitor_id is distinct from v_id and exists (select 1 from competitors where id = v_id) then
      v_id := v_id || '_' || replace(gen_random_uuid()::text, '-', '');
    end if;
    insert into competitors (id, initial_rating, rating, rated_games_played)
    values (v_id, new.initial_rating, new.rating, new.rated_games_played)
    on conflict (id) do update
      set initial_rating = excluded.initial_rating,
          rating = excluded.rating,
          rated_games_played = excluded.rated_games_played;
    new.competitor_id := v_id;
  end if;
  return new;
end;
$$;

drop trigger if exists players_assign_competitor on players;
create trigger players_assign_competitor
  before insert or update of account_id, guest_account_id on players
  for each row execute function assign_roster_competitor();

-- Rating writes to an owner's copy reach its competitor.
create or replace function copy_rating_to_competitor()
returns trigger
language plpgsql
as $$
begin
  update competitors c
  set initial_rating = new.initial_rating,
      rating = new.rating,
      rated_games_played = new.rated_games_played
  where c.id = new.competitor_id
    and (c.initial_rating, c.rating, c.rated_games_played)
      is distinct from (new.initial_rating, new.rating, new.rated_games_played);
  return null;
end;
$$;

drop trigger if exists player_accounts_copy_rating on player_accounts;
create trigger player_accounts_copy_rating
  after update of initial_rating, rating, rated_games_played on player_accounts
  for each row execute function copy_rating_to_competitor();

drop trigger if exists guest_accounts_copy_rating on guest_accounts;
create trigger guest_accounts_copy_rating
  after update of initial_rating, rating, rated_games_played on guest_accounts
  for each row execute function copy_rating_to_competitor();

-- A roster row with no owner is the only copy of its competitor.
drop trigger if exists players_copy_rating on players;
create trigger players_copy_rating
  after update of initial_rating, rating, rated_games_played on players
  for each row
  when (new.account_id is null and new.guest_account_id is null)
  execute function copy_rating_to_competitor();

-- A deleted owner's competitor goes too, unless a roster row still uses it.
create or replace function delete_unused_competitor()
returns trigger
language plpgsql
as $$
begin
  delete from competitors c
  where c.id = old.competitor_id
    and not exists (select 1 from players p where p.competitor_id = c.id)
    and not exists (select 1 from player_accounts a where a.competitor_id = c.id)
    and not exists (select 1 from guest_accounts g where g.competitor_id = c.id);
  return null;
end;
$$;

drop trigger if exists player_accounts_delete_competitor on player_accounts;
create trigger player_accounts_delete_competitor
  after delete on player_accounts
  for each row execute function delete_unused_competitor();

drop trigger if exists guest_accounts_delete_competitor on guest_accounts;
create trigger guest_accounts_delete_competitor
  after delete on guest_accounts
  for each row execute function delete_unused_competitor();

drop trigger if exists players_delete_competitor on players;
create trigger players_delete_competitor
  after delete on players
  for each row
  when (old.competitor_id is not null)
  execute function delete_unused_competitor();

-- The rating maintenance tool writes the copies, so the triggers it fires write competitors.
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'pickleball_rating_maintenance') then
    grant select on competitors to pickleball_rating_maintenance;
    grant update (initial_rating, rating, rated_games_played) on competitors to pickleball_rating_maintenance;
    if not exists (select 1 from pg_policies where tablename = 'competitors' and policyname = 'rating_maintenance_read') then
      create policy rating_maintenance_read on public.competitors
        for select to pickleball_rating_maintenance
        using (exists (select 1 from public.rating_maintenance_operators where database_role = session_user));
    end if;
    if not exists (select 1 from pg_policies where tablename = 'competitors' and policyname = 'rating_maintenance_update') then
      create policy rating_maintenance_update on public.competitors
        for update to pickleball_rating_maintenance
        using (exists (select 1 from public.rating_maintenance_operators where database_role = session_user))
        with check (exists (select 1 from public.rating_maintenance_operators where database_role = session_user));
    end if;
  end if;
end $$;
