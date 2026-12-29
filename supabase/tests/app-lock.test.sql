-- Paisa: app lock.
--
--     supabase test db

begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(21);

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token
)
values ('00000000-0000-0000-0000-000000000000', 'ac000000-0000-4000-8000-000000000001',
        'authenticated', 'authenticated', 'lock@example.com',
        extensions.crypt('password123', extensions.gen_salt('bf')), now(),
        '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
        now(), now(), '', '', '', '');

-- A session that signed in an hour ago: not fresh.
create function pg_temp.claims(p_signed_in timestamptz)
returns text language sql as $$
  select json_build_object(
    'sub', 'ac000000-0000-4000-8000-000000000001',
    'role', 'authenticated',
    'amr', json_build_array(json_build_object(
      'method', 'password', 'timestamp', extract(epoch from p_signed_in)::bigint))
  )::text
$$;

select set_config('request.jwt.claims', pg_temp.claims(now() - interval '1 hour'), true);
set local role authenticated;

select is(public.app_lock_state() ->> 'state', 'off', 'no PIN: off');

select throws_ok(
  $$ select public.set_app_pin('12a4') $$, '22023', null, 'a PIN is digits only'
);
select throws_ok(
  $$ select public.set_app_pin('123') $$, '22023', null, 'a PIN is at least 4 digits'
);

create temp table t (name text primary key, token text);

insert into t select 'first', public.set_app_pin('2468') ->> 'token';
select isnt((select token from t where name = 'first'), null, 'setting a PIN unlocks this browser');

select is(public.app_lock_state((select token from t where name = 'first')) ->> 'state', 'open',
  'its token opens');
select is((public.app_lock_state() ->> 'length')::int, 4, 'the length is told');
select is(public.app_lock_state() ->> 'state', 'locked', 'no token: locked');
select is(public.app_lock_state('nonsense') ->> 'state', 'locked', 'a made-up token: locked');

select throws_ok(
  $$ select count(*) from public.app_locks $$, '42501', null,
  'the hash cannot be read through the API'
);

-- Changing the PIN needs the old one.
select is(public.set_app_pin('1357', '0000') ->> 'left', '4', 'a wrong current PIN is a wrong try');
select is((public.set_app_pin('1357', '2468') ->> 'ok')::boolean, true, 'the right one changes it');
select is(public.app_lock_state((select token from t where name = 'first')) ->> 'state', 'locked',
  'a new PIN locks the other browsers');

select is(public.unlock_app('1111') ->> 'left', '4', 'a wrong PIN says how many tries are left');
select is((public.unlock_app('1357') ->> 'ok')::boolean, true, 'the right PIN unlocks');

-- An idle token stops working.
insert into t select 'idle', public.unlock_app('1357') ->> 'token';
reset role;
update public.app_unlocks set last_seen = now() - interval '7 minutes'
where token_hash = public.app_token_hash((select token from t where name = 'idle'));
set local role authenticated;
select is(public.app_lock_state((select token from t where name = 'idle')) ->> 'state', 'locked',
  'six idle minutes lock it');

-- Five wrong tries and only a sign-in opens it.
select public.unlock_app('0001'), public.unlock_app('0002'), public.unlock_app('0003'),
       public.unlock_app('0004');
select is((public.unlock_app('0005') ->> 'signed_out')::boolean, true, 'the fifth wrong try signs out');
select is((public.unlock_app('1357') ->> 'signed_out')::boolean, true,
  'after that even the right PIN does not open it');
select is(public.app_lock_state() ->> 'state', 'signed_out', 'the state says so');

-- Signing in again: fresh, once.
select set_config('request.jwt.claims', pg_temp.claims(now() + interval '2 seconds'), true);
select is(public.app_lock_state() ->> 'state', 'fresh', 'a new sign-in is a fresh pass');
insert into t select 'fresh', public.claim_fresh_unlock();
select is(
  (select token from t where name = 'fresh') is not null and public.claim_fresh_unlock() is null,
  true, 'the pass is spent once'
);

-- Once open, the pass is gone: idle locks it even right after a sign-in.
reset role;
delete from public.app_unlocks;
set local role authenticated;
select is(public.app_lock_state() ->> 'state', 'locked',
  'an unlock spends the fresh pass, so idle still locks');

select * from finish();
rollback;
