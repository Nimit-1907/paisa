-- Paisa: a category's budget and spending for one month, for the alert a
-- save shows when it crosses 80% or 100% of a budget.
--
-- The month is the one the record falls in, read in the user's time zone,
-- so a record dated 00:30 on the 1st counts towards the new month. Runs as
-- the caller, under RLS. budget is null when that month has no budget.

create function public.budget_status(
  p_category_id uuid,
  p_occurred_at timestamptz
)
returns table (
  name text,
  budget bigint,
  spent bigint
)
language sql
stable
set search_path = ''
as $$
  with month as (
    select date_trunc(
      'month', (p_occurred_at at time zone public.user_timezone())
    )::date as starts_on
  )
  select
    c.name,
    (select b.amount from public.budgets b, month
      where b.category_id = c.id and b.month = month.starts_on),
    coalesce((
      select sum(t.amount)
      from public.transactions t, month
      where t.category_id = c.id
        and t.type = 'expense'
        and t.occurred_at >= (month.starts_on::timestamp at time zone public.user_timezone())
        and t.occurred_at < ((month.starts_on + interval '1 month')::timestamp
                             at time zone public.user_timezone())
    ), 0)::bigint
  from public.categories c
  where c.id = p_category_id
    and c.user_id = (select auth.uid());
$$;

comment on function public.budget_status(uuid, timestamptz) is
  'A category''s budget and spending for the month a moment falls in, for the save toast.';

revoke all on function public.budget_status(uuid, timestamptz) from public;
grant execute on function public.budget_status(uuid, timestamptz) to authenticated;
