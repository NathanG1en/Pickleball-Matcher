-- #229 step 3 (contract): the competitor is the only place a rating is written.
-- Plan: docs/competitor-identity-migration.md. Runs while the step 2 build still serves; that
-- build sets competitor_id on every insert itself and reads ratings only from competitors.

-- The step 1 sync triggers kept competitors right for code that didn't know about them.
-- Code now creates competitors, points roster rows at them and deletes unused ones.
-- The single-owner check stays: it guards the data, not the copies.
drop trigger if exists player_accounts_create_competitor on player_accounts;
drop trigger if exists guest_accounts_create_competitor on guest_accounts;
drop trigger if exists players_assign_competitor on players;
drop trigger if exists player_accounts_copy_rating on player_accounts;
drop trigger if exists guest_accounts_copy_rating on guest_accounts;
drop trigger if exists players_copy_rating on players;
drop trigger if exists player_accounts_delete_competitor on player_accounts;
drop trigger if exists guest_accounts_delete_competitor on guest_accounts;
drop trigger if exists players_delete_competitor on players;
drop function if exists create_owner_competitor();
drop function if exists assign_roster_competitor();
drop function if exists copy_rating_to_competitor();
drop function if exists delete_unused_competitor();

-- Every account, guest profile and roster row has a competitor (checked on production on
-- 2026-12-23: none missing).
alter table player_accounts alter column competitor_id set not null;
alter table guest_accounts alter column competitor_id set not null;
alter table players alter column competitor_id set not null;

-- The copies are no longer written, so new rows leave them empty. Step 4 drops them.
alter table player_accounts alter column initial_rating drop not null;
alter table player_accounts alter column rating drop not null;
alter table player_accounts alter column rated_games_played drop not null;
alter table guest_accounts alter column initial_rating drop not null;
alter table guest_accounts alter column rating drop not null;
alter table guest_accounts alter column rated_games_played drop not null;
alter table players alter column initial_rating drop not null;
alter table players alter column rating drop not null;
alter table players alter column rated_games_played drop not null;
alter table player_accounts alter column rating drop default;
alter table player_accounts alter column rated_games_played drop default;
alter table guest_accounts alter column rating drop default;
alter table guest_accounts alter column rated_games_played drop default;
alter table players alter column initial_rating drop default;
alter table players alter column rating drop default;
alter table players alter column rated_games_played drop default;
