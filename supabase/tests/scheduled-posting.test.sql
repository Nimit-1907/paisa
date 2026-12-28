-- Paisa: recurring records and instalments post on a schedule, not only
-- when the app is opened.
--
--     supabase test db
--
-- run_scheduled_posting() is what pg_cron calls every hour. It runs the same
-- process_due_recurring() and process_due_investments() the app runs on a
-- page load, as each user in turn, so the rules, the user's own day and the
-- no-duplicates index all apply exactly as they do there.

begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(6);

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token
)
values
  ('00000000-0000-0000-0000-000000000000', 'c3c30000-0000-4000-8000-000000000001',
   'authenticated', 'authenticated', 'nightly-a@example.com',
   extensions.crypt('password123', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
   now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', 'c3c30000-0000-4000-8000-000000000002',
   'authenticated', 'authenticated', 'nightly-b@example.com',
   extensions.crypt('password123', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
   now(), now(), '', '', '', '');

insert into public.accounts (id, user_id, name, type)
values ('c3000000-0000-4000-8000-0000000000a1', 'c3c30000-0000-4000-8000-000000000001', 'Bank', 'bank'),
       ('c3000000-0000-4000-8000-0000000000b1', 'c3c30000-0000-4000-8000-000000000002', 'Bank', 'bank');

-- Each user has a monthly rule that fell due today.
insert into public.recurring_rules (
  user_id, type, amount, account_id, category_id, note,
  frequency, interval_count, start_date, next_run_on
)
select a.user_id, 'expense', 49900, a.id, c.id, 'Phone bill',
       'monthly', 1,
       (now() at time zone 'Asia/Kolkata')::date,
       (now() at time zone 'Asia/Kolkata')::date
from public.accounts a
join public.categories c on c.user_id = a.user_id and c.kind = 'expense' and c.name = 'Bills'
where a.id in ('c3000000-0000-4000-8000-0000000000a1', 'c3000000-0000-4000-8000-0000000000b1');

-- And user B a SIP due today.
insert into public.investments (
  user_id, kind, name, sched_amount, frequency, interval_count, start_date, next_run_on
)
values ('c3c30000-0000-4000-8000-000000000002', 'sip', 'Index fund', 500000,
        'monthly', 1, (now() at time zone 'Asia/Kolkata')::date,
        (now() at time zone 'Asia/Kolkata')::date);

-- No one is signed in: this is the cron job.
select ok(public.run_scheduled_posting() >= 3, 'one run posts for every user who is due');

select is(
  (select count(*)::int from public.transactions where note = 'Phone bill'),
  2,
  'each user''s rule posted once, under that user'
);

select is(
  (select count(distinct user_id)::int from public.transactions where note = 'Phone bill'),
  2,
  '…and never under somebody else'
);

select is(
  (select count(*)::int from public.investment_entries
    where user_id = 'c3c30000-0000-4000-8000-000000000002'),
  1,
  'the SIP instalment posted too'
);

select is(public.run_scheduled_posting(), 0, 'a second run the same day posts nothing');

set local role authenticated;
select throws_ok(
  'select public.run_scheduled_posting()',
  '42501',
  null,
  'a signed-in user cannot run it'
);

select * from finish();
rollback;
