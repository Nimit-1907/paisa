-- Paisa: a goal can carry a date to reach it by.
--
--     supabase test db

begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(2);

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token
)
values ('00000000-0000-0000-0000-000000000000', 'a0a10000-0000-4000-8000-000000000001',
        'authenticated', 'authenticated', 'goal-dates@example.com',
        extensions.crypt('password123', extensions.gen_salt('bf')), now(),
        '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
        now(), now(), '', '', '', '');

set local role authenticated;
set local request.jwt.claims =
  '{"sub":"a0a10000-0000-4000-8000-000000000001","role":"authenticated"}';

select lives_ok(
  $$insert into public.investment_goals (user_id, name, target_amount, target_date)
    values ('a0a10000-0000-4000-8000-000000000001', 'Emergency fund', 12000000, '2027-06-30')$$,
  'a goal takes a date to reach it by'
);

select is(
  (select target_date from public.investment_goals where name = 'Emergency fund'),
  '2027-06-30'::date,
  'and keeps it'
);

select * from finish();
rollback;
