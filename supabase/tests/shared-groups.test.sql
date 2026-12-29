-- Paisa: shared groups.
--
--     supabase test db

begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(27);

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
  ('ad000000-0000-4000-8000-00000000000a'::uuid, 'asha@example.com'),
  ('ad000000-0000-4000-8000-00000000000b'::uuid, 'ben@example.com'),
  ('ad000000-0000-4000-8000-00000000000c'::uuid, 'chitra@example.com')
) as u(id, email);

create function pg_temp.as_user(p_id text)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
$$;

create temp table ids (name text primary key, id uuid);
grant all on ids to authenticated;

set local role authenticated;

-- Asha makes a group with two names.
select pg_temp.as_user('ad000000-0000-4000-8000-00000000000a');
insert into public.accounts (id, user_id, name, type)
values ('ad000000-0000-4000-8000-0000000000a1', 'ad000000-0000-4000-8000-00000000000a', 'Bank', 'bank');
insert into ids select 'food', id from public.categories
  where user_id = 'ad000000-0000-4000-8000-00000000000a' and kind = 'expense' limit 1;

insert into ids select 'group', public.create_split_group('Goa trip', 'Asha', array['Ben', 'Chitra']);
select is((select count(*)::int from public.split_members
           where group_id = (select id from ids where name = 'group')), 3,
  'the group has its maker and the two names');
insert into ids select 'asha', id from public.split_members where name = 'Asha';
insert into ids select 'ben', id from public.split_members where name = 'Ben';
insert into ids select 'chitra', id from public.split_members where name = 'Chitra';

create temp table token on commit drop as
select invite_token from public.split_groups where id = (select id from ids where name = 'group');
grant select on token to authenticated;

select throws_ok(
  $$ insert into public.split_groups (user_id, name, currency_code, decimal_places)
     values ('ad000000-0000-4000-8000-00000000000a', 'x', 'INR', 2) $$,
  '42501', null, 'groups are written through the functions only'
);

-- Ben is not in it yet: he sees nothing.
select pg_temp.as_user('ad000000-0000-4000-8000-00000000000b');
select is((select count(*)::int from public.split_groups), 0, 'a non-member sees no group');
select throws_ok(
  $$ select public.add_split_member((select id from ids where name = 'group'), 'Mallory') $$,
  '42501', null, 'a non-member cannot add people'
);

-- The link shows the open names; Ben claims his.
select is(
  (select count(*)::int from jsonb_array_elements(
     public.split_invite((select invite_token from token)) -> 'members') m
   where (m ->> 'open')::boolean),
  2, 'the link lists the two unclaimed names'
);
select is(public.split_invite('nope'), null, 'a wrong token shows nothing');
select is(
  public.join_split_group((select invite_token from token), (select id from ids where name = 'ben')),
  (select id from ids where name = 'group'), 'Ben joins as Ben'
);
select is((select count(*)::int from public.split_members), 3, 'and now sees the members');
select throws_ok(
  $$ select public.rename_split_member((select id from ids where name = 'asha'), 'Ash') $$,
  '42501', null, 'nobody renames another Paisa user'
);

-- Chitra's account cannot take the claimed name.
select pg_temp.as_user('ad000000-0000-4000-8000-00000000000c');
select throws_ok(
  $$ select public.join_split_group((select invite_token from token), (select id from ids where name = 'ben')) $$,
  '22023', null, 'a claimed name cannot be claimed again'
);

-- Asha pays ₹900 for three, from her bank.
select pg_temp.as_user('ad000000-0000-4000-8000-00000000000a');
insert into ids select 'bill', public.add_split_bill(
  (select id from ids where name = 'group'), 'Dinner', 90000, '2026-12-20',
  (select id from ids where name = 'asha'), 'equal',
  jsonb_build_array(
    jsonb_build_object('member_id', (select id from ids where name = 'asha')),
    jsonb_build_object('member_id', (select id from ids where name = 'ben')),
    jsonb_build_object('member_id', (select id from ids where name = 'chitra'))),
  'ad000000-0000-4000-8000-0000000000a1', (select id from ids where name = 'food'),
  '2026-12-20 12:00+05:30'
);

select is(
  (select amount from public.transactions where id =
     (select expense_id from public.split_bills where id = (select id from ids where name = 'bill'))),
  30000::bigint, 'her share is an expense'
);
select is(
  (select kind::text || ' ' || amount from public.debt_movements where id =
     (select lent_id from public.split_bills where id = (select id from ids where name = 'bill'))),
  'lent 60000', 'the rest is lent'
);
select is(
  (select balance from public.account_balances where account_id = 'ad000000-0000-4000-8000-0000000000a1'),
  -90000::bigint, 'the account is down the whole bill'
);
select is(
  (select array_agg(net order by name) from public.split_balances
   where group_id = (select id from ids where name = 'group')),
  array[60000, -30000, -30000]::bigint[], 'Asha is owed ₹600, the others owe ₹300'
);
select is((select count(*)::int from public.people_balances), 0,
  'Lent and borrowed lists no person for it');

-- Odd paise go to the first people listed; exact shares must add up.
insert into ids select 'odd', public.add_split_bill(
  (select id from ids where name = 'group'), 'Cab', 1000, '2026-12-21',
  (select id from ids where name = 'ben'), 'equal',
  jsonb_build_array(
    jsonb_build_object('member_id', (select id from ids where name = 'asha')),
    jsonb_build_object('member_id', (select id from ids where name = 'ben')),
    jsonb_build_object('member_id', (select id from ids where name = 'chitra'))));
select is(
  (select array_agg(s.amount order by m.name) from public.split_shares s
   join public.split_members m on m.id = s.member_id
   where s.bill_id = (select id from ids where name = 'odd')),
  array[334, 333, 333]::bigint[], 'an equal split hands out the odd paisa'
);
select throws_ok(
  $$ select public.add_split_bill(
       (select id from ids where name = 'group'), 'Tickets', 1000, '2026-12-21',
       (select id from ids where name = 'asha'), 'exact',
       jsonb_build_array(
         jsonb_build_object('member_id', (select id from ids where name = 'asha'), 'amount', 600),
         jsonb_build_object('member_id', (select id from ids where name = 'ben'), 'amount', 300))) $$,
  '22023', null, 'exact shares must add up'
);
select throws_ok(
  $$ select public.add_split_bill(
       (select id from ids where name = 'group'), 'Fuel', 1000, '2026-12-21',
       (select id from ids where name = 'ben'), 'equal',
       jsonb_build_array(jsonb_build_object('member_id', (select id from ids where name = 'ben'))),
       'ad000000-0000-4000-8000-0000000000a1', (select id from ids where name = 'food')) $$,
  '22023', null, 'only a bill you paid posts to your accounts'
);

-- Ben pays Asha back ₹300; she records it into her bank.
insert into ids select 'settle', public.settle_split(
  (select id from ids where name = 'group'),
  (select id from ids where name = 'ben'), (select id from ids where name = 'asha'),
  30000, '2026-12-22', 'ad000000-0000-4000-8000-0000000000a1');
select is(
  (select balance from public.account_balances where account_id = 'ad000000-0000-4000-8000-0000000000a1'),
  -60000::bigint, 'money got back comes into the account'
);
select is(
  (select net from public.split_balances where member_id = (select id from ids where name = 'ben')),
  (-30000 + 1000 - 333 + 30000)::bigint, 'Ben''s balance takes the settlement'
);

-- Ben cannot delete Asha's bill; Asha can, and its postings go.
select pg_temp.as_user('ad000000-0000-4000-8000-00000000000b');
select throws_ok(
  $$ select public.delete_split_bill((select id from ids where name = 'bill')) $$,
  '42501', null, 'only whoever added a bill deletes it'
);
select throws_ok(
  $$ select public.remove_split_member((select id from ids where name = 'chitra')) $$,
  '23503', null, 'a name with bills stays'
);
select pg_temp.as_user('ad000000-0000-4000-8000-00000000000a');
select lives_ok(
  $$ select public.delete_split_bill((select id from ids where name = 'bill')) $$,
  'Asha deletes her bill'
);
select is(
  (select balance from public.account_balances where account_id = 'ad000000-0000-4000-8000-0000000000a1'),
  30000::bigint, 'and what it posted is gone with it'
);

-- Ben leaves: his name stays for the sums, the group goes from his view.
select pg_temp.as_user('ad000000-0000-4000-8000-00000000000b');
select public.leave_split_group((select id from ids where name = 'group'));
select is((select count(*)::int from public.split_groups), 0, 'after leaving he sees nothing');
reset role;
select is((select user_id from public.split_members where id = (select id from ids where name = 'ben')),
  null, 'and his name is a name again');

-- The maker deletes it, bills, shares and all.
select pg_temp.as_user('ad000000-0000-4000-8000-00000000000a');
set local role authenticated;
select lives_ok(
  $$ select public.delete_split_group((select id from ids where name = 'group')) $$,
  'a group with bills deletes whole'
);

select * from finish();
rollback;
