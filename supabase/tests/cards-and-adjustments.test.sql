-- Paisa: cards with a limit and a due day, loans, and adjusting an account
-- to what the bank says.
--
--     supabase test db

begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(10);

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token
)
values ('00000000-0000-0000-0000-000000000000', 'ca2d0000-0000-4000-8000-000000000001',
        'authenticated', 'authenticated', 'cards@example.com',
        extensions.crypt('password123', extensions.gen_salt('bf')), now(),
        '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
        now(), now(), '', '', '', '');

set local role authenticated;
set local request.jwt.claims =
  '{"sub":"ca2d0000-0000-4000-8000-000000000001","role":"authenticated"}';

select lives_ok(
  $$insert into public.accounts (id, user_id, name, type, initial_balance, credit_limit, due_day)
    values ('ca000000-0000-4000-8000-0000000000c1', 'ca2d0000-0000-4000-8000-000000000001',
            'HDFC Millennia', 'card', -1234000, 10000000, 2)$$,
  'a card takes a limit and a due day'
);

select throws_ok(
  $$insert into public.accounts (user_id, name, type, credit_limit)
    values ('ca2d0000-0000-4000-8000-000000000001', 'Savings', 'bank', 500000)$$,
  '23514', null,
  'only a card has a limit'
);

select lives_ok(
  $$insert into public.accounts (id, user_id, name, type, initial_balance)
    values ('ca000000-0000-4000-8000-0000000000d1', 'ca2d0000-0000-4000-8000-000000000001',
            'Car loan', 'loan', -3936000)$$,
  'a loan is an account, its balance what is owed'
);

insert into public.accounts (id, user_id, name, type, initial_balance)
values ('ca000000-0000-4000-8000-0000000000b1', 'ca2d0000-0000-4000-8000-000000000001',
        'Bank', 'bank', 1000000);

-- The bank says ₹10,340: ₹340 more than Paisa thinks.
select is(
  public.adjust_account_balance('ca000000-0000-4000-8000-0000000000b1', 1034000),
  34000::bigint,
  'adjusting returns the difference'
);

select is(
  (select balance from public.account_balances where account_id = 'ca000000-0000-4000-8000-0000000000b1'),
  1034000::bigint,
  '…and the account now matches the bank'
);

select is(
  (select initial_balance from public.accounts where id = 'ca000000-0000-4000-8000-0000000000b1'),
  1000000::bigint,
  '…without touching the opening balance'
);

select is(
  (select c.kind::text || ':' || c.name from public.transactions t
     join public.categories c on c.id = t.category_id
    where t.account_id = 'ca000000-0000-4000-8000-0000000000b1'),
  'income:Balance adjustment',
  'the difference is logged as one record, in its own category'
);

-- Down by ₹1,000: an expense adjustment, in an expense category.
select is(
  public.adjust_account_balance('ca000000-0000-4000-8000-0000000000b1', 934000),
  -100000::bigint,
  'a lower balance is a negative difference'
);

select is(
  (select count(distinct c.id)::int from public.categories c
    where c.user_id = 'ca2d0000-0000-4000-8000-000000000001' and c.name = 'Balance adjustment'),
  2,
  'one adjustment category per kind, made once'
);

select is(
  public.adjust_account_balance('ca000000-0000-4000-8000-0000000000b1', 934000),
  0::bigint,
  'already right: nothing is logged'
);

select * from finish();
rollback;
