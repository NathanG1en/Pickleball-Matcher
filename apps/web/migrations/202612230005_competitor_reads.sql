-- #229 step 2: ratings are read from and written to competitors. Nothing is dropped; the
-- copies on players, player_accounts and guest_accounts are still written.

do $$
begin
  if exists (select 1 from pg_roles where rolname = 'pickleball_rating_maintenance') then
    -- Rating writes find each account's copy through its competitor.
    grant select (competitor_id) on player_accounts to pickleball_rating_maintenance;
  end if;
end $$;

-- A correction replays every rating, so the lock covers the tables ratings are now written to.
-- guest_accounts was written by replays before, but missing from this lock.
create or replace function lock_rating_maintenance_history() returns void
language plpgsql security definer set search_path = pg_catalog
as $$
begin
  if not exists (select 1 from public.rating_maintenance_operators where database_role = session_user)
     or not pg_has_role(session_user, 'pickleball_rating_maintenance', 'MEMBER') then
    raise exception 'Maintenance login is not authorized' using errcode = '42501';
  end if;
  lock table public.player_accounts, public.guest_accounts, public.competitors, public.players,
    public.matches, public.match_players, public.rounds, public.sessions,
    public.rating_maintenance_target, public.rating_maintenance_operators
    in access exclusive mode nowait;
end $$;
