-- Paisa: records deleted and put back whole.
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
values
  ('00000000-0000-0000-0000-000000000000', 'b1000000-0000-4000-8000-000000000001',
   'authenticated', 'authenticated', 'bulk1@example.com',
   extensions.crypt('password123', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
   now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', 'b1000000-0000-4000-8000-000000000002',
   'authenticated', 'authenticated', 'bulk2@example.com',
   extensions.crypt('password123', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
   now(), now(), '', '', '', '');

set local role authenticated;
set local request.jwt.claims =
  '{"sub":"b1000000-0000-4000-8000-000000000001","role":"authenticated"}';

insert into public.accounts (id, user_id, name, type)
values ('b1000000-0000-4000-8000-0000000000a1', 'b1000000-0000-4000-8000-000000000001', 'Wallet', 'cash');

insert into public.transactions (id, user_id, type, amount, account_id, category_id, payee, occurred_at)
select v.id::uuid, 'b1000000-0000-4000-8000-000000000001', 'expense', 1000,
       'b1000000-0000-4000-8000-0000000000a1', c.id, 'Shop', now()
from public.categories c,
     (values ('b1000000-0000-4000-8000-0000000000f1'),
             ('b1000000-0000-4000-8000-0000000000f2'),
             ('b1000000-0000-4000-8000-0000000000f3')) as v(id)
where c.user_id = 'b1000000-0000-4000-8000-000000000001' and c.kind = 'expense' and c.name = 'Food';

select public.set_transaction_tags('b1000000-0000-4000-8000-0000000000f1', array['trip']);

create temp table gone on commit drop as
select public.delete_transactions(array[
  'b1000000-0000-4000-8000-0000000000f1',
  'b1000000-0000-4000-8000-0000000000f2'
]::uuid[]) as rows;
grant select on gone to authenticated;

select is((select jsonb_array_length(rows) from gone), 2, 'two records come back from the delete');
select is((select count(*)::int from public.transactions), 1, 'and two are gone');

select is((select public.restore_transactions(rows) from gone), 2, 'Undo puts both back');
select is(
  (select payee from public.transactions where id = 'b1000000-0000-4000-8000-0000000000f1'),
  'Shop',
  'with their payee'
);
select is(
  (select count(*)::int from public.transaction_tags where transaction_id = 'b1000000-0000-4000-8000-0000000000f1'),
  1,
  'and their tags'
);


insert into public.accounts (id, user_id, name, type)
values ('b1000000-0000-4000-8000-0000000000a2', 'b1000000-0000-4000-8000-000000000001', 'Bank', 'bank');

select is(
  public.move_transactions(
    array['b1000000-0000-4000-8000-0000000000f1', 'b1000000-0000-4000-8000-0000000000f2']::uuid[],
    'b1000000-0000-4000-8000-0000000000a2'
  ) ->> 'moved',
  '2',
  'records move to another account'
);
select is(
  (select count(*)::int from public.transactions where account_id = 'b1000000-0000-4000-8000-0000000000a2'),
  2,
  'and are there'
);

update public.accounts set archived = true where id = 'b1000000-0000-4000-8000-0000000000a1';
select is(
  public.return_transactions(jsonb_build_array(
    jsonb_build_object('id', 'b1000000-0000-4000-8000-0000000000f1', 'account_id', 'b1000000-0000-4000-8000-0000000000a1'),
    jsonb_build_object('id', 'b1000000-0000-4000-8000-0000000000f2', 'account_id', 'b1000000-0000-4000-8000-0000000000a1')
  )),
  2,
  'Undo sends both back, to an account archived since'
);

-- Another user can neither delete these nor see them come back.
set local request.jwt.claims =
  '{"sub":"b1000000-0000-4000-8000-000000000002","role":"authenticated"}';
select is(
  (select jsonb_array_length(public.delete_transactions(array['b1000000-0000-4000-8000-0000000000f3']::uuid[]))),
  0,
  'someone else''s records are not deleted'
);

select * from finish();
rollback;
