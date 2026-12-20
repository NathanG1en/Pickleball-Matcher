-- #220: throttle repeated failed player sign-ins, and let a password change sign out other devices.

-- 1. Failed sign-in throttling, keyed by a scope ('player-login') and an HMAC of the
--    identifier and client address, so no raw usernames, emails or addresses are stored.
create table if not exists auth_rate_limits (
  scope text not null check (length(scope) between 1 and 64),
  subject_hash text not null check (subject_hash ~ '^[a-f0-9]{64}$'),
  failed_attempts integer not null default 0 check (failed_attempts >= 0),
  window_started_at timestamptz not null,
  locked_until timestamptz,
  updated_at timestamptz not null,
  primary key (scope, subject_hash)
);

alter table auth_rate_limits enable row level security;
grant select, insert, update, delete on auth_rate_limits to anon;

create or replace function check_auth_rate_limit(
  p_scope text,
  p_subject_hash text,
  p_outcome text,
  p_now timestamptz default now(),
  p_max_attempts integer default 10,
  p_window_seconds integer default 900,
  p_lock_seconds integer default 900
)
returns table (
  allowed boolean,
  remaining_attempts integer,
  retry_after_seconds integer
)
language plpgsql
as $$
declare
  v_failed_attempts integer;
  v_window_started_at timestamptz;
  v_locked_until timestamptz;
begin
  if p_scope is null or length(p_scope) not between 1 and 64 then
    raise exception 'invalid rate-limit scope';
  end if;
  if p_subject_hash !~ '^[a-f0-9]{64}$' then
    raise exception 'invalid rate-limit subject';
  end if;
  if p_outcome not in ('check', 'failure', 'success') then
    raise exception 'invalid rate-limit outcome';
  end if;
  if p_max_attempts not between 1 and 100
    or p_window_seconds not between 1 and 86400
    or p_lock_seconds not between 1 and 86400 then
    raise exception 'invalid rate-limit configuration';
  end if;

  if p_outcome = 'success' then
    delete from auth_rate_limits
    where scope = p_scope and subject_hash = p_subject_hash;
    return query select true, p_max_attempts, 0;
    return;
  end if;

  if p_outcome = 'check' then
    select attempts.failed_attempts, attempts.window_started_at, attempts.locked_until
    into v_failed_attempts, v_window_started_at, v_locked_until
    from auth_rate_limits as attempts
    where attempts.scope = p_scope and attempts.subject_hash = p_subject_hash;

    if v_locked_until is not null and v_locked_until > p_now then
      return query select false, 0,
        greatest(1, ceil(extract(epoch from (v_locked_until - p_now)))::integer);
      return;
    end if;
    if v_failed_attempts is null
       or p_now >= v_window_started_at + make_interval(secs => p_window_seconds) then
      return query select true, p_max_attempts, 0;
      return;
    end if;
    return query select true, greatest(0, p_max_attempts - v_failed_attempts), 0;
    return;
  end if;

  -- p_outcome = 'failure'
  insert into auth_rate_limits (scope, subject_hash, failed_attempts, window_started_at, locked_until, updated_at)
  values (p_scope, p_subject_hash, 0, p_now, null, p_now)
  on conflict (scope, subject_hash) do nothing;

  select attempts.failed_attempts, attempts.window_started_at, attempts.locked_until
  into v_failed_attempts, v_window_started_at, v_locked_until
  from auth_rate_limits as attempts
  where attempts.scope = p_scope and attempts.subject_hash = p_subject_hash
  for update;

  if v_locked_until is not null and v_locked_until > p_now then
    return query select false, 0,
      greatest(1, ceil(extract(epoch from (v_locked_until - p_now)))::integer);
    return;
  end if;

  if p_now >= v_window_started_at + make_interval(secs => p_window_seconds) then
    v_failed_attempts := 0;
    v_window_started_at := p_now;
    v_locked_until := null;
  end if;

  v_failed_attempts := v_failed_attempts + 1;
  if v_failed_attempts >= p_max_attempts then
    v_locked_until := p_now + make_interval(secs => p_lock_seconds);
  end if;

  update auth_rate_limits
  set failed_attempts = v_failed_attempts,
      window_started_at = v_window_started_at,
      locked_until = v_locked_until,
      updated_at = p_now
  where scope = p_scope and subject_hash = p_subject_hash;

  return query select
    v_locked_until is null,
    greatest(0, p_max_attempts - v_failed_attempts),
    case
      when v_locked_until is null then 0
      else greatest(1, ceil(extract(epoch from (v_locked_until - p_now)))::integer)
    end;
end;
$$;

revoke all on function check_auth_rate_limit(
  text, text, text, timestamptz, integer, integer, integer
) from public;

-- 2. Session version: player session cookies carry the version they were issued at, and
--    are refused once it moves on. Existing cookies have no version, which counts as 0,
--    so nobody is signed out by this migration.
alter table player_accounts
  add column if not exists session_version integer not null default 0 check (session_version >= 0);
