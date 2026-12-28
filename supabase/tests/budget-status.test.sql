-- Paisa: what a category's budget and spending are for the month a record
-- falls in, so a save can say when it crosses 80% or 100%.
--
--     supabase test db

begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(4);

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token
)
values ('00000000-0000-0000-0000-000000000000', 'b0b00000-0000-4000-8000-000000000001',
        'authenticated', 'authenticated', 'budget-status@example.com',
        extensions.crypt('password123', extensions.gen_salt('bf')), now(),
        '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
        now(), now(), '', '', '', '');

set local role authenticated;
set local request.jwt.claims =
  '{"sub":"b0b00000-0000-4000-8000-000000000001","role":"authenticated"}';

insert into public.accounts (id, user_id, name, type)
values ('b0000000-0000-4000-8000-0000000000a1', 'b0b00000-0000-4000-8000-000000000001', 'Bank', 'bank');

create temp table food as
select c.id from public.categories c
where c.user_id = 'b0b00000-0000-4000-8000-000000000001' and c.kind = 'expense' and c.name = 'Food';

insert into public.budgets (user_id, category_id, month, amount)
select 'b0b00000-0000-4000-8000-000000000001', id, '2026-12-01', 600000 from food;

-- India time: 19:00Z on 30 Nov is 00:30 on 1 Dec.
insert into public.transactions (user_id, type, amount, account_id, category_id, occurred_at)
select 'b0b00000-0000-4000-8000-000000000001', 'expense', a, 'b0000000-0000-4000-8000-0000000000a1', food.id, t::timestamptz
from food, (values (300000::bigint, '2026-12-05T06:00:00Z'), (50000, '2026-11-30T19:00:00Z'),
                   (99900, '2026-11-20T06:00:00Z')) as v(a, t);

select is(
  (select budget from public.budget_status((select id from food), '2026-12-10T06:00:00Z')),
  600000::bigint,
  'the budget for the month the record falls in'
);

select is(
  (select spent from public.budget_status((select id from food), '2026-12-10T06:00:00Z')),
  350000::bigint,
  'spending in that month, cut in the user''s time zone'
);

select is(
  (select budget from public.budget_status((select id from food), '2026-11-10T06:00:00Z')),
  null,
  'no budget that month: nothing to say'
);

select is(
  (select name from public.budget_status((select id from food), '2026-12-10T06:00:00Z')),
  'Food',
  'and the category''s name, for the sentence'
);

select * from finish();
rollback;
