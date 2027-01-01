-- Paisa: a bill remembers how it was split.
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
values (
  '00000000-0000-0000-0000-000000000000', 'af000000-0000-4000-8000-0000000000a1',
  'authenticated', 'authenticated', 'asha-how@example.com',
  extensions.crypt('password123', extensions.gen_salt('bf')), now(),
  '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
  now(), now(), '', '', '', ''
);

create temp table ids (name text primary key, id uuid);
grant all on ids to authenticated;
create function pg_temp.id(p_name text) returns uuid language sql as $$
  select id from ids where name = p_name $$;

select set_config('request.jwt.claims', json_build_object(
  'sub', 'af000000-0000-4000-8000-0000000000a1', 'role', 'authenticated')::text, true);
set local role authenticated;

insert into ids select 'group', public.create_split_group('Goa', 'Asha', array['Ben']);
insert into ids select lower(name), id from public.split_members
where group_id = pg_temp.id('group');

-- "how" is what each person's entry carries besides the amount.
create function pg_temp.shares(p_asha jsonb, p_ben jsonb) returns jsonb language sql as $$
  select jsonb_build_array(
    jsonb_build_object('member_id', pg_temp.id('asha')) || p_asha,
    jsonb_build_object('member_id', pg_temp.id('ben')) || p_ben) $$;
create function pg_temp.kept(p_bill text, p_who text) returns text language sql as $$
  select format('%s %s %s', amount, coalesce(parts::text, '-'), filled)
  from public.split_shares
  where bill_id = pg_temp.id(p_bill) and member_id = pg_temp.id(p_who) $$;

insert into ids select 'parts', public.add_split_bill(
  pg_temp.id('group'), 'Room', 30000, '2026-12-28', pg_temp.id('asha'), 'exact',
  pg_temp.shares('{"amount": 20000, "parts": 2}', '{"amount": 10000, "parts": 1}'));
select is(pg_temp.kept('parts', 'asha'), '20000 2 f', 'parts are kept beside the amount');
select is(pg_temp.kept('parts', 'ben'), '10000 1 f', 'for each person');

insert into ids select 'filled', public.add_split_bill(
  pg_temp.id('group'), 'Cab', 50000, '2026-12-28', pg_temp.id('asha'), 'exact',
  pg_temp.shares('{"amount": 40000}', '{"amount": 10000, "filled": true}'));
select is(pg_temp.kept('filled', 'ben'), '10000 - t', 'a share nobody typed says so');
select is(pg_temp.kept('filled', 'asha'), '40000 - f', 'a typed one does not');

insert into ids select 'equal', public.add_split_bill(
  pg_temp.id('group'), 'Tea', 101, '2026-12-28', pg_temp.id('asha'), 'equal',
  pg_temp.shares('{"parts": 5}', '{"filled": true}'));
select is(pg_temp.kept('equal', 'asha'), '51 - f', 'an equal split keeps neither');

select lives_ok($$
  select public.edit_split_bill(
    pg_temp.id('parts'), 'Room', 30000, '2026-12-28', pg_temp.id('asha'), 'exact',
    pg_temp.shares('{"amount": 15000}', '{"amount": 15000}'))
$$, 'an edit replaces how it was split');
select is(pg_temp.kept('parts', 'asha'), '15000 - f', 'and the old parts are gone');

select throws_ok($$
  select public.add_split_bill(
    pg_temp.id('group'), 'Bad', 300, '2026-12-28', pg_temp.id('asha'), 'exact',
    pg_temp.shares('{"amount": 200, "parts": 0}', '{"amount": 100, "parts": 1}'))
$$, '23514', null, 'nobody has no parts');
select throws_like($$
  select public.add_split_bill(
    pg_temp.id('group'), 'Bad', 300, '2026-12-28', pg_temp.id('asha'), 'exact',
    pg_temp.shares('{"amount": 200, "parts": 2}', '{"amount": 50, "parts": 1}'))
$$, '%the shares add up to%', 'the amounts still have to add up');

select * from finish();
rollback;
