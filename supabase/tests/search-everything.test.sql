-- Paisa: search reads the amount, the category and the account, not only
-- the note.
--
--     supabase test db
--
-- "649", "food" and "hdfc" used to find nothing unless the word happened to
-- be in a note. search_matches() says which record matched and why, and
-- search_totals() counts exactly the same set, so the figure over the list
-- and the list itself cannot disagree.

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
  ('00000000-0000-0000-0000-000000000000',
   'e5e50000-0000-4000-8000-00000000000a',
   'authenticated', 'authenticated', 'everything@example.com',
   extensions.crypt('password123', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}'::jsonb,
   '{}'::jsonb, now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000',
   'e5e50000-0000-4000-8000-00000000000b',
   'authenticated', 'authenticated', 'other@example.com',
   extensions.crypt('password123', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}'::jsonb,
   '{}'::jsonb, now(), now(), '', '', '', '');

-- The stranger has a Netflix of the same amount; it must never show up.
insert into public.accounts (id, user_id, name, type)
values ('e5000000-0000-4000-8000-0000000000b1',
        'e5e50000-0000-4000-8000-00000000000b', 'HDFC Savings', 'bank');
insert into public.transactions (user_id, type, amount, note, occurred_at, account_id, category_id)
select 'e5e50000-0000-4000-8000-00000000000b', 'expense', 64900, 'Netflix food',
       now(), 'e5000000-0000-4000-8000-0000000000b1', c.id
from public.categories c
where c.user_id = 'e5e50000-0000-4000-8000-00000000000b' and c.kind = 'expense'
limit 1;

set local role authenticated;
set local request.jwt.claims =
  '{"sub":"e5e50000-0000-4000-8000-00000000000a","role":"authenticated"}';

insert into public.accounts (id, user_id, name, type)
values
  ('e5000000-0000-4000-8000-0000000000a1',
   'e5e50000-0000-4000-8000-00000000000a', 'HDFC Savings', 'bank'),
  ('e5000000-0000-4000-8000-0000000000a2',
   'e5e50000-0000-4000-8000-00000000000a', 'Wallet', 'wallet');

insert into public.categories (id, user_id, name, kind, icon)
values
  ('e5000000-0000-4000-8000-0000000000c1',
   'e5e50000-0000-4000-8000-00000000000a', 'Street food', 'expense', 'Utensils'),
  ('e5000000-0000-4000-8000-0000000000c2',
   'e5e50000-0000-4000-8000-00000000000a', 'Streaming', 'expense', 'Tv');

insert into public.transactions
  (id, user_id, type, amount, note, occurred_at, account_id, to_account_id, category_id)
values
  -- Found by its category: "food" is nowhere in the note.
  ('e5000000-0000-4000-8000-000000000001',
   'e5e50000-0000-4000-8000-00000000000a', 'expense', 48000, 'Pani puri',
   '2026-12-20T12:00:00Z', 'e5000000-0000-4000-8000-0000000000a2', null,
   'e5000000-0000-4000-8000-0000000000c1'),
  -- Found by its amount, ₹649.00.
  ('e5000000-0000-4000-8000-000000000002',
   'e5e50000-0000-4000-8000-00000000000a', 'expense', 64900, 'Netflix',
   '2026-12-05T12:00:00Z', 'e5000000-0000-4000-8000-0000000000a2', null,
   'e5000000-0000-4000-8000-0000000000c2'),
  -- Found by its account: no note at all.
  ('e5000000-0000-4000-8000-000000000003',
   'e5e50000-0000-4000-8000-00000000000a', 'expense', 1000, null,
   '2026-12-01T12:00:00Z', 'e5000000-0000-4000-8000-0000000000a1', null,
   'e5000000-0000-4000-8000-0000000000c2'),
  -- A transfer into HDFC: found by the account on its far side.
  ('e5000000-0000-4000-8000-000000000004',
   'e5e50000-0000-4000-8000-00000000000a', 'transfer', 500000, 'Top up',
   '2026-11-30T12:00:00Z', 'e5000000-0000-4000-8000-0000000000a2',
   'e5000000-0000-4000-8000-0000000000a1', null),
  -- Matches "food" in both its note and its category: the note wins.
  ('e5000000-0000-4000-8000-000000000005',
   'e5e50000-0000-4000-8000-00000000000a', 'expense', 25000, 'Food truck',
   '2026-11-29T12:00:00Z', 'e5000000-0000-4000-8000-0000000000a2', null,
   'e5000000-0000-4000-8000-0000000000c1');

select is(
  (select array_agg(id::text || ':' || reason order by occurred_at desc)
     from public.search_matches('food', null, 100)),
  array['e5000000-0000-4000-8000-000000000001:category',
        'e5000000-0000-4000-8000-000000000005:note'],
  'a word finds a category name, and says the note when the note has it too'
);

select is(
  (select array_agg(reason) from public.search_matches('649', 64900, 100)),
  array['amount'],
  'a number finds the amount, and only the caller''s own'
);

select is(
  (select count(*)::int from public.search_matches('649', null, 100)),
  0,
  'without an amount, a number is only looked for as text'
);

select is(
  (select array_agg(id::text order by occurred_at desc)
     from public.search_matches('hdfc', null, 100)),
  array['e5000000-0000-4000-8000-000000000003',
        'e5000000-0000-4000-8000-000000000004'],
  'an account name finds records on either side of a transfer'
);

select is(
  (select reason from public.search_matches('hdfc', null, 100) limit 1),
  'account',
  '…and says so'
);

select is(
  (select match_count from public.search_totals('food', null)),
  2,
  'the totals count the same set as the list'
);

select is(
  (select expense from public.search_totals('food', null)),
  73000::bigint,
  '…and add up what it comes to'
);

select is(
  (select match_count from public.search_totals('hdfc', null)),
  2,
  'a transfer is counted as a match'
);

select is(
  (select income + expense from public.search_totals('hdfc', null)),
  1000::bigint,
  '…but moves neither total'
);

select * from finish();
rollback;
