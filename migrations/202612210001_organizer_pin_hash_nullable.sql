-- #226: the organizer PIN is retired and the app no longer reads or writes
-- groups.organizer_pin_hash. Step one of two: allow it to be empty, so new groups
-- can be created without it while code that still names the column keeps working
-- (Netlify runs migrations before the new build goes live).
--
-- Step two, once this release is live in production: drop the column.

alter table groups alter column organizer_pin_hash drop not null;
