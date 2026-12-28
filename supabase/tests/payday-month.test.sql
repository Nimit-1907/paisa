-- Paisa: a month can start on payday.
--
--     supabase test db
--
-- With month_start_day = 20, "December" runs 20 Dec to 19 Jan, and every
-- month figure (summary, regret, an account's flow, budget spending, the
-- bills in it) reads that span. Day 1, the default, is the calendar month.

begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(12);

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token
)
values ('00000000-0000-0000-0000-000000000000', 'da1d0000-0000-4000-8000-000000000001',
        'authenticated', 'authenticated', 'payday@example.com',
        extensions.crypt('password123', extensions.gen_salt('bf')), now(),
        '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
        now(), now(), '', '', '', '');

set local role authenticated;
set local request.jwt.claims =
  '{"sub":"da1d0000-0000-4000-8000-000000000001","role":"authenticated"}';

-- Day 1: the calendar month, exactly as before.
select is(
  (select array[starts_on, ends_on] from public.month_bounds('2026-12-01')),
  array['2026-12-01'::date, '2026-12-31'::date],
  'by default a month is the calendar month'
);

update public.profiles set month_start_day = 20
 where id = 'da1d0000-0000-4000-8000-000000000001';

select is(
  (select array[starts_on, ends_on] from public.month_bounds('2026-12-01')),
  array['2026-12-20'::date, '2027-01-19'::date],
  'December starts on the 20th and ends on 19 January'
);

select is(
  (select starts_at from public.month_bounds('2026-12-01')),
  '2026-12-20T00:00:00+05:30'::timestamptz,
  '…at local midnight'
);

select is(public.cycle_of('2027-01-05'), '2026-12-01'::date,
  '5 January belongs to December');
select is(public.cycle_of('2026-12-20'), '2026-12-01'::date, 'the 20th starts it');
select is(public.cycle_of('2026-12-19'), '2026-11-01'::date, 'the 19th still belongs to November');

select throws_ok(
  $$update public.profiles set month_start_day = 29
     where id = 'da1d0000-0000-4000-8000-000000000001'$$,
  '23514', null,
  'a start day past the 28th is refused: February has no 29th most years'
);

insert into public.accounts (id, user_id, name, type)
values ('da000000-0000-4000-8000-0000000000a1', 'da1d0000-0000-4000-8000-000000000001', 'Bank', 'bank');

create temp table food as
select c.id from public.categories c
where c.user_id = 'da1d0000-0000-4000-8000-000000000001' and c.kind = 'expense' and c.name = 'Food';

insert into public.transactions (user_id, type, amount, account_id, category_id, occurred_at, worth_it)
select 'da1d0000-0000-4000-8000-000000000001', 'expense', a, 'da000000-0000-4000-8000-0000000000a1', food.id, t::timestamptz, w
from food, (values
  (10000::bigint, '2026-12-19T12:00:00+05:30', false),  -- November's
  (20000, '2026-12-20T09:00:00+05:30', false),          -- December's
  (40000, '2027-01-10T09:00:00+05:30', null)            -- still December's
) as v(a, t, w);

select is(
  (select total_expense from public.month_summary('2026-12-01')),
  60000::bigint,
  'the month summary reads the 20th to the 19th'
);

select is(public.month_regret('2026-12-01'), 20000::bigint, 'and so does the regret total');

select is(
  (select money_out from public.account_month_flow('da000000-0000-4000-8000-0000000000a1', '2026-12-01')),
  60000::bigint,
  'and an account''s month'
);

insert into public.budgets (user_id, category_id, month, amount)
select 'da1d0000-0000-4000-8000-000000000001', id, '2026-12-01', 100000 from food;

select is(
  (select array[budget, spent] from public.budget_status((select id from food), '2027-01-10T09:00:00+05:30')),
  array[100000::bigint, 60000::bigint],
  'a record on 10 January counts against December''s budget'
);

select is(
  (select last_month from public.budget_hints('2027-01-01') where category_id = (select id from food)),
  60000::bigint,
  'budget suggestions read whole cycles too'
);

select * from finish();
rollback;
