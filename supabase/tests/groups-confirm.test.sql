-- Paisa: a payment in a group is confirmed by whoever got it.
--
--     supabase test db

begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select no_plan();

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
  ('bf000000-0000-4000-8000-00000000000a'::uuid, 'asha-confirm@example.com'),
  ('bf000000-0000-4000-8000-00000000000b'::uuid, 'ben-confirm@example.com'),
  ('bf000000-0000-4000-8000-00000000000c'::uuid, 'chitra-confirm@example.com'),
  ('bf000000-0000-4000-8000-00000000000e'::uuid, 'outsider-confirm@example.com')
) as u(id, email);

create function pg_temp.act_as(p_letter text)
returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object(
    'sub', 'bf000000-0000-4000-8000-00000000000' || p_letter, 'role', 'authenticated')::text, true);
$$;

create temp table ids (name text primary key, id uuid);
grant all on ids to authenticated;
create function pg_temp.id(p_name text) returns uuid language sql as $$
  select id from ids where name = p_name $$;
create function pg_temp.pay(
  p_from text, p_to text, p_amount bigint, p_account text default null,
  p_check boolean default false, p_on date default '2026-12-20'
) returns uuid language sql as $$
  select public.settle_split(
    pg_temp.id('group'), pg_temp.id(p_from), pg_temp.id(p_to), p_amount, p_on,
    pg_temp.id(p_account), pg_temp.id(p_account || '-food'), null, null, p_check)
$$;
create function pg_temp.state(p_name text) returns text language sql as $$
  select state from public.split_settlements where id = pg_temp.id(p_name) $$;
create function pg_temp.net(p_name text) returns bigint language sql as $$
  select net from public.split_balances where member_id = pg_temp.id(p_name) $$;
-- What the caller's own records hold, as "spent/lent/got back".
create function pg_temp.mine() returns text language sql as $$
  select (select coalesce(sum(amount), 0) from public.transactions)
    || '/' || (select coalesce(sum(amount), 0) from public.debt_movements where kind = 'lent')
    || '/' || (select coalesce(sum(amount), 0) from public.debt_movements where kind = 'got_back') $$;

set local role authenticated;

select pg_temp.act_as('a');
insert into public.accounts (id, user_id, name, type) values
  ('bf000000-0000-4000-8000-0000000000a1', 'bf000000-0000-4000-8000-00000000000a', 'Bank', 'bank');
insert into ids values ('asha-bank', 'bf000000-0000-4000-8000-0000000000a1');
insert into ids select 'asha-bank-food', id from public.categories
  where user_id = 'bf000000-0000-4000-8000-00000000000a' and kind = 'expense' limit 1;
insert into ids select 'group', public.create_split_group('Goa trip', 'Asha', array['Ben', 'Chitra', 'Dev']);
insert into ids select lower(name), id from public.split_members where group_id = pg_temp.id('group');
create temp table token on commit drop as
  select invite_token from public.split_groups where id = pg_temp.id('group');
grant select on token to authenticated;
select pg_temp.act_as('b');
select public.join_split_group((select invite_token from token), pg_temp.id('ben'));
insert into public.accounts (id, user_id, name, type) values
  ('bf000000-0000-4000-8000-0000000000b1', 'bf000000-0000-4000-8000-00000000000b', 'Bank', 'bank');
insert into ids values ('ben-bank', 'bf000000-0000-4000-8000-0000000000b1');
insert into ids select 'ben-bank-food', id from public.categories
  where user_id = 'bf000000-0000-4000-8000-00000000000b' and kind = 'expense' limit 1;
select pg_temp.act_as('c');
select public.join_split_group((select invite_token from token), pg_temp.id('chitra'));

-- Asha paid 2,000 for four: each of the others owes 500.
select pg_temp.act_as('a');
select public.add_split_bill(pg_temp.id('group'), 'Hotel', 200000, '2026-12-19', pg_temp.id('asha'), 'equal',
  (select jsonb_agg(jsonb_build_object('member_id', id)) from ids
   where name in ('asha', 'ben', 'chitra', 'dev')));

-- Ben says he paid, from his bank.
select pg_temp.act_as('b');
insert into ids select 'p1', pg_temp.pay('ben', 'asha', 50000, 'ben-bank');
select is(pg_temp.state('p1'), 'waiting', 'money you say you paid waits for whoever got it');
select is(pg_temp.net('ben'), -50000::bigint, 'and no balance moves yet');
select is(pg_temp.mine(), '50000/0/0', 'though it has left your own account');
select throws_ok($$ select public.answer_split_settlement(pg_temp.id('p1'), true) $$,
  '42501', null, 'you cannot confirm your own');
select pg_temp.act_as('c');
select throws_ok($$ select public.answer_split_settlement(pg_temp.id('p1'), true) $$,
  '42501', null, 'nor can somebody else in the group');
select pg_temp.act_as('e');
select throws_ok($$ select public.answer_split_settlement(pg_temp.id('p1'), true) $$,
  '42501', null, 'nor somebody outside it');
select throws_ok($$ select public.resend_split_settlement(pg_temp.id('p1')) $$,
  '42501', null, 'who cannot ask again either');
select throws_ok($$ select public.unpost_split_settlement(pg_temp.id('p1')) $$,
  '42501', null, 'or touch it');

-- Not yet, ask again, got it.
select pg_temp.act_as('a');
select public.answer_split_settlement(pg_temp.id('p1'), false);
select is(pg_temp.state('p1'), 'refused', 'not yet');
select is(pg_temp.net('ben'), -50000::bigint, 'a refused payment does not count');
select throws_ok($$ select public.resend_split_settlement(pg_temp.id('p1')) $$,
  '42501', null, 'only the payer asks again');
select pg_temp.act_as('b');
select is(pg_temp.mine(), '50000/0/0', 'a refusal never touches the payer''s records');
select public.resend_split_settlement(pg_temp.id('p1'));
select is(pg_temp.state('p1'), 'waiting', 'asked again');
select pg_temp.act_as('a');
select throws_ok(
  $$ select public.answer_split_settlement(pg_temp.id('p1'), true, pg_temp.id('ben-bank')) $$,
  '22023', null, 'it does not go into somebody else''s account');
select public.answer_split_settlement(pg_temp.id('p1'), true, pg_temp.id('asha-bank'));
select is(pg_temp.state('p1'), 'confirmed', 'got it');
select is(pg_temp.net('ben'), 0::bigint, 'now it counts');
select is(pg_temp.net('asha'), 100000::bigint, 'on both sides');
select is(pg_temp.mine(), '0/0/50000', 'and it is in the receiver''s account');
select public.answer_split_settlement(pg_temp.id('p1'), true, pg_temp.id('asha-bank'));
select is(pg_temp.mine(), '0/0/50000', 'got it twice is got once');
select throws_ok($$ select public.answer_split_settlement(pg_temp.id('p1'), false) $$,
  '22023', null, 'and it is not taken back by not yet');

-- It is in both their records, so neither deletes it alone.
select throws_ok($$ select public.delete_split_settlement(pg_temp.id('p1')) $$,
  '42501', null, 'the receiver cannot delete what the payer has in their records');
select pg_temp.act_as('b');
select throws_ok($$ select public.delete_split_settlement(pg_temp.id('p1')) $$,
  '42501', null, 'or the payer, what the receiver has in theirs');
select public.unpost_split_settlement(pg_temp.id('p1'));
select is(pg_temp.mine(), '0/0/0', 'each takes it out of their own');
select is(pg_temp.state('p1'), 'confirmed', 'and it stays in the group');
select pg_temp.act_as('a');
select is(pg_temp.mine(), '0/0/50000', 'the other''s are left alone');
select public.delete_split_settlement(pg_temp.id('p1'));
select is(pg_temp.mine(), '0/0/0', 'then it is deleted, from the records too');
select is(pg_temp.net('ben'), -50000::bigint, 'and is owed again');

-- Both record the same payment: the receiver's is the answer.
select pg_temp.act_as('b');
insert into ids select 'p2', pg_temp.pay('ben', 'asha', 50000);
select pg_temp.act_as('a');
select is(pg_temp.pay('ben', 'asha', 50000, 'asha-bank', true, '2026-12-28'), pg_temp.id('p2'),
  'recording what the payer already said confirms it');
select is((select count(*)::int from public.split_settlements), 1, 'and adds no second');
select is(pg_temp.state('p2') || ' ' || pg_temp.mine(), 'confirmed 0/0/50000', 'with its records');
select pg_temp.act_as('b');
select throws_ok($$ select pg_temp.pay('ben', 'asha', 50000, null, true) $$,
  'PDUPE', null, 'the payer recording it after that is asked');

-- The same answer sent twice, after one that never came back.
insert into ids select 'p9', pg_temp.pay('ben', 'asha', 700);
select pg_temp.act_as('a');
create function pg_temp.again() returns uuid language sql as $$
  select public.settle_split(pg_temp.id('group'), pg_temp.id('ben'), pg_temp.id('asha'), 700,
    '2026-12-20', p_client_id => 'bf000000-0000-4000-8000-0000000000f9', p_check => true) $$;
select is(pg_temp.again(), pg_temp.id('p9'), 'an answer is known by its own save');
select is(pg_temp.again(), pg_temp.id('p9'), 'so sent again it is not another payment');
select public.delete_split_settlement(pg_temp.id('p9'));

-- Nobody to ask: confirmed at once.
select pg_temp.act_as('a');
insert into ids select 'p3', pg_temp.pay('dev', 'asha', 10000);
select is(pg_temp.state('p3'), 'confirmed', 'money you got is confirmed at once');
select pg_temp.act_as('c');
insert into ids select 'p4', pg_temp.pay('chitra', 'dev', 10000);
select is(pg_temp.state('p4'), 'confirmed', 'so is money paid to a name only');
-- Somebody else between two people.
insert into ids select 'p5', pg_temp.pay('dev', 'asha', 20000);
select is(pg_temp.state('p5'), 'waiting', 'a third person''s word waits for the receiver');
select pg_temp.act_as('b');
select throws_ok($$ select public.delete_split_settlement(pg_temp.id('p5')) $$,
  '42501', null, 'somebody with no part in it cannot delete it');

-- More than was owed: the rest is money lent. Chitra owes 500 - 100 = 400.
select pg_temp.act_as('c');
insert into public.accounts (id, user_id, name, type) values
  ('bf000000-0000-4000-8000-0000000000c1', 'bf000000-0000-4000-8000-00000000000c', 'Bank', 'bank');
insert into ids values ('c-bank', 'bf000000-0000-4000-8000-0000000000c1');
insert into ids select 'c-bank-food', id from public.categories
  where user_id = 'bf000000-0000-4000-8000-00000000000c' and kind = 'expense' limit 1;
insert into ids select 'p6', pg_temp.pay('chitra', 'asha', 60000, 'c-bank');
select is(pg_temp.mine(), '40000/20000/0', 'what was owed is spending and the rest is lent');
insert into ids select 'p7', public.settle_split(pg_temp.id('group'), pg_temp.id('chitra'),
  pg_temp.id('asha'), 5000, '2026-12-21', pg_temp.id('c-bank'));
select is(pg_temp.mine(), '40000/25000/0',
  'one that waits is already counted as paid, and money lent needs no category');
select public.delete_split_settlement(pg_temp.id('p7'));
select public.delete_split_settlement(pg_temp.id('p6'));
select is(pg_temp.mine(), '0/0/0', 'deleting it takes both parts out');

-- The receiver goes while it waits: whoever looks after the group answers.
insert into ids select 'p8', pg_temp.pay('chitra', 'ben', 1000);
select pg_temp.act_as('b');
select public.leave_split_group(pg_temp.id('group'));
select pg_temp.act_as('c');
select throws_ok($$ select public.answer_split_settlement(pg_temp.id('p8'), true) $$,
  '42501', null, 'not just anybody');
select pg_temp.act_as('a');
select throws_ok(
  $$ select public.answer_split_settlement(pg_temp.id('p8'), true, pg_temp.id('asha-bank')) $$,
  '22023', null, 'and not into their own account');
select lives_ok($$ select public.answer_split_settlement(pg_temp.id('p8'), true) $$,
  'whoever looks after the group can');
select is((select sum(net)::bigint from public.split_balances where group_id = pg_temp.id('group')),
  0::bigint, 'and the group still balances');

reset role;
select is(
  (select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public'
     and p.proname in ('split_owes', 'split_post_got_back', 'split_lock_settlement', 'split_unpost_settlement')
     and has_function_privilege('authenticated', p.oid, 'execute')),
  0, 'the helpers are not open to the app');

select * from finish();
rollback;
