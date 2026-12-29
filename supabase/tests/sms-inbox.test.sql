-- Paisa: bank SMS waiting for review.
--
--     supabase test db

begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(23);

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
  ('b0000000-0000-4000-8000-00000000000a'::uuid, 'sms-a@example.com'),
  ('b0000000-0000-4000-8000-00000000000b'::uuid, 'sms-b@example.com')
) as u(id, email);

create function pg_temp.as_user(p_id text)
returns void language sql as $$
  select set_config('request.jwt.claims',
    json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
$$;

create temp table t (name text primary key, value text);
grant all on t to anon, authenticated;

set local role authenticated;
select pg_temp.as_user('b0000000-0000-4000-8000-00000000000a');
insert into public.accounts (id, user_id, name, type)
values ('b0000000-0000-4000-8000-0000000000a1', 'b0000000-0000-4000-8000-00000000000a', 'HDFC', 'bank');
insert into t select 'food', id::text from public.categories
  where user_id = 'b0000000-0000-4000-8000-00000000000a' and kind = 'expense' limit 1;

insert into t values ('token', public.sms_link());
select is(public.sms_link(), (select value from t where name = 'token'), 'the link stays the same until renewed');
select throws_ok(
  $$ insert into public.sms_inbox (user_id, body, body_hash)
     values ('b0000000-0000-4000-8000-00000000000a', 'x', 'x') $$,
  '42501', null, 'messages arrive only through receive_sms'
);

-- The phone, with no session.
reset role;
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select is(public.receive_sms('0000000000000000000000000000000000000000', 'Rs.5 debited'), 'unknown_link',
  'a wrong link is refused');
select is(
  public.receive_sms((select value from t where name = 'token'),
    'Rs.450.00 debited from A/c XX4821 to VPA swiggy@icici. UPI Ref 436512998701.',
    'HDFCBK', '450.00', 'out', 'Swiggy', '4821', current_date, '436512998701'),
  'added', 'the right link adds a message');
select is(
  public.receive_sms((select value from t where name = 'token'),
    'Rs.450.00 debited from A/c XX4821 to VPA swiggy@icici. UPI Ref 436512998701.'),
  'duplicate', 'the same SMS twice is one message');
select throws_ok($$ select count(*) from public.sms_inbox $$, '42501', null,
  'without a session nothing can be read');

reset role;
set local role authenticated;
select pg_temp.as_user('b0000000-0000-4000-8000-00000000000a');
select is((select amount from public.sms_inbox), 45000::bigint, 'the amount is in paise');
insert into t select 'msg', id::text from public.sms_inbox;
select isnt((select last_received_at from public.sms_links), null, 'the link remembers it worked');

-- Somebody else sees none of it.
select pg_temp.as_user('b0000000-0000-4000-8000-00000000000b');
select is((select count(*)::int from public.sms_inbox), 0, 'another user sees no messages');
select is((select count(*)::int from public.sms_links), 0, 'nor the link');
select throws_ok(
  $$ select public.approve_sms((select value::uuid from t where name = 'msg'), 'expense', 45000,
       'b0000000-0000-4000-8000-0000000000a1', (select value::uuid from t where name = 'food'), 'Swiggy', null) $$,
  '22023', null, 'nor approve them'
);

-- Approving makes one record, once, and learns the account.
select pg_temp.as_user('b0000000-0000-4000-8000-00000000000a');
select isnt(
  public.approve_sms((select value::uuid from t where name = 'msg'), 'expense', 45000,
    'b0000000-0000-4000-8000-0000000000a1', (select value::uuid from t where name = 'food'), 'Swiggy', null),
  null, 'approving writes the record');
select is((select payee || ' ' || amount from public.transactions), 'Swiggy 45000', 'as it was read');
select throws_ok(
  $$ select public.approve_sms((select value::uuid from t where name = 'msg'), 'expense', 45000,
       'b0000000-0000-4000-8000-0000000000a1', (select value::uuid from t where name = 'food'), 'Swiggy', null) $$,
  '22023', null, 'and never twice'
);
select is((select account_id from public.sms_account_hints where last4 = '4821'),
  'b0000000-0000-4000-8000-0000000000a1'::uuid, 'the last four digits now mean that account');

-- Approved is final, and what was read is not rewritten by hand.
with changed as (
  update public.sms_inbox set status = 'pending' returning id
)
select is((select count(*)::int from changed), 0, 'an approved message cannot go back to pending');
select throws_ok($$ update public.sms_inbox set amount = 1 $$, '42501', null,
  'what was read from a message cannot be changed');

-- The owner's own messages say nothing about the phone's forwarding.
reset role;
update public.sms_links set last_received_at = null;
set local role authenticated;
select pg_temp.as_user('b0000000-0000-4000-8000-00000000000a');
select is(public.receive_sms((select value from t where name = 'token'), 'Rs.20.00 debited from A/c XX4821'),
  'added', 'the owner can add one themselves');
select is((select last_received_at from public.sms_links), null, 'which does not count as forwarding');

-- The same words without a reference: a retry now, another payment later.
select is(public.receive_sms((select value from t where name = 'token'), 'Rs.20.00 debited from A/c XX4821'),
  'duplicate', 'the same words again at once are a retry');
reset role;
update public.sms_inbox set received_at = now() - interval '1 day';
set local role authenticated;
select is(public.receive_sms((select value from t where name = 'token'), 'Rs.20.00 debited from A/c XX4821'),
  'added', 'the next day they are another payment');
select is(
  public.receive_sms((select value from t where name = 'token'),
    'Rs.450.00 debited from A/c XX4821 to VPA swiggy@icici. UPI Ref 436512998701.'),
  'duplicate', 'one with a reference is the same payment for good');

-- A new link and the old stops working.
select public.sms_link(true);
reset role;
set local role anon;
select is(public.receive_sms((select value from t where name = 'token'), 'Rs.9 debited'), 'unknown_link',
  'a renewed link retires the old one');

select * from finish();
rollback;
