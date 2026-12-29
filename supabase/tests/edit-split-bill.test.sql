-- Paisa: editing a bill in a shared group.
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
select '00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated', u.email,
       extensions.crypt('password123', extensions.gen_salt('bf')), now(),
       '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
       now(), now(), '', '', '', ''
from (values
  ('af000000-0000-4000-8000-00000000000a'::uuid, 'edit-a@example.com'),
  ('af000000-0000-4000-8000-00000000000b'::uuid, 'edit-b@example.com')
) as u(id, email);

create function pg_temp.as_user(p_id text)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
$$;

create temp table ids (name text primary key, id uuid);
grant all on ids to authenticated;
set local role authenticated;

select pg_temp.as_user('af000000-0000-4000-8000-00000000000a');
insert into public.accounts (id, user_id, name, type) values
  ('af000000-0000-4000-8000-0000000000a1', 'af000000-0000-4000-8000-00000000000a', 'Bank', 'bank'),
  ('af000000-0000-4000-8000-0000000000a2', 'af000000-0000-4000-8000-00000000000a', 'Cash', 'cash');
insert into ids select 'food', id from public.categories
  where user_id = 'af000000-0000-4000-8000-00000000000a' and kind = 'expense' limit 1;
insert into ids select 'group', public.create_split_group('Trip', 'Asha', array['Ben']);
insert into ids select 'asha', id from public.split_members where name = 'Asha';
insert into ids select 'ben', id from public.split_members where name = 'Ben';

create function pg_temp.both() returns jsonb language sql as $$
  select jsonb_build_array(
    jsonb_build_object('member_id', (select id from ids where name = 'asha')),
    jsonb_build_object('member_id', (select id from ids where name = 'ben')))
$$;

-- ₹1,000 from the bank, equally.
insert into ids select 'bill', public.add_split_bill(
  (select id from ids where name = 'group'), 'Dinner', 100000, '2026-12-20',
  (select id from ids where name = 'asha'), 'equal', pg_temp.both(),
  'af000000-0000-4000-8000-0000000000a1', (select id from ids where name = 'food'));

select is(
  (select balance from public.account_balances where account_id = 'af000000-0000-4000-8000-0000000000a1'),
  -100000::bigint, 'adding still posts the whole bill out of the account'
);

-- Now ₹1,200, from cash, ₹900 Asha and ₹300 Ben.
select lives_ok(
  $$ select public.edit_split_bill(
       (select id from ids where name = 'bill'), 'Dinner and drinks', 120000, '2026-12-21',
       (select id from ids where name = 'asha'), 'exact',
       jsonb_build_array(
         jsonb_build_object('member_id', (select id from ids where name = 'asha'), 'amount', 90000),
         jsonb_build_object('member_id', (select id from ids where name = 'ben'), 'amount', 30000)),
       'af000000-0000-4000-8000-0000000000a2', (select id from ids where name = 'food')) $$,
  'the person who added it edits it'
);
select is(
  (select balance from public.account_balances where account_id = 'af000000-0000-4000-8000-0000000000a1'),
  0::bigint, 'the old posting is taken back from the bank'
);
select is(
  (select balance from public.account_balances where account_id = 'af000000-0000-4000-8000-0000000000a2'),
  -120000::bigint, 'and the new one comes out of cash'
);
select is(
  (select amount from public.transactions where id =
     (select expense_id from public.split_bills where id = (select id from ids where name = 'bill'))),
  90000::bigint, 'her share is the new share'
);
select is(
  (select array_agg(net order by name) from public.split_balances
   where group_id = (select id from ids where name = 'group')),
  array[30000, -30000]::bigint[], 'the balances follow the edit'
);

-- Out of her records altogether.
select public.edit_split_bill(
  (select id from ids where name = 'bill'), 'Dinner and drinks', 120000, '2026-12-21',
  (select id from ids where name = 'asha'), 'equal', pg_temp.both());
select is(
  (select balance from public.account_balances where account_id = 'af000000-0000-4000-8000-0000000000a2'),
  0::bigint, 'an edit without an account takes the posting back'
);

-- A bad edit changes nothing.
select throws_ok(
  $$ select public.edit_split_bill(
       (select id from ids where name = 'bill'), 'Dinner', 120000, '2026-12-21',
       (select id from ids where name = 'asha'), 'exact',
       jsonb_build_array(jsonb_build_object('member_id', (select id from ids where name = 'asha'), 'amount', 5))) $$,
  '22023', null, 'shares that do not add up are refused'
);

-- Ben, once he uses Paisa, cannot edit Asha's bill.
reset role;
update public.split_members set user_id = 'af000000-0000-4000-8000-00000000000b'
where id = (select id from ids where name = 'ben');
set local role authenticated;
select pg_temp.as_user('af000000-0000-4000-8000-00000000000b');
select throws_ok(
  $$ select public.edit_split_bill(
       (select id from ids where name = 'bill'), 'Mine now', 100, '2026-12-21',
       (select id from ids where name = 'ben'), 'equal', pg_temp.both()) $$,
  '42501', null, 'only whoever added a bill changes it'
);

select * from finish();
rollback;
