-- Paisa: who is reminded of what, and that nobody else can ask.
--
--     supabase test db

begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(24);

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token
)
select '00000000-0000-0000-0000-000000000000', u.id::uuid,
       'authenticated', 'authenticated', u.email,
       extensions.crypt('password123', extensions.gen_salt('bf')), now(),
       '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
       now(), now(), '', '', '', ''
from (values
  ('d4d40000-0000-4000-8000-000000000001', 'remind-a@example.com'),
  ('d4d40000-0000-4000-8000-000000000002', 'remind-b@example.com')
) u (id, email);

insert into auth.sessions (id, user_id, created_at, updated_at) values
  ('d4d40000-0000-4000-8000-0000000000a1', 'd4d40000-0000-4000-8000-000000000001', now(), now()),
  ('d4d40000-0000-4000-8000-0000000000b1', 'd4d40000-0000-4000-8000-000000000002', now(), now());

insert into public.accounts (id, user_id, name, type, initial_balance, due_day, archived) values
  ('d4000000-0000-4000-8000-0000000000a1', 'd4d40000-0000-4000-8000-000000000001', 'Bank', 'bank', 0, null, false),
  ('d4000000-0000-4000-8000-0000000000a2', 'd4d40000-0000-4000-8000-000000000001', 'HDFC Card', 'card', -185100, 31, false),
  ('d4000000-0000-4000-8000-0000000000a3', 'd4d40000-0000-4000-8000-000000000001', 'Paid Card', 'card', 0, 31, false),
  ('d4000000-0000-4000-8000-0000000000a4', 'd4d40000-0000-4000-8000-000000000001', 'Old Card', 'card', -500, 31, true),
  ('d4000000-0000-4000-8000-0000000000b1', 'd4d40000-0000-4000-8000-000000000002', 'Bank', 'bank', 0, null, false);

-- Everything below is seen from 28 February 2035, India time: tomorrow is the
-- 1st of March for the rules, and seen from the 27th tomorrow is the short
-- month's last day for the cards.
insert into public.recurring_rules (
  user_id, type, amount, account_id, to_account_id, category_id, note,
  frequency, interval_count, start_date, next_run_on, end_date, skipped_dates, active
)
select 'd4d40000-0000-4000-8000-000000000001', r.type::public.transaction_type, r.amount,
       'd4000000-0000-4000-8000-0000000000a1', null, c.id, r.note,
       'monthly', 1, r.start_date::date, r.next_on::date, r.end_date::date,
       r.skipped::date[], r.active
from (values
  ('expense', 1200000, 'Rent',       '2035-01-01', '2035-03-01', null,         '{}',           true),
  ('expense',   64900, 'Paid early', '2035-01-01', '2035-04-01', null,         '{}',           true),
  ('expense',   10000, 'Skipped',    '2035-01-01', '2035-03-01', null,         '{2035-03-01}', true),
  ('expense',   20000, 'Ended',      '2035-01-01', '2035-03-01', '2035-02-20', '{}',           true),
  ('expense',   30000, 'Paused',     '2035-01-01', '2035-03-01', null,         '{}',           false),
  ('expense',   40000, 'Another day','2035-01-05', '2035-03-05', null,         '{}',           true),
  ('income',  5000000, 'Salary',     '2035-01-01', '2035-03-01', null,         '{}',           true)
) r (type, amount, note, start_date, next_on, end_date, skipped, active)
join lateral (
  select id from public.categories
  where user_id = 'd4d40000-0000-4000-8000-000000000001'
    and kind::text = r.type
  order by sort_order limit 1
) c on true;

create temp table told on commit drop as
select '2035-02-28 09:00+05:30'::timestamptz as nine;

-- No device yet --------------------------------------------------------------

select is_empty(
  $$select 1 from public.reminders_due((select nine from told))
    where user_id = 'd4d40000-0000-4000-8000-000000000001'$$,
  'nobody is reminded who did not ask'
);

-- Turning them on ------------------------------------------------------------

grant select on told to authenticated;
set local role authenticated;
select set_config('request.jwt.claims', json_build_object(
  'sub', 'd4d40000-0000-4000-8000-000000000001', 'role', 'authenticated',
  'session_id', 'd4d40000-0000-4000-8000-0000000000a1')::text, true);

select lives_ok(
  $$select public.save_reminder_device('https://fcm.googleapis.com/fcm/send/one', repeat('k', 87), repeat('a', 22))$$,
  'a signed in user saves a device'
);
select throws_ok(
  $$select public.save_reminder_device('https://169.254.169.254/latest', repeat('k', 87), repeat('a', 22))$$,
  '23514', null,
  'only a push service can be an address'
);
select throws_ok(
  $$select public.save_reminder_device('https://fcm.googleapis.com.evil.example/x', repeat('k', 87), repeat('a', 22))$$,
  '23514', null,
  'nor a name that only starts like one'
);
select throws_ok(
  $$insert into public.reminder_devices (user_id, session_id, endpoint, p256dh, auth)
    values ('d4d40000-0000-4000-8000-000000000001', gen_random_uuid(),
            'https://fcm.googleapis.com/fcm/send/two', repeat('k', 87), repeat('a', 22))$$,
  '42501', null,
  'and only through the function'
);
select throws_ok(
  $$select * from public.reminders_sent$$, '42501', null,
  'what was sent is not for users'
);
select throws_ok(
  $$select * from public.reminders_due()$$, '42501', null,
  'nor is what is due'
);
select throws_ok(
  $$select * from public.take_reminders('x')$$, '42501', null,
  'nor is taking it'
);
select throws_ok(
  $$select public.ping_reminders()$$, '42501', null,
  'nor is the clock'
);

reset role;

-- What is due ----------------------------------------------------------------

select results_eq(
  $$select due_on, seconds_left, bills->0->>'name', bills->0->>'amount', jsonb_array_length(bills)
    from public.reminders_due((select nine from told))
    where user_id = 'd4d40000-0000-4000-8000-000000000001'$$,
  $$values ('2035-03-01'::date, 54000, 'Rent', '1200000', 1)$$,
  'only the bill due tomorrow: not paid early, skipped, ended, paused or income'
);
select is_empty(
  $$select 1 from public.reminders_due((select nine from told) - interval '1 minute')
    where user_id = 'd4d40000-0000-4000-8000-000000000001'$$,
  'not before nine'
);
select is_empty(
  $$select 1 from public.reminders_due((select nine from told) + interval '12 hours')
    where user_id = 'd4d40000-0000-4000-8000-000000000001'$$,
  'nor at nine at night'
);
select results_eq(
  $$select bills->0->>'kind', bills->0->>'name', bills->0->>'amount', jsonb_array_length(bills)
    from public.reminders_due((select nine from told) - interval '1 day')
    where user_id = 'd4d40000-0000-4000-8000-000000000001'$$,
  $$values ('card', 'HDFC Card bill', '185100', 1)$$,
  'a card due on the 31st is due on 28 February; paid and archived cards are not'
);

-- 9 am is the user's own.
update public.profiles set timezone = 'America/New_York'
where id = 'd4d40000-0000-4000-8000-000000000001';
select is_empty(
  $$select 1 from public.reminders_due((select nine from told))
    where user_id = 'd4d40000-0000-4000-8000-000000000001'$$,
  'nine in India is night in New York'
);
update public.profiles set timezone = 'Asia/Kolkata'
where id = 'd4d40000-0000-4000-8000-000000000001';

-- Taking and settling --------------------------------------------------------

select throws_ok(
  $$select * from public.take_reminders('wrong')$$, '42501', null,
  'a wrong secret takes nothing'
);
select throws_ok(
  $$select * from public.take_reminders(null)$$, '42501', null,
  'nor does none'
);
select throws_ok(
  $$select public.settle_reminders('wrong', '[]', '{}')$$, '42501', null,
  'nor settles anything'
);

insert into public.reminders_sent (user_id, due_on, taken_at)
values ('d4d40000-0000-4000-8000-000000000001', '2035-03-01', '2035-02-28 09:00+05:30');
select is_empty(
  $$select 1 from public.reminders_due((select nine from told) + interval '5 minutes')
    where user_id = 'd4d40000-0000-4000-8000-000000000001'$$,
  'one being sent is not taken again'
);
select isnt_empty(
  $$select 1 from public.reminders_due((select nine from told) + interval '15 minutes')
    where user_id = 'd4d40000-0000-4000-8000-000000000001'$$,
  'one that never landed is tried again'
);

create temp table opener on commit drop as
select decrypted_secret as secret from vault.decrypted_secrets where name = 'reminder_secret';
select public.settle_reminders(
  (select secret from opener),
  '[{"user_id":"d4d40000-0000-4000-8000-000000000001","due_on":"2035-03-01"}]', '{}'
);
select is_empty(
  $$select 1 from public.reminders_due((select nine from told) + interval '1 hour')
    where user_id = 'd4d40000-0000-4000-8000-000000000001'$$,
  'one that landed is never sent twice'
);
delete from public.reminders_sent where user_id = 'd4d40000-0000-4000-8000-000000000001';

-- Another person on the same phone -------------------------------------------

set local role authenticated;
select set_config('request.jwt.claims', json_build_object(
  'sub', 'd4d40000-0000-4000-8000-000000000002', 'role', 'authenticated',
  'session_id', 'd4d40000-0000-4000-8000-0000000000b1')::text, true);
select is_empty(
  $$select 1 from public.reminder_devices$$,
  'one user does not see another''s device'
);
select public.save_reminder_device('https://fcm.googleapis.com/fcm/send/one', repeat('k', 87), repeat('a', 22));
reset role;
select results_eq(
  $$select user_id from public.reminder_devices where endpoint = 'https://fcm.googleapis.com/fcm/send/one'$$,
  $$values ('d4d40000-0000-4000-8000-000000000002'::uuid)$$,
  'the phone belongs to whoever turned it on last'
);

-- Signing out ----------------------------------------------------------------

update public.reminder_devices
set user_id = 'd4d40000-0000-4000-8000-000000000001',
    session_id = 'd4d40000-0000-4000-8000-0000000000a1'
where endpoint = 'https://fcm.googleapis.com/fcm/send/one';
delete from auth.sessions where id = 'd4d40000-0000-4000-8000-0000000000a1';
select is_empty(
  $$select 1 from public.reminders_due((select nine from told))
    where user_id = 'd4d40000-0000-4000-8000-000000000001'$$,
  'signed out, so nothing more is sent'
);
select public.settle_reminders((select secret from opener), '[]', '{}');
select is_empty(
  $$select 1 from public.reminder_devices where endpoint = 'https://fcm.googleapis.com/fcm/send/one'$$,
  'and the device is forgotten'
);

select * from finish();
rollback;
