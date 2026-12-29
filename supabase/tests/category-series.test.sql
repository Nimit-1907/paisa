-- Paisa: each category on each day, which must add up to category_totals.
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
  ('b2000000-0000-4000-8000-00000000000a'::uuid, 'series-a@example.com'),
  ('b2000000-0000-4000-8000-00000000000b'::uuid, 'series-b@example.com')
) as u(id, email);

update public.profiles set timezone = 'Asia/Kolkata'
where id in ('b2000000-0000-4000-8000-00000000000a', 'b2000000-0000-4000-8000-00000000000b');

insert into public.accounts (id, user_id, name) values
  ('b2000000-0000-4000-8000-0000000000a1', 'b2000000-0000-4000-8000-00000000000a', 'Series bank'),
  ('b2000000-0000-4000-8000-0000000000a2', 'b2000000-0000-4000-8000-00000000000a', 'Series cash');
insert into public.categories (id, user_id, name, kind) values
  ('b2000000-0000-4000-8000-0000000000c1', 'b2000000-0000-4000-8000-00000000000a', 'Series food', 'expense'),
  ('b2000000-0000-4000-8000-0000000000c2', 'b2000000-0000-4000-8000-00000000000a', 'Series fuel', 'expense'),
  ('b2000000-0000-4000-8000-0000000000c3', 'b2000000-0000-4000-8000-00000000000a', 'Series pay', 'income');

insert into public.transactions (user_id, type, amount, account_id, to_account_id, category_id, occurred_at) values
  ('b2000000-0000-4000-8000-00000000000a', 'expense', 1000, 'b2000000-0000-4000-8000-0000000000a1', null, 'b2000000-0000-4000-8000-0000000000c1', '2026-03-05 10:00+05:30'),
  ('b2000000-0000-4000-8000-00000000000a', 'expense', 500, 'b2000000-0000-4000-8000-0000000000a1', null, 'b2000000-0000-4000-8000-0000000000c1', '2026-03-05 21:00+05:30'),
  -- Still the 5th in UTC, already the 6th where the user is.
  ('b2000000-0000-4000-8000-00000000000a', 'expense', 700, 'b2000000-0000-4000-8000-0000000000a1', null, 'b2000000-0000-4000-8000-0000000000c2', '2026-03-06 00:30+05:30'),
  ('b2000000-0000-4000-8000-00000000000a', 'expense', 900, 'b2000000-0000-4000-8000-0000000000a1', null, 'b2000000-0000-4000-8000-0000000000c1', '2026-04-01 00:10+05:30'),
  ('b2000000-0000-4000-8000-00000000000a', 'income', 9000, 'b2000000-0000-4000-8000-0000000000a1', null, 'b2000000-0000-4000-8000-0000000000c3', '2026-03-05 09:00+05:30'),
  ('b2000000-0000-4000-8000-00000000000a', 'transfer', 400, 'b2000000-0000-4000-8000-0000000000a1', 'b2000000-0000-4000-8000-0000000000a2', null, '2026-03-05 09:00+05:30');

set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"b2000000-0000-4000-8000-00000000000a","role":"authenticated"}', true);

select results_eq(
  $$select bucket_start, category_id, total from public.category_series('2026-03-01', '2026-03-31', 'day', 'expense')$$,
  $$values ('2026-03-05'::date, 'b2000000-0000-4000-8000-0000000000c1'::uuid, 1500::bigint),
           ('2026-03-06'::date, 'b2000000-0000-4000-8000-0000000000c2'::uuid, 700::bigint)$$,
  'one row for each category and local day that has spending'
);
select results_eq(
  $$select bucket_start, sum(total)::bigint from public.category_series('2026-03-01', '2026-04-30', 'month', 'expense') group by 1 order by 1$$,
  $$values ('2026-03-01'::date, 2200::bigint), ('2026-04-01'::date, 900::bigint)$$,
  'months group by the first of the month'
);
select results_eq(
  $$select category_id, sum(total)::bigint from public.category_series('2026-03-01', '2026-04-30', 'day', 'expense') group by 1 order by 1$$,
  $$select category_id, total from public.category_totals('2026-03-01', '2026-04-30', 'expense') order by 1$$,
  'the days add up to category_totals'
);
select results_eq(
  $$select total from public.category_series('2026-03-01', '2026-03-31', 'day', 'income')$$,
  $$values (9000::bigint)$$,
  'the other side is its own'
);
select throws_ok(
  $$select * from public.category_series('2026-03-01', '2026-03-31', 'hour', 'expense')$$,
  null, null, 'refuses a bucket nobody offers'
);

select set_config('request.jwt.claims',
  '{"sub":"b2000000-0000-4000-8000-00000000000b","role":"authenticated"}', true);
select is_empty(
  $$select * from public.category_series('2026-03-01', '2026-04-30', 'day', 'expense')$$,
  'someone else sees nothing of it'
);

reset role;
select ok(
  not has_function_privilege('anon', 'public.category_series(date, date, text, public.category_kind)', 'execute'),
  'nobody signed out can call it'
);

select * from finish();
rollback;
