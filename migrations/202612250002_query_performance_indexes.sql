-- Additive indexes for high-frequency lookups across sessions, attendance,
-- group organizers, rating replays, tournaments, and training history (#331).
-- All statements use IF NOT EXISTS so migrations are safe while the previous
-- release serves production traffic.

create index if not exists idx_session_attendance_player_id
  on session_attendance (player_id);

create index if not exists idx_round_sits_player_id
  on round_sits (player_id);

create index if not exists idx_group_organizers_account_id
  on group_organizers (account_id);

create index if not exists idx_sessions_group_started_at
  on sessions (group_id, started_at desc);

create index if not exists idx_sessions_group_active
  on sessions (group_id)
  where status = 'active';

create index if not exists idx_matches_rated_completed
  on matches (completed_at, id)
  where status in ('completed', 'cancelled') and rated = true;

create index if not exists idx_training_results_account_recorded
  on training_results (account_id, recorded_at desc);

create index if not exists idx_training_result_participants_player_id
  on training_result_participants (player_id);

create index if not exists idx_tournaments_group_created_at
  on tournaments (group_id, created_at desc);
