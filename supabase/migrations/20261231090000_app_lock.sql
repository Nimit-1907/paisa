-- Paisa: app lock.
--
-- An optional PIN, asked when the app opens and after it has sat idle.
--
--   app_locks     one row per user who has turned the lock on: the PIN's
--                 bcrypt hash, its length (so the pad can finish on the last
--                 digit), and the wrong tries so far.
--   app_unlocks   one row per unlocked browser: the sha256 of the random
--                 token in its httpOnly cookie, and when it was last used.
--
-- Neither table has a policy. RLS is on, so nobody reads them through the
-- API; only the functions below, which run as their owner, touch them. The
-- PIN's hash in particular never leaves the database.
--
-- Five wrong tries in a row and the PIN stops working until the person signs
-- in again with their password. The database knows when that happened from
-- the token itself: `amr` carries the time of the sign-in, and refreshing the
-- token keeps it. So the rule holds even for someone calling these functions
-- straight from the API with a stolen session: their sign-in is older than
-- the lock-out, and no number of tries changes that.
--
-- A fresh sign-in (the last ten minutes) counts as unlocked, once: it is a
-- stronger proof than the PIN, and it is how someone who forgot their PIN
-- gets back in and sets a new one.

create table public.app_locks (
  user_id uuid primary key references auth.users (id) on delete cascade,
  pin_hash text not null,
  pin_length smallint not null check (pin_length between 4 and 6),
  failed_attempts smallint not null default 0 check (failed_attempts >= 0),
  -- Set at the fifth wrong try: only a later sign-in clears it.
  locked_out_at timestamptz,
  -- The sign-in whose "fresh" pass has been used, so it is used once.
  fresh_grant_for timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.app_locks enable row level security;

create table public.app_unlocks (
  token_hash text primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  last_seen timestamptz not null default now()
);

create index app_unlocks_user_idx on public.app_unlocks (user_id);

alter table public.app_unlocks enable row level security;

revoke all on public.app_locks, public.app_unlocks from public, anon, authenticated;

-- -------------------------------------------------------------- helpers ---

-- When the session's sign-in happened: the latest `amr` time in the token.
create function public.app_signed_in_at()
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select to_timestamp(max((claim ->> 'timestamp')::bigint))
  from jsonb_array_elements(coalesce(auth.jwt() -> 'amr', '[]'::jsonb)) as claim
  where claim ? 'timestamp';
$$;

-- How long a browser stays unlocked without being used. The app locks
-- itself after five minutes; the extra minute here is for its heartbeat,
-- which only goes out once a minute.
create function public.app_lock_idle()
returns interval
language sql
immutable
set search_path = ''
as $$ select interval '6 minutes' $$;

create function public.app_token_hash(p_token text)
returns text
language sql
immutable
set search_path = ''
as $$ select encode(extensions.digest(p_token, 'sha256'), 'hex') $$;

-- A new unlock token for the user, stored as its hash; the token itself goes
-- back to the caller for the cookie and is never kept.
create function public.app_issue_unlock(p_user uuid)
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_token text := encode(extensions.gen_random_bytes(32), 'hex');
begin
  -- Tidy as we go: an idle token can never open anything again.
  delete from public.app_unlocks
  where user_id = p_user and last_seen <= now() - public.app_lock_idle();

  insert into public.app_unlocks (token_hash, user_id)
  values (public.app_token_hash(v_token), p_user);

  -- Any unlock spends this sign-in's fresh pass: once the app has been
  -- opened (by the pass, the PIN, or setting the PIN), going idle locks it
  -- like any other, ten minutes after signing in or not.
  update public.app_locks
  set fresh_grant_for = greatest(
    coalesce(fresh_grant_for, '-infinity'::timestamptz),
    coalesce(public.app_signed_in_at(), '-infinity'::timestamptz)
  )
  where user_id = p_user;

  return v_token;
end;
$$;

-- Whether this session is a sign-in since the lock-out, if there was one.
create function public.app_lock_cleared(p_lock public.app_locks)
returns boolean
language sql
stable
set search_path = ''
as $$
  select p_lock.locked_out_at is null
      or coalesce(public.app_signed_in_at() > p_lock.locked_out_at, false);
$$;

-- Whether the session signed in within the last ten minutes.
create function public.app_recent_sign_in()
returns boolean
language sql
stable
set search_path = ''
as $$
  select coalesce(public.app_signed_in_at() > now() - interval '10 minutes', false);
$$;

-- Checks a PIN against the user's lock (which the caller holds `for update`)
-- and counts a wrong one. 'ok', 'wrong' or 'signed_out'. It returns rather
-- than raises, so the count it writes is kept.
create function public.app_check_pin(p_lock public.app_locks, p_pin text)
returns text
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_failed smallint;
begin
  if not public.app_lock_cleared(p_lock) then
    return 'signed_out';
  end if;

  if p_pin is not null and extensions.crypt(p_pin, p_lock.pin_hash) = p_lock.pin_hash then
    update public.app_locks
    set failed_attempts = 0, locked_out_at = null, updated_at = now()
    where user_id = p_lock.user_id;
    return 'ok';
  end if;

  v_failed := p_lock.failed_attempts + 1;

  if v_failed >= 5 then
    update public.app_locks
    set failed_attempts = 0, locked_out_at = now(), updated_at = now()
    where user_id = p_lock.user_id;
    delete from public.app_unlocks where user_id = p_lock.user_id;
    return 'signed_out';
  end if;

  update public.app_locks
  set failed_attempts = v_failed,
      -- A sign-in after an old lock-out has done its job: forget it.
      locked_out_at = null,
      updated_at = now()
  where user_id = p_lock.user_id;
  return 'wrong';
end;
$$;

revoke all on function public.app_signed_in_at() from public, anon, authenticated;
revoke all on function public.app_lock_idle() from public, anon, authenticated;
revoke all on function public.app_token_hash(text) from public, anon, authenticated;
revoke all on function public.app_issue_unlock(uuid) from public, anon, authenticated;
revoke all on function public.app_lock_cleared(public.app_locks) from public, anon, authenticated;
revoke all on function public.app_recent_sign_in() from public, anon, authenticated;
revoke all on function public.app_check_pin(public.app_locks, text) from public, anon, authenticated;

-- ------------------------------------------------------------ the state ---

-- What the app should show this browser:
--   off         no lock
--   open        the token is good; using it counts as activity
--   fresh       a sign-in in the last ten minutes whose pass is unused:
--               show the app and claim the pass (claim_fresh_unlock)
--   locked      ask for the PIN
--   signed_out  five wrong tries: only signing in again opens it
-- with `length` (the PIN's) and `recent` (a sign-in in the last ten
-- minutes, which may change the PIN without the old one).
create function public.app_lock_state(p_token text default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_lock public.app_locks;
  v_state text;
  v_signed_in timestamptz := public.app_signed_in_at();
begin
  if v_user is null then
    raise exception 'app_lock_state() needs an authenticated user'
      using errcode = '42501';
  end if;

  select * into v_lock from public.app_locks where user_id = v_user;

  if not found then
    return jsonb_build_object('state', 'off');
  end if;

  if not public.app_lock_cleared(v_lock) then
    v_state := 'signed_out';
  elsif p_token is not null and exists (
    select 1 from public.app_unlocks
    where token_hash = public.app_token_hash(p_token)
      and user_id = v_user
      and last_seen > now() - public.app_lock_idle()
  ) then
    update public.app_unlocks set last_seen = now()
    where token_hash = public.app_token_hash(p_token);
    v_state := 'open';
  elsif public.app_recent_sign_in()
    and v_signed_in > coalesce(v_lock.fresh_grant_for, '-infinity'::timestamptz) then
    v_state := 'fresh';
  else
    v_state := 'locked';
  end if;

  return jsonb_build_object(
    'state', v_state,
    'length', v_lock.pin_length,
    'recent', public.app_recent_sign_in()
  );
end;
$$;

-- Spends a fresh sign-in's pass on an unlock token.
create function public.claim_fresh_unlock()
returns text
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_lock public.app_locks;
  v_signed_in timestamptz := public.app_signed_in_at();
begin
  if v_user is null then
    raise exception 'claim_fresh_unlock() needs an authenticated user'
      using errcode = '42501';
  end if;

  select * into v_lock from public.app_locks where user_id = v_user for update;

  if not found
    or not public.app_recent_sign_in()
    or v_signed_in <= coalesce(v_lock.fresh_grant_for, '-infinity'::timestamptz) then
    return null;
  end if;

  update public.app_locks
  set fresh_grant_for = v_signed_in,
      failed_attempts = 0,
      locked_out_at = null,
      updated_at = now()
  where user_id = v_user;

  return public.app_issue_unlock(v_user);
end;
$$;

-- The PIN pad: {ok: true, token} or {ok: false, left} or
-- {ok: false, signed_out: true}.
create function public.unlock_app(p_pin text)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_lock public.app_locks;
  v_result text;
begin
  if v_user is null then
    raise exception 'unlock_app() needs an authenticated user'
      using errcode = '42501';
  end if;

  select * into v_lock from public.app_locks where user_id = v_user for update;

  if not found then
    return jsonb_build_object('ok', true, 'token', null);
  end if;

  v_result := public.app_check_pin(v_lock, p_pin);

  if v_result = 'ok' then
    return jsonb_build_object('ok', true, 'token', public.app_issue_unlock(v_user));
  elsif v_result = 'signed_out' then
    return jsonb_build_object('ok', false, 'signed_out', true);
  end if;

  return jsonb_build_object('ok', false, 'left', 5 - v_lock.failed_attempts - 1);
end;
$$;

-- Locks this browser now: its token stops working.
create function public.lock_app(p_token text)
returns void
language sql
volatile
security definer
set search_path = ''
as $$
  delete from public.app_unlocks
  where token_hash = public.app_token_hash(p_token)
    and user_id = (select auth.uid());
$$;

-- Turns the lock on, or changes the PIN. Changing it needs the current one,
-- unless the session signed in within the last ten minutes (the way back for
-- a forgotten PIN). Answers like unlock_app; on success the browser gets a
-- token, so setting a PIN does not lock you out of the screen you are on.
create function public.set_app_pin(p_pin text, p_current text default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_lock public.app_locks;
  v_result text;
begin
  if v_user is null then
    raise exception 'set_app_pin() needs an authenticated user'
      using errcode = '42501';
  end if;

  if p_pin is null or p_pin !~ '^[0-9]{4,6}$' then
    raise exception 'A PIN is 4 to 6 digits' using errcode = '22023';
  end if;

  select * into v_lock from public.app_locks where user_id = v_user for update;

  if found and not public.app_recent_sign_in() then
    v_result := public.app_check_pin(v_lock, p_current);
    if v_result = 'signed_out' then
      return jsonb_build_object('ok', false, 'signed_out', true);
    elsif v_result = 'wrong' then
      return jsonb_build_object('ok', false, 'left', 5 - v_lock.failed_attempts - 1);
    end if;
  end if;

  insert into public.app_locks (user_id, pin_hash, pin_length)
  values (v_user, extensions.crypt(p_pin, extensions.gen_salt('bf', 8)), length(p_pin))
  on conflict (user_id) do update
  set pin_hash = excluded.pin_hash,
      pin_length = excluded.pin_length,
      failed_attempts = 0,
      locked_out_at = null,
      updated_at = now();

  -- Every other browser asks for the new PIN.
  delete from public.app_unlocks where user_id = v_user;

  return jsonb_build_object('ok', true, 'token', public.app_issue_unlock(v_user));
end;
$$;

-- Turns the lock off. The same proof as changing the PIN.
create function public.remove_app_pin(p_current text default null)
returns jsonb
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_lock public.app_locks;
  v_result text;
begin
  if v_user is null then
    raise exception 'remove_app_pin() needs an authenticated user'
      using errcode = '42501';
  end if;

  select * into v_lock from public.app_locks where user_id = v_user for update;

  if not found then
    return jsonb_build_object('ok', true);
  end if;

  if not public.app_recent_sign_in() then
    v_result := public.app_check_pin(v_lock, p_current);
    if v_result = 'signed_out' then
      return jsonb_build_object('ok', false, 'signed_out', true);
    elsif v_result = 'wrong' then
      return jsonb_build_object('ok', false, 'left', 5 - v_lock.failed_attempts - 1);
    end if;
  end if;

  delete from public.app_unlocks where user_id = v_user;
  delete from public.app_locks where user_id = v_user;

  return jsonb_build_object('ok', true);
end;
$$;

revoke all on function public.app_lock_state(text) from public, anon;
revoke all on function public.claim_fresh_unlock() from public, anon;
revoke all on function public.unlock_app(text) from public, anon;
revoke all on function public.lock_app(text) from public, anon;
revoke all on function public.set_app_pin(text, text) from public, anon;
revoke all on function public.remove_app_pin(text) from public, anon;

grant execute on function public.app_lock_state(text) to authenticated;
grant execute on function public.claim_fresh_unlock() to authenticated;
grant execute on function public.unlock_app(text) to authenticated;
grant execute on function public.lock_app(text) to authenticated;
grant execute on function public.set_app_pin(text, text) to authenticated;
grant execute on function public.remove_app_pin(text) to authenticated;
