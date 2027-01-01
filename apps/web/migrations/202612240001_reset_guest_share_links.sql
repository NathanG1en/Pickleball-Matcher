-- #313: Reset every guest's share link. Before #305 the links were sent to people who shouldn't
-- have had them, and a link is enough to claim the guest. Old links stop working; organizers
-- share the new ones. gen_random_uuid() is random and built in, so no extension is needed.
update guest_accounts
set share_token = replace(gen_random_uuid()::text, '-', '');
