-- Paisa: what each category came to on each day, or in each month.
--
-- category_totals says where a period went and period_series says when. The
-- replay on Insights and the day line on Budgets need both at once. Same
-- window, same rows and same buckets as those two, so the last step of a
-- replay is exactly the list it started from. A bucket with nothing in it
-- has no row.
create function public.category_series(
  p_from date,
  p_to date,
  p_bucket text,
  p_kind public.category_kind
)
returns table (bucket_start date, category_id uuid, total bigint)
language plpgsql
stable
set search_path = ''
as $$
declare
  v_tz text := public.user_timezone();
begin
  perform public.assert_bucket(p_from, p_to, p_bucket);

  return query
  select
    date_trunc(
      p_bucket,
      ((t.occurred_at at time zone v_tz)::date)::timestamp
    )::date,
    t.category_id,
    sum(t.amount)::bigint
  from public.transactions t
  cross join public.local_day_range(p_from, p_to) b
  where t.user_id = (select auth.uid())
    and t.category_id is not null
    and t.type = (p_kind::text)::public.transaction_type
    and t.occurred_at >= b.starts_at
    and t.occurred_at < b.ends_at
  group by 1, 2
  order by 1, 2;
end;
$$;

comment on function public.category_series(date, date, text, public.category_kind) is
  'Per bucket and category, what was spent or received between two local days. Adds up to category_totals over the same days.';

revoke all on function public.category_series(date, date, text, public.category_kind) from public, anon;
grant execute on function public.category_series(date, date, text, public.category_kind) to authenticated;
