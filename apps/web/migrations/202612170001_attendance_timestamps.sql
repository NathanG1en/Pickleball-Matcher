-- Track when players check in and leave sessions (used for Open Play personal duration in summaries)
alter table session_attendance
  add column if not exists joined_at timestamptz,
  add column if not exists left_at timestamptz;
