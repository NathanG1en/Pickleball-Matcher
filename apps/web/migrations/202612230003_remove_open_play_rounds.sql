-- #230 step 3: contract. Open play sessions lose the round they were created with.
-- Merge only once Netlify production serves the step 2b build (#271), which reads open play
-- games by session and no longer creates these rounds.

-- Sessions the earlier build created while 2b deployed have no recorded time yet: take it
-- from their round before the round goes.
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

-- Unlink the games first: matches.round_id cascades on delete, so deleting the rounds
-- while games still point at them would delete the games.
update matches m
set round_id = null
from rounds r
join sessions s on s.id = r.session_id
where m.round_id = r.id
  and s.type = 'open_play';

delete from rounds r
using sessions s
where s.id = r.session_id
  and s.type = 'open_play';

-- matches.session_id stays nullable, with its fill triggers, for now: writes that name only
-- a round still rely on them.
