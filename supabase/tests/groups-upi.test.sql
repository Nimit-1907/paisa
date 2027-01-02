-- Paisa: a UPI ID beside a name in a group.
--
--     supabase test db

begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(12);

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
  ('cf000000-0000-4000-8000-00000000000a'::uuid, 'asha-upi@example.com'),
  ('cf000000-0000-4000-8000-00000000000b'::uuid, 'ben-upi@example.com'),
  ('cf000000-0000-4000-8000-00000000000e'::uuid, 'outsider-upi@example.com')
) as u(id, email);

create function pg_temp.act_as(p_letter text)
returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object(
    'sub', 'cf000000-0000-4000-8000-00000000000' || p_letter, 'role', 'authenticated')::text, true);
$$;
create temp table ids (name text primary key, id uuid);
grant all on ids to authenticated;
create function pg_temp.id(p_name text) returns uuid language sql as $$
  select id from ids where name = p_name $$;
create function pg_temp.upi(p_name text) returns text language sql as $$
  select upi_id from public.split_members where id = pg_temp.id(p_name) $$;

set local role authenticated;
select pg_temp.act_as('a');
insert into ids select 'group', public.create_split_group('Goa trip', 'Asha', array['Ben', 'Dev']);
insert into ids select lower(name), id from public.split_members where group_id = pg_temp.id('group');
create temp table token on commit drop as
  select invite_token from public.split_groups where id = pg_temp.id('group');
grant select on token to authenticated;

select public.set_split_upi(pg_temp.id('asha'), ' asha.k@okaxis ');
select is(pg_temp.upi('asha'), 'asha.k@okaxis', 'you set your own');
select public.set_split_upi(pg_temp.id('ben'), 'wrong@ybl');
select is(pg_temp.upi('ben'), 'wrong@ybl', 'and one for a name only');
select throws_ok($$ select public.set_split_upi(pg_temp.id('dev'), 'not a upi id') $$,
  '23514', null, 'it has to look like one');
select throws_ok($$ update public.split_members set upi_id = 'x@ybl' $$,
  '42501', null, 'the table is not open to change');

select pg_temp.act_as('e');
select throws_ok($$ select public.set_split_upi(pg_temp.id('dev'), 'mine@ybl') $$,
  '42501', null, 'not from outside the group');
select is(pg_temp.upi('asha'), null, 'nor can it be read from there');

select pg_temp.act_as('b');
select public.join_split_group((select invite_token from token), pg_temp.id('ben'));
select is(pg_temp.upi('ben'), null, 'joining, what others typed for you goes');
select is(pg_temp.upi('asha'), 'asha.k@okaxis', 'the group can read the rest');
select throws_ok($$ select public.set_split_upi(pg_temp.id('asha'), 'ben@ybl') $$,
  '42501', null, 'nobody changes another person''s');
select public.set_split_upi(pg_temp.id('ben'), 'ben@ybl');
select public.set_split_upi(pg_temp.id('ben'), '');
select is(pg_temp.upi('ben'), null, 'blank takes it away');
select public.set_split_upi(pg_temp.id('ben'), 'ben@ybl');
select public.leave_split_group(pg_temp.id('group'));
select pg_temp.act_as('a');
select is(pg_temp.upi('ben'), null, 'leaving, yours goes with you');
select is(pg_temp.upi('asha'), 'asha.k@okaxis', 'and nobody else''s');

select * from finish();
rollback;
