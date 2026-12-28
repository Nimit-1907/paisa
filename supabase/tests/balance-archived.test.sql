-- Paisa: the Analysis balance line and the Accounts total agree.
--
--     supabase test db
--
-- Accounts adds up the active accounts that count towards the total. The
-- balance line used to count archived ones as well, so its last point and
-- the Accounts figure disagreed by whatever the archived accounts held.

begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(2);

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token
)
values (
  '00000000-0000-0000-0000-000000000000',
  'ba1a0000-0000-4000-8000-000000000001',
  'authenticated', 'authenticated', 'archived@example.com',
  extensions.crypt('password123', extensions.gen_salt('bf')), now(),
  '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
  now(), now(), '', '', '', ''
);

-- The signup trigger made a Cash account at zero. Add a live bank and an
-- archived wallet that still holds ₹2,000.
insert into public.accounts (user_id, name, type, initial_balance, archived)
values ('ba1a0000-0000-4000-8000-000000000001', 'Bank', 'bank', 1000000, false),
       ('ba1a0000-0000-4000-8000-000000000001', 'Old wallet', 'wallet', 200000, true);

set local role authenticated;
set local request.jwt.claims =
  '{"sub":"ba1a0000-0000-4000-8000-000000000001","role":"authenticated"}';

select is(
  (select balance from public.balance_series(current_date - 6, current_date, 'day')
    order by bucket_start desc limit 1),
  1000000::bigint,
  'the line for all accounts leaves archived ones out, like the Accounts total'
);

select is(
  (select balance from public.balance_series(
     current_date - 6, current_date, 'day',
     (select id from public.accounts where name = 'Old wallet'))
    order by bucket_start desc limit 1),
  200000::bigint,
  'an archived account chosen on its own still draws its own line'
);

select * from finish();
rollback;
