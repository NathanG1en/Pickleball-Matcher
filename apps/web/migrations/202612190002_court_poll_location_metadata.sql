-- Add structured location metadata (address, latitude, longitude) to court_poll_options
-- for location autocomplete, Haversine distance, external map links, and weather forecasts.

alter table court_poll_options
  add column if not exists address text,
  add column if not exists latitude double precision,
  add column if not exists longitude double precision;
