-- Paisa: the profile's time zone is a real one, and Settings can change it.
--
--     supabase test db
--
-- Every day, month and total is cut in profiles.timezone. A name Postgres
-- does not know would make every one of those queries fail, so the profile
-- refuses it, whichever way it is written.

begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(6);

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token
)
values (
  '00000000-0000-0000-0000-000000000000',
  'f1e10000-0000-4000-8000-000000000001',
  'authenticated', 'authenticated', 'timezone@example.com',
  extensions.crypt('password123', extensions.gen_salt('bf')), now(),
  '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
  now(), now(), '', '', '', ''
);

set local role authenticated;
set local request.jwt.claims =
  '{"sub":"f1e10000-0000-4000-8000-000000000001","role":"authenticated"}';

select is(
  (select timezone from public.profiles
    where id = 'f1e10000-0000-4000-8000-000000000001'),
  'Asia/Kolkata',
  'a new profile starts on India time'
);

update public.profiles set timezone = 'Asia/Dubai'
 where id = 'f1e10000-0000-4000-8000-000000000001';

select is(public.user_timezone(), 'Asia/Dubai', 'a real zone is saved and used');

select throws_ok(
  $$update public.profiles set timezone = 'Mars/Olympus'
     where id = 'f1e10000-0000-4000-8000-000000000001'$$,
  '22023',
  null,
  'a zone Postgres does not know is refused'
);

select lives_ok(
  $$select public.update_settings(
      'Tester', 1::smallint, 'system', 'INR', '₹', 2::smallint, 'Europe/London', 1::smallint)$$,
  'Settings saves a time zone with the rest of the form'
);

select is(public.user_timezone(), 'Europe/London', '…and it is the one in use');

select throws_ok(
  $$select public.update_settings(
      'Tester', 1::smallint, 'system', 'INR', '₹', 2::smallint, 'Nowhere', 1::smallint)$$,
  '22023',
  null,
  'Settings refuses an unknown zone and saves nothing'
);

select * from finish();
rollback;
