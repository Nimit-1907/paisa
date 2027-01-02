-- Paisa: shared groups whose figures stay right.
--
--     supabase test db

begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(34);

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
  ('af000000-0000-4000-8000-00000000000a'::uuid, 'asha-safe@example.com'),
  ('af000000-0000-4000-8000-00000000000b'::uuid, 'ben-safe@example.com'),
  ('af000000-0000-4000-8000-00000000000c'::uuid, 'chitra-safe@example.com')
) as u(id, email);

create function pg_temp.act_as(p_letter text)
returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object(
    'sub', 'af000000-0000-4000-8000-00000000000' || p_letter, 'role', 'authenticated')::text, true);
$$;

create temp table ids (name text primary key, id uuid);
grant all on ids to authenticated;
create function pg_temp.id(p_name text) returns uuid language sql as $$
  select id from ids where name = p_name $$;

-- A bill between the three, however it is asked for.
create function pg_temp.bill(
  p_note text, p_amount bigint, p_on date, p_payer text,
  p_client uuid default null, p_check boolean default false, p_account uuid default null
) returns uuid language sql as $$
  select public.add_split_bill(
    pg_temp.id('group'), p_note, p_amount, p_on, pg_temp.id(p_payer), 'equal',
    (select jsonb_agg(jsonb_build_object('member_id', id) order by name)
     from ids where name in ('asha', 'ben', 'chitra')),
    p_account, case when p_account is null then null else pg_temp.id('food') end,
    null, p_client, p_check)
$$;
create function pg_temp.change(p_bill text, p_amount bigint, p_version integer, p_account uuid default null)
returns void language sql as $$
  select public.edit_split_bill(
    pg_temp.id(p_bill), 'Changed', p_amount, '2026-12-20', pg_temp.id('ben'), 'equal',
    (select jsonb_agg(jsonb_build_object('member_id', id) order by name)
     from ids where name in ('asha', 'ben', 'chitra')),
    p_account, null, null, p_version)
$$;

set local role authenticated;

select pg_temp.act_as('a');
insert into public.accounts (id, user_id, name, type)
values ('af000000-0000-4000-8000-0000000000a1', 'af000000-0000-4000-8000-00000000000a', 'Bank', 'bank');
insert into ids select 'food', id from public.categories
  where user_id = 'af000000-0000-4000-8000-00000000000a' and kind = 'expense' limit 1;
insert into ids select 'group', public.create_split_group('Goa trip', 'Asha', array['Ben', 'Chitra', 'Dev']);
insert into ids select lower(name), id from public.split_members where group_id = pg_temp.id('group');
create temp table token on commit drop as
  select invite_token from public.split_groups where id = pg_temp.id('group');
grant select on token to authenticated;

select throws_ok(
  $$ select public.leave_split_group(pg_temp.id('group')) $$,
  '42501', null, 'the only one who uses Paisa deletes the group rather than leaving'
);

select pg_temp.act_as('c');
select public.join_split_group((select invite_token from token), pg_temp.id('chitra'));
select pg_temp.act_as('b');
select public.join_split_group((select invite_token from token), pg_temp.id('ben'));
select ok((select joined_at is not null from public.split_members where id = pg_temp.id('ben')),
  'joining is dated');
select ok((select joined_at is null from public.split_members where id = pg_temp.id('dev')),
  'a name only is not');

-- Sent twice, saved once.
select pg_temp.act_as('a');
insert into ids select 'dinner', pg_temp.bill('Dinner', 90000, '2026-12-20', 'ben',
  'af000000-0000-4000-8000-0000000000f1');
select is(
  pg_temp.bill('Dinner', 90000, '2026-12-20', 'ben', 'af000000-0000-4000-8000-0000000000f1', true),
  pg_temp.id('dinner'), 'the same save again returns the bill already there'
);
select is((select count(*)::int from public.split_bills), 1, 'and there is one bill');

-- Looks like another: asked about, and never blocked.
select throws_ok(
  $$ select pg_temp.bill('Food', 90000, '2026-12-22', 'asha', null, true) $$,
  'PDUPE', 'looks the same as Dinner', 'the same amount two days later is asked about'
);
select lives_ok(
  $$ select pg_temp.bill('Hotel', 90000, '2026-12-23', 'asha', null, true) $$,
  'three days later is not'
);
select lives_ok(
  $$ select pg_temp.bill('Food', 90000, '2026-12-22', 'asha') $$,
  'and it saves when it is meant'
);
select throws_ok(
  $$ select pg_temp.bill('Food', 0, '2026-12-22', 'asha', null, true) $$,
  '22023', null, 'the check does not let a zero through'
);

-- One payment, recorded by both people.
insert into ids select 'paid', public.settle_split(
  pg_temp.id('group'), pg_temp.id('chitra'), pg_temp.id('ben'), 30000, '2026-12-24',
  p_client_id => 'af000000-0000-4000-8000-0000000000f2', p_check => true);
select pg_temp.act_as('b');
select throws_ok(
  $$ select public.settle_split(pg_temp.id('group'), pg_temp.id('chitra'), pg_temp.id('ben'),
       30000, '2026-12-24', p_check => true) $$,
  'PDUPE', null, 'the other person recording it is asked first'
);
select lives_ok(
  $$ select public.settle_split(pg_temp.id('group'), pg_temp.id('ben'), pg_temp.id('chitra'),
       30000, '2026-12-24', p_check => true) $$,
  'the other way round is another payment'
);
select is(
  public.settle_split(pg_temp.id('group'), pg_temp.id('chitra'), pg_temp.id('ben'), 30000,
    '2026-12-24', p_client_id => 'af000000-0000-4000-8000-0000000000f2'),
  pg_temp.id('paid'), 'a payment sent twice is saved once'
);

-- Who may change what. Asha added Dinner, Ben paid it, Chitra did neither.
select pg_temp.act_as('c');
select throws_ok($$ select pg_temp.change('dinner', 60000, 1) $$,
  '42501', null, 'somebody who only shares a bill cannot change it');
select throws_ok($$ select public.delete_split_bill(pg_temp.id('dinner')) $$,
  '42501', null, 'or delete it');
select pg_temp.act_as('b');
select lives_ok($$ select pg_temp.change('dinner', 60000, 1) $$, 'whoever paid it can');
select is(
  (select amount || ' v' || version || ' ' || (changed_by = pg_temp.id('ben'))
   from public.split_bills where id = pg_temp.id('dinner')),
  '60000 v2 true', 'and it says who, with a new version'
);
select is(
  (select sum(amount)::bigint from public.split_shares where bill_id = pg_temp.id('dinner')),
  60000::bigint, 'the shares add up again'
);
select pg_temp.act_as('a');
select throws_ok($$ select pg_temp.change('dinner', 70000, 1) $$,
  'PSTAL', null, 'an edit of the version before is refused');
select is((select amount from public.split_bills where id = pg_temp.id('dinner')), 60000::bigint,
  'and nothing is written over');
select lives_ok($$ select pg_temp.change('dinner', 60000, null) $$,
  'an app that knows no versions still edits');

-- Ben's own records are his. He adds a bill he paid and posts it.
select pg_temp.act_as('b');
insert into public.accounts (id, user_id, name, type)
values ('af000000-0000-4000-8000-0000000000b1', 'af000000-0000-4000-8000-00000000000b', 'Cash', 'cash');
update ids set id = (select id from public.categories
  where user_id = 'af000000-0000-4000-8000-00000000000b' and kind = 'expense' limit 1)
where name = 'food';
insert into ids select 'fuel', pg_temp.bill('Fuel', 30000, '2026-12-10', 'ben', null, false,
  'af000000-0000-4000-8000-0000000000b1');
select pg_temp.act_as('a');
select throws_ok($$ select pg_temp.change('fuel', 60000, 1) $$,
  '42501', null, 'the maker cannot change a bill in somebody else''s records');
select throws_ok($$ select public.delete_split_bill(pg_temp.id('fuel')) $$,
  '42501', null, 'or delete it');
select throws_ok(
  $$ select public.remove_split_member(pg_temp.id('asha')) $$,
  '42501', null, 'nobody removes themselves'
);

-- Removing somebody who joined.
select pg_temp.act_as('c');
select throws_ok($$ select public.remove_split_member(pg_temp.id('ben')) $$,
  '42501', null, 'only the maker removes a person who joined');
select pg_temp.act_as('a');
create temp table before on commit drop as
  select member_id, net from public.split_balances where group_id = pg_temp.id('group');
grant select on before to authenticated;
select lives_ok($$ select public.remove_split_member(pg_temp.id('ben')) $$, 'the maker can');
select is(
  (select count(*)::int from public.split_balances b join before using (member_id)
   where b.net <> before.net),
  0, 'and nobody''s balance moves'
);
select isnt((select invite_token from public.split_groups where id = pg_temp.id('group')),
  (select invite_token from token), 'the old link stops working');
select lives_ok($$ select pg_temp.change('fuel', 60000, 1) $$,
  'once they are gone their bill can be put right');
select pg_temp.act_as('b');
select is(
  (select sum(amount)::bigint from public.transactions
   where account_id = 'af000000-0000-4000-8000-0000000000b1'),
  10000::bigint, 'their own records stay as they were'
);

-- The maker deletes their account: the group is Chitra's now.
select pg_temp.act_as('a');
select public.delete_own_account();
select pg_temp.act_as('c');
select is(
  (select user_id from public.split_groups where id = pg_temp.id('group')),
  'af000000-0000-4000-8000-00000000000c'::uuid,
  'the group passes on when its maker''s account goes'
);
select is(
  (select sum(net)::bigint from public.split_balances where group_id = pg_temp.id('group')),
  0::bigint, 'and still balances'
);
select lives_ok($$ select public.delete_split_bill(pg_temp.id('dinner')) $$,
  'a bill whose adder is gone can still be deleted');

-- The maker leaving passes it on too, to whoever joined first.
reset role;
update public.split_members set user_id = 'af000000-0000-4000-8000-00000000000b'
where id = pg_temp.id('ben');
set local role authenticated;
select public.leave_split_group(pg_temp.id('group'));
select pg_temp.act_as('b');
select is(
  (select user_id from public.split_groups where id = pg_temp.id('group')),
  'af000000-0000-4000-8000-00000000000b'::uuid, 'or when they leave'
);

-- The last account to go takes the group with it: nobody could open it.
select public.delete_own_account();
reset role;
select is((select count(*)::int from public.split_groups where id = pg_temp.id('group')), 0,
  'the last person''s account takes it');

select * from finish();
rollback;
