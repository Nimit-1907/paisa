-- Paisa: resuming a paused rule picks up from today.
--
--     supabase test db
--
-- Pausing means "do not take these". Resuming used to flip `active` back on
-- and leave `next_run_on` where the pause found it, so the next run posted
-- every payment the pause was meant to stop: three months of a ₹1,500 gym
-- became ₹4,500 of records on the day it was resumed.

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
  'c7777777-0000-4000-8000-000000000001',
  'authenticated', 'authenticated', 'resume@example.com',
  extensions.crypt('password123', extensions.gen_salt('bf')), now(),
  '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
  now(), now(), '', '', '', ''
);

insert into public.accounts (id, user_id, name, type)
values ('c7000000-0000-4000-8000-000000000010',
        'c7777777-0000-4000-8000-000000000001', 'Bank', 'bank');

-- The user's own today, not the server's.
create temp table t as
select (now() at time zone 'Asia/Kolkata')::date as today;
grant select on t to authenticated;

-- Monthly, paused while it was due 70 days ago: three payments fell in the
-- pause.
insert into public.recurring_rules (
  id, user_id, type, amount, account_id, category_id, note,
  frequency, interval_count, start_date, next_run_on, active
)
select 'c7000000-0000-4000-8000-000000000100',
       'c7777777-0000-4000-8000-000000000001', 'expense', 150000,
       'c7000000-0000-4000-8000-000000000010', c.id, 'Gym',
       'monthly', 1, (select today from t) - 100, (select today from t) - 70,
       false
from public.categories c
where c.user_id = 'c7777777-0000-4000-8000-000000000001'
  and c.kind = 'expense' and c.name = 'Transport';

-- Weekly, paused, next due in four days: resuming changes nothing.
insert into public.recurring_rules (
  id, user_id, type, amount, account_id, category_id, note,
  frequency, interval_count, start_date, next_run_on, active
)
select 'c7000000-0000-4000-8000-000000000101',
       'c7777777-0000-4000-8000-000000000001', 'expense', 5000,
       'c7000000-0000-4000-8000-000000000010', c.id, 'Metro',
       'weekly', 1, (select today from t) + 4, (select today from t) + 4,
       false
from public.categories c
where c.user_id = 'c7777777-0000-4000-8000-000000000001'
  and c.kind = 'expense' and c.name = 'Transport';

set local role authenticated;
set local request.jwt.claims =
  '{"sub":"c7777777-0000-4000-8000-000000000001","role":"authenticated"}';

update public.recurring_rules set active = true
 where id = 'c7000000-0000-4000-8000-000000000100';

select is(
  (select next_run_on from public.recurring_rules
    where id = 'c7000000-0000-4000-8000-000000000100'),
  (select today from t),
  'resuming moves a past next date up to today'
);

select ok(
  public.process_due_recurring() <= 1,
  'the run after a resume posts at most today''s payment'
);

select is(
  (select count(*)::int from public.transactions
    where recurring_rule_id = 'c7000000-0000-4000-8000-000000000100'
      and occurred_at < ((select today from t)::timestamp
                         at time zone 'Asia/Kolkata')),
  0,
  'nothing from the pause is posted'
);

select ok(
  (select next_run_on from public.recurring_rules
    where id = 'c7000000-0000-4000-8000-000000000100') > (select today from t),
  'the rule is back on its schedule, after today'
);

update public.recurring_rules set active = true
 where id = 'c7000000-0000-4000-8000-000000000101';

select is(
  (select next_run_on from public.recurring_rules
    where id = 'c7000000-0000-4000-8000-000000000101'),
  (select today from t) + 4,
  'a future next date is left alone'
);

-- Editing an active rule's date to the past is a choice to catch up, as
-- creating one with a past first date is. Only a resume moves the date.
update public.recurring_rules set next_run_on = (select today from t) - 7
 where id = 'c7000000-0000-4000-8000-000000000101';

select is(
  (select next_run_on from public.recurring_rules
    where id = 'c7000000-0000-4000-8000-000000000101'),
  (select today from t) - 7,
  'an edit to an active rule keeps the date it was given'
);

select * from finish();
rollback;
