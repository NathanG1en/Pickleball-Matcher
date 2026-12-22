-- #226: step two of retiring the organizer PIN. Since 202612210001 (#249) the app
-- neither reads nor writes groups.organizer_pin_hash, and that release is live in
-- production, so no running build names the column any more.

alter table groups drop column organizer_pin_hash;
