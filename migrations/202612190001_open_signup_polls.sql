-- Support Open Signup polls where any member can post court + time slots and join multiple slots.

alter table court_polls
  add column if not exists poll_type text not null default 'vote'
    check (poll_type in ('vote', 'open_signup'));

alter table court_polls
  drop constraint if exists court_polls_deadline_before_play;

alter table court_polls
  add constraint court_polls_deadline_before_play
    check (poll_type = 'open_signup' or voting_deadline < play_at);

alter table court_poll_options
  add column if not exists play_at timestamptz;
