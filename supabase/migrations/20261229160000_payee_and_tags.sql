-- Paisa: who a record was paid to, and tags that cross categories.
--
-- Where money went lived in the note, mixed with everything else, and a
-- trip or a project that spanned food, travel and shopping could not be
-- added up. A record now has an optional payee, suggested from earlier ones
-- and found by search, and any number of tags ("goa-trip", "work"), which
-- Records can filter by and Analysis totals.

alter table public.transactions
  add column payee text
    check (payee is null or char_length(btrim(payee)) between 1 and 80);

create index transactions_payee_trgm_idx
  on public.transactions using gin (payee extensions.gin_trgm_ops);

comment on column public.transactions.payee is
  'Who was paid, or who paid: a shop, a person, an employer. Optional.';

-- ---------------------------------------------------------------- tags ---

create table public.tags (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  -- No comma: a filter link lists tags separated by them.
  name text not null
    check (char_length(btrim(name)) between 1 and 30 and position(',' in name) = 0),
  created_at timestamptz not null default now()
);

create unique index tags_user_name_key on public.tags (user_id, lower(btrim(name)));

create table public.transaction_tags (
  transaction_id uuid not null references public.transactions (id) on delete cascade,
  tag_id uuid not null references public.tags (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  primary key (transaction_id, tag_id)
);

create index transaction_tags_tag_idx on public.transaction_tags (tag_id);

comment on table public.tags is 'A label that crosses categories, such as a trip or a project.';
comment on table public.transaction_tags is 'Which tags a record carries.';

create function public.check_transaction_tag_refs()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.transactions t
    where t.id = new.transaction_id and t.user_id = new.user_id
  ) or not exists (
    select 1 from public.tags g
    where g.id = new.tag_id and g.user_id = new.user_id
  ) then
    raise exception 'record or tag does not belong to user %', new.user_id
      using errcode = '42501';
  end if;
  return new;
end;
$$;

create trigger transaction_tags_check_refs
  before insert or update on public.transaction_tags
  for each row execute function public.check_transaction_tag_refs();

alter table public.tags enable row level security;
alter table public.transaction_tags enable row level security;

create policy "tags_select_own" on public.tags for select to authenticated
  using (user_id = (select auth.uid()));
create policy "tags_insert_own" on public.tags for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "tags_update_own" on public.tags for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy "tags_delete_own" on public.tags for delete to authenticated
  using (user_id = (select auth.uid()));

create policy "transaction_tags_select_own" on public.transaction_tags for select to authenticated
  using (user_id = (select auth.uid()));
create policy "transaction_tags_insert_own" on public.transaction_tags for insert to authenticated
  with check (user_id = (select auth.uid()));
create policy "transaction_tags_delete_own" on public.transaction_tags for delete to authenticated
  using (user_id = (select auth.uid()));

-- Sets a record's tags to exactly these names, making any that do not exist
-- yet, in one transaction. Names are matched case-insensitively and kept as
-- first typed. At most ten.
create function public.set_transaction_tags(
  p_transaction_id uuid,
  p_names text[]
)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_names text[];
  v_count integer;
begin
  if v_user is null then
    raise exception 'set_transaction_tags() needs an authenticated user'
      using errcode = '42501';
  end if;

  if not exists (
    select 1 from public.transactions t
    where t.id = p_transaction_id and t.user_id = v_user
  ) then
    raise exception 'no such record' using errcode = 'P0002';
  end if;

  select coalesce(array_agg(distinct btrim(n)), '{}')
    into v_names
  from unnest(coalesce(p_names, '{}')) as n
  where btrim(n) <> '';

  if cardinality(v_names) > 10 then
    raise exception 'at most ten tags' using errcode = '22023';
  end if;

  insert into public.tags (user_id, name)
  select v_user, n from unnest(v_names) as n
  on conflict (user_id, lower(btrim(name))) do nothing;

  delete from public.transaction_tags
  where transaction_id = p_transaction_id;

  insert into public.transaction_tags (transaction_id, tag_id, user_id)
  select p_transaction_id, g.id, v_user
  from public.tags g
  where g.user_id = v_user
    and lower(btrim(g.name)) in (select lower(n) from unnest(v_names) as n);

  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

comment on function public.set_transaction_tags(uuid, text[]) is
  'Sets a record''s tags to exactly these names, adding new tags as needed. Returns how many it carries.';

revoke all on function public.set_transaction_tags(uuid, text[]) from public, anon;
grant execute on function public.set_transaction_tags(uuid, text[]) to authenticated;

-- ------------------------------------------------------------ payees ---

create function public.payee_suggestions(p_limit integer default 50)
returns table (payee text, used integer)
language sql
stable
set search_path = ''
as $$
  with recent as (
    select btrim(t.payee) as payee, t.occurred_at
    from public.transactions t
    where t.user_id = (select auth.uid())
      and t.payee is not null
      and t.occurred_at >= now() - interval '365 days'
  ),
  grouped as (
    select
      lower(r.payee) as key,
      count(*)::integer as used,
      max(r.occurred_at) as last_used,
      (array_agg(r.payee order by r.occurred_at desc))[1] as payee
    from recent r
    group by lower(r.payee)
  )
  select g.payee, g.used
  from grouped g
  order by g.used desc, g.last_used desc
  limit least(greatest(coalesce(p_limit, 50), 1), 200);
$$;

comment on function public.payee_suggestions(integer) is
  'Payees used in the last year, most used first, for the Add Record sheet.';

revoke all on function public.payee_suggestions(integer) from public, anon;
grant execute on function public.payee_suggestions(integer) to authenticated;

-- ---------------------------------------------------------- tag totals ---

-- What each tag came to over a span of local days: the Tags card on
-- Analysis.
create function public.tag_totals(p_from date, p_to date)
returns table (
  tag_id uuid, name text, income bigint, expense bigint,
  income_records integer, expense_records integer
)
language sql
stable
set search_path = ''
as $$
  select
    g.id,
    g.name,
    coalesce(sum(t.amount) filter (where t.type = 'income'), 0)::bigint,
    coalesce(sum(t.amount) filter (where t.type = 'expense'), 0)::bigint,
    (count(*) filter (where t.type = 'income'))::integer,
    (count(*) filter (where t.type = 'expense'))::integer
  from public.tags g
  join public.transaction_tags tt on tt.tag_id = g.id
  join public.transactions t on t.id = tt.transaction_id
  where g.user_id = (select auth.uid())
    and t.occurred_at >= (p_from::timestamp at time zone public.user_timezone())
    and t.occurred_at < ((p_to + 1)::timestamp at time zone public.user_timezone())
  group by g.id, g.name
  order by 4 desc, 3 desc, g.name;
$$;

comment on function public.tag_totals(date, date) is
  'Per tag, over local days p_from to p_to: income and expense, and how many records of each.';

revoke all on function public.tag_totals(date, date) from public, anon;
grant execute on function public.tag_totals(date, date) to authenticated;

-- ------------------------------------------- search and filtered totals ---

CREATE OR REPLACE FUNCTION public.search_matches(p_pattern text, p_amount bigint DEFAULT NULL::bigint, p_limit integer DEFAULT 101)
 RETURNS TABLE(id uuid, reason text, occurred_at timestamp with time zone, type transaction_type, amount bigint)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  with named_categories as (
    select c.id
    from public.categories c
    where c.user_id = (select auth.uid())
      and c.name ilike '%' || p_pattern || '%'
  ),
  named_accounts as (
    select a.id
    from public.accounts a
    where a.user_id = (select auth.uid())
      and a.name ilike '%' || p_pattern || '%'
  ),
  candidates as (
    select t.id from public.transactions t
    where p_amount is not null
      and t.user_id = (select auth.uid()) and t.amount = p_amount
    union
    select t.id from public.transactions t
    where t.user_id = (select auth.uid())
      and t.note ilike '%' || p_pattern || '%'
    union
    select t.id from public.transactions t
    where t.user_id = (select auth.uid())
      and t.payee ilike '%' || p_pattern || '%'
    union
    select t.id from public.transactions t
    join named_categories nc on nc.id = t.category_id
    where t.user_id = (select auth.uid())
    union
    select t.id from public.transactions t
    join named_accounts na on na.id = t.account_id
    where t.user_id = (select auth.uid())
    union
    select t.id from public.transactions t
    join named_accounts na on na.id = t.to_account_id
    where t.user_id = (select auth.uid())
  )
  select
    t.id,
    case
      when p_amount is not null and t.amount = p_amount then 'amount'
      when t.note ilike '%' || p_pattern || '%' then 'note'
      when t.payee ilike '%' || p_pattern || '%' then 'payee'
      when t.category_id in (select nc.id from named_categories nc) then 'category'
      else 'account'
    end as reason,
    t.occurred_at,
    t.type,
    t.amount
  from candidates c
  join public.transactions t on t.id = c.id
  order by t.occurred_at desc, t.id desc
  limit case when p_limit is null then null else greatest(1, least(p_limit, 501)) end;
$function$;

drop function public.record_totals(
  timestamptz, timestamptz, text, public.transaction_type[], uuid[], uuid[],
  boolean, bigint, bigint
);

CREATE FUNCTION public.record_totals(p_starts_at timestamp with time zone DEFAULT NULL::timestamp with time zone, p_ends_at timestamp with time zone DEFAULT NULL::timestamp with time zone, p_search text DEFAULT NULL::text, p_types transaction_type[] DEFAULT NULL::transaction_type[], p_account_ids uuid[] DEFAULT NULL::uuid[], p_category_ids uuid[] DEFAULT NULL::uuid[], p_worth boolean DEFAULT NULL::boolean, p_min bigint DEFAULT NULL::bigint, p_max bigint DEFAULT NULL::bigint, p_tag_ids uuid[] DEFAULT NULL::uuid[])
 RETURNS TABLE(income bigint, expense bigint, records integer)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select
    coalesce(sum(t.amount) filter (where t.type = 'income'), 0)::bigint,
    coalesce(sum(t.amount) filter (where t.type = 'expense'), 0)::bigint,
    count(*)::integer
  from public.transactions t
  where t.user_id = (select auth.uid())
    and (p_starts_at is null or t.occurred_at >= p_starts_at)
    and (p_ends_at is null or t.occurred_at < p_ends_at)
    and (p_search is null or t.note ilike '%' || p_search || '%')
    and (p_types is null or t.type = any (p_types))
    and (
      p_account_ids is null
      or t.account_id = any (p_account_ids)
      or t.to_account_id = any (p_account_ids)
    )
    and (p_category_ids is null or t.category_id = any (p_category_ids))
    and (p_worth is null or t.worth_it = p_worth)
    and (p_min is null or t.amount >= p_min)
    and (p_max is null or t.amount <= p_max)
    and (
      p_tag_ids is null
      or exists (
        select 1 from public.transaction_tags tt
        where tt.transaction_id = t.id and tt.tag_id = any (p_tag_ids)
      )
    );
$function$;

revoke all on function public.record_totals(
  timestamptz, timestamptz, text, public.transaction_type[], uuid[], uuid[],
  boolean, bigint, bigint, uuid[]
) from public;
grant execute on function public.record_totals(
  timestamptz, timestamptz, text, public.transaction_type[], uuid[], uuid[],
  boolean, bigint, bigint, uuid[]
) to authenticated;
