-- Add avatar_color and avatar_icon columns to player_accounts
alter table player_accounts
  add column if not exists avatar_color text,
  add column if not exists avatar_icon text;

-- Grant SELECT on player_accounts avatar columns to pickleball_rating_maintenance if the role exists
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'pickleball_rating_maintenance') then
    grant select (avatar_color, avatar_icon) on player_accounts to pickleball_rating_maintenance;
  end if;
end $$;

