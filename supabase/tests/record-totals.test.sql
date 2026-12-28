-- Paisa: totals for exactly the records a filtered list shows.
--
--     supabase test db
--
-- The month card used to add up the whole month while the list beside it
-- was filtered. record_totals() applies the same filters as the list, over
-- the whole window.

begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(7);

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token
)
values ('00000000-0000-0000-0000-000000000000',
        'a7a70000-0000-4000-8000-000000000001',
        'authenticated', 'authenticated', 'totals@example.com',
        extensions.crypt('password123', extensions.gen_salt('bf')), now(),
        '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
        now(), now(), '', '', '', '');

set local role authenticated;
set local request.jwt.claims =
  '{"sub":"a7a70000-0000-4000-8000-000000000001","role":"authenticated"}';

insert into public.accounts (id, user_id, name, type)
values ('a7000000-0000-4000-8000-0000000000a1',
        'a7a70000-0000-4000-8000-000000000001', 'Bank', 'bank'),
       ('a7000000-0000-4000-8000-0000000000a2',
        'a7a70000-0000-4000-8000-000000000001', 'Wallet', 'wallet');

insert into public.categories (id, user_id, name, kind, icon)
values ('a7000000-0000-4000-8000-0000000000c1',
        'a7a70000-0000-4000-8000-000000000001', 'Eating out', 'expense', 'Utensils'),
       ('a7000000-0000-4000-8000-0000000000c2',
        'a7a70000-0000-4000-8000-000000000001', 'Pay', 'income', 'Wallet');

-- India time. 20:00Z on the 1st is 01:30 on the 2nd locally.
insert into public.transactions
  (user_id, type, amount, note, occurred_at, account_id, to_account_id, category_id, worth_it)
values
  ('a7a70000-0000-4000-8000-000000000001', 'expense', 50000, 'Dinner',
   '2026-09-01T10:00:00Z', 'a7000000-0000-4000-8000-0000000000a1', null,
   'a7000000-0000-4000-8000-0000000000c1', false),
  ('a7a70000-0000-4000-8000-000000000001', 'expense', 30000, 'Late snack',
   '2026-09-01T20:00:00Z', 'a7000000-0000-4000-8000-0000000000a2', null,
   'a7000000-0000-4000-8000-0000000000c1', true),
  ('a7a70000-0000-4000-8000-000000000001', 'income', 1000000, 'Salary',
   '2026-10-01T05:00:00Z', 'a7000000-0000-4000-8000-0000000000a1', null,
   'a7000000-0000-4000-8000-0000000000c2', null),
  ('a7a70000-0000-4000-8000-000000000001', 'transfer', 200000, 'Top up',
   '2026-10-02T05:00:00Z', 'a7000000-0000-4000-8000-0000000000a1',
   'a7000000-0000-4000-8000-0000000000a2', null, null),
  ('a7a70000-0000-4000-8000-000000000001', 'expense', 20000, 'Lunch',
   '2026-12-10T07:00:00Z', 'a7000000-0000-4000-8000-0000000000a1', null,
   'a7000000-0000-4000-8000-0000000000c1', null);

select is(
  (select expense from public.record_totals(
     '2026-09-01T00:00:00+05:30', '2026-09-02T00:00:00+05:30')),
  50000::bigint,
  'a window is cut in local time: the 01:30 snack belongs to the 2nd'
);

select is(
  (select records from public.record_totals(null, null)),
  5,
  'every record is counted, transfers included'
);

select is(
  (select income + expense from public.record_totals(
     '2026-10-01T00:00:00+05:30', '2026-11-01T00:00:00+05:30')),
  1000000::bigint,
  'a window keeps to its dates, and a transfer moves neither total'
);

select is(
  (select expense from public.record_totals(
     null, null, p_category_ids => array['a7000000-0000-4000-8000-0000000000c1'::uuid])),
  100000::bigint,
  'a category filter spans every month when there is no window'
);

select is(
  (select expense from public.record_totals(
     null, null, p_account_ids => array['a7000000-0000-4000-8000-0000000000a2'::uuid])),
  30000::bigint,
  'an account filter reads either side of a transfer, and the totals stay honest'
);

select is(
  (select records from public.record_totals(
     null, null, p_account_ids => array['a7000000-0000-4000-8000-0000000000a2'::uuid])),
  2,
  '…the transfer into it is one of its records'
);

select is(
  (select expense from public.record_totals(
     null, null, p_search => 'dinner', p_worth => false, p_min => 10000, p_max => 60000,
     p_types => array['expense'::public.transaction_type])),
  50000::bigint,
  'note, worth, amount and type filters all apply'
);

select * from finish();
rollback;
