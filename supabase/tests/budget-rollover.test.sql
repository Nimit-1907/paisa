-- Paisa: budgets that roll over.
--
--     supabase test db

begin;
-- The app's day is the one in India. In UTC, the 1st starts five and a half
-- hours late, and until then this file and the app mean different months.
set local time zone 'Asia/Kolkata';

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(7);

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token
)
values ('00000000-0000-0000-0000-000000000000', 'ab000000-0000-4000-8000-000000000001',
        'authenticated', 'authenticated', 'roll@example.com',
        extensions.crypt('password123', extensions.gen_salt('bf')), now(),
        '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
        now(), now(), '', '', '', '');

set local role authenticated;
set local request.jwt.claims =
  '{"sub":"ab000000-0000-4000-8000-000000000001","role":"authenticated"}';

insert into public.accounts (id, user_id, name, type)
values ('ab000000-0000-4000-8000-0000000000a1', 'ab000000-0000-4000-8000-000000000001', 'Wallet', 'cash');

create temp table food on commit drop as
select id from public.categories where name = 'Food' and kind = 'expense';
grant select on food to authenticated;

-- October: ₹2,000, rolls over, ₹1,500 spent: ₹500 left.
-- November: ₹2,000, rolls over, ₹2,600 spent: ₹100 over, with the ₹500.
select public.set_budget((select id from food), '2026-10-01', 200000, false, 12, true);
select public.set_budget((select id from food), '2026-11-01', 200000, false, 12, true);
select public.set_budget((select id from food), '2026-12-01', 200000, false, 12, false);

insert into public.transactions (user_id, type, amount, account_id, category_id, occurred_at)
select 'ab000000-0000-4000-8000-000000000001', 'expense', v.amount,
       'ab000000-0000-4000-8000-0000000000a1', (select id from food), v.at::timestamptz
from (values (150000, '2026-10-15T06:00:00Z'), (260000, '2026-11-15T06:00:00Z'),
             (10000, '2026-12-15T06:00:00Z')) as v(amount, at);

select is(
  (select carry from public.budget_carry('2026-11-01')),
  50000::bigint,
  'October''s ₹500 left carries into November'
);
select is(
  (select carry from public.budget_carry('2026-12-01')),
  -10000::bigint,
  'and November, ₹100 over even with it, takes ₹100 off December'
);
select is(
  (select count(*)::int from public.budget_carry('2027-01-01')),
  0,
  'December does not roll over, so January starts clean'
);
select is(
  (select budget from public.budget_status((select id from food), '2026-12-20T06:00:00Z')),
  190000::bigint,
  'the alert measures against December''s ₹1,900'
);

-- Copying a month brings the switch with it: November's is on.
delete from public.budgets where month = '2026-12-01';
select public.copy_budgets_from_previous_month('2026-12-01'::date);
select is(
  (select rollover from public.budgets where month = '2026-12-01' and category_id = (select id from food)),
  true,
  'a copied budget keeps its switch'
);

-- Forward months take the switch too.
select public.set_budget((select id from food), '2027-02-01', 300000, true, 2, true);
select is(
  (select array_agg(rollover order by month) from public.budgets
    where category_id = (select id from food) and month >= '2027-02-01'),
  array[true, true, true],
  'applying forward carries the switch'
);
-- A month still running has left nothing yet.
select public.set_budget((select id from food), date_trunc('month', now())::date, 200000, false, 12, true);
select is(
  (select count(*)::int from public.budget_carry((date_trunc('month', now()) + interval '1 month')::date)),
  0,
  'a month still running carries nothing into the next'
);

select * from finish();
rollback;
