-- Paisa: a backup, and a restore that only adds.
--
--     supabase test db

begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(14);

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token
)
values
  ('00000000-0000-0000-0000-000000000000', 'bb000000-0000-4000-8000-000000000001',
   'authenticated', 'authenticated', 'backup1@example.com',
   extensions.crypt('password123', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
   now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', 'bb000000-0000-4000-8000-000000000002',
   'authenticated', 'authenticated', 'backup2@example.com',
   extensions.crypt('password123', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
   now(), now(), '', '', '', '');

set local role authenticated;
set local request.jwt.claims =
  '{"sub":"bb000000-0000-4000-8000-000000000001","role":"authenticated"}';

insert into public.accounts (id, user_id, name, type)
values ('bb000000-0000-4000-8000-0000000000a1', 'bb000000-0000-4000-8000-000000000001', 'Wallet', 'cash');

insert into public.transactions (id, user_id, type, amount, account_id, category_id, payee, occurred_at)
select v.id::uuid, 'bb000000-0000-4000-8000-000000000001', 'expense', v.amount,
       'bb000000-0000-4000-8000-0000000000a1', c.id, 'Cafe', now()
from public.categories c,
     (values ('bb000000-0000-4000-8000-0000000000f1', 15000),
             ('bb000000-0000-4000-8000-0000000000f2', 25000)) as v(id, amount)
where c.user_id = 'bb000000-0000-4000-8000-000000000001' and c.kind = 'expense' and c.name = 'Food';

select public.set_transaction_tags('bb000000-0000-4000-8000-0000000000f1', array['trip']);

create temp table backup on commit drop as select public.backup_data() as doc;
grant select on backup to authenticated;

select is(
  (select jsonb_array_length(doc -> 'tables' -> 'transactions') from backup),
  2,
  'the backup holds every record'
);
select ok(
  (select not (doc -> 'tables' -> 'transactions' -> 0 ? 'user_id') from backup),
  'and no user id'
);

select is(
  (select (public.restore_backup(doc) ->> 'transactions')::int from backup),
  0,
  'restoring onto itself adds nothing'
);

-- One record deleted, one edited since: the deleted one comes back, the
-- edited one keeps its edit.
delete from public.transactions where id = 'bb000000-0000-4000-8000-0000000000f2';
update public.transactions set amount = 99900 where id = 'bb000000-0000-4000-8000-0000000000f1';

select is(
  (select (public.restore_backup(doc) ->> 'transactions')::int from backup),
  1,
  'a deleted record is put back'
);
select is(
  (select amount from public.transactions where id = 'bb000000-0000-4000-8000-0000000000f1'),
  99900::bigint,
  'and one edited since is not overwritten'
);

-- The second user restores the first one's backup: their own Food, a
-- fresh id for every row the first user still has.
set local request.jwt.claims =
  '{"sub":"bb000000-0000-4000-8000-000000000002","role":"authenticated"}';

select lives_ok(
  $$select public.restore_backup(doc) from backup$$,
  'a backup restores into another account'
);
select is(
  (select count(*)::int from public.transactions),
  2,
  'with every record'
);
select is(
  (select count(distinct category_id)::int from public.transactions t
   join public.categories c on c.id = t.category_id and c.name = 'Food'),
  1,
  'on that account''s own Food, not a second one'
);
select is(
  (select count(*)::int from public.categories where name = 'Food' and kind = 'expense'),
  1,
  'so there is still one Food'
);
select is(
  (select count(*)::int from public.transaction_tags tt join public.tags g on g.id = tt.tag_id where g.name = 'trip'),
  1,
  'tags come with their records'
);

select is(
  (select public.restore_backup(doc) -> 'transactions' from backup),
  '0'::jsonb,
  'restoring it again into that account adds nothing'
);
select is(
  (select count(*)::int from public.accounts where name = 'Wallet'),
  1,
  'not even a second account'
);

-- The first user deletes their records, freeing the original ids. The
-- second restoring again still adds nothing: those are rows it has.
set local request.jwt.claims =
  '{"sub":"bb000000-0000-4000-8000-000000000001","role":"authenticated"}';
delete from public.transactions;
set local request.jwt.claims =
  '{"sub":"bb000000-0000-4000-8000-000000000002","role":"authenticated"}';
select is(
  (select public.restore_backup(doc) -> 'transactions' from backup),
  '0'::jsonb,
  'nor once the original ids are free again'
);

update profiles set currency_code = 'USD' where id = 'bb000000-0000-4000-8000-000000000002';
select throws_ok(
  $$select public.restore_backup(doc) from backup$$,
  '22023', 'backup is in another currency',
  'a backup in another currency is refused'
);

select * from finish();
rollback;
