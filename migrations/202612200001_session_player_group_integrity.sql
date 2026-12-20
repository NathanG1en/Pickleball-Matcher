-- #218: a session's attendance, match players and round sits must all be players from the
-- session's own group. The application checks this; these triggers are the backstop so no
-- code path can write cross-group rows. Existing rows are not rewritten.

create or replace function enforce_session_player_group()
returns trigger
language plpgsql
as $$
declare
  v_session_group text;
  v_player_group text;
begin
  if tg_table_name = 'session_attendance' then
    select s.group_id into v_session_group
    from sessions s
    where s.id = new.session_id;
  elsif tg_table_name = 'round_sits' then
    select s.group_id into v_session_group
    from rounds r
    join sessions s on s.id = r.session_id
    where r.id = new.round_id;
  else
    select s.group_id into v_session_group
    from matches m
    join rounds r on r.id = m.round_id
    join sessions s on s.id = r.session_id
    where m.id = new.match_id;
  end if;

  select p.group_id into v_player_group
  from players p
  where p.id = new.player_id;

  -- Missing rows are left to the foreign keys.
  if v_session_group is not null
     and v_player_group is not null
     and v_session_group <> v_player_group then
    raise exception 'Player % does not belong to the session''s group.', new.player_id
      using errcode = '23514';
  end if;

  return new;
end;
$$;

drop trigger if exists session_attendance_player_group on session_attendance;
create trigger session_attendance_player_group
  before insert or update of player_id, session_id on session_attendance
  for each row execute function enforce_session_player_group();

drop trigger if exists match_players_player_group on match_players;
create trigger match_players_player_group
  before insert or update of player_id, match_id on match_players
  for each row execute function enforce_session_player_group();

drop trigger if exists round_sits_player_group on round_sits;
create trigger round_sits_player_group
  before insert or update of player_id, round_id on round_sits
  for each row execute function enforce_session_player_group();
