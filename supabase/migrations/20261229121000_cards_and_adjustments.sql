-- Paisa: cards with a limit and a due day, and what an account really holds.
--
-- A credit card was only a balance below zero: no limit to measure it
-- against, no day its bill falls due. credit_limit and due_day (cards only)
-- let the Accounts list say "₹12,340 of ₹1,00,000 · due 2 Jan", and put the
-- bill on the due line on Records when it is close.
--
-- adjust_account_balance() replaces the only way an account could be made to
-- match the bank, which was editing its opening balance and quietly moving
-- every balance before it. It logs one record for the difference instead,
-- dated now, in a "Balance adjustment" category of the right kind, created
-- the first time it is needed.

alter table public.accounts
  add column credit_limit bigint check (credit_limit is null or credit_limit > 0),
  add column due_day smallint check (due_day is null or due_day between 1 and 31),
  add constraint accounts_card_fields_check check (
    type = 'card' or (credit_limit is null and due_day is null)
  );

comment on column public.accounts.credit_limit is
  'A card''s credit limit in minor units. Cards only.';
comment on column public.accounts.due_day is
  'The day of the month a card''s bill falls due. Cards only; clamped to short months.';

-- --------------------------------------------------- adjust to the bank ---

create or replace function public.adjust_account_balance(
  p_account_id uuid,
  p_target bigint
)
returns bigint
language plpgsql
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_balance bigint;
  v_difference bigint;
  v_kind public.category_kind;
  v_category uuid;
begin
  if v_user is null then
    raise exception 'adjust_account_balance() needs an authenticated user'
      using errcode = '42501';
  end if;

  select b.balance into v_balance
  from public.account_balances b
  where b.account_id = p_account_id and b.user_id = v_user;

  if v_balance is null then
    raise exception 'no such account' using errcode = 'P0002';
  end if;

  v_difference := p_target - v_balance;
  if v_difference = 0 then
    return 0;
  end if;

  v_kind := case when v_difference > 0 then 'income' else 'expense' end;

  select c.id into v_category
  from public.categories c
  where c.user_id = v_user and c.kind = v_kind
    and lower(btrim(c.name)) = 'balance adjustment';

  if v_category is null then
    insert into public.categories (user_id, name, kind, icon)
    values (v_user, 'Balance adjustment', v_kind, 'CircleDollarSign')
    returning id into v_category;
  elsif exists (
    select 1 from public.categories c where c.id = v_category and c.archived
  ) then
    update public.categories set archived = false where id = v_category;
  end if;

  insert into public.transactions (
    user_id, type, amount, account_id, category_id, note, occurred_at
  )
  values (
    v_user, v_kind::text::public.transaction_type, abs(v_difference),
    p_account_id, v_category, 'Balance adjustment', now()
  );

  return v_difference;
end;
$$;

comment on function public.adjust_account_balance(uuid, bigint) is
  'Brings an account to the balance the bank shows by logging one adjustment record for the difference. Returns the difference.';

revoke all on function public.adjust_account_balance(uuid, bigint) from public, anon;
grant execute on function public.adjust_account_balance(uuid, bigint) to authenticated;

-- ------------------------------------------------------------ currency ---

CREATE OR REPLACE FUNCTION public.change_currency(p_code text, p_symbol text, p_decimals smallint)
 RETURNS integer
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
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
  set initial_balance = round(a.initial_balance::numeric * v_factor)::bigint,
      credit_limit = case when a.credit_limit is null then null
        else greatest(1, round(a.credit_limit::numeric * v_factor)::bigint) end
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
$function$;

comment on function public.change_currency(text, text, smallint) is
  'Sets the caller''s currency and rescales every stored amount (investments, month limits and card limits included) when the number of decimal places changes. Returns how many transactions were rescaled.';
