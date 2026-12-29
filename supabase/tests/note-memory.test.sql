-- Paisa: the notes Add Record remembers, and the category each had last.
--
--     supabase test db

begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(5);

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token
)
select
  '00000000-0000-0000-0000-000000000000', id,
  'authenticated', 'authenticated', email,
  extensions.crypt('password123', extensions.gen_salt('bf')), now(),
  '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
  now(), now(), '', '', '', ''
from (values
  ('b9999999-0000-4000-8000-000000000001'::uuid, 'notememory1@example.com'),
  ('b9999999-0000-4000-8000-000000000002'::uuid, 'notememory2@example.com')
) as people (id, email);

insert into public.accounts (id, user_id, name, type) values
  ('b9000000-0000-4000-8000-0000000000a1', 'b9999999-0000-4000-8000-000000000001', 'Bank', 'bank'),
  ('b9000000-0000-4000-8000-0000000000a2', 'b9999999-0000-4000-8000-000000000002', 'Bank', 'bank');

insert into public.categories (id, user_id, name, kind) values
  ('b9000000-0000-4000-8000-0000000000c1', 'b9999999-0000-4000-8000-000000000001', 'NM old',    'expense'),
  ('b9000000-0000-4000-8000-0000000000c2', 'b9999999-0000-4000-8000-000000000001', 'NM new',    'expense'),
  ('b9000000-0000-4000-8000-0000000000c3', 'b9999999-0000-4000-8000-000000000001', 'NM income', 'income'),
  ('b9000000-0000-4000-8000-0000000000c4', 'b9999999-0000-4000-8000-000000000002', 'NM theirs', 'expense');

insert into public.transactions
  (user_id, type, amount, account_id, category_id, note, occurred_at)
values
  ('b9999999-0000-4000-8000-000000000001', 'expense', 100, 'b9000000-0000-4000-8000-0000000000a1', 'b9000000-0000-4000-8000-0000000000c1', 'petrol',   now() - interval '9 days'),
  ('b9999999-0000-4000-8000-000000000001', 'expense', 100, 'b9000000-0000-4000-8000-0000000000a1', 'b9000000-0000-4000-8000-0000000000c2', ' Petrol ', now() - interval '1 day'),
  ('b9999999-0000-4000-8000-000000000001', 'income',  100, 'b9000000-0000-4000-8000-0000000000a1', 'b9000000-0000-4000-8000-0000000000c3', 'Petrol',   now() - interval '2 days'),
  ('b9999999-0000-4000-8000-000000000001', 'expense', 100, 'b9000000-0000-4000-8000-0000000000a1', 'b9000000-0000-4000-8000-0000000000c1', 'Old one',  now() - interval '400 days'),
  ('b9999999-0000-4000-8000-000000000002', 'expense', 100, 'b9000000-0000-4000-8000-0000000000a2', 'b9000000-0000-4000-8000-0000000000c4', 'Secret',   now() - interval '1 day');

set local role authenticated;
set local request.jwt.claims = '{"sub":"b9999999-0000-4000-8000-000000000001","role":"authenticated"}';

select is(
  (select category_id from public.note_memory() where type = 'expense' and note = 'Petrol'),
  'b9000000-0000-4000-8000-0000000000c2'::uuid,
  'a note has the category, and the spelling, it had last'
);
select is(
  (select used from public.note_memory() where type = 'expense' and note = 'Petrol'),
  2, 'the same words in another case are one note'
);
select is(
  (select category_id from public.note_memory() where type = 'income'),
  'b9000000-0000-4000-8000-0000000000c3'::uuid,
  'the same words as income are kept apart'
);
select is(
  (select count(*)::int from public.note_memory() where note in ('Old one', 'Secret')),
  0, 'nothing over a year old, and nothing of anybody else''s'
);

set local role anon;
select throws_ok(
  'select * from public.note_memory()', '42501', null,
  'signed out, it cannot be called'
);

select * from finish();
rollback;
