-- Paisa: two categories made one.
--
--     supabase test db

begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(8);

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token
)
values ('00000000-0000-0000-0000-000000000000', 'ce000000-0000-4000-8000-000000000001',
        'authenticated', 'authenticated', 'merge@example.com',
        extensions.crypt('password123', extensions.gen_salt('bf')), now(),
        '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
        now(), now(), '', '', '', '');

set local role authenticated;
set local request.jwt.claims =
  '{"sub":"ce000000-0000-4000-8000-000000000001","role":"authenticated"}';

insert into public.accounts (id, user_id, name, type)
values ('ce000000-0000-4000-8000-0000000000a1', 'ce000000-0000-4000-8000-000000000001', 'Wallet', 'cash');

insert into public.categories (id, user_id, kind, name)
values ('ce000000-0000-4000-8000-0000000000c1', 'ce000000-0000-4000-8000-000000000001', 'expense', 'Eating out');

create temp table ids on commit drop as
select
  (select id from public.categories where name = 'Food' and kind = 'expense') as food,
  (select id from public.categories where name = 'Salary' and kind = 'income') as salary;
grant select on ids to authenticated;

insert into public.transactions (user_id, type, amount, account_id, category_id, occurred_at)
select 'ce000000-0000-4000-8000-000000000001', 'expense', 500,
       'ce000000-0000-4000-8000-0000000000a1', 'ce000000-0000-4000-8000-0000000000c1', now()
from generate_series(1, 3);

insert into public.budgets (user_id, category_id, month, amount)
select 'ce000000-0000-4000-8000-000000000001'::uuid, c, m::date, a
from ids, (values ('ce000000-0000-4000-8000-0000000000c1'::uuid, '2026-12-01', 2000),
                  ('ce000000-0000-4000-8000-0000000000c1'::uuid, '2027-01-01', 1000)) as v(c, m, a)
union all
select 'ce000000-0000-4000-8000-000000000001'::uuid, food, '2026-12-01'::date, 5000 from ids;

select throws_ok(
  $$select public.merge_categories('ce000000-0000-4000-8000-0000000000c1', (select salary from ids))$$,
  '22023', 'spending and income categories cannot be merged',
  'a spending category does not merge into an income one'
);

select is(
  (select (public.merge_categories('ce000000-0000-4000-8000-0000000000c1', food) ->> 'records')::int from ids),
  3,
  'the merge moves every record'
);
select is(
  (select count(*)::int from public.transactions t, ids where t.category_id = ids.food),
  3,
  'they are all under Food now'
);
select is(
  (select amount from public.budgets b, ids where b.category_id = ids.food and b.month = '2026-12-01'),
  7000::bigint,
  'a month both budgeted for adds the two'
);
select is(
  (select amount from public.budgets b, ids where b.category_id = ids.food and b.month = '2027-01-01'),
  1000::bigint,
  'a month only the merged one had moves across'
);
select is(
  (select count(*)::int from public.budgets where category_id = 'ce000000-0000-4000-8000-0000000000c1'),
  0,
  'nothing is left on the old one'
);
select is(
  (select count(*)::int from public.categories where id = 'ce000000-0000-4000-8000-0000000000c1'),
  0,
  'and it is gone'
);
select throws_ok(
  $$select public.merge_categories((select food from ids), (select food from ids))$$,
  '22023', 'a category cannot be merged into itself',
  'nothing merges into itself'
);

select * from finish();
rollback;
