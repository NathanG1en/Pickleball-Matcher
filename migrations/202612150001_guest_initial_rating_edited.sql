-- Track whether a guest player's starting rating has already been edited once by an organizer
alter table players
  add column if not exists initial_rating_edited boolean not null default false;
