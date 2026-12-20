-- #231: when a group player is deactivated (removed, leaves the group, or is edited to
-- inactive), their open attendance in the group's active sessions ends at the next round.
-- The session page used to patch this in the view on every load; the database now keeps it.

create or replace function close_attendance_on_player_deactivation()
returns trigger
language plpgsql
as $$
begin
  update session_attendance sa
  set left_round = coalesce(s.current_round_number + 1, 1)
  from sessions s
  where sa.session_id = s.id
    and s.group_id = new.group_id
    and s.status = 'active'
    and sa.player_id = new.id
    and sa.left_round is null;
  return null;
end;
$$;

drop trigger if exists players_close_attendance_on_deactivation on players;
create trigger players_close_attendance_on_deactivation
after update of active on players
for each row
when (old.active and not new.active)
execute function close_attendance_on_player_deactivation();

-- Backfill: rows the view was patching until now get the same value it showed.
update session_attendance sa
set left_round = coalesce(s.current_round_number + 1, 1)
from sessions s, players p
where sa.session_id = s.id
  and s.status = 'active'
  and p.id = sa.player_id
  and p.group_id = s.group_id
  and not p.active
  and sa.left_round is null;
