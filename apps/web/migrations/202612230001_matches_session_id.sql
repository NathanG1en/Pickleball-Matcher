-- #230 step 2a: every game names its session directly, not only through its round.
-- Expand only: rounds are still created and round_id stays required, so the build that is
-- live while this runs keeps working. A later migration lets open play games have no round.

alter table matches add column if not exists session_id text references sessions(id) on delete cascade;

update matches m
set session_id = r.session_id
from rounds r
where r.id = m.round_id
  and m.session_id is null;

-- A write that names only the round (the build live during the deploy) still gets its
-- session, and a game's session always matches its round's. session_id stays nullable
-- here: that build inserts a round and its games in one statement, and a before-row
-- trigger can't see the round yet, so the after-statement fill below sets it instead.
create or replace function fill_match_session_id()
returns trigger
language plpgsql
as $$
declare
  v_round_session text;
begin
  if new.round_id is null then
    return new;
  end if;
  select r.session_id into v_round_session from rounds r where r.id = new.round_id;
  if new.session_id is null then
    new.session_id := v_round_session;
  elsif v_round_session is not null and new.session_id <> v_round_session then
    raise exception 'Match % names session % but its round belongs to session %.', new.id, new.session_id, v_round_session
      using errcode = '23514';
  end if;
  return new;
end;
$$;

drop trigger if exists matches_fill_session_id on matches;
create trigger matches_fill_session_id
  before insert or update of round_id, session_id on matches
  for each row execute function fill_match_session_id();

create or replace function fill_match_session_id_after_insert()
returns trigger
language plpgsql
as $$
begin
  update matches m
  set session_id = r.session_id
  from rounds r
  where m.id = new.id
    and m.session_id is null
    and r.id = m.round_id;
  return null;
end;
$$;

drop trigger if exists matches_fill_session_id_after_insert on matches;
create trigger matches_fill_session_id_after_insert
  after insert on matches
  for each row
  when (new.session_id is null)
  execute function fill_match_session_id_after_insert();

create index if not exists matches_session_id_idx on matches(session_id);

-- The #218 backstop finds a game's group through its session now.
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
    join sessions s on s.id = m.session_id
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
