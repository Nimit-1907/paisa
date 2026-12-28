-- Paisa: the Analysis balance line leaves archived accounts out.
--
-- With no account chosen, the line meant "every account that counts towards
-- the total" but read only include_in_total, which archiving does not clear.
-- The Accounts screen's total counts active accounts only, so the two figures
-- disagreed by whatever the archived accounts still held.

create or replace function public.balance_series(
  p_from date,
  p_to date,
  p_bucket text,
  p_account_id uuid default null
)
returns table (
  bucket_start date,
  balance bigint
)
language plpgsql
stable
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_tz text := public.user_timezone();
  v_starts_at timestamptz;
begin
  perform public.assert_bucket(p_from, p_to, p_bucket);

  v_starts_at := (p_from::timestamp at time zone v_tz);

  return query
  with accounts as (
    select a.id, a.initial_balance
    from public.accounts a
    where a.user_id = v_user
      and (
        case when p_account_id is null
          -- Archived accounts are left out of "all", as the Accounts
          -- total leaves them out; chosen by id, one still draws its line.
          then a.include_in_total and not a.archived
          else a.id = p_account_id
        end
      )
  ),
  -- Both legs of a transfer, as a signed delta against one account.
  movements as (
    select
      t.account_id,
      t.occurred_at,
      case when t.type = 'income' then t.amount else -t.amount end as delta
    from public.transactions t
    where t.user_id = v_user

    union all

    select
      t.to_account_id,
      t.occurred_at,
      t.amount
    from public.transactions t
    where t.user_id = v_user
      and t.type = 'transfer'
      and t.to_account_id is not null
  ),
  scoped as (
    select m.occurred_at, m.delta
    from movements m
    join accounts a on a.id = m.account_id
  ),
  opening as (
    select
      (select coalesce(sum(a.initial_balance), 0) from accounts a)
      + coalesce(
          (select sum(s.delta) from scoped s where s.occurred_at < v_starts_at),
          0
        ) as amount
  ),
  buckets as (
    select public.bucket_starts(p_from, p_to, p_bucket) as starts_on
  ),
  per_bucket as (
    select
      date_trunc(
        p_bucket,
        ((s.occurred_at at time zone v_tz)::date)::timestamp
      )::date as starts_on,
      sum(s.delta) as delta
    from scoped s, public.local_day_range(p_from, p_to) b
    where s.occurred_at >= b.starts_at
      and s.occurred_at < b.ends_at
    group by 1
  )
  select
    k.starts_on,
    ((select o.amount from opening o)
      + coalesce(
          sum(coalesce(p.delta, 0)) over (order by k.starts_on),
          0
        ))::bigint
  from buckets k
  left join per_bucket p on p.starts_on = k.starts_on
  order by k.starts_on;
end;
$$;
