-- Paisa: totals for exactly the records a filtered list shows.
--
-- With a filter on, the month card still added up the whole month, so
-- "Food" showed every rupee spent in December above a list of food, and the
-- list's heading counted only the rows that had loaded.
--
-- record_totals() takes the same filters the list query applies, over a
-- window that may be one month, any range, or open at either end, and
-- returns what came in, what went out and how many records, over every
-- match rather than the loaded page.
--
-- `p_search` arrives escaped by the caller, as the list query's does.

create function public.record_totals(
  -- Null leaves that end of the window open.
  p_starts_at timestamptz default null,
  p_ends_at timestamptz default null,
  p_search text default null,
  p_types public.transaction_type[] default null,
  p_account_ids uuid[] default null,
  p_category_ids uuid[] default null,
  p_worth boolean default null,
  p_min bigint default null,
  p_max bigint default null
)
returns table (
  income bigint,
  expense bigint,
  records integer
)
language sql
stable
set search_path = ''
as $$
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
    and (p_max is null or t.amount <= p_max);
$$;

comment on function public.record_totals(
  timestamptz, timestamptz, text, public.transaction_type[], uuid[], uuid[],
  boolean, bigint, bigint
) is
  'Income, expense and record count over every record a filtered list shows.';

revoke all on function public.record_totals(
  timestamptz, timestamptz, text, public.transaction_type[], uuid[], uuid[],
  boolean, bigint, bigint
) from public;
grant execute on function public.record_totals(
  timestamptz, timestamptz, text, public.transaction_type[], uuid[], uuid[],
  boolean, bigint, bigint
) to authenticated;
