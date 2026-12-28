-- Paisa: a limit for the whole month, and what bills have already taken.
--
-- Budgets were per category only, so "the month" was the sum of category
-- budgets and spending in categories without one (rent, say) went unseen.
-- month_budgets holds an optional limit for the whole month, one row per
-- month like budgets, compared on the Budgets screen with all spending.
--
-- copy_budgets_from_previous_month() now copies the month limit too, and
-- change_currency() rescales it like every other amount (it was written
-- before this table and would otherwise leave it 100x off).
--
-- month_recurring_spent() says what recurring rules have already posted in
-- a month, by category, so the month-end projection can extrapolate the
-- everyday spending and add the bills once, instead of treating rent on the
-- 3rd as a daily habit.

create table public.month_budgets (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  month date not null
    check (month = date_trunc('month', month::timestamp)::date),
  amount bigint not null check (amount > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint month_budgets_user_month_key unique (user_id, month)
);

comment on table public.month_budgets is
  'An optional spending limit for a whole month, beside the per-category budgets.';

create trigger month_budgets_set_updated_at
  before update on public.month_budgets
  for each row execute function public.set_updated_at();

alter table public.month_budgets enable row level security;

create policy "month_budgets_select_own"
  on public.month_budgets for select to authenticated
  using (user_id = (select auth.uid()));

create policy "month_budgets_insert_own"
  on public.month_budgets for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "month_budgets_update_own"
  on public.month_budgets for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "month_budgets_delete_own"
  on public.month_budgets for delete to authenticated
  using (user_id = (select auth.uid()));

-- ----------------------------------------------------------------- copy ---

create or replace function public.copy_budgets_from_previous_month(
  p_month date
)
returns integer
language plpgsql
set search_path = ''
as $$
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
    select b.category_id, b.amount
    from public.budgets b
    join public.categories c
      on c.id = b.category_id
     and c.archived = false
    where b.user_id = v_user
      and b.month = (v_month - interval '1 month')::date
  ),
  inserted as (
    insert into public.budgets (user_id, category_id, month, amount)
    select v_user, s.category_id, v_month, s.amount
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
$$;


-- ------------------------------------------------------------ currency ---

create or replace function public.change_currency(
  p_code text,
  p_symbol text,
  p_decimals smallint
)
returns integer
language plpgsql
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_old smallint;
  v_factor numeric;
  v_touched integer := 0;
begin
  if v_user is null then
    raise exception 'change_currency() needs an authenticated user'
      using errcode = '42501';
  end if;

  if p_decimals < 0 or p_decimals > 3 then
    raise exception 'decimal places must be between 0 and 3'
      using errcode = '22023';
  end if;

  select pr.decimal_places into v_old
  from public.profiles pr
  where pr.id = v_user
  for update;

  if v_old is null then
    raise exception 'no profile for this user' using errcode = 'P0002';
  end if;

  update public.profiles pr
  set currency_code = p_code,
      currency_symbol = p_symbol,
      decimal_places = p_decimals
  where pr.id = v_user;

  if v_old = p_decimals then
    return 0;
  end if;

  -- 10^(new - old): greater than one when gaining decimals, a fraction when
  -- losing them. numeric throughout, rounded once at the end, so nothing is
  -- lost to binary floating point on the way.
  v_factor := power(10::numeric, (p_decimals - v_old)::numeric);

  with updated as (
    update public.transactions t
    set amount = greatest(1, round(t.amount::numeric * v_factor)::bigint)
    where t.user_id = v_user
    returning 1
  )
  select count(*)::integer into v_touched from updated;

  -- An opening balance may legitimately be zero or negative, so it is not
  -- floored the way an amount is.
  update public.accounts a
  set initial_balance = round(a.initial_balance::numeric * v_factor)::bigint
  where a.user_id = v_user;

  update public.budgets b
  set amount = greatest(1, round(b.amount::numeric * v_factor)::bigint)
  where b.user_id = v_user;

  update public.recurring_rules r
  set amount = greatest(1, round(r.amount::numeric * v_factor)::bigint)
  where r.user_id = v_user;

  -- Investments keep money in the same minor units. Every column is
  -- positive-or-null by its CHECK, so each is floored at one unit like an
  -- amount; a null stays null.
  update public.investment_goals g
  set target_amount = greatest(1, round(g.target_amount::numeric * v_factor)::bigint)
  where g.user_id = v_user and g.target_amount is not null;

  update public.investments i
  set maturity_amount = case when i.maturity_amount is null then null
        else greatest(1, round(i.maturity_amount::numeric * v_factor)::bigint) end,
      sched_amount = case when i.sched_amount is null then null
        else greatest(1, round(i.sched_amount::numeric * v_factor)::bigint) end
  where i.user_id = v_user;

  update public.month_budgets m
  set amount = greatest(1, round(m.amount::numeric * v_factor)::bigint)
  where m.user_id = v_user;

  update public.investment_entries e
  set amount = greatest(1, round(e.amount::numeric * v_factor)::bigint),
      price = case when e.price is null then null
        else greatest(1, round(e.price::numeric * v_factor)::bigint) end
  where e.user_id = v_user;

  return v_touched;
end;
$$;

comment on function public.change_currency(text, text, smallint) is
  'Sets the caller''s currency and rescales every stored amount, investments and month limits included, when the number of decimal places changes. Returns how many transactions were rescaled.';

-- ---------------------------------------------------- recurring spent ---

create function public.month_recurring_spent(p_month date)
returns table (
  category_id uuid,
  spent bigint
)
language sql
stable
set search_path = ''
as $$
  select t.category_id, sum(t.amount)::bigint
  from public.transactions t
  where t.user_id = (select auth.uid())
    and t.type = 'expense'
    and t.recurring_rule_id is not null
    and t.occurred_at >= (date_trunc('month', p_month::timestamp)
                          at time zone public.user_timezone())
    and t.occurred_at < ((date_trunc('month', p_month::timestamp) + interval '1 month')
                         at time zone public.user_timezone())
  group by t.category_id;
$$;

comment on function public.month_recurring_spent(date) is
  'Expenses recurring rules posted in a month, by category: the bills, apart from everyday spending.';

revoke all on function public.month_recurring_spent(date) from public;
grant execute on function public.month_recurring_spent(date) to authenticated;
