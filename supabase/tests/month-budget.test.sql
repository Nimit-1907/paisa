-- Paisa: a limit for the whole month, beside the category budgets.
--
--     supabase test db

begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(9);

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token
)
values
  ('00000000-0000-0000-0000-000000000000', 'abab0000-0000-4000-8000-000000000001',
   'authenticated', 'authenticated', 'month-budget@example.com',
   extensions.crypt('password123', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', 'abab0000-0000-4000-8000-000000000002',
   'authenticated', 'authenticated', 'month-budget-other@example.com',
   extensions.crypt('password123', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now(), '', '', '', '');

insert into public.month_budgets (user_id, month, amount)
values ('abab0000-0000-4000-8000-000000000002', '2026-12-01', 999900);

set local role authenticated;
set local request.jwt.claims =
  '{"sub":"abab0000-0000-4000-8000-000000000001","role":"authenticated"}';

insert into public.month_budgets (user_id, month, amount)
values ('abab0000-0000-4000-8000-000000000001', '2026-11-01', 4000000);

select is(
  (select count(*)::int from public.month_budgets),
  1,
  'a user sees only their own month limits'
);

select throws_ok(
  $$insert into public.month_budgets (user_id, month, amount)
    values ('abab0000-0000-4000-8000-000000000001', '2026-11-15', 100)$$,
  '23514', null,
  'a month is its first day'
);

select throws_ok(
  $$insert into public.month_budgets (user_id, month, amount)
    values ('abab0000-0000-4000-8000-000000000001', '2026-11-01', 500)$$,
  '23505', null,
  'one limit per month'
);

-- Copying last month brings the limit along.
select ok(public.copy_budgets_from_previous_month('2026-12-01') >= 0, 'copy runs');
select is(
  (select amount from public.month_budgets where month = '2026-12-01'),
  4000000::bigint,
  'copying last month copies the month limit too'
);

-- ...and never overwrites one already set.
update public.month_budgets set amount = 4500000 where month = '2026-12-01';
select public.copy_budgets_from_previous_month('2026-12-01');
select is(
  (select amount from public.month_budgets where month = '2026-12-01'),
  4500000::bigint,
  '…but leaves a month that has one alone'
);

-- A currency change rescales it, like every other amount.
select public.change_currency('JPY', '¥', 0::smallint);
select is(
  (select amount from public.month_budgets where month = '2026-12-01'),
  45000::bigint,
  'a change of decimal places rescales the month limit'
);
select public.change_currency('INR', '₹', 2::smallint);

-- What recurring rules have already taken this month, by category.
insert into public.accounts (id, user_id, name, type)
values ('ab000000-0000-4000-8000-0000000000a1', 'abab0000-0000-4000-8000-000000000001', 'Bank', 'bank');

insert into public.recurring_rules (id, user_id, type, amount, account_id, category_id, note,
  frequency, interval_count, start_date, next_run_on)
select 'ab000000-0000-4000-8000-000000000100', 'abab0000-0000-4000-8000-000000000001',
       'expense', 2200000, 'ab000000-0000-4000-8000-0000000000a1', c.id, 'Rent',
       'monthly', 1, '2026-12-03', '2027-01-03'
from public.categories c
where c.user_id = 'abab0000-0000-4000-8000-000000000001' and c.kind = 'expense' and c.name = 'Rent';

insert into public.transactions (user_id, type, amount, account_id, category_id, note, occurred_at, recurring_rule_id)
select 'abab0000-0000-4000-8000-000000000001', 'expense', 2200000,
       'ab000000-0000-4000-8000-0000000000a1', r.category_id, 'Rent', '2026-12-03T06:30:00Z', r.id
from public.recurring_rules r where r.id = 'ab000000-0000-4000-8000-000000000100';

insert into public.transactions (user_id, type, amount, account_id, category_id, note, occurred_at)
select 'abab0000-0000-4000-8000-000000000001', 'expense', 50000,
       'ab000000-0000-4000-8000-0000000000a1', r.category_id, 'Repairs', '2026-12-04T06:30:00Z'
from public.recurring_rules r where r.id = 'ab000000-0000-4000-8000-000000000100';

select is(
  (select sum(spent)::bigint from public.month_recurring_spent('2026-12-01')),
  2200000::bigint,
  'recurring spending is what rules posted, not everything in their category'
);

select is(
  (select count(*)::int from public.month_recurring_spent('2026-11-01')),
  0,
  '…and only in that month'
);

select * from finish();
rollback;
