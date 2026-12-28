-- Paisa: what a budget did not use, carried into the next month.
--
-- A budget was the same every month whatever happened in the last: ₹2,000
-- left on Shopping in November was simply gone, and ₹1,500 over was
-- forgotten. A budget can now roll over. With it on, what a month leaves
-- (or overspends) moves the next month's limit up (or down), and a run of
-- rolling months carries forward month after month. Off by default.

alter table public.budgets
  add column rollover boolean not null default false;

comment on column public.budgets.rollover is
  'What this month leaves, or overspends, carries into the next month''s limit for this category.';

-- What each category carries into a month: over the unbroken run of
-- finished months before it whose budgets roll over, each month's limit
-- less what it spent, added up (a month's carry is its limit plus the
-- carry it was given, less its spending, which unrolls to that sum).
-- Negative after an overspend. A month still running carries nothing yet,
-- so neither does any month after it. Two years back at most. One query.
create function public.budget_carry(
  p_month date,
  p_category_id uuid default null
)
returns table (category_id uuid, carry bigint)
language sql
stable
set search_path = ''
as $$
  with months as (
    select
      (date_trunc('month', p_month::timestamp)::date
        - make_interval(months => n))::date as month,
      n
    from generate_series(1, 24) as n
  ),
  rolling as (
    select b.category_id, b.month, b.amount, m.n
    from public.budgets b
    join months m on m.month = b.month
    cross join lateral public.month_bounds(b.month) mb
    where b.user_id = (select auth.uid())
      and b.rollover
      and (p_category_id is null or b.category_id = p_category_id)
      and mb.ends_at <= now()
  ),
  -- Unbroken back from the month just before: the k-th nearest is k back.
  chain as (
    select r.*
    from (
      select r.*, row_number() over (
        partition by r.category_id order by r.n
      ) as k
      from rolling r
    ) r
    where r.k = r.n
  ),
  spent as (
    select c.category_id, c.month, coalesce(sum(t.amount), 0) as total
    from chain c
    cross join lateral public.month_bounds(c.month) mb
    left join public.transactions t
      on t.user_id = (select auth.uid())
     and t.category_id = c.category_id
     and t.type = 'expense'
     and t.occurred_at >= mb.starts_at
     and t.occurred_at < mb.ends_at
    group by c.category_id, c.month
  )
  select c.category_id, sum(c.amount - s.total)::bigint
  from chain c
  join spent s on s.category_id = c.category_id and s.month = c.month
  group by c.category_id;
$$;

comment on function public.budget_carry(date, uuid) is
  'Per category, what rolling budgets before p_month carry into it: positive when they left money, negative when they overspent.';

revoke all on function public.budget_carry(date, uuid) from public, anon;
grant execute on function public.budget_carry(date, uuid) to authenticated;

drop function public.set_budget(uuid, date, bigint, boolean, integer);

CREATE FUNCTION public.set_budget(p_category_id uuid, p_month date, p_amount bigint, p_apply_forward boolean DEFAULT false, p_horizon integer DEFAULT 12, p_rollover boolean DEFAULT false)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_user uuid := (select auth.uid());
  v_month date := date_trunc('month', p_month::timestamp)::date;
  v_previous bigint;
  v_existing bigint;
  v_cursor date;
  v_written integer := 0;
  v_step integer;
begin
  if v_user is null then
    raise exception 'set_budget() needs an authenticated user'
      using errcode = '42501';
  end if;

  if p_amount <= 0 then
    raise exception 'a budget has to be more than zero'
      using errcode = '22023';
  end if;

  -- Read before writing: the old value is what decides which later months
  -- count as "still following this one".
  select b.amount
    into v_previous
  from public.budgets b
  where b.user_id = v_user
    and b.category_id = p_category_id
    and b.month = v_month;

  insert into public.budgets (user_id, category_id, month, amount, rollover)
  values (v_user, p_category_id, v_month, p_amount, p_rollover)
  on conflict (user_id, category_id, month)
  do update set amount = excluded.amount, rollover = excluded.rollover;

  v_written := 1;

  if not p_apply_forward then
    return v_written;
  end if;

  for v_step in 1..greatest(0, least(p_horizon, 60)) loop
    v_cursor := (v_month + make_interval(months => v_step))::date;

    select b.amount
      into v_existing
    from public.budgets b
    where b.user_id = v_user
      and b.category_id = p_category_id
      and b.month = v_cursor;

    -- A month that was set to something else is the user's own decision, and
    -- so is where the run ends.
    if v_existing is not null
      and (v_previous is null or v_existing <> v_previous)
    then
      exit;
    end if;

    insert into public.budgets (user_id, category_id, month, amount, rollover)
    values (v_user, p_category_id, v_cursor, p_amount, p_rollover)
    on conflict (user_id, category_id, month)
    do update set amount = excluded.amount, rollover = excluded.rollover;

    v_written := v_written + 1;
  end loop;

  return v_written;
end;
$function$;

revoke all on function public.set_budget(uuid, date, bigint, boolean, integer, boolean) from public, anon;
grant execute on function public.set_budget(uuid, date, bigint, boolean, integer, boolean) to authenticated;

-- The switch comes along when a month copies the one before.
CREATE OR REPLACE FUNCTION public.copy_budgets_from_previous_month(p_month date)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_user uuid := (select auth.uid());
  v_month date := date_trunc('month', p_month::timestamp)::date;
  v_copied integer;
begin
  if v_user is null then
    raise exception 'copy_budgets_from_previous_month() needs an authenticated user'
      using errcode = '42501';
  end if;

  with source as (
    select b.category_id, b.amount, b.rollover
    from public.budgets b
    join public.categories c
      on c.id = b.category_id
     and c.archived = false
    where b.user_id = v_user
      and b.month = (v_month - interval '1 month')::date
  ),
  inserted as (
    insert into public.budgets (user_id, category_id, month, amount, rollover)
    select v_user, s.category_id, v_month, s.amount, s.rollover
    from source s
    on conflict (user_id, category_id, month) do nothing
    returning 1
  )
  select count(*)::integer into v_copied from inserted;

  -- The limit for the whole month comes along, unless this month has one.
  insert into public.month_budgets (user_id, month, amount)
  select v_user, v_month, m.amount
  from public.month_budgets m
  where m.user_id = v_user
    and m.month = (v_month - interval '1 month')::date
  on conflict (user_id, month) do nothing;

  return v_copied;
end;
$function$;

-- The 80% and 100% alerts measure against the limit with its carry.
CREATE OR REPLACE FUNCTION public.budget_status(p_category_id uuid, p_occurred_at timestamp with time zone)
 RETURNS TABLE(name text, budget bigint, spent bigint)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  -- The month the record belongs to, which with a payday start may be the
  -- calendar month before.
  with month as (
    select public.cycle_of((p_occurred_at at time zone public.user_timezone())::date) as starts_on
  ),
  bounds as (
    select mb.starts_at, mb.ends_at
    from month, public.month_bounds(month.starts_on) mb
  )
  select
    c.name,
    -- The limit this month, with what earlier months rolled into it.
    (select greatest(b.amount + coalesce((
        select bc.carry from public.budget_carry(month.starts_on, c.id) bc
      ), 0), 0)
      from public.budgets b, month
      where b.category_id = c.id and b.month = month.starts_on),
    coalesce((
      select sum(t.amount)
      from public.transactions t, bounds
      where t.category_id = c.id
        and t.type = 'expense'
        and t.occurred_at >= bounds.starts_at
        and t.occurred_at < bounds.ends_at
    ), 0)::bigint
  from public.categories c
  where c.id = p_category_id
    and c.user_id = (select auth.uid());
$function$;
