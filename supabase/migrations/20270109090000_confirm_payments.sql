-- Paisa: a payment in a group is confirmed by whoever got it.
--
--   waiting    somebody else says they were paid; they have not answered
--   confirmed  the money arrived. Only these count in a balance
--   refused    they have not got it. It can be sent again or deleted
--
-- It waits only when there is somebody to ask: whoever got it uses Paisa and
-- is not the one recording it. If they leave before answering, whoever looks
-- after the group answers. Every payment already saved is confirmed, so no
-- balance moves.
--
-- Each side keeps it in their own records or not: the payer when they say
-- they paid, the receiver when they say it came. A payment in somebody
-- else's records is not deleted until they take it out of them.

alter table public.split_settlements
  add column state text not null default 'confirmed'
    check (state in ('waiting', 'confirmed', 'refused')),
  add column lent_id uuid references public.debt_movements (id) on delete set null,
  add column answer_client_id uuid;

comment on column public.split_settlements.answer_client_id is
  'The receiver''s own save that confirmed it, so sent again it is known.';
comment on column public.split_settlements.lent_id is
  'The part of a payment above what was owed, in the payer''s records: money lent, not spending.';

-- ------------------------------------------------------------- balances ---

create or replace view public.split_balances
with (security_invoker = true)
as
select
  m.id as member_id,
  m.group_id,
  m.user_id,
  m.name,
  coalesce(p.paid, 0)::bigint as paid,
  coalesce(s.share, 0)::bigint as share,
  coalesce(o.sent, 0)::bigint as sent,
  coalesce(i.received, 0)::bigint as received,
  (coalesce(p.paid, 0) - coalesce(s.share, 0)
    + coalesce(o.sent, 0) - coalesce(i.received, 0))::bigint as net
from public.split_members m
left join (
  select b.paid_by, sum(b.amount) as paid from public.split_bills b group by b.paid_by
) p on p.paid_by = m.id
left join (
  select x.member_id, sum(x.amount) as share from public.split_shares x group by x.member_id
) s on s.member_id = m.id
left join (
  select t.from_member, sum(t.amount) as sent from public.split_settlements t
  where t.state = 'confirmed' group by t.from_member
) o on o.from_member = m.id
left join (
  select t.to_member, sum(t.amount) as received from public.split_settlements t
  where t.state = 'confirmed' group by t.to_member
) i on i.to_member = m.id;

-- -------------------------------------------------------------- helpers ---

-- What a member owes the group once the payments still waiting arrive.
create function public.split_owes(p_member uuid)
returns bigint
language sql
stable
set search_path = ''
as $$
  select greatest(0, -(
    b.net
    + coalesce((select sum(t.amount) from public.split_settlements t
                where t.from_member = p_member and t.state = 'waiting'), 0)
    - coalesce((select sum(t.amount) from public.split_settlements t
                where t.to_member = p_member and t.state = 'waiting'), 0)
  ))::bigint
  from public.split_balances b where b.member_id = p_member;
$$;

-- Money that came back to the caller, into one of their accounts.
create function public.split_post_got_back(
  p_group public.split_groups,
  p_from public.split_members,
  p_amount bigint,
  p_account_id uuid,
  p_occurred_at timestamptz
)
returns uuid
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_id uuid;
begin
  perform public.split_check_posting(p_group, p_account_id);
  insert into public.debt_movements (user_id, kind, amount, account_id, occurred_at, note)
  values (
    (select auth.uid()), 'got_back', p_amount, p_account_id, coalesce(p_occurred_at, now()),
    left('From ' || p_from.name || ' · ' || p_group.name, 200)
  )
  returning id into v_id;
  return v_id;
end;
$$;

-- Locks a payment and its group, always the group first, as saving does.
create function public.split_lock_settlement(p_settlement uuid)
returns public.split_settlements
language plpgsql
volatile
set search_path = ''
as $$
declare
  v_row public.split_settlements;
begin
  perform 1 from public.split_groups
  where id = (select group_id from public.split_settlements where id = p_settlement)
  for update;
  select * into v_row from public.split_settlements where id = p_settlement for update;
  if not found then
    raise exception 'that payment is gone' using errcode = '22023';
  end if;
  return v_row;
end;
$$;

-- Takes a payment out of the caller's own records, and nobody else's.
create function public.split_unpost_settlement(p_row public.split_settlements)
returns void
language sql
volatile
set search_path = ''
as $$
  delete from public.transactions
  where id = p_row.expense_id and user_id = (select auth.uid());
  delete from public.debt_movements
  where id in (p_row.lent_id, p_row.got_back_id) and user_id = (select auth.uid());
$$;

-- ------------------------------------------------------------ payments ---

create or replace function public.settle_split(
  p_group uuid,
  p_from uuid,
  p_to uuid,
  p_amount bigint,
  p_settled_on date,
  p_account_id uuid default null,
  p_category_id uuid default null,
  p_occurred_at timestamptz default null,
  p_client_id uuid default null,
  p_check boolean default false
)
returns uuid
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_group public.split_groups;
  v_me public.split_members;
  v_from public.split_members;
  v_to public.split_members;
  v_id uuid;
  v_like public.split_settlements;
  v_expense uuid;
  v_lent uuid;
  v_got_back uuid;
  v_spent bigint;
begin
  select * into v_group from public.split_groups where id = p_group for update;
  if not found then
    raise exception 'group not found' using errcode = '22023';
  end if;
  v_me := public.split_me(p_group);

  if p_client_id is not null then
    select id into v_id from public.split_settlements
    where group_id = p_group and p_client_id in (client_id, answer_client_id);
    if found then
      return v_id;
    end if;
  end if;

  v_from := public.split_member_of(p_group, p_from);
  v_to := public.split_member_of(p_group, p_to);
  if p_amount is null or p_amount <= 0 then
    raise exception 'an amount has to be more than zero' using errcode = '22023';
  end if;
  if p_from = p_to then
    raise exception 'settling up is between two people' using errcode = '22023';
  end if;

  if p_check then
    -- The payer said so first: this is the answer to it, not another one.
    if v_to.id = v_me.id then
      select id into v_id from public.split_settlements
      where group_id = p_group and state = 'waiting' and amount = p_amount
        and from_member = p_from and to_member = p_to
      order by abs(settled_on - p_settled_on), created_at
      limit 1;
      if found then
        perform public.answer_split_settlement(v_id, true, p_account_id, p_occurred_at);
        update public.split_settlements set answer_client_id = p_client_id where id = v_id;
        return v_id;
      end if;
    end if;

    select * into v_like from public.split_settlements
    where group_id = p_group and amount = p_amount
      and from_member = p_from and to_member = p_to
      and settled_on between p_settled_on - 2 and p_settled_on + 2
    order by abs(settled_on - p_settled_on), created_at desc
    limit 1;
    if found then
      raise exception 'looks the same as a payment'
        using errcode = 'PDUPE', detail = v_like.settled_on::text;
    end if;
  end if;

  if p_account_id is not null then
    if v_to.id = v_me.id then
      v_got_back := public.split_post_got_back(
        v_group, v_from, p_amount, p_account_id, p_occurred_at
      );
    elsif v_from.id = v_me.id then
      perform public.split_check_posting(v_group, p_account_id);
      -- What was owed is spending. Anything above it is coming back.
      v_spent := least(p_amount, public.split_owes(v_me.id));
      if v_spent > 0 then
        if p_category_id is null then
          raise exception 'pick a category for what you paid' using errcode = '22023';
        end if;
        insert into public.transactions (
          user_id, type, amount, account_id, category_id, note, occurred_at
        )
        values (
          v_user, 'expense', v_spent, p_account_id, p_category_id,
          left('To ' || v_to.name || ' · ' || v_group.name, 200),
          coalesce(p_occurred_at, now())
        )
        returning id into v_expense;
      end if;
      if p_amount > v_spent then
        insert into public.debt_movements (user_id, kind, amount, account_id, occurred_at, note)
        values (
          v_user, 'lent', p_amount - v_spent, p_account_id, coalesce(p_occurred_at, now()),
          left('Ahead to ' || v_to.name || ' · ' || v_group.name, 200)
        )
        returning id into v_lent;
      end if;
    else
      raise exception 'only money you paid or got goes in your accounts' using errcode = '22023';
    end if;
  end if;

  insert into public.split_settlements (
    group_id, user_id, from_member, to_member, amount, settled_on,
    expense_id, lent_id, got_back_id, client_id, state
  )
  values (
    p_group, v_user, p_from, p_to, p_amount, p_settled_on,
    v_expense, v_lent, v_got_back, p_client_id,
    case when v_to.user_id is not null and v_to.id <> v_me.id
      then 'waiting' else 'confirmed' end
  )
  returning id into v_id;
  return v_id;
end;
$$;

-- "Got it" or "Not yet", from whoever it was paid to. Not yet can still
-- become Got it: money is sometimes slow. Got it is not taken back here.
create function public.answer_split_settlement(
  p_settlement uuid,
  p_got boolean,
  p_account_id uuid default null,
  p_occurred_at timestamptz default null
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_row public.split_settlements;
  v_group public.split_groups;
  v_me public.split_members;
  v_from public.split_members;
  v_to public.split_members;
  v_got_back uuid;
begin
  v_row := public.split_lock_settlement(p_settlement);
  v_me := public.split_me(v_row.group_id);
  select * into v_group from public.split_groups where id = v_row.group_id;
  v_from := public.split_member_of(v_row.group_id, v_row.from_member);
  v_to := public.split_member_of(v_row.group_id, v_row.to_member);

  if v_to.id <> v_me.id
    and not (v_to.user_id is null and v_group.user_id = v_me.user_id) then
    raise exception 'only the person it was paid to can confirm it' using errcode = '42501';
  end if;
  if p_got is null then
    raise exception 'say whether it arrived' using errcode = '22023';
  end if;
  if v_row.state = 'confirmed' then
    if p_got then
      return;
    end if;
    raise exception 'this payment is already confirmed' using errcode = '22023';
  end if;

  if p_got and p_account_id is not null then
    if v_to.id <> v_me.id then
      raise exception 'only money you paid or got goes in your accounts' using errcode = '22023';
    end if;
    v_got_back := public.split_post_got_back(
      v_group, v_from, v_row.amount, p_account_id, p_occurred_at
    );
  end if;

  update public.split_settlements
  set state = case when p_got then 'confirmed' else 'refused' end,
      got_back_id = v_got_back
  where id = p_settlement;
end;
$$;

-- The payer asks again after "Not yet". If nobody is left to ask, whoever
-- looks after the group is asked instead, as for any waiting payment.
create function public.resend_split_settlement(p_settlement uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_row public.split_settlements;
  v_me public.split_members;
begin
  v_row := public.split_lock_settlement(p_settlement);
  v_me := public.split_me(v_row.group_id);
  if v_row.from_member <> v_me.id and v_row.user_id is distinct from v_me.user_id then
    raise exception 'only the person who paid can ask again' using errcode = '42501';
  end if;
  update public.split_settlements set state = 'waiting'
  where id = p_settlement and state = 'refused';
end;
$$;

-- Out of your own records, and it stays in the group.
create function public.unpost_split_settlement(p_settlement uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_row public.split_settlements;
begin
  v_row := public.split_lock_settlement(p_settlement);
  perform public.split_me(v_row.group_id);
  perform public.split_unpost_settlement(v_row);
end;
$$;

create or replace function public.delete_split_settlement(p_settlement uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_row public.split_settlements;
  v_group public.split_groups;
  v_me public.split_members;
begin
  v_row := public.split_lock_settlement(p_settlement);
  v_me := public.split_me(v_row.group_id);
  select * into v_group from public.split_groups where id = v_row.group_id;
  perform public.split_may_change(
    v_group, v_me, v_row.user_id, array[v_row.from_member, v_row.to_member], false
  );
  -- Somebody who has left keeps their records as they were.
  if exists (
    select 1
    from (
      select t.user_id from public.transactions t where t.id = v_row.expense_id
      union all
      select d.user_id from public.debt_movements d
      where d.id in (v_row.lent_id, v_row.got_back_id)
    ) posted
    join public.split_members m
      on m.group_id = v_row.group_id and m.user_id = posted.user_id
    where m.id <> v_me.id
  ) then
    raise exception 'it is in somebody else''s records, so they take it out first'
      using errcode = '42501';
  end if;
  delete from public.split_settlements where id = p_settlement;
  perform public.split_unpost_settlement(v_row);
end;
$$;

-- -------------------------------------------------------------- grants ---

revoke all on function public.split_owes(uuid) from public, anon, authenticated;
revoke all on function public.split_post_got_back(
  public.split_groups, public.split_members, bigint, uuid, timestamptz
) from public, anon, authenticated;
revoke all on function public.split_lock_settlement(uuid) from public, anon, authenticated;
revoke all on function public.split_unpost_settlement(public.split_settlements)
  from public, anon, authenticated;

revoke all on function public.answer_split_settlement(uuid, boolean, uuid, timestamptz)
  from public, anon;
revoke all on function public.resend_split_settlement(uuid) from public, anon;
revoke all on function public.unpost_split_settlement(uuid) from public, anon;
grant execute on function public.answer_split_settlement(uuid, boolean, uuid, timestamptz)
  to authenticated;
grant execute on function public.resend_split_settlement(uuid) to authenticated;
grant execute on function public.unpost_split_settlement(uuid) to authenticated;

-- Foreign keys are followed on delete, so each has its index.
create index split_settlements_lent_idx on public.split_settlements (lent_id)
  where lent_id is not null;

-- The list of groups and net worth ask for these across every group.
create index split_settlements_waiting_idx on public.split_settlements (group_id)
  where state = 'waiting';
