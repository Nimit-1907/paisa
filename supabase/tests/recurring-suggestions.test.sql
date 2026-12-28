-- Paisa: records that look like they repeat.
--
--     supabase test db

begin;

create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;

select plan(6);

insert into auth.users (
  instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
  confirmation_token, email_change, email_change_token_new, recovery_token
)
values ('00000000-0000-0000-0000-000000000000', 'c5000000-0000-4000-8000-000000000001',
        'authenticated', 'authenticated', 'suggest@example.com',
        extensions.crypt('password123', extensions.gen_salt('bf')), now(),
        '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
        now(), now(), '', '', '', '');

set local role authenticated;
set local request.jwt.claims =
  '{"sub":"c5000000-0000-4000-8000-000000000001","role":"authenticated"}';

insert into public.accounts (id, user_id, name, type)
values ('c5000000-0000-4000-8000-0000000000a1', 'c5000000-0000-4000-8000-000000000001', 'Bank', 'bank');

-- Three gym payments (the second by payee, the others by note, the same
-- name either way), two cinema trips, and a gift with no name at all.
insert into public.transactions (user_id, type, amount, account_id, category_id, note, payee, occurred_at)
select 'c5000000-0000-4000-8000-000000000001', 'expense', v.amount,
       'c5000000-0000-4000-8000-0000000000a1', c.id, v.note, v.payee,
       now() - (v.days_ago || ' days')::interval
from public.categories c,
     (values (120000, 'Gym', null, 62), (120000, null, 'GYM', 32), (120000, 'gym ', null, 2),
             (50000, 'Cinema', null, 40), (50000, 'Cinema', null, 10),
             (90000, null, null, 50), (90000, null, null, 20), (90000, null, null, 1))
       as v(amount, note, payee, days_ago)
where c.user_id = 'c5000000-0000-4000-8000-000000000001' and c.kind = 'expense' and c.name = 'Food';

select is(
  (select array_agg(lower(label)) from public.recurring_candidates()),
  array['gym'],
  'three alike records group, by payee or note, whatever the case; two do not, and no name means no group'
);

select is(
  (select cardinality(dates) from public.recurring_candidates()),
  3,
  'with every date'
);

-- A rule now covers it: the same kind, place and name.
insert into public.recurring_rules (user_id, type, amount, account_id, category_id, note, frequency, start_date, next_run_on)
select 'c5000000-0000-4000-8000-000000000001', 'expense', 125000,
       'c5000000-0000-4000-8000-0000000000a1', c.id, 'Gym', 'monthly',
       current_date + 30, current_date + 30
from public.categories c
where c.user_id = 'c5000000-0000-4000-8000-000000000001' and c.kind = 'expense' and c.name = 'Food';

select is(
  (select count(*)::int from public.recurring_candidates()),
  0,
  'not offered once an active rule covers it'
);

update public.recurring_rules set active = false
where user_id = 'c5000000-0000-4000-8000-000000000001';

select is(
  (select count(*)::int from public.recurring_candidates()),
  1,
  'offered again when that rule is paused'
);

insert into public.recurring_suggestion_dismissals (user_id, key)
select 'c5000000-0000-4000-8000-000000000001', key from public.recurring_candidates();

select is(
  (select count(*)::int from public.recurring_candidates()),
  0,
  'Not a repeat is remembered'
);

-- Someone else's dismissals are not visible.
set local request.jwt.claims =
  '{"sub":"c5000000-0000-4000-8000-000000000099","role":"authenticated"}';
select is(
  (select count(*)::int from public.recurring_suggestion_dismissals),
  0,
  'dismissals are private'
);

select * from finish();
rollback;
