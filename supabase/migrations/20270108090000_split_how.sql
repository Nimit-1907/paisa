-- Paisa: a bill remembers how it was split.
--
-- "2 parts for the couple" and "the rest share what is left" are worked out
-- into exact amounts before they are saved, and the amounts stay the only
-- thing any balance reads. Kept beside each amount is how it came about, so
-- that changing the bill opens the split the way it was made:
--
--   parts   this person's parts, when the bill was split by shares
--   filled  nobody typed this amount; it is their part of what was left
--
-- Both come in on the shares list the functions already take. A share
-- without them is saved as before, so an older copy of the app still works,
-- and no bill already there changes.

alter table public.split_shares
  add column parts smallint check (parts between 1 and 99),
  add column filled boolean not null default false;

create or replace function public.split_apply_bill(
  p_bill uuid,
  p_group public.split_groups,
  p_me public.split_members,
  p_payer public.split_members,
  p_note text,
  p_amount bigint,
  p_split text,
  p_shares jsonb,
  p_account_id uuid,
  p_category_id uuid,
  p_occurred_at timestamptz
)
returns void
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_count integer;
  v_distinct integer;
  v_total bigint;
  v_mine bigint;
  v_expense uuid;
  v_lent uuid;
begin
  if p_amount is null or p_amount <= 0 then
    raise exception 'an amount has to be more than zero' using errcode = '22023';
  end if;
  if p_split not in ('equal', 'exact') then
    raise exception 'split is equal or exact' using errcode = '22023';
  end if;
  if jsonb_typeof(p_shares) is distinct from 'array' then
    raise exception 'shares must be a list' using errcode = '22023';
  end if;

  select count(*), count(distinct (e.value ->> 'member_id'))
  into v_count, v_distinct
  from jsonb_array_elements(p_shares) as e(value);

  if v_count = 0 then
    raise exception 'a bill is split between at least one person' using errcode = '22023';
  end if;
  if v_distinct <> v_count then
    raise exception 'a person is listed twice' using errcode = '22023';
  end if;
  if exists (
    select 1 from jsonb_array_elements(p_shares) as e(value)
    left join public.split_members m
      on m.id = (e.value ->> 'member_id')::uuid and m.group_id = p_group.id
    where m.id is null
  ) then
    raise exception 'a share is for somebody outside this group' using errcode = '22023';
  end if;

  if p_split = 'exact' then
    if exists (
      select 1 from jsonb_array_elements(p_shares) as e(value)
      where nullif(e.value ->> 'amount', '') is null
         or (e.value ->> 'amount')::bigint < 0
    ) then
      raise exception 'each share is zero or more' using errcode = '22023';
    end if;
    select sum((e.value ->> 'amount')::bigint) into v_total
    from jsonb_array_elements(p_shares) as e(value);
    if v_total <> p_amount then
      raise exception 'the shares add up to %, not %', v_total, p_amount using errcode = '22023';
    end if;
  end if;

  -- Equal: the bill divided, the odd paise to the first people listed.
  -- How an exact share came about is kept beside it, for the next edit.
  insert into public.split_shares (bill_id, member_id, amount, parts, filled)
  select
    p_bill,
    (e.value ->> 'member_id')::uuid,
    case
      when p_split = 'equal' then
        p_amount / v_count + case when e.pos <= (p_amount % v_count) then 1 else 0 end
      else (e.value ->> 'amount')::bigint
    end,
    case when p_split = 'exact' then (e.value ->> 'parts')::smallint end,
    p_split = 'exact' and coalesce((e.value ->> 'filled')::boolean, false)
  from jsonb_array_elements(p_shares) with ordinality as e(value, pos);

  if p_account_id is null then
    return;
  end if;

  if p_payer.id <> p_me.id then
    raise exception 'only a bill you paid goes in your accounts' using errcode = '22023';
  end if;
  perform public.split_check_posting(p_group, p_account_id);

  select coalesce(sum(amount), 0) into v_mine
  from public.split_shares where bill_id = p_bill and member_id = p_me.id;

  if v_mine > 0 then
    if p_category_id is null then
      raise exception 'pick a category for your share' using errcode = '22023';
    end if;
    insert into public.transactions (
      user_id, type, amount, account_id, category_id, note, occurred_at
    )
    values (
      v_user, 'expense', v_mine, p_account_id, p_category_id,
      left(btrim(p_note) || ' · ' || p_group.name, 200),
      coalesce(p_occurred_at, now())
    )
    returning id into v_expense;
  end if;

  if p_amount - v_mine > 0 then
    insert into public.debt_movements (user_id, kind, amount, account_id, occurred_at, note)
    values (
      v_user, 'lent', p_amount - v_mine, p_account_id, coalesce(p_occurred_at, now()),
      left('Others'' share of ' || btrim(p_note) || ' · ' || p_group.name, 200)
    )
    returning id into v_lent;
  end if;

  update public.split_bills set expense_id = v_expense, lent_id = v_lent where id = p_bill;
end;
$$;
