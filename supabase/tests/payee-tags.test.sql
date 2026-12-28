-- Paisa: a payee on a record, and tags across categories.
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
values ('00000000-0000-0000-0000-000000000000', 'ba9e0000-0000-4000-8000-000000000001',
        'authenticated', 'authenticated', 'tags@example.com',
        extensions.crypt('password123', extensions.gen_salt('bf')), now(),
        '{"provider":"email","providers":["email"]}'::jsonb, '{}'::jsonb,
        now(), now(), '', '', '', '');

set local role authenticated;
set local request.jwt.claims =
  '{"sub":"ba9e0000-0000-4000-8000-000000000001","role":"authenticated"}';

insert into public.accounts (id, user_id, name, type)
values ('ba000000-0000-4000-8000-0000000000b1', 'ba9e0000-0000-4000-8000-000000000001', 'Bank', 'bank');

insert into public.transactions (id, user_id, type, amount, account_id, category_id, payee, occurred_at)
select v.id::uuid, 'ba9e0000-0000-4000-8000-000000000001', 'expense', v.amount,
       'ba000000-0000-4000-8000-0000000000b1', c.id, v.payee, v.at::timestamptz
from public.categories c,
     (values ('ba000000-0000-4000-8000-000000000001', 48000, 'Swiggy', '2026-12-10T12:00:00Z'),
             ('ba000000-0000-4000-8000-000000000002', 350000, 'IndiGo', '2026-12-11T12:00:00Z'),
             ('ba000000-0000-4000-8000-000000000003', 20000, 'Swiggy', '2026-11-11T12:00:00Z'))
       as v(id, amount, payee, at)
where c.user_id = 'ba9e0000-0000-4000-8000-000000000001' and c.kind = 'expense' and c.name = 'Food';

select is(
  public.set_transaction_tags('ba000000-0000-4000-8000-000000000001', array['goa-trip', ' Goa-Trip ', 'food']),
  2,
  'tags are set by name, the same name once whatever its case'
);
select is(
  public.set_transaction_tags('ba000000-0000-4000-8000-000000000002', array['GOA-TRIP']),
  1,
  'an existing tag is reused, not made again'
);
select is((select count(*)::int from public.tags), 2, 'so there are two tags in all');

select is(
  public.set_transaction_tags('ba000000-0000-4000-8000-000000000001', array['goa-trip']),
  1,
  'setting tags again replaces them'
);

select is(
  (select array[name, expense::text, expense_records::text] from public.tag_totals('2026-12-01', '2026-12-31')
    where lower(name) = 'goa-trip'),
  array['goa-trip', '398000', '2'],
  'a tag adds up across categories, over the days asked for'
);

select is(
  (select records from public.record_totals(null, null,
     p_tag_ids => array[(select id from public.tags where lower(name) = 'goa-trip')])),
  2,
  'Records can filter by tag'
);

select is(
  (select array_agg(reason) from public.search_matches('swig', null, 100)),
  array['payee', 'payee'],
  'search finds a payee, and says so'
);

select is(
  (select payee from public.payee_suggestions(5) limit 1),
  'Swiggy',
  'the most used payee is suggested first'
);

select throws_ok(
  $$select public.set_transaction_tags('ba000000-0000-4000-8000-000000000001',
      array['a','b','c','d','e','f','g','h','i','j','k'])$$,
  '22023', null,
  'no more than ten tags on a record'
);

select throws_ok(
  $$insert into public.transactions (user_id, type, amount, account_id, category_id, payee)
    select 'ba9e0000-0000-4000-8000-000000000001', 'expense', 100,
           'ba000000-0000-4000-8000-0000000000b1', c.id, repeat('x', 81)
    from public.categories c
    where c.user_id = 'ba9e0000-0000-4000-8000-000000000001' and c.kind = 'expense' limit 1$$,
  '23514', null,
  'a payee is at most 80 characters'
);

select * from finish();
rollback;
