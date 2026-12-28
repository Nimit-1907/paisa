-- Paisa: an investment paid from an account.
--
-- A SIP debited the bank, but nothing in Paisa said so: the bank's balance
-- stayed where it was unless the instalment was also entered by hand as a
-- transfer or an expense, and then it counted as spending. An investment
-- can now name the account it is paid from. Every entry made after that
-- (each scheduled instalment, a lump sum, a redemption, a maturity
-- payout) records the account the money went through, and the account's
-- balance, its month's in and out, its usage and the Analysis line count
-- it. Investing is not spending, so no record is written; the money only
-- changes place, and net worth does not move.
--
-- Entries made before an account was named keep none: they were paid for
-- however they were paid for at the time.

alter table public.investments
  add column account_id uuid references public.accounts (id) on delete restrict;

alter table public.investment_entries
  add column account_id uuid references public.accounts (id) on delete restrict;

create index investment_entries_account_idx
  on public.investment_entries (account_id) where account_id is not null;

-- account_usage and the delete guard look investments up by account.
create index investments_account_idx
  on public.investments (account_id) where account_id is not null;

comment on column public.investments.account_id is
  'The account instalments and other entries are paid from (and redemptions paid into). Optional.';
comment on column public.investment_entries.account_id is
  'The account this entry moved money through, taken from its investment when it was made.';

-- The account, like the goal, must be the user's own.
create or replace function public.check_investment_refs()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.goal_id is not null and not exists (
    select 1 from public.investment_goals g
    where g.id = new.goal_id and g.user_id = new.user_id
  ) then
    raise exception 'goal % does not belong to user %', new.goal_id, new.user_id
      using errcode = '42501';
  end if;

  perform public.check_account_owner(new.user_id, new.account_id);

  return new;
end;
$$;

drop trigger investments_check_refs on public.investments;
create trigger investments_check_refs
  before insert or update of user_id, goal_id, account_id
  on public.investments
  for each row execute function public.check_investment_refs();

-- An entry takes its investment's account when it is made, so a schedule
-- posting overnight, a lump sum and a payout all go through the same one.
create or replace function public.check_investment_entry_refs()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_account uuid;
begin
  select i.account_id into v_account
  from public.investments i
  where i.id = new.investment_id and i.user_id = new.user_id;

  if not found then
    raise exception 'investment % does not belong to user %',
      new.investment_id, new.user_id
      using errcode = '42501';
  end if;

  if tg_op = 'INSERT' and new.account_id is null then
    new.account_id := v_account;
  end if;

  perform public.check_account_owner(new.user_id, new.account_id);

  return new;
end;
$$;

drop trigger investment_entries_check_refs on public.investment_entries;
create trigger investment_entries_check_refs
  before insert or update of user_id, investment_id, account_id
  on public.investment_entries
  for each row execute function public.check_investment_entry_refs();

-- -------------------------------------------------------------- views ---

create or replace view public.account_balances
with (security_invoker = true) as
with movements as (
  select
    t.user_id,
    t.account_id,
    case when t.type = 'income' then t.amount else -t.amount end as delta
  from public.transactions t
  union all
  select
    t.user_id,
    t.to_account_id as account_id,
    t.amount as delta
  from public.transactions t
  where t.type = 'transfer' and t.to_account_id is not null
  union all
  select
    d.user_id,
    d.account_id,
    case when d.kind in ('borrowed', 'got_back') then d.amount else -d.amount end
  from public.debt_movements d
  union all
  select
    e.user_id,
    e.account_id,
    case when e.type = 'redeem' then e.amount else -e.amount end
  from public.investment_entries e
  where e.account_id is not null
)
select
  a.id as account_id,
  a.user_id,
  a.name,
  a.type,
  a.icon,
  a.include_in_total,
  a.archived,
  a.sort_order,
  a.initial_balance,
  (a.initial_balance::numeric + coalesce(sum(m.delta), 0))::bigint as balance,
  count(m.delta)::integer as movement_count
from public.accounts a
left join movements m on m.account_id = a.id and m.user_id = a.user_id
group by a.id;

comment on view public.account_balances is
  'Per-account current balance: initial_balance + income - expense +/- transfers +/- lending +/- investing.';

create or replace view public.account_usage
with (security_invoker = true)
as
select
  a.id as account_id,
  a.user_id,
  (
    (select count(*) from public.transactions t
      where t.account_id = a.id or t.to_account_id = a.id)
    + (select count(*) from public.debt_movements d where d.account_id = a.id)
    + (select count(*) from public.investment_entries e where e.account_id = a.id)
  )::integer as transaction_count,
  (
    (select count(*) from public.recurring_rules r
      where r.account_id = a.id or r.to_account_id = a.id)
    + (select count(*) from public.investments i where i.account_id = a.id)
  )::integer as recurring_rule_count
from public.accounts a;

comment on view public.account_usage is
  'Per account: how many records (lending and investing included) and schedules (recurring rules and investments paid from it) reference it.';

-- ---------------------------------------------- analysis and the month ---

CREATE OR REPLACE FUNCTION public.balance_series(p_from date, p_to date, p_bucket text, p_account_id uuid DEFAULT NULL::uuid)
 RETURNS TABLE(bucket_start date, balance bigint)
 LANGUAGE plpgsql
 STABLE
 SET search_path TO ''
AS $function$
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

    union all

    -- Lending and borrowing move money through an account too.
    select
      d.account_id,
      d.occurred_at,
      case when d.kind in ('borrowed', 'got_back') then d.amount else -d.amount end
    from public.debt_movements d
    where d.user_id = v_user

    union all

    -- And so does investing from one, or redeeming into it, at local
    -- midday on the entry's day.
    select
      e.account_id,
      (e.occurred_on + time '12:00')::timestamp at time zone v_tz,
      case when e.type = 'redeem' then e.amount else -e.amount end
    from public.investment_entries e
    where e.user_id = v_user
      and e.account_id is not null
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
    select mb.starts_at, mb.ends_at, mb.starts_on, mb.ends_on
    from settings s, public.month_bounds(s.month_start) mb
  ),
  scoped as (
    select t.type::text as type, t.amount, t.account_id, t.to_account_id
    from public.transactions t, bounds b
    where t.user_id = (select auth.uid())
      and (t.account_id = p_account_id or t.to_account_id = p_account_id)
      and t.occurred_at >= b.starts_at
      and t.occurred_at < b.ends_at

    union all

    -- Lending and investing move money through the account too, so the
    -- month's in and out agree with its balance.
    select
      case when d.kind in ('borrowed', 'got_back') then 'income' else 'expense' end,
      d.amount, d.account_id, null
    from public.debt_movements d, bounds b
    where d.user_id = (select auth.uid())
      and d.account_id = p_account_id
      and d.occurred_at >= b.starts_at
      and d.occurred_at < b.ends_at

    union all

    select
      case when e.type = 'redeem' then 'income' else 'expense' end,
      e.amount, e.account_id, null
    from public.investment_entries e, bounds b
    where e.user_id = (select auth.uid())
      and e.account_id = p_account_id
      -- An entry is a day: compared with the month's own days, no time zone
      -- arithmetic per row.
      and e.occurred_on between b.starts_on and b.ends_on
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
