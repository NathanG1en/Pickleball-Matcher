-- #230 step 2b: open play games belong to their session, with no round.
-- Expand only. Existing open play sessions keep their old round until a later migration
-- removes it, once the live build no longer reads it.

-- A game with no round still names its session.
alter table matches alter column round_id drop not null;
alter table matches drop constraint if exists matches_round_or_session;
alter table matches add constraint matches_round_or_session check (round_id is not null or session_id is not null);

-- Court numbers stay unique among a session's games that have no round, as they were within a round.
create unique index if not exists matches_session_court_without_round
  on matches(session_id, court_number) where round_id is null;

-- When an open play session was last set up on the clock (created, or moved while active).
-- It counts as activity for the inactivity close, and was the old round's created_at.
alter table sessions add column if not exists recorded_at timestamptz;

update sessions s
set recorded_at = r.created_at
from (
  select session_id, max(created_at) as created_at
  from rounds
  group by session_id
) r
where r.session_id = s.id
  and s.type = 'open_play'
  and s.recorded_at is null;
