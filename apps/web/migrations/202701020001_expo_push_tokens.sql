-- #354: the mobile app's Expo push tokens, kept beside browser subscriptions so every alert
-- reaches both. An Expo row keeps its token in `endpoint` and has no browser keys.
-- The release before this one skips these rows: their endpoint isn't a known push service.
alter table push_subscriptions
  add column if not exists transport text not null default 'web' check (transport in ('web', 'expo')),
  -- One app install, so a token Expo replaces takes the old one's place.
  add column if not exists device_id text;

alter table push_subscriptions
  alter column p256dh drop not null,
  alter column auth drop not null;

alter table push_subscriptions drop constraint if exists push_subscriptions_web_keys;
alter table push_subscriptions add constraint push_subscriptions_web_keys
  check (transport <> 'web' or (p256dh is not null and auth is not null));

create unique index if not exists push_subscriptions_device_idx
  on push_subscriptions (device_id) where device_id is not null;
