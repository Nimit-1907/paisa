-- Paisa: a month can start on payday.
--
-- A month was always the 1st to the last day, so with a salary on the 20th
-- every budget and every month total split one pay period across two months.
-- profiles.month_start_day (1 to 28; 1 is the calendar month, as before)
-- moves every month's start: with 20, "December" runs 20 Dec to 19 Jan, named
-- by the month it starts in.
--
-- Two helpers carry it, so no function does its own month arithmetic:
--   month_bounds(month)  where a named month starts and ends, as days and as
--                        instants at local midnight in the user's zone;
--   cycle_of(day)        which named month a local day belongs to.
-- The month summary, the regret total, an account's month, budget hints,
-- budget_status and month_recurring_spent now read them. Budgets keep their
-- key, the 1st of the named month, so existing budgets apply to the cycle
-- that starts in their month. Not past 28, so every month has its start day.

alter table public.profiles
  add column month_start_day smallint not null default 1
    check (month_start_day between 1 and 28);

comment on column public.profiles.month_start_day is
  'The day of the month a month starts on (payday). 1 is the calendar month.';

-- profiles is updated column by column (see password_attempts); this one is
-- the user's to change.
grant update (month_start_day) on public.profiles to authenticated;

create function public.month_start_day()
returns smallint
language sql
stable
set search_path = ''
as $$
  select coalesce(
    (select p.month_start_day from public.profiles p where p.id = (select auth.uid())),
    1
  )::smallint;
$$;

create function public.month_bounds(p_month date)
returns table (
  starts_on date,
  ends_on date,
  starts_at timestamptz,
  ends_at timestamptz
)
language sql
stable
set search_path = ''
as $$
  with m as (
    select
      date_trunc('month', p_month::timestamp)::date as first,
      public.month_start_day() as day,
      public.user_timezone() as tz
  ),
  d as (
    select
      m.first + (m.day - 1) as starts_on,
      (m.first + interval '1 month')::date + (m.day - 1) as next_starts_on,
      m.tz
    from m
  )
  select
    d.starts_on,
    d.next_starts_on - 1,
    d.starts_on::timestamp at time zone d.tz,
    d.next_starts_on::timestamp at time zone d.tz
  from d;
$$;

comment on function public.month_bounds(date) is
  'Where the named month starts and ends for the caller, as days and as local-midnight instants.';

create function public.cycle_of(p_day date)
returns date
language sql
stable
set search_path = ''
as $$
  select case
    when extract(day from p_day) >= public.month_start_day()
      then date_trunc('month', p_day::timestamp)::date
    else (date_trunc('month', p_day::timestamp) - interval '1 month')::date
  end;
$$;

comment on function public.cycle_of(date) is
  'The named month (its 1st) a local day belongs to, given the caller''s month start day.';

grant execute on function public.month_start_day(), public.month_bounds(date), public.cycle_of(date)
  to authenticated;
revoke execute on function public.month_start_day(), public.month_bounds(date), public.cycle_of(date)
  from anon;

-- ------------------------------------------------- the month functions ---

CREATE OR REPLACE FUNCTION public.month_summary(p_month date)
 RETURNS TABLE(month_start date, total_income bigint, total_expense bigint, net bigint, categories jsonb)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  with settings as (
    select
      public.user_timezone() as tz,
      date_trunc('month', p_month::timestamp)::date as month_start
  ),
  bounds as (
    select
      s.month_start,
      -- Compared as timestamptz so the index on (user_id, occurred_at) is
      -- usable, and so a 11pm IST purchase on the 31st stays in its month.
      (select mb.starts_at from public.month_bounds(s.month_start) mb) as starts_at,
      (select mb.ends_at from public.month_bounds(s.month_start) mb)
        as ends_at
    from settings s
  ),
  scoped as (
    select t.*
    from public.transactions t, bounds b
    where t.user_id = (select auth.uid())
      and t.occurred_at >= b.starts_at
      and t.occurred_at < b.ends_at
  ),
  totals as (
    select
      coalesce(sum(s.amount) filter (where s.type = 'income'), 0)::bigint
        as total_income,
      coalesce(sum(s.amount) filter (where s.type = 'expense'), 0)::bigint
        as total_expense
    from scoped s
  ),
  by_category as (
    select
      c.id,
      c.name,
      c.icon,
      sum(s.amount)::bigint as total
    from scoped s
    join public.categories c on c.id = s.category_id
    where s.type = 'expense'
    group by c.id, c.name, c.icon
  )
  select
    b.month_start,
    t.total_income,
    t.total_expense,
    (t.total_income - t.total_expense)::bigint as net,
    coalesce(
      (
        select jsonb_agg(
          jsonb_build_object(
            'category_id', bc.id,
            'name', bc.name,
            'icon', bc.icon,
            'total', bc.total
          )
          order by bc.total desc, bc.name
        )
        from by_category bc
      ),
      '[]'::jsonb
    ) as categories
  from totals t, bounds b;
$function$;

CREATE OR REPLACE FUNCTION public.account_month_flow(p_account_id uuid, p_month date)
 RETURNS TABLE(money_in bigint, money_out bigint)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  with settings as (
    select
      public.user_timezone() as tz,
      date_trunc('month', p_month::timestamp)::date as month_start
  ),
  bounds as (
    select
      (select mb.starts_at from public.month_bounds(s.month_start) mb) as starts_at,
      (select mb.ends_at from public.month_bounds(s.month_start) mb)
        as ends_at
    from settings s
  ),
  scoped as (
    select t.type, t.amount, t.account_id, t.to_account_id
    from public.transactions t, bounds b
    where t.user_id = (select auth.uid())
      and (t.account_id = p_account_id or t.to_account_id = p_account_id)
      and t.occurred_at >= b.starts_at
      and t.occurred_at < b.ends_at
  )
  select
    coalesce(sum(s.amount) filter (
      where s.type = 'income'
         or (s.type = 'transfer' and s.to_account_id = p_account_id)
    ), 0)::bigint as money_in,
    coalesce(sum(s.amount) filter (
      where s.type = 'expense'
         or (s.type = 'transfer' and s.account_id = p_account_id)
    ), 0)::bigint as money_out
  from scoped s;
$function$;

CREATE OR REPLACE FUNCTION public.month_regret(p_month date)
 RETURNS bigint
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  with bounds as (
    select mb.starts_at, mb.ends_at from public.month_bounds(p_month) mb
  )
  select coalesce(sum(t.amount), 0)::bigint
  from public.transactions t, bounds b
  where t.user_id = (select auth.uid())
    and t.type = 'expense'
    and t.worth_it = false
    and t.occurred_at >= b.starts_at
    and t.occurred_at < b.ends_at;
$function$;

CREATE OR REPLACE FUNCTION public.budget_hints(p_month date)
 RETURNS TABLE(category_id uuid, last_month bigint, three_month_average bigint)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  -- Whole months as the user counts them: with a payday start, "last
  -- month" is the last full cycle, not the calendar month.
  with bounds as (
    select
      -- Read once here, not once per record below.
      public.month_start_day() as start_day,
      public.user_timezone() as tz,
      (date_trunc('month', p_month) - interval '1 month')::date as previous,
      (select mb.starts_at from public.month_bounds((date_trunc('month', p_month) - interval '3 months')::date) mb) as window_starts_at,
      (select mb.starts_at from public.month_bounds(date_trunc('month', p_month)::date) mb) as window_ends_at
  ),
  months as (
    select
      t.category_id,
      -- cycle_of() inline: a day belongs to the named month of the date
      -- (start_day - 1) days before it.
      date_trunc(
        'month',
        (t.occurred_at at time zone b.tz)::date - (b.start_day - 1)
      )::date as month,
      sum(t.amount)::bigint as spent
    from public.transactions t, bounds b
    where t.user_id = (select auth.uid())
      and t.type = 'expense'
      and t.category_id is not null
      and t.occurred_at >= b.window_starts_at
      and t.occurred_at < b.window_ends_at
    group by 1, 2
  )
  select
    m.category_id,
    coalesce(
      max(m.spent) filter (where m.month = (select previous from bounds)),
      0
    )::bigint as last_month,
    (sum(m.spent) / 3)::bigint as three_month_average
  from months m
  group by m.category_id;
$function$;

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
    (select b.amount from public.budgets b, month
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

CREATE OR REPLACE FUNCTION public.month_recurring_spent(p_month date)
 RETURNS TABLE(category_id uuid, spent bigint)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
  select t.category_id, sum(t.amount)::bigint
  from public.transactions t, public.month_bounds(p_month) mb
  where t.user_id = (select auth.uid())
    and t.type = 'expense'
    and t.recurring_rule_id is not null
    and t.occurred_at >= mb.starts_at
    and t.occurred_at < mb.ends_at
  group by t.category_id;
$function$;

-- ------------------------------------------------------------ settings ---

drop function public.update_settings(text, smallint, text, text, text, smallint, text);

CREATE FUNCTION public.update_settings(p_display_name text, p_week_start smallint, p_theme text, p_code text, p_symbol text, p_decimals smallint, p_timezone text, p_month_start_day smallint)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare
  v_user uuid := (select auth.uid());
  v_rescaled integer := 0;
begin
  if v_user is null then
    raise exception 'update_settings() needs an authenticated user'
      using errcode = '42501';
  end if;

  if p_week_start < 0 or p_week_start > 6 then
    raise exception 'week start must be 0 (Sunday) to 6 (Saturday)'
      using errcode = '22023';
  end if;

  if p_theme not in ('light', 'dark', 'system') then
    raise exception 'unknown theme %', p_theme using errcode = '22023';
  end if;

  -- profiles_check_timezone() refuses an unknown zone; this whole call is one
  -- transaction, so nothing else on the form is saved either.
  update public.profiles pr
  set display_name = p_display_name,
      week_start = p_week_start,
      theme = p_theme,
      timezone = p_timezone,
      month_start_day = p_month_start_day
  where pr.id = v_user;

  if not found then
    raise exception 'no profile for this user' using errcode = 'P0002';
  end if;

  v_rescaled := public.change_currency(p_code, p_symbol, p_decimals);

  return v_rescaled;
end;
$function$;

comment on function public.update_settings(text, smallint, text, text, text, smallint, text, smallint) is
  'Saves the whole settings form, time zone and month start day included, in one transaction. Returns how many transactions the currency change rescaled.';

revoke execute on function
  public.update_settings(text, smallint, text, text, text, smallint, text, smallint)
  from public, anon;
grant execute on function
  public.update_settings(text, smallint, text, text, text, smallint, text, smallint)
  to authenticated;
