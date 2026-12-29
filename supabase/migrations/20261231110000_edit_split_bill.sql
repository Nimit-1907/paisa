-- Paisa: editing a bill in a shared group.
--
-- Until now a wrong bill was deleted and added again. edit_split_bill
-- changes it in place, for whoever added it, as add_split_bill makes one:
-- the same checks, the same split, and the same posting to the adder's own
-- records. What the old version posted is taken back first, so an edit
-- that changes the amount, the payer or the account leaves those records as
-- if the bill had been added right the first time.
--
-- The shares and the posting move into one internal function both use, so
-- adding and editing cannot come to disagree.

-- Writes a bill's shares and, with p_account_id, posts it to the caller's
-- own records. The bill row exists and has no shares or postings yet.
create function public.split_apply_bill(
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
  insert into public.split_shares (bill_id, member_id, amount)
  select
    p_bill,
    (e.value ->> 'member_id')::uuid,
    case
      when p_split = 'equal' then
        p_amount / v_count + case when e.pos <= (p_amount % v_count) then 1 else 0 end
      else (e.value ->> 'amount')::bigint
    end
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

revoke all on function public.split_apply_bill(
  uuid, public.split_groups, public.split_members, public.split_members,
  text, bigint, text, jsonb, uuid, uuid, timestamptz
) from public, anon, authenticated;

-- Adding, now through the shared function. Same arguments and answers.
create or replace function public.add_split_bill(
  p_group uuid,
  p_note text,
  p_amount bigint,
  p_spent_on date,
  p_paid_by uuid,
  p_split text,
  p_shares jsonb,
  p_account_id uuid default null,
  p_category_id uuid default null,
  p_occurred_at timestamptz default null
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_group public.split_groups;
  v_me public.split_members;
  v_payer public.split_members;
  v_bill uuid;
begin
  select * into v_group from public.split_groups where id = p_group;
  if not found then
    raise exception 'group not found' using errcode = '22023';
  end if;
  v_me := public.split_me(p_group);
  v_payer := public.split_member_of(p_group, p_paid_by);

  if p_amount is null or p_amount <= 0 then
    raise exception 'an amount has to be more than zero' using errcode = '22023';
  end if;
  if p_split not in ('equal', 'exact') then
    raise exception 'split is equal or exact' using errcode = '22023';
  end if;

  insert into public.split_bills (group_id, user_id, paid_by, amount, note, spent_on, split)
  values (p_group, (select auth.uid()), p_paid_by, p_amount, btrim(p_note), p_spent_on, p_split)
  returning id into v_bill;

  perform public.split_apply_bill(
    v_bill, v_group, v_me, v_payer, p_note, p_amount, p_split, p_shares,
    p_account_id, p_category_id, p_occurred_at
  );

  return v_bill;
end;
$$;

-- Editing, for whoever added the bill: everything it says, and where it
-- goes in your records, as if adding it again.
create function public.edit_split_bill(
  p_bill uuid,
  p_note text,
  p_amount bigint,
  p_spent_on date,
  p_paid_by uuid,
  p_split text,
  p_shares jsonb,
  p_account_id uuid default null,
  p_category_id uuid default null,
  p_occurred_at timestamptz default null
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_old public.split_bills;
  v_group public.split_groups;
  v_me public.split_members;
  v_payer public.split_members;
begin
  select * into v_old from public.split_bills where id = p_bill for update;
  if not found then
    raise exception 'bill not found' using errcode = '22023';
  end if;
  v_me := public.split_me(v_old.group_id);
  if v_old.user_id is distinct from (select auth.uid()) then
    raise exception 'only the person who added a bill can change it' using errcode = '42501';
  end if;
  select * into v_group from public.split_groups where id = v_old.group_id;
  v_payer := public.split_member_of(v_old.group_id, p_paid_by);

  if p_amount is null or p_amount <= 0 then
    raise exception 'an amount has to be more than zero' using errcode = '22023';
  end if;
  if p_split not in ('equal', 'exact') then
    raise exception 'split is equal or exact' using errcode = '22023';
  end if;

  -- Take back what the old version posted, and its shares.
  update public.split_bills set expense_id = null, lent_id = null where id = p_bill;
  delete from public.transactions
  where id = v_old.expense_id and user_id = (select auth.uid());
  delete from public.debt_movements
  where id = v_old.lent_id and user_id = (select auth.uid());
  delete from public.split_shares where bill_id = p_bill;

  update public.split_bills
  set paid_by = p_paid_by,
      amount = p_amount,
      note = btrim(p_note),
      spent_on = p_spent_on,
      split = p_split
  where id = p_bill;

  perform public.split_apply_bill(
    p_bill, v_group, v_me, v_payer, p_note, p_amount, p_split, p_shares,
    p_account_id, p_category_id, p_occurred_at
  );
end;
$$;

revoke all on function public.edit_split_bill(
  uuid, text, bigint, date, uuid, text, jsonb, uuid, uuid, timestamptz
) from public, anon;
grant execute on function public.edit_split_bill(
  uuid, text, bigint, date, uuid, text, jsonb, uuid, uuid, timestamptz
) to authenticated;
