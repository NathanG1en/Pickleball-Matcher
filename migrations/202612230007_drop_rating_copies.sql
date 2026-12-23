-- #229 step 4 (contract): the competitor is the only place a rating lives.
-- Plan: docs/competitor-identity-migration.md. Runs while the step 3 build still serves; that
-- build reads and writes ratings only on competitors. Dropping a column also drops the rating
-- maintenance role's column grants on it.
alter table players
  drop column if exists initial_rating,
  drop column if exists rating,
  drop column if exists rated_games_played;
alter table player_accounts
  drop column if exists initial_rating,
  drop column if exists rating,
  drop column if exists rated_games_played;
alter table guest_accounts
  drop column if exists initial_rating,
  drop column if exists rating,
  drop column if exists rated_games_played;

