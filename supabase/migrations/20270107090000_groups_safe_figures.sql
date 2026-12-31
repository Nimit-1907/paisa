-- Paisa: shared groups whose figures stay right.
--
--   * A group outlives its maker: when they leave or delete their account it
--     passes to the member who has used it longest. Before, deleting the
--     account deleted the group for everyone.
--   * A bill or payment is saved once however often it is sent (client_id),
--     and one that looks like another is asked about first (p_check).
--   * A bill knows its version, so a stale edit is refused, not written over.
--   * Whoever paid a bill and the group's maker can also change it, but never
--     while it is in somebody else's own records: only they change those.
--   * The maker can remove somebody who joined.
--
-- Every new argument has a default, so an app that was already open works on.

-- ------------------------------------------------------------- columns ---

alter table public.split_groups
  alter column user_id drop not null,
  drop constraint split_groups_user_id_fkey,
  add constraint split_groups_user_id_fkey
    foreign key (user_id) references auth.users (id) on delete set null;

comment on column public.split_groups.user_id is
  'Who looks after it: may rename it, renew its link, remove people or delete it. Passed on by split_hand_over.';

-- When they joined with the link; created_at is when the name was added.
alter table public.split_members add column joined_at timestamptz;
update public.split_members set joined_at = created_at where user_id is not null;

alter table public.split_bills
  add column client_id uuid,
  add column version integer not null default 1,
  add column changed_by uuid references public.split_members (id) on delete set null;
create unique index split_bills_client_key
  on public.split_bills (group_id, client_id) where client_id is not null;
create index split_bills_changed_by_idx on public.split_bills (changed_by);

alter table public.split_settlements add column client_id uuid;
create unique index split_settlements_client_key
  on public.split_settlements (group_id, client_id) where client_id is not null;

comment on column public.split_bills.client_id is
  'Made when the sheet opens. The same one sent again returns the bill already saved.';
comment on column public.split_bills.changed_by is
  'The member who last edited it, null until somebody does.';

-- ------------------------------------------------ joining and handing over

create function public.split_member_joined()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.user_id is null then
    new.joined_at := null;
  elsif tg_op = 'INSERT' or old.user_id is distinct from new.user_id then
    new.joined_at := now();
  end if;
  return new;
end;
$$;

create trigger split_members_joined
  before insert or update of user_id on public.split_members
  for each row execute function public.split_member_joined();

-- Runs however a member goes: leaving, being removed, or their account being
-- deleted (the foreign key clears user_id). Whether the group's own user_id
-- was cleared first or not yet, it is found.
create function public.split_hand_over()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_next uuid;
begin
  perform 1 from public.split_groups
  where id = new.group_id and (user_id is null or user_id = old.user_id)
  for update;
  if not found then
    return null;
  end if;

  select m.user_id into v_next
  from public.split_members m
  where m.group_id = new.group_id and m.user_id is not null
  order by m.joined_at, m.created_at, m.id
  limit 1;

  if v_next is null then
    -- Nobody is left who could ever open it.
    delete from public.split_groups where id = new.group_id;
  else
    update public.split_groups set user_id = v_next where id = new.group_id;
  end if;
  return null;
end;
$$;

create trigger split_members_hand_over
  after update of user_id on public.split_members
  for each row
  when (old.user_id is not null and new.user_id is distinct from old.user_id)
  execute function public.split_hand_over();

revoke all on function public.split_member_joined() from public, anon, authenticated;
revoke all on function public.split_hand_over() from public, anon, authenticated;

create or replace function public.leave_split_group(p_group uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_me public.split_members;
begin
  -- One at a time, or the last two could each see the other still there.
  perform 1 from public.split_groups where id = p_group for update;
  v_me := public.split_me(p_group);
  if not exists (
    select 1 from public.split_members
    where group_id = p_group and user_id is not null and id <> v_me.id
  ) then
    raise exception 'nobody else here uses Paisa, so delete the group instead'
      using errcode = '42501';
  end if;
  update public.split_members set user_id = null where id = v_me.id;
end;
$$;

-- A name with nothing against it goes. Somebody who joined becomes a name
-- only, with their share and debt, and the link is renewed.
create or replace function public.remove_split_member(p_member uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_group public.split_groups;
  v_member public.split_members;
begin
  select g.* into v_group
  from public.split_groups g
  join public.split_members m on m.group_id = g.id
  where m.id = p_member
  for update of g;
  if not found then
    raise exception 'member not found' using errcode = '22023';
  end if;
  perform public.split_me(v_group.id);
  select * into v_member from public.split_members where id = p_member for update;

  if v_member.user_id is not null then
    if v_member.user_id = v_user then
      raise exception 'leave the group instead' using errcode = '42501';
    end if;
    if v_group.user_id is distinct from v_user then
      raise exception 'only the person who looks after the group can remove them'
        using errcode = '42501';
    end if;
    update public.split_members set user_id = null where id = p_member;
    update public.split_groups
    set invite_token = encode(extensions.gen_random_bytes(16), 'hex')
    where id = v_group.id;
    return;
  end if;

  if exists (select 1 from public.split_bills where paid_by = p_member)
    or exists (select 1 from public.split_shares where member_id = p_member)
    or exists (select 1 from public.split_settlements
               where from_member = p_member or to_member = p_member) then
    raise exception 'has bills in this group' using errcode = '23503';
  end if;
  delete from public.split_members where id = p_member;
end;
$$;

-- --------------------------------------------------------- who may change

-- `p_people` are the members it is between: a bill's payer, or the two in a
-- payment. `p_posted` is whether whoever added it has it in their records.
create function public.split_may_change(
  p_group public.split_groups,
  p_me public.split_members,
  p_added_by uuid,
  p_people uuid[],
  p_posted boolean
)
returns void
language plpgsql
stable
set search_path = ''
as $$
begin
  if p_added_by = p_me.user_id then
    return;
  end if;
  if not (p_me.id = any (p_people)) and p_group.user_id is distinct from p_me.user_id then
    raise exception 'only the people in it or whoever looks after the group can change it'
      using errcode = '42501';
  end if;
  -- Somebody who has left keeps their records as they were.
  if p_posted and exists (
    select 1 from public.split_members
    where group_id = p_group.id and user_id = p_added_by
  ) then
    raise exception 'it is in the records of the person who added it, so only they can change it'
      using errcode = '42501';
  end if;
end;
$$;

revoke all on function public.split_may_change(
  public.split_groups, public.split_members, uuid, uuid[], boolean
) from public, anon, authenticated;

-- --------------------------------------------------------------- bills ---

drop function public.add_split_bill(
  uuid, text, bigint, date, uuid, text, jsonb, uuid, uuid, timestamptz
);

create function public.add_split_bill(
  p_group uuid,
  p_note text,
  p_amount bigint,
  p_spent_on date,
  p_paid_by uuid,
  p_split text,
  p_shares jsonb,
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
  v_group public.split_groups;
  v_me public.split_members;
  v_payer public.split_members;
  v_bill uuid;
  v_like public.split_bills;
begin
  -- The lock makes two saves take turns, so each check sees the other's row.
  select * into v_group from public.split_groups where id = p_group for update;
  if not found then
    raise exception 'group not found' using errcode = '22023';
  end if;
  v_me := public.split_me(p_group);

  if p_client_id is not null then
    select id into v_bill from public.split_bills
    where group_id = p_group and client_id = p_client_id;
    if found then
      return v_bill;
    end if;
  end if;

  v_payer := public.split_member_of(p_group, p_paid_by);
  if p_amount is null or p_amount <= 0 then
    raise exception 'an amount has to be more than zero' using errcode = '22023';
  end if;
  if p_split not in ('equal', 'exact') then
    raise exception 'split is equal or exact' using errcode = '22023';
  end if;

  if p_check then
    select * into v_like from public.split_bills
    where group_id = p_group and amount = p_amount
      and spent_on between p_spent_on - 2 and p_spent_on + 2
    order by abs(spent_on - p_spent_on), created_at desc
    limit 1;
    if found then
      raise exception 'looks the same as %', v_like.note
        using errcode = 'PDUPE', detail = v_like.spent_on::text;
    end if;
  end if;

  insert into public.split_bills (
    group_id, user_id, paid_by, amount, note, spent_on, split, client_id
  )
  values (
    p_group, (select auth.uid()), p_paid_by, p_amount, btrim(p_note), p_spent_on,
    p_split, p_client_id
  )
  returning id into v_bill;

  perform public.split_apply_bill(
    v_bill, v_group, v_me, v_payer, p_note, p_amount, p_split, p_shares,
    p_account_id, p_category_id, p_occurred_at
  );
  return v_bill;
end;
$$;

drop function public.edit_split_bill(
  uuid, text, bigint, date, uuid, text, jsonb, uuid, uuid, timestamptz
);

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
  p_occurred_at timestamptz default null,
  p_version integer default null
)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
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
  select * into v_group from public.split_groups where id = v_old.group_id;
  perform public.split_may_change(
    v_group, v_me, v_old.user_id, array[v_old.paid_by],
    v_old.expense_id is not null or v_old.lent_id is not null
  );
  if p_version is not null and p_version <> v_old.version then
    raise exception 'somebody changed this bill first' using errcode = 'PSTAL';
  end if;
  -- A posting belongs to whoever added the bill; anyone else's would be lost.
  if p_account_id is not null and v_old.user_id is distinct from v_user then
    raise exception 'only a bill you added goes in your accounts' using errcode = '22023';
  end if;
  v_payer := public.split_member_of(v_old.group_id, p_paid_by);
  if p_amount is null or p_amount <= 0 then
    raise exception 'an amount has to be more than zero' using errcode = '22023';
  end if;
  if p_split not in ('equal', 'exact') then
    raise exception 'split is equal or exact' using errcode = '22023';
  end if;

  update public.split_bills set expense_id = null, lent_id = null where id = p_bill;
  delete from public.transactions where id = v_old.expense_id and user_id = v_user;
  delete from public.debt_movements where id = v_old.lent_id and user_id = v_user;
  delete from public.split_shares where bill_id = p_bill;

  update public.split_bills
  set paid_by = p_paid_by,
      amount = p_amount,
      note = btrim(p_note),
      spent_on = p_spent_on,
      split = p_split,
      version = v_old.version + 1,
      changed_by = v_me.id
  where id = p_bill;

  perform public.split_apply_bill(
    p_bill, v_group, v_me, v_payer, p_note, p_amount, p_split, p_shares,
    p_account_id, p_category_id, p_occurred_at
  );
end;
$$;

create or replace function public.delete_split_bill(p_bill uuid)
returns void
language plpgsql
volatile
security definer
set search_path = ''
as $$
declare
  v_bill public.split_bills;
  v_group public.split_groups;
begin
  select * into v_bill from public.split_bills where id = p_bill for update;
  if not found then
    raise exception 'bill not found' using errcode = '22023';
  end if;
  select * into v_group from public.split_groups where id = v_bill.group_id;
  perform public.split_may_change(
    v_group, public.split_me(v_bill.group_id), v_bill.user_id, array[v_bill.paid_by],
    v_bill.expense_id is not null or v_bill.lent_id is not null
  );
  delete from public.split_bills where id = p_bill;
  delete from public.transactions
  where id = v_bill.expense_id and user_id = (select auth.uid());
  delete from public.debt_movements
  where id = v_bill.lent_id and user_id = (select auth.uid());
end;
$$;

-- ------------------------------------------------------------ payments ---

drop function public.settle_split(
  uuid, uuid, uuid, bigint, date, uuid, uuid, timestamptz
);

create function public.settle_split(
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
  v_got_back uuid;
begin
  select * into v_group from public.split_groups where id = p_group for update;
  if not found then
    raise exception 'group not found' using errcode = '22023';
  end if;
  v_me := public.split_me(p_group);

  if p_client_id is not null then
    select id into v_id from public.split_settlements
    where group_id = p_group and client_id = p_client_id;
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
    perform public.split_check_posting(v_group, p_account_id);
    if v_to.id = v_me.id then
      insert into public.debt_movements (user_id, kind, amount, account_id, occurred_at, note)
      values (
        v_user, 'got_back', p_amount, p_account_id, coalesce(p_occurred_at, now()),
        left('From ' || v_from.name || ' · ' || v_group.name, 200)
      )
      returning id into v_got_back;
    elsif v_from.id = v_me.id then
      if p_category_id is null then
        raise exception 'pick a category for what you paid' using errcode = '22023';
      end if;
      insert into public.transactions (
        user_id, type, amount, account_id, category_id, note, occurred_at
      )
      values (
        v_user, 'expense', p_amount, p_account_id, p_category_id,
        left('To ' || v_to.name || ' · ' || v_group.name, 200),
        coalesce(p_occurred_at, now())
      )
      returning id into v_expense;
    else
      raise exception 'only money you paid or got goes in your accounts' using errcode = '22023';
    end if;
  end if;

  insert into public.split_settlements (
    group_id, user_id, from_member, to_member, amount, settled_on,
    expense_id, got_back_id, client_id
  )
  values (
    p_group, v_user, p_from, p_to, p_amount, p_settled_on,
    v_expense, v_got_back, p_client_id
  )
  returning id into v_id;
  return v_id;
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
begin
  select * into v_row from public.split_settlements where id = p_settlement for update;
  if not found then
    raise exception 'settlement not found' using errcode = '22023';
  end if;
  select * into v_group from public.split_groups where id = v_row.group_id;
  perform public.split_may_change(
    v_group, public.split_me(v_row.group_id), v_row.user_id,
    array[v_row.from_member, v_row.to_member],
    v_row.expense_id is not null or v_row.got_back_id is not null
  );
  delete from public.split_settlements where id = p_settlement;
  delete from public.transactions
  where id = v_row.expense_id and user_id = (select auth.uid());
  delete from public.debt_movements
  where id = v_row.got_back_id and user_id = (select auth.uid());
end;
$$;

-- The three made again above lost their grants.
do $$
declare
  v_fn text;
begin
  foreach v_fn in array array[
    'add_split_bill(uuid, text, bigint, date, uuid, text, jsonb, uuid, uuid, timestamptz, uuid, boolean)',
    'edit_split_bill(uuid, text, bigint, date, uuid, text, jsonb, uuid, uuid, timestamptz, integer)',
    'settle_split(uuid, uuid, uuid, bigint, date, uuid, uuid, timestamptz, uuid, boolean)'
  ] loop
    execute format('revoke all on function public.%s from public, anon', v_fn);
    execute format('grant execute on function public.%s to authenticated', v_fn);
  end loop;
end;
$$;
