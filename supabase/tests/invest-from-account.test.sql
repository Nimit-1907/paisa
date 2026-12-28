-- Paisa: an investment paid from an account moves that account's balance.
--
--     supabase test db

begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(7);

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token
)
values ('00000000-0000-0000-0000-000000000000', 'f10a0000-0000-4000-8000-000000000001',
        'authenticated', 'authenticated', 'invest-from@example.com',
        extensions.crypt('password123', extensions.gen_salt('bf')), now(),
        '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
        now(), now(), '', '', '', '');

set local role authenticated;
set local request.jwt.claims =
  '{"sub":"f10a0000-0000-4000-8000-000000000001","role":"authenticated"}';

insert into public.accounts (id, user_id, name, type, initial_balance)
values ('f1000000-0000-4000-8000-0000000000b1', 'f10a0000-0000-4000-8000-000000000001', 'Bank', 'bank', 10000000);

-- A SIP of ₹5,000 paid from the bank, first instalment two months back.
insert into public.investments (
  id, user_id, kind, name, sched_amount, frequency, interval_count,
  start_date, next_run_on, account_id
)
values ('f1000000-0000-4000-8000-0000000000c1', 'f10a0000-0000-4000-8000-000000000001',
        'sip', 'Index fund', 500000, 'monthly', 1,
        ((now() at time zone 'Asia/Kolkata')::date - interval '2 months')::date,
        ((now() at time zone 'Asia/Kolkata')::date - interval '2 months')::date,
        'f1000000-0000-4000-8000-0000000000b1');

select ok(public.process_due_investments() >= 3, 'the instalments up to today post');

select is(
  (select count(*)::int from public.investment_entries
    where investment_id = 'f1000000-0000-4000-8000-0000000000c1'
      and account_id = 'f1000000-0000-4000-8000-0000000000b1'),
  (select count(*)::int from public.investment_entries
    where investment_id = 'f1000000-0000-4000-8000-0000000000c1'),
  'each instalment takes the account it is paid from'
);

select is(
  (select balance from public.account_balances where account_id = 'f1000000-0000-4000-8000-0000000000b1'),
  10000000 - 500000 * (select count(*) from public.investment_entries
    where investment_id = 'f1000000-0000-4000-8000-0000000000c1'),
  'and the bank goes down by what went in'
);

-- A redemption of ₹2,000 comes back into it.
insert into public.investment_entries (user_id, investment_id, type, amount, occurred_on)
values ('f10a0000-0000-4000-8000-000000000001', 'f1000000-0000-4000-8000-0000000000c1',
        'redeem', 200000, (now() at time zone 'Asia/Kolkata')::date);

select is(
  (select balance from public.account_balances where account_id = 'f1000000-0000-4000-8000-0000000000b1'),
  10000000 + 200000 - 500000 * (select count(*) from public.investment_entries
    where investment_id = 'f1000000-0000-4000-8000-0000000000c1' and type = 'invest'),
  'a redemption pays back into the account'
);

select ok(
  (select money_out from public.account_month_flow(
     'f1000000-0000-4000-8000-0000000000b1',
     date_trunc('month', (now() at time zone 'Asia/Kolkata'))::date)) >= 500000,
  'the month''s money out counts this month''s instalment'
);

select ok(
  (select recurring_rule_count from public.account_usage
    where account_id = 'f1000000-0000-4000-8000-0000000000b1') >= 1,
  'an account an investment is paid from is in use'
);

select throws_ok(
  $$update public.investments set account_id = gen_random_uuid()
     where id = 'f1000000-0000-4000-8000-0000000000c1'$$,
  null, null,
  'an investment cannot be paid from an account that is not the user''s'
);

select * from finish();
rollback;
