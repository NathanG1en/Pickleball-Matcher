-- Add ui_preferences JSONB column to player_accounts for cross-device UI preferences and dismissed prompt classes
alter table player_accounts
  add column if not exists ui_preferences jsonb not null default '{}'::jsonb;

-- Grant SELECT on player_accounts ui_preferences to pickleball_rating_maintenance if the role exists
do $$
begin
  if exists (select 1 from pg_roles where rolname = 'pickleball_rating_maintenance') then
    grant select (ui_preferences) on player_accounts to pickleball_rating_maintenance;
  end if;
end $$;
