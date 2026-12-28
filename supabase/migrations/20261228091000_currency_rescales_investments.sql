-- Paisa: a currency change rescales investments too.
--
-- change_currency() was written before the investments ledger existed, so
-- moving to a currency with a different number of decimal places (₹ to ¥,
-- or to a three-decimal dinar) rescaled transactions, balances, budgets and
-- rules, and left every investment amount as it was: a ₹1,00,000 goal read
-- as ¥1,00,00,000 afterwards. Same function, three more tables.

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

  update public.investment_entries e
  set amount = greatest(1, round(e.amount::numeric * v_factor)::bigint),
      price = case when e.price is null then null
        else greatest(1, round(e.price::numeric * v_factor)::bigint) end
  where e.user_id = v_user;

  return v_touched;
end;
$$;

comment on function public.change_currency(text, text, smallint) is
  'Sets the caller''s currency and rescales every stored amount, investments included, when the number of decimal places changes. Returns how many transactions were rescaled.';
