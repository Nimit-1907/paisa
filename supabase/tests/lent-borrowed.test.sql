-- Paisa: money lent to and borrowed from people.
--
--     supabase test db

begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(25);

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token
)
values
  ('00000000-0000-0000-0000-000000000000', 'de170000-0000-4000-8000-000000000001',
   'authenticated', 'authenticated', 'lender@example.com',
   extensions.crypt('password123', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now(), '', '', '', ''),
  ('00000000-0000-0000-0000-000000000000', 'de170000-0000-4000-8000-000000000002',
   'authenticated', 'authenticated', 'other-lender@example.com',
   extensions.crypt('password123', extensions.gen_salt('bf')), now(),
   '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb, now(), now(), '', '', '', '');

insert into public.accounts (id, user_id, name, type, initial_balance)
values ('de000000-0000-4000-8000-0000000000b2', 'de170000-0000-4000-8000-000000000002', 'Theirs', 'bank', 0);

set local role authenticated;
set local request.jwt.claims =
  '{"sub":"de170000-0000-4000-8000-000000000001","role":"authenticated"}';

insert into public.accounts (id, user_id, name, type, initial_balance)
values ('de000000-0000-4000-8000-0000000000b1', 'de170000-0000-4000-8000-000000000001', 'Bank', 'bank', 1000000);

insert into public.people (id, user_id, name)
values ('de000000-0000-4000-8000-0000000000a1', 'de170000-0000-4000-8000-000000000001', 'Rahul'),
       ('de000000-0000-4000-8000-0000000000a2', 'de170000-0000-4000-8000-000000000001', 'Priya');

select throws_ok(
  $$insert into public.people (user_id, name)
    values ('de170000-0000-4000-8000-000000000001', ' rahul ')$$,
  '23505', null,
  'one person per name, whatever the case'
);

-- Lent Rahul ₹1,200 from the bank, due 15 Jan; borrowed ₹800 from Priya.
insert into public.debt_movements (user_id, person_id, kind, amount, account_id, occurred_at, due_on)
values
  ('de170000-0000-4000-8000-000000000001', 'de000000-0000-4000-8000-0000000000a1', 'lent', 120000,
   'de000000-0000-4000-8000-0000000000b1', '2026-12-01T10:00:00Z', '2027-01-15'),
  ('de170000-0000-4000-8000-000000000001', 'de000000-0000-4000-8000-0000000000a2', 'borrowed', 80000,
   'de000000-0000-4000-8000-0000000000b1', '2026-12-02T10:00:00Z', null);

select is(
  (select balance from public.account_balances where account_id = 'de000000-0000-4000-8000-0000000000b1'),
  (1000000 - 120000 + 80000)::bigint,
  'lending takes money out of the account, borrowing puts it in'
);

select is(
  (select owed from public.people_balances where person_id = 'de000000-0000-4000-8000-0000000000a1'),
  120000::bigint,
  'Rahul owes what he was lent'
);

select is(
  (select owed from public.people_balances where person_id = 'de000000-0000-4000-8000-0000000000a2'),
  -80000::bigint,
  'and Priya is owed, below zero'
);

select is(
  (select due_on from public.people_balances where person_id = 'de000000-0000-4000-8000-0000000000a1'),
  '2027-01-15'::date,
  'the due date travels with what is still owed'
);

-- Rahul pays ₹500 back; then the rest.
insert into public.debt_movements (user_id, person_id, kind, amount, account_id, occurred_at)
values ('de170000-0000-4000-8000-000000000001', 'de000000-0000-4000-8000-0000000000a1', 'got_back', 50000,
        'de000000-0000-4000-8000-0000000000b1', '2026-12-10T10:00:00Z');

select is(
  (select owed from public.people_balances where person_id = 'de000000-0000-4000-8000-0000000000a1'),
  70000::bigint,
  'a part settlement leaves the rest'
);

insert into public.debt_movements (user_id, person_id, kind, amount, account_id, occurred_at)
values ('de170000-0000-4000-8000-000000000001', 'de000000-0000-4000-8000-0000000000a1', 'got_back', 70000,
        'de000000-0000-4000-8000-0000000000b1', '2026-12-11T10:00:00Z');

select is(
  (select array[owed::text, coalesce(due_on::text, 'none')] from public.people_balances
    where person_id = 'de000000-0000-4000-8000-0000000000a1'),
  array['0', 'none'],
  'settled: nothing owed and no due date'
);

select is(
  (select balance from public.account_balances where account_id = 'de000000-0000-4000-8000-0000000000b1'),
  (1000000 + 80000)::bigint,
  'and the bank has its money back'
);

select is(
  (select transaction_count from public.account_usage where account_id = 'de000000-0000-4000-8000-0000000000b1'),
  4,
  'an account with lending on it is in use, so it cannot be deleted'
);

select throws_ok(
  $$insert into public.debt_movements (user_id, person_id, kind, amount, account_id, occurred_at)
    values ('de170000-0000-4000-8000-000000000001', 'de000000-0000-4000-8000-0000000000a1', 'lent', 100,
            'de000000-0000-4000-8000-0000000000b2', now())$$,
  '42501', null,
  'money cannot move through someone else''s account'
);

select is(
  (select balance from public.balance_series('2026-12-01', '2026-12-02', 'day', 'de000000-0000-4000-8000-0000000000b1')
    order by bucket_start desc limit 1),
  (1000000 - 120000 + 80000)::bigint,
  'the Analysis balance line counts them too'
);

-- Settling Priya through the function: it knows who owes whom.
select is(
  public.settle_debt('de000000-0000-4000-8000-0000000000a2', 30000, 'de000000-0000-4000-8000-0000000000b1'),
  50000::bigint,
  'settling part of what you owe leaves the rest'
);

select throws_ok(
  $$select public.settle_debt('de000000-0000-4000-8000-0000000000a2', 60000, 'de000000-0000-4000-8000-0000000000b1')$$,
  '22003', null,
  'it will not pay back more than is owed'
);

select throws_ok(
  $$select public.settle_debt('de000000-0000-4000-8000-0000000000a1', 100, 'de000000-0000-4000-8000-0000000000b1')$$,
  '22023', null,
  'nor settle someone who owes nothing'
);

-- A settled debt's date does not stick to the next one.
select public.record_debt('de000000-0000-4000-8000-0000000000a1', null, 'lent', 10000,
  'de000000-0000-4000-8000-0000000000b1', '2026-12-20T10:00:00Z', null, null);
select is(
  (select due_on from public.people_balances where person_id = 'de000000-0000-4000-8000-0000000000a1'),
  null,
  'a new debt after a settled one has no due date of its own'
);

-- An offset counts as settling: lend 100 due 5 Jan, borrow 200 (you now
-- owe), lend 300 with no date (they owe again). The 5 Jan date is gone.
insert into public.people (id, user_id, name)
values ('de000000-0000-4000-8000-0000000000a9', 'de170000-0000-4000-8000-000000000001', 'Kabir');
insert into public.debt_movements (user_id, person_id, kind, amount, account_id, occurred_at, due_on)
values
  ('de170000-0000-4000-8000-000000000001', 'de000000-0000-4000-8000-0000000000a9', 'lent', 10000,
   'de000000-0000-4000-8000-0000000000b1', '2026-12-01T10:00:00Z', '2027-01-05'),
  ('de170000-0000-4000-8000-000000000001', 'de000000-0000-4000-8000-0000000000a9', 'borrowed', 20000,
   'de000000-0000-4000-8000-0000000000b1', '2026-12-02T10:00:00Z', null),
  ('de170000-0000-4000-8000-000000000001', 'de000000-0000-4000-8000-0000000000a9', 'lent', 30000,
   'de000000-0000-4000-8000-0000000000b1', '2026-12-03T10:00:00Z', null);
select is(
  (select due_on from public.people_balances where person_id = 'de000000-0000-4000-8000-0000000000a9'),
  null,
  'a debt offset the other way takes its due date with it'
);

-- Two borrowings from one person: ₹100 due soon, ₹10,000 due next year.
-- Only the ₹100 is due on the first date; once it is paid, the next takes over.
insert into public.people (id, user_id, name)
values ('de000000-0000-4000-8000-0000000000ab', 'de170000-0000-4000-8000-000000000001', 'Arjun');
insert into public.debt_movements (user_id, person_id, kind, amount, account_id, occurred_at, due_on)
values
  ('de170000-0000-4000-8000-000000000001', 'de000000-0000-4000-8000-0000000000ab', 'borrowed', 10000,
   'de000000-0000-4000-8000-0000000000b1', '2026-12-01T10:00:00Z', '2027-01-02'),
  ('de170000-0000-4000-8000-000000000001', 'de000000-0000-4000-8000-0000000000ab', 'borrowed', 1000000,
   'de000000-0000-4000-8000-0000000000b1', '2026-12-02T10:00:00Z', '2027-12-31');
select is(
  (select array[due_on::text, due_amount::text] from public.people_balances
    where person_id = 'de000000-0000-4000-8000-0000000000ab'),
  array['2027-01-02', '10000'],
  'only what is due on the first date is due on it'
);
insert into public.debt_movements (user_id, person_id, kind, amount, account_id, occurred_at)
values ('de170000-0000-4000-8000-000000000001', 'de000000-0000-4000-8000-0000000000ab', 'paid_back', 10000,
        'de000000-0000-4000-8000-0000000000b1', '2026-12-03T10:00:00Z');
select is(
  (select array[due_on::text, due_amount::text] from public.people_balances
    where person_id = 'de000000-0000-4000-8000-0000000000ab'),
  array['2027-12-31', '1000000'],
  'paid, and the next date takes over'
);

-- Lend 100, then borrow 300 due 5 Jan: you owe 200, and 200 is what is due.
insert into public.people (id, user_id, name)
values ('de000000-0000-4000-8000-0000000000ac', 'de170000-0000-4000-8000-000000000001', 'Isha');
insert into public.debt_movements (user_id, person_id, kind, amount, account_id, occurred_at, due_on)
values
  ('de170000-0000-4000-8000-000000000001', 'de000000-0000-4000-8000-0000000000ac', 'lent', 10000,
   'de000000-0000-4000-8000-0000000000b1', '2026-12-01T10:00:00Z', null),
  ('de170000-0000-4000-8000-000000000001', 'de000000-0000-4000-8000-0000000000ac', 'borrowed', 30000,
   'de000000-0000-4000-8000-0000000000b1', '2026-12-02T10:00:00Z', '2027-01-05');
select is(
  (select array[owed::text, due_amount::text] from public.people_balances
    where person_id = 'de000000-0000-4000-8000-0000000000ac'),
  array['-20000', '20000'],
  'a debt that offsets an old one is due only for what is left'
);

-- Two lends on the same past day (both stored at its midday), due on
-- different dates: only the first one's amount is due on the first date.
insert into public.people (id, user_id, name)
values ('de000000-0000-4000-8000-0000000000ad', 'de170000-0000-4000-8000-000000000001', 'Dev');
insert into public.debt_movements (user_id, person_id, kind, amount, account_id, occurred_at, due_on)
values
  ('de170000-0000-4000-8000-000000000001', 'de000000-0000-4000-8000-0000000000ad', 'lent', 10000,
   'de000000-0000-4000-8000-0000000000b1', '2026-12-05T06:30:00Z', '2027-01-10'),
  ('de170000-0000-4000-8000-000000000001', 'de000000-0000-4000-8000-0000000000ad', 'lent', 10000,
   'de000000-0000-4000-8000-0000000000b1', '2026-12-05T06:30:00Z', '2027-02-10');
select is(
  (select array[due_on::text, due_amount::text] from public.people_balances
    where person_id = 'de000000-0000-4000-8000-0000000000ad'),
  array['2027-01-10', '10000'],
  'two movements at the same instant keep their own amounts'
);

-- A new name and its first lend arrive together; a failed lend leaves no one.
select lives_ok(
  $$select public.record_debt(null, 'Ananya', 'lent', 25000,
      'de000000-0000-4000-8000-0000000000b1', now(), '2027-01-05', 'Concert')$$,
  'a lend to a new name adds them'
);
select throws_ok(
  $$select public.record_debt(null, 'Nobody', 'lent', 100,
      'de000000-0000-4000-8000-0000000000b2', now(), null, null)$$,
  '42501', null,
  'and when the lend fails, no empty person is left behind'
);

-- Settled in awkward amounts, to see it stay settled through a rescale.
insert into public.people (id, user_id, name)
values ('de000000-0000-4000-8000-0000000000aa', 'de170000-0000-4000-8000-000000000001', 'Meera');
insert into public.debt_movements (user_id, person_id, kind, amount, account_id, occurred_at)
values
  ('de170000-0000-4000-8000-000000000001', 'de000000-0000-4000-8000-0000000000aa', 'lent', 1000,
   'de000000-0000-4000-8000-0000000000b1', '2026-12-01T10:00:00Z'),
  ('de170000-0000-4000-8000-000000000001', 'de000000-0000-4000-8000-0000000000aa', 'got_back', 450,
   'de000000-0000-4000-8000-0000000000b1', '2026-12-02T10:00:00Z'),
  ('de170000-0000-4000-8000-000000000001', 'de000000-0000-4000-8000-0000000000aa', 'got_back', 550,
   'de000000-0000-4000-8000-0000000000b1', '2026-12-03T10:00:00Z');

-- And with a repayment smaller than one new unit at the end.
insert into public.people (id, user_id, name)
values ('de000000-0000-4000-8000-0000000000ae', 'de170000-0000-4000-8000-000000000001', 'Tara');
insert into public.debt_movements (user_id, person_id, kind, amount, account_id, occurred_at)
values
  ('de170000-0000-4000-8000-000000000001', 'de000000-0000-4000-8000-0000000000ae', 'lent', 1000,
   'de000000-0000-4000-8000-0000000000b1', '2026-12-01T10:00:00Z'),
  ('de170000-0000-4000-8000-000000000001', 'de000000-0000-4000-8000-0000000000ae', 'got_back', 960,
   'de000000-0000-4000-8000-0000000000b1', '2026-12-02T10:00:00Z'),
  ('de170000-0000-4000-8000-000000000001', 'de000000-0000-4000-8000-0000000000ae', 'got_back', 40,
   'de000000-0000-4000-8000-0000000000b1', '2026-12-03T10:00:00Z');

select public.change_currency('JPY', '¥', 0::smallint);

select is(
  (select owed from public.people_balances where person_id = 'de000000-0000-4000-8000-0000000000ae'),
  0::bigint,
  'a repayment worth less than one new unit does not reopen the debt'
);

select is(
  (select owed from public.people_balances where person_id = 'de000000-0000-4000-8000-0000000000aa'),
  0::bigint,
  'a person settled in awkward amounts is still settled after a rescale'
);
select is(
  (select max(amount) from public.debt_movements where person_id = 'de000000-0000-4000-8000-0000000000a2'),
  800::bigint,
  'a change of decimal places rescales them'
);

select * from finish();
rollback;
