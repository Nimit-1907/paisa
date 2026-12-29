-- Paisa: which account a card's last digits belong to, learnt from a receipt.
--
--     supabase test db

begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(7);

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token
)
select '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated', u.email,
       extensions.crypt('password123', extensions.gen_salt('bf')), now(),
       '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
       now(), now(), '', '', '', ''
from (values
  ('b1000000-0000-4000-8000-00000000000a'::uuid, 'hint-a@example.com'),
  ('b1000000-0000-4000-8000-00000000000b'::uuid, 'hint-b@example.com')
) as u(id, email);

insert into public.accounts (id, user_id, name) values
  ('b1000000-0000-4000-8000-0000000000a1', 'b1000000-0000-4000-8000-00000000000a', 'Hint bank'),
  ('b1000000-0000-4000-8000-0000000000a2', 'b1000000-0000-4000-8000-00000000000a', 'Hint card'),
  ('b1000000-0000-4000-8000-0000000000b1', 'b1000000-0000-4000-8000-00000000000b', 'Theirs');

create function pg_temp.as_user(p_id text)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
$$;

set local role authenticated;
select pg_temp.as_user('b1000000-0000-4000-8000-00000000000a');

select lives_ok(
  $$ select public.remember_account('1234', 'b1000000-0000-4000-8000-0000000000a1') $$,
  'digits are remembered for an account');
select lives_ok(
  $$ select public.remember_account('1234', 'b1000000-0000-4000-8000-0000000000a2') $$,
  'and moved when the person picks another');
select is((select account_id from public.sms_account_hints where last4 = '1234'),
  'b1000000-0000-4000-8000-0000000000a2'::uuid, 'the newest choice wins');
select throws_ok(
  $$ select public.remember_account('1234', 'b1000000-0000-4000-8000-0000000000b1') $$,
  '22023', null, 'never for somebody else''s account');
select throws_ok(
  $$ select public.remember_account('12x4', 'b1000000-0000-4000-8000-0000000000a1') $$,
  '22023', null, 'digits only');

select pg_temp.as_user('b1000000-0000-4000-8000-00000000000b');
select is((select count(*)::int from public.sms_account_hints), 0, 'another user sees none of it');

reset role;
set local role anon;
select throws_ok(
  $$ select public.remember_account('1234', 'b1000000-0000-4000-8000-0000000000a1') $$,
  '42501', null, 'and nobody signed out can call it');

select * from finish();
rollback;
